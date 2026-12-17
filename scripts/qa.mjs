import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

/**
 * LUMEN — end-to-end journey QA.
 * Runs the whole experience in Chrome: every creature, the bloom, resonance,
 * the leviathan, the Hadal eel, the field guide, photo capture + download,
 * settings, and reset. Writes screenshots to shots/qa/.
 *
 * Usage:
 *   URL=http://127.0.0.1:4173/ node scripts/qa.mjs
 *   SWIFT=1 URL=http://127.0.0.1:4173/ node scripts/qa.mjs   # software WebGL fallback run
 */

const SWIFT = process.env.SWIFT === '1' || process.argv.includes('--swift');
const urlArg = process.argv.find((a) => a.startsWith('--url='));
const URL = urlArg ? urlArg.slice('--url='.length) : process.env.URL || 'http://127.0.0.1:4173/';
const OUT = process.env.OUT || path.join('shots', SWIFT ? 'qa-swift' : 'qa');
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';

fs.mkdirSync(OUT, { recursive: true });

const swiftArgs = ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'];
const browser = await chromium.launch({
  executablePath: CHROME,
  headless: true,
  args: [...(SWIFT ? swiftArgs : []), '--hide-scrollbars', '--mute-audio'],
});

const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  acceptDownloads: true,
});
context.setDefaultNavigationTimeout(120000);
context.setDefaultTimeout(60000);
const page = await context.newPage();

const consoleErrors = [];
page.on('console', (m) => {
  if (m.type() === 'error') {
    const text = m.text();
    if (!/GL Driver Message|ReadPixels/.test(text)) consoleErrors.push(text);
  }
});
page.on('pageerror', (e) => consoleErrors.push(`pageerror: ${e.message}`));

const results = [];
let failed = 0;
function check(name, cond, detail = '') {
  const ok = !!cond;
  if (!ok) failed += 1;
  results.push({ name, ok, detail: String(detail) });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
}
const wait = (ms) => page.waitForTimeout(ms);
const shot = async (name) => {
  await page.screenshot({ path: path.join(OUT, `${name}.png`) });
};
// force clicks keep Playwright's stability heuristic from stalling behind software/headless compositing
const click = (selector) => page.locator(selector).click({ force: true });
const ui = () => page.evaluate(() => window.__lumen.ui());
const dbg = () => page.evaluate(() => window.__lumen.engine.getDebugState());
const entityPos = (species) => page.evaluate((sp) => window.__lumen.engine.getEntityScreenPosition(sp), species);

console.log(`\nLUMEN QA — ${URL} (${SWIFT ? 'SwiftShader software WebGL' : 'hardware WebGL'})\n`);

// ---------------------------------------------------------------------------
// 1. Arrival
// ---------------------------------------------------------------------------
await page.goto(URL, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__lumenReady === true, null, { timeout: 45000 });
await wait(1350);
{
  const u = await ui();
  const d = await dbg();
  await shot('01-arrival');
  check('arrival mode is active', u.mode === 'arrival' && u.heroVisible === true);
  check('first frame rendered', d.time > 0.05 && d.width === 1440 && d.height === 900, `t=${d.time.toFixed(2)} soft=${d.soft}`);
  check('fresh expedition has no species logged', u.discovered.length === 0);
  check('sound is off until the visitor chooses it', u.soundOn === false);
  check('primary CTA is visible', await page.locator('[data-testid=begin-descent]').isVisible());
  check('depth rail shows 1,840 m midnight', (await page.locator('.depth-rail__metres').innerText()).replace(/\s+/g, ' ').includes('1,840'));
}

// ---------------------------------------------------------------------------
// 2. Begin the descent
// ---------------------------------------------------------------------------
await click('[data-testid=begin-descent]');
await page.waitForFunction(() => window.__lumen.ui().mode === 'exploring', null, { timeout: 5000 });
await wait(1200);
{
  const u = await ui();
  check('CTA enters exploring mode and dissolves hero', u.mode === 'exploring' && u.heroMounted === false && u.heroVisible === false);
  check('CTA wakes the generative score', u.soundOn === true);
  check('descent hint waits for movement', u.hintKey === 'move', `hint=${u.hintKey}`);
}

