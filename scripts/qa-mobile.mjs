import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

/**
 * LUMEN — mobile / touch QA at 390x844 (iPhone-class, DPR 2, touch).
 * Usage: URL=http://127.0.0.1:4173/ node scripts/qa-mobile.mjs
 */

const urlArg = process.argv.find((a) => a.startsWith('--url='));
const URL = urlArg ? urlArg.slice('--url='.length) : process.env.URL || 'http://127.0.0.1:4173/';
const OUT = process.env.OUT || path.join('shots', 'qa-mobile');
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--hide-scrollbars', '--mute-audio'],
});
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  acceptDownloads: true,
});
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
const shot = async (name) => page.screenshot({ path: path.join(OUT, `${name}.png`) });
const ui = () => page.evaluate(() => window.__lumen.ui());
const dbg = () => page.evaluate(() => window.__lumen.engine.getDebugState());
const tap = async (sel) => {
  const box = await page.locator(sel).boundingBox();
  if (!box) throw new Error(`no box for ${sel}`);
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
};
async function withinViewport(sel) {
  const box = await page.locator(sel).first().boundingBox();
  if (!box) return { ok: false, box: null };
  const ok = box.x >= -1 && box.y >= -1 && box.x + box.width <= 391 && box.y + box.height <= 845;
  return { ok, box };
}
async function noOverflowX() {
  return page.evaluate(() => ({
    scrollW: document.documentElement.scrollWidth,
    innerW: window.innerWidth,
    bodyScrollW: document.body.scrollWidth,
  }));
}

console.log('\nLUMEN Mobile QA — 390x844 DPR2 touch\n');