// ---------------------------------------------------------------------------
// 3. Move, light, feed, bloom
// ---------------------------------------------------------------------------
await page.mouse.move(560, 470, { steps: 6 });
await wait(380);
{
  const u = await ui();
  check('movement teaches the first whisper', u.milestones.move === true && u.hintKey === 'light', `hint=${u.hintKey}`);
}
// five lights in open water → Aurora Bloom + Noctiluca aurora
const clickPoints = [
  [600, 520], [560, 500], [630, 500], [585, 540], [610, 515],
];
for (const [x, y] of clickPoints) {
  await page.mouse.click(x, y);
  await wait(120);
}
await page.waitForFunction(
  () => {
    const d = window.__lumen.engine.getDebugState();
    return d.clicks >= 5 && d.bloomActive === true && d.bloomEnv > 0.55;
  },
  null,
  { timeout: 8000 },
);
{
  const d = await dbg();
  const u = await ui();
  await shot('02-aurora-bloom');
  check('five light releases trigger the bloom', d.clicks === 5 && d.bloomActive === true && d.bloomEnv > 0.4, `clicks=${d.clicks} env=${d.bloomEnv.toFixed(2)}`);
  check('the bloom logs Noctiluca aurora', d.known.includes('noctiluca'));
  check('the water-memory whisper fires', u.hintKey === 'sonar', `hint=${u.hintKey}`);
}

// ---------------------------------------------------------------------------
// 4. Sonar & first resonance knock
// ---------------------------------------------------------------------------
// a small move keeps the shy cuttlefish asleep while the echo crosses the water
await page.mouse.move(630, 490, { steps: 3 });
await wait(140);
await page.keyboard.press('Space');
await wait(1900);
{
  const d = await dbg();
  const u = await ui();
  const hasFour = ['aurelia', 'vesper', 'manta', 'sipho'].every((id) => d.known.includes(id));
  check('sonar reveals the hidden population', hasFour, `known=${d.known.join(',')}`);
  const pips = await page.locator('.res-pips').count();
  check('resonance pips appear once five species are known', pips === 1 && u.resonanceCount <= 1, `pips=${pips} count=${u.resonanceCount}`);
  check('dive whisper follows sonar', u.hintKey === 'dive', `hint=${u.hintKey}`);
}

// ---------------------------------------------------------------------------
// 5. Stillness → Glass Cuttle
// ---------------------------------------------------------------------------
await page.mouse.move(560, 540);
await page.waitForFunction(() => window.__lumen.engine.getDebugState().cuttleAlpha > 0.62, null, { timeout: 20000 });
await wait(120);
{
  const d = await dbg();
  await shot('03-cuttlefish');
  check('stillness summons the Glass Cuttle', d.cuttleAlpha > 0.55, `alpha=${d.cuttleAlpha.toFixed(2)}`);
  check('cuttle stays undiscovered before contact', !d.known.includes('sepia'));
}
let cuttleClicked = false;
for (let attempt = 0; attempt < 3 && !cuttleClicked; attempt++) {
  const pos = await entityPos('sepia');
  await page.mouse.move(pos.x, pos.y);
  await wait(60);
  await page.mouse.click(pos.x, pos.y);
  await wait(420);
  cuttleClicked = (await dbg()).known.includes('sepia');
}
check('clicking the shy cuttlefish logs Sepia vitrea', cuttleClicked);

// ---------------------------------------------------------------------------
// 6. Two more knocks → the leviathan
// ---------------------------------------------------------------------------
{
  const before = await dbg();
  const knownBefore = before.known.length;
  check('at least five species known before three knocks', knownBefore >= 5, `known=${knownBefore}`);
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press('Space');
    await wait(560);
  }
  await wait(420);
  const d = await dbg();
  const u = await ui();
  check('three knocks summon the Light Whale', d.whaleActive === true, `t=${Number(d.whaleT).toFixed(2)}`);
  check('the epigraph answers at the start of the pass', u.epigraph && /dark answers/i.test(u.epigraph.eyebrow), u.epigraph ? u.epigraph.eyebrow : 'none');
}
await wait(6400);
{
  const d = await dbg();
  const u = await ui();
  await shot('04-leviathan');
  check('the leviathan crosses the frame', d.whaleActive === true && d.whaleAlpha > 0.75 && d.known.includes('balaena'), `alpha=${Number(d.whaleAlpha).toFixed(2)} t=${Number(d.whaleT).toFixed(2)}`);
  check('field guide now holds the whale', d.known.includes('balaena') && u.discovered.includes('balaena'));
}
await page.waitForFunction(() => window.__lumen.engine.getDebugState().whaleActive === false, null, { timeout: 65000 });
await wait(450);
{
  const d = await dbg();
  const u = await ui();
  await shot('05-whale-epigraph');
  check('whale pass completes cleanly', d.whaleActive === false && d.whalePassed === 1, `t=${Number(d.whaleT).toFixed(1)} passed=${d.whalePassed}`);
  check('closing epigraph appears', !!(u.epigraph && /looking with light/i.test(u.epigraph.text)), u.epigraph ? u.epigraph.text : 'none');
  check('seven of eight species logged so far', d.known.length === 7 && !d.known.includes('anguilla'), `known=${d.known.length}`);
}

// ---------------------------------------------------------------------------
// 7. Dive to the Hadal trench → Storm Eel
// ---------------------------------------------------------------------------
const slider = page.locator('[data-testid=depth-input]');
await slider.focus();
await page.keyboard.press('End');
await wait(1600);
{
  const u = await ui();
  check('End key dives to the Hadal detent (10,916 m)', u.depthT === 4 && u.zoneIndex === 4, `depthT=${u.depthT} zone=${u.zoneIndex}`);
}
await wait(1300);
{
  const d = await dbg();
  const u = await ui();
  check('depth transitions to Hadal', d.depthCurrent > 3.93 && d.zone === 4, `current=${d.depthCurrent.toFixed(2)}`);
  check('the Storm Eel wakes in the trench', d.eelAlpha > 0.85, `eelAlpha=${d.eelAlpha.toFixed(2)}`);
  check('the guide whisper is the last unlearned hint', u.hintKey === 'guide', `hint=${u.hintKey}`);
  await shot('06-hadal');
}
await page.mouse.move(640, 430);
await wait(120);
await page.keyboard.press('Space');
await wait(360);
await shot('07-hadal-sonar');
await wait(1700);
{
  const d = await dbg();
  check('sounding the trench reveals Anguilla fulgur', d.known.includes('anguilla'));
  check('all eight lives are now named', d.known.length === 8, `known=${d.known.length}`);
}
const completionSeen = await page
  .waitForFunction(() => window.__lumen.ui().completionToastSeen === true, null, { timeout: 16000 })
  .then(() => true)
  .catch(() => false);
{
  const u = await ui();
  await shot('08-guide-complete');
  check('completion whisper arrives', completionSeen, JSON.stringify({ seen: u.completionToastSeen, toasts: u.toasts.map((t) => t.title) }));
}

// ---------------------------------------------------------------------------
// 8. Field guide: known list + specimen record
// ---------------------------------------------------------------------------
await click('[data-testid=open-guide]');
await wait(650);
{
  await shot('09-guide-list');
  const u = await ui();
  check('field guide opens', u.panel === 'guide');
  const logged = await page.locator('.guide-item.is-known').count();
  const locked = await page.locator('.guide-item.is-locked').count();
  check('guide shows 8 known entries and 0 locked', logged === 8 && locked === 0, `${logged} known / ${locked} locked`);
  const progress = await page.locator('.guide__progress-meta').innerText();
  check('guide progress reads 08 logged', /08\s*logged/i.test(progress.replace(/\s+/g, ' ')), progress.replace(/\s+/g, ' '));
}
await click('[data-species="balaena"]');
await wait(550);
{
  await shot('10-guide-whale');
  const title = await page.locator('.detail-title h3').innerText();
  const note = await page.locator('.detail-note p').innerText();
  check('specimen record shows Balaena lucis', title.trim() === 'Balaena lucis' && /Older than the maps/.test(note), title);
}
await click('.guide__back');
await wait(420);
await click('[data-species="anguilla"]');
await wait(520);
{
  await shot('11-guide-eel');
  const title = await page.locator('.detail-title h3').innerText();
  check('specimen record shows Anguilla fulgur', title.trim() === 'Anguilla fulgur', title);
}
await page.keyboard.press('Escape');
await wait(450);
check('Escape closes the field guide', (await ui()).panel === null);