// 1. arrival
await page.goto(URL, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__lumenReady === true, null, { timeout: 45000 });
await wait(1650);
{
  const d = await dbg();
  const title = await page.locator('.hero__title').innerText();
  await shot('m01-arrival');
  check('mobile scene loads', d.width === 390 && d.height === 844 && d.soft === true, `${d.width}x${d.height} soft=${d.soft}`);
  check('hero title wraps as two lines', /Let loose/.test(title) && /the deep\./.test(title));
  check('title font-size is mobile-scaled', await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.hero__title')).fontSize)) <= 68);
  check('primary CTA fits the viewport', (await withinViewport('[data-testid=begin-descent]')).ok);
  check('depth rail fits the viewport', (await withinViewport('.depth-rail')).ok);
  check('sound pill fits the viewport', (await withinViewport('[data-testid=sound-toggle]')).ok);
  const ov = await noOverflowX();
  check('no horizontal overflow on arrival', ov.scrollW <= ov.innerW + 1 && ov.bodyScrollW <= ov.innerW + 1, JSON.stringify(ov));
}

// 2. begin + touch interaction
await tap('[data-testid=begin-descent]');
await page.waitForFunction(() => window.__lumen.ui().mode === 'exploring', null, { timeout: 6000 });
await wait(1300);
{
  const u = await ui();
  check('tap enters exploring and the hero is gone', u.mode === 'exploring' && u.heroMounted === false);
  check('tap starts the score', u.soundOn === true);
}
await page.touchscreen.tap(180, 520);
await wait(500);
{
  const d = await dbg();
  const u = await ui();
  check('tapping open water releases light', d.clicks === 1 && u.milestones.light === true, `clicks=${d.clicks}`);
  check('whisper uses tap-first wording on touch', u.touchUi === true && u.hintKey === 'touch-sonar', `touchUi=${u.touchUi} hint=${u.hintKey}`);
}
{
  const sonarBox = await withinViewport('[data-testid=sonar-button]');
  const photoBox = await withinViewport('[data-testid=photo-button]');
  const soundBox = await withinViewport('[data-testid=sound-toggle]');
  const settingsBox = await withinViewport('[data-testid=open-settings]');
  check('bottom controls all fit the mobile viewport', sonarBox.ok && photoBox.ok && soundBox.ok && settingsBox.ok, JSON.stringify({ sonarBox: sonarBox.ok, photoBox: photoBox.ok, soundBox: soundBox.ok, settingsBox: settingsBox.ok }));
}
await tap('[data-testid=sonar-button]');
await wait(450);
check('tapping Sonar fires an echo', (await dbg()).pulses >= 1);
check('touch whisper advances to the dive hint', (await ui()).hintKey === 'dive', (await ui()).hintKey);

// 3. stillness + explore screenshot
await page.waitForFunction(() => window.__lumen.engine.getDebugState().cuttleAlpha > 0.55, null, { timeout: 22000 }).catch(() => {});
await wait(180);
{
  const d = await dbg();
  await shot('m02-exploring');
  check('explore scene is alive on mobile', d.siphoAlpha > 0.8 && d.leftReveal > 0.8, `sipho=${Number(d.siphoAlpha).toFixed(2)} left=${Number(d.leftReveal).toFixed(2)} cuttle=${Number(d.cuttleAlpha).toFixed(2)}`);
  const ov = await noOverflowX();
  check('no horizontal overflow while exploring', ov.scrollW <= ov.innerW + 1, JSON.stringify(ov));
}

// 4. field guide bottom sheet
await tap('[data-testid=open-guide]');
await wait(800);
{
  const box = await page.locator('[data-testid=guide-panel]').boundingBox();
  await shot('m03-guide');
  check('field guide opens as a bottom sheet', box && box.y > 40 && box.width >= 389 && box.height >= 700, JSON.stringify(box));
  const firstItem = await page.locator('[data-species="aurelia"]').boundingBox();
  check('guide list is inside the sheet and tappable', firstItem && firstItem.x >= 0 && firstItem.x + firstItem.width <= 390 && firstItem.height >= 44, JSON.stringify(firstItem));
}
await tap('.guide-item[data-species="manta"]');
await wait(600);
{
  await shot('m04-guide-riddle');
  const title = await page.locator('.guide__back').innerText();
  check('specimen riddle opens on mobile', /specimens/i.test(title));
}
await tap('.guide__back');
await wait(350);
await tap('[data-testid=close-guide]');
await wait(500);
check('guide closes back to the scene', (await ui()).panel === null);

// 5. help + settings sheets
await tap('[data-testid=open-help]');
await wait(700);
{
  const box = await page.locator('[data-testid=help-panel]').boundingBox();
  await shot('m05-help');
  check('help opens as a bottom sheet', box && box.y > 20 && box.width >= 389, JSON.stringify(box));
}
await tap('[data-testid=close-help]');
await wait(500);
await tap('[data-testid=open-settings]');
await wait(700);
{
  const box = await page.locator('[data-testid=settings-panel]').boundingBox();
  await shot('m06-settings');
  check('settings opens as a bottom sheet', box && box.y > 20 && box.width >= 389, JSON.stringify(box));
}
await tap('[data-testid=close-settings]');
await wait(500);
check('settings closes', (await ui()).panel === null);

// 6. horizontal rail → Hadal
await page.locator('[data-testid=depth-input]').fill('400');
await page.waitForFunction(() => window.__lumen.engine.getDebugState().depthCurrent > 3.9, null, { timeout: 9000 }).catch(() => {});
await wait(350);
{
  const u = await ui();
  const d = await dbg();
  await shot('m07-hadal');
  check('horizontal rail reaches Hadal on mobile', u.depthT === 4 && u.zoneIndex === 4 && d.depthCurrent > 3.9, `current=${Number(d.depthCurrent).toFixed(2)}`);
  check('rail readout shows 10,916 m on mobile', /10,916/.test(await page.locator('.depth-rail__metres').innerText()));
  check('tap-first hints are all learned and the whisper rests', u.hintKey === null, `hint=${u.hintKey}`);
}

// 7. photo mode
await tap('[data-testid=photo-button]');
await wait(900);
{
  const u = await ui();
  await shot('m08-photo');
  check('photo button enters photo mode on mobile', u.mode === 'photo');
  const bar = await withinViewport('.photo-bar');
  const top = await withinViewport('.photo-top');
  check('photo controls fit inside the mobile viewport', bar.ok && top.ok, JSON.stringify({ bar: bar.box, top: top.box }));
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check('photo mode does not overflow horizontally', overflow <= 1, `overflow=${overflow}`);
}
{
  const dlPromise = page.waitForEvent('download', { timeout: 25000 });
  await tap('[data-testid=photo-save]');
  const download = await dlPromise;
  const file = path.join(OUT, 'm09-photo-saved.png');
  await download.saveAs(file);
  const size = fs.statSync(file).size;
  check('touch Save frame downloads the composed PNG', size > 80000 && /^lumen-/.test(download.suggestedFilename()), `${download.suggestedFilename()} ${size}b`);
}
await wait(250);
await tap('[data-testid=photo-exit]');
await page.waitForFunction(() => window.__lumen.ui().mode === 'exploring', null, { timeout: 5000 }).catch(() => {});
await wait(450);
check('mobile exit returns to the deep', (await ui()).mode === 'exploring');

// 8. Console health
check('mobile run stayed error-free', consoleErrors.length === 0, consoleErrors.slice(0, 4).join(' | '));

const passed = results.filter((r) => r.ok).length;
console.log(`\n${passed}/${results.length} mobile checks passed${failed ? ` — ${failed} FAILED` : ''}. Screenshots: ${OUT}`);
fs.writeFileSync(path.join(OUT, 'qa-mobile-report.json'), JSON.stringify({ url: URL, passed, total: results.length, failed, results, consoleErrors }, null, 2));
await browser.close();
process.exit(failed ? 1 : 0);