// ---------------------------------------------------------------------------
// 9. Photo mode + saved frame
// ---------------------------------------------------------------------------
await page.keyboard.press('p');
await wait(760);
{
  const u = await ui();
  check('P enters photo mode', u.mode === 'photo' && u.panel === null);
  await shot('12-photo-mode');
}
await page.keyboard.press('g');
await wait(180);
check('G toggles the rule-of-thirds grid off', (await ui()).photoGrid === false);
await page.keyboard.press('g');
await wait(180);
check('G toggles the rule-of-thirds grid on', (await ui()).photoGrid === true);
let savedFile = '';
{
  const downloadPromise = page.waitForEvent('download', { timeout: 20000 });
  await page.keyboard.press('Enter');
  const download = await downloadPromise;
  // confirm the UI acknowledgement first, before slow disk writes can outlast its timer
  await page.waitForFunction(() => window.__lumen.ui().photoSaved === true, null, { timeout: 6000 }).catch(() => {});
  const savedConfirmed = (await ui()).photoSaved === true;
  savedFile = path.join(OUT, '13-photo-saved.png');
  await download.saveAs(savedFile);
  const suggested = download.suggestedFilename();
  const size = fs.statSync(savedFile).size;
  check('Save frame downloads a PNG', /^lumen-10916m-hadal-\d+\.png$/.test(suggested) && size > 80000, `${suggested} (${size} bytes)`);
  check('photo UI confirms the save', savedConfirmed);
  await shot('14-photo-saved-ui');
}
// leave the cached count to verify that saved file is a real image later in report
await page.keyboard.press('Escape');
await wait(600);
{
  const u = await ui();
  check('Escape exits photo mode back to the deep', u.mode === 'exploring' && u.panel === null);
}

// ---------------------------------------------------------------------------
// 10. Settings, calm motion, help, and reset
// ---------------------------------------------------------------------------
await click('[data-testid=open-settings]');
await wait(520);
{
  await shot('15-settings');
  check('settings opens', (await ui()).panel === 'settings');
  const before = (await ui()).reducedMotion;
  await click('[data-testid=motion-switch]');
  await wait(200);
  check('calm motion switch toggles', (await ui()).reducedMotion === !before);
  await click('[data-testid=motion-switch]');
  await wait(200);
  check('calm motion switch restores', (await ui()).reducedMotion === before);
}
await page.keyboard.press('Escape');
await wait(450);
check('Escape closes settings', (await ui()).panel === null);

await click('[data-testid=open-help]');
await wait(520);
{
  await shot('16-help');
  check('help panel opens', (await ui()).panel === 'help');
  const helpText = await page.locator('[data-testid=help-panel]').innerText();
  check('help explains the core gestures', /Release light/.test(helpText) && /Sound the dark/.test(helpText) && /Be still/.test(helpText));
}
await page.keyboard.press('Escape');
await wait(450);
check('Escape closes help', (await ui()).panel === null);

// reset the expedition: two-step confirm wipes the guide and reloads
await click('[data-testid=open-settings]');
await wait(480);
await click('[data-testid=reset-journey]');
await wait(250);
{
  const label = await page.locator('[data-testid=reset-journey]').innerText();
  check('reset asks for confirmation before erasing', /Erase/i.test(label), label);
}
await Promise.all([
  page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 30000 }),
  click('[data-testid=reset-journey]'),
]);
await page.waitForFunction(() => window.__lumenReady === true, null, { timeout: 45000 });
await wait(1200);
{
  const u = await ui();
  await shot('17-reset-arrival');
  check('reset returns LUMEN to a fresh arrival', u.mode === 'arrival' && u.discovered.length === 0 && u.soundOn === false && u.heroVisible === true);
  const persisted = await page.evaluate(() => {
    try {
      return JSON.parse(localStorage.getItem('lumen.journey.v1') || '{}').known || [];
    } catch {
      return ['parse-error'];
    }
  });
  check('reset clears the persisted field guide', Array.isArray(persisted) && persisted.length === 0, JSON.stringify(persisted));
}

// ---------------------------------------------------------------------------
// 11. Fresh page: shortcuts, wheel, and scene controls
// ---------------------------------------------------------------------------
await page.close();
{
  const page2 = await context.newPage();
  const errs2 = [];
  page2.on('console', (m) => {
    if (m.type() === 'error' && !/GL Driver Message|ReadPixels/.test(m.text())) errs2.push(m.text());
  });
  page2.on('pageerror', (e) => errs2.push(`pageerror: ${e.message}`));
  await page2.goto(URL, { waitUntil: 'domcontentloaded' });
  await page2.waitForFunction(() => window.__lumenReady === true, null, { timeout: 45000 });
  await page2.waitForTimeout(1200);
  await page2.locator('[data-testid=begin-descent]').click({ force: true });
  await page2.waitForFunction(() => window.__lumen.ui().mode === 'exploring', null, { timeout: 5000 });
  await page2.waitForTimeout(1100);
  await page2.mouse.move(640, 460, { steps: 4 });
  await page2.waitForTimeout(320);

  await page2.keyboard.press('r');
  await page2.waitForTimeout(350);
  {
    const d = await page2.evaluate(() => window.__lumen.engine.getDebugState());
    const u = await page2.evaluate(() => window.__lumen.ui());
    check('R releases a light at the scene center', d.clicks === 1 && u.milestones.light === true && u.hintKey === 'sonar', `clicks=${d.clicks} hint=${u.hintKey}`);
  }
  await page2.keyboard.press('m');
  await page2.waitForTimeout(300);
  check('M mutes the score', (await page2.evaluate(() => window.__lumen.ui())).soundOn === false);
  await page2.keyboard.press('m');
  await page2.waitForTimeout(300);
  check('M unmutes the score', (await page2.evaluate(() => window.__lumen.ui())).soundOn === true);

  await page2.keyboard.press('Space');
  await page2.waitForTimeout(300);
  {
    const d = await page2.evaluate(() => window.__lumen.engine.getDebugState());
    check('Space fires sonar via keyboard', d.pulses >= 1, `pulses=${d.pulses}`);
  }

  await page2.keyboard.press('g');
  await page2.waitForTimeout(450);
  check('G opens the field guide', (await page2.evaluate(() => window.__lumen.ui())).panel === 'guide');
  await page2.keyboard.press('g');
  await page2.waitForTimeout(250);
  check('scene shortcuts stay quiet while the guide is open', (await page2.evaluate(() => window.__lumen.ui())).panel === 'guide');
  await page2.keyboard.press('Escape');
  await page2.waitForTimeout(400);
  check('Escape closes the guide', (await page2.evaluate(() => window.__lumen.ui())).panel === null);

  // wheel dive + 1–5 shortcuts
  await page2.mouse.move(700, 500);
  const depthBefore = (await page2.evaluate(() => window.__lumen.ui())).depthT;
  await page2.mouse.wheel(0, 160);
  await page2.waitForTimeout(500);
  {
    const u = await page2.evaluate(() => window.__lumen.ui());
    check('scrolling dives with the sounding line', u.depthT > depthBefore && u.milestones.dive === true, `${depthBefore} -> ${u.depthT}`);
  }
  await page2.keyboard.press('1');
  await page2.waitForTimeout(350);
  {
    const u = await page2.evaluate(() => window.__lumen.ui());
    check('1 jumps to the Sunlight detent', u.depthT === 0 && u.zoneIndex === 0);
  }
  await page2.keyboard.press('5');
  await page2
    .waitForFunction(() => window.__lumen.engine.getDebugState().depthCurrent > 3.85, null, { timeout: 18000 })
    .catch(() => {});
  await page2.waitForTimeout(200);
  {
    const d = await page2.evaluate(() => window.__lumen.engine.getDebugState());
    const u = await page2.evaluate(() => window.__lumen.ui());
    check('5 jumps to the Hadal detent and the palette follows', u.depthT === 4 && u.zoneIndex === 4 && d.depthCurrent > 3.85, `current=${Number(d.depthCurrent).toFixed(2)}`);
  }
  await page2.screenshot({ path: path.join(OUT, '18-hadal-keyboard.png') });
  check('shortcut page stayed error-free', errs2.length === 0, errs2.slice(0, 3).join(' | '));
  await page2.close();
}

// ---------------------------------------------------------------------------
// 12. Console health
// ---------------------------------------------------------------------------
check('no page errors or console errors', consoleErrors.length === 0, consoleErrors.slice(0, 4).join(' | '));

// ---------------------------------------------------------------------------
// Summary
// ---------------------------------------------------------------------------
const passed = results.filter((r) => r.ok).length;
console.log(`\n${passed}/${results.length} checks passed${failed ? ` — ${failed} FAILED` : ''}. Screenshots: ${OUT}`);
fs.writeFileSync(path.join(OUT, 'qa-report.json'), JSON.stringify({ url: URL, swift: SWIFT, passed, total: results.length, failed, results, savedFile, consoleErrors }, null, 2));
await browser.close();
process.exit(failed ? 1 : 0);

