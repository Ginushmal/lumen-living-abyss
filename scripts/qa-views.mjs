import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

/**
 * LUMEN — viewport, landscape-phone, focus and epigraph QA.
 * Runs with software WebGL (SwiftShader) so it is deterministic on any machine.
 * Usage: node scripts/qa-views.mjs --url=http://127.0.0.1:4173/
 */

const urlArg = process.argv.find((a) => a.startsWith('--url='));
const URL = urlArg ? urlArg.slice('--url='.length) : process.env.URL || 'http://127.0.0.1:4173/';
const OUT = process.env.OUT || path.join('shots', 'qa-views');
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--hide-scrollbars', '--mute-audio'],
});

const results = [];
const consoleErrors = [];
let failed = 0;
function check(name, cond, detail = '') {
  const ok = !!cond;
  if (!ok) failed += 1;
  results.push({ name, ok, detail: String(detail) });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
}

async function openPage(ctx, tag) {
  const page = await ctx.newPage();
  page.on('console', (m) => {
    if (m.type() === 'error') {
      const text = m.text();
      if (!/GL Driver Message|ReadPixels/.test(text)) consoleErrors.push(`[${tag}] ${text}`);
    }
  });
  page.on('pageerror', (e) => consoleErrors.push(`[${tag}] pageerror: ${e.message}`));
  await page.goto(URL, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__lumenReady === true, null, { timeout: 45000 });
  await page.waitForTimeout(1450);
  return page;
}
const boxOf = async (page, sel) => page.locator(sel).first().boundingBox();
const inside = (b, w, h, tol = 1.5) => !!b && b.x >= -tol && b.y >= -tol && b.x + b.width <= w + tol && b.y + b.height <= h + tol;
async function settle(page, sel) {
  await page
    .locator(sel)
    .first()
    .evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished.catch(() => {}))))
    .catch(() => {});
  await page.waitForTimeout(120);
}
async function noOverflow(page) {
  return page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
}

console.log('\nLUMEN Viewports, Focus & Epigraph QA\n');

// ---------------------------------------------------------------------------
// A. Desktop 1366x768 — fit, focus trap, guide back-nav, epigraph
// ---------------------------------------------------------------------------
{
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const page = await openPage(ctx, '1366');
  await page.screenshot({ path: path.join(OUT, 'd1366-arrival.png') });
  {
    const cta = await boxOf(page, '[data-testid=begin-descent]');
    const rail = await boxOf(page, '.depth-rail');
    const actions = await boxOf(page, '.topbar__actions');
    const ov = await noOverflow(page);
    check('1366x768 arrival fits without overflow', inside(cta, 1366, 768) && inside(rail, 1366, 768) && inside(actions, 1366, 768) && ov.sw <= ov.iw + 1, `cta=${JSON.stringify(cta)} rail=${JSON.stringify(rail)}`);
  }
  await page.locator('[data-testid=begin-descent]').click({ force: true });
  await page.waitForFunction(() => window.__lumen.ui().mode === 'exploring', null, { timeout: 6000 });
  await page.waitForTimeout(1250);
  await page.mouse.move(520, 420, { steps: 4 });
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(OUT, 'd1366-explore.png') });

  // focus trap + back-navigation + opener restore
  await page.locator('[data-testid=open-guide]').focus();
  await page.locator('[data-testid=open-guide]').click({ force: true });
  await page.waitForTimeout(600);
  check('guide autofocus lands on its close button', await page.evaluate(() => document.activeElement?.getAttribute('data-testid') === 'close-guide'));
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  check('Tab focus stays inside the modal drawer', await page.evaluate(() => !!document.activeElement?.closest('.guide')));
  await page.locator('.guide-item[data-species="manta"]').click({ force: true });
  await page.waitForTimeout(420);
  check('opening a specimen moves focus to its heading', await page.evaluate(() => /H3/.test(document.activeElement?.tagName || '') && document.activeElement?.hasAttribute('data-detail-focus')));
  await page.locator('.guide__back').click({ force: true });
  await page.waitForTimeout(420);
  check('going back returns focus to the opened specimen', await page.evaluate(() => document.activeElement?.getAttribute('data-species') === 'manta'));
  await page.keyboard.press('Escape');
  await page.waitForTimeout(480);
  check('closing the guide restores focus to its opener', await page.evaluate(() => document.activeElement?.getAttribute('data-testid') === 'open-guide'));

  // epigraph legibility and typography
  await page.evaluate(() =>
    window.__lumen.api.showEpigraph('Balaena lucis · The Light Whale', 'It was never hiding. You were looking with light.', 12000),
  );
  await page.waitForTimeout(1050);
  {
    const ep = await boxOf(page, '.epigraph');
    const u = await page.evaluate(() => window.__lumen.ui().epigraph);
    await page.screenshot({ path: path.join(OUT, 'd1366-epigraph.png') });
    check('epigraph renders as a visible overlay', u && ep && ep.width > 400 && ep.height > 60 && ep.x >= 0 && ep.x + ep.width <= 1367, JSON.stringify(ep));
  }
  await ctx.close();
}

// ---------------------------------------------------------------------------
// B. Laptop 1024x768
// ---------------------------------------------------------------------------
{
  const ctx = await browser.newContext({ viewport: { width: 1024, height: 768 } });
  const page = await openPage(ctx, '1024');
  await page.screenshot({ path: path.join(OUT, 'd1024-arrival.png') });
  {
    const cta = await boxOf(page, '[data-testid=begin-descent]');
    const rail = await boxOf(page, '.depth-rail');
    const ov = await noOverflow(page);
    check('1024x768 arrival fits without overflow', inside(cta, 1024, 768) && inside(rail, 1024, 768) && ov.sw <= ov.iw + 1, `rail=${JSON.stringify(rail)}`);
  }
  await page.locator('[data-testid=begin-descent]').click({ force: true });
  await page.waitForFunction(() => window.__lumen.ui().mode === 'exploring', null, { timeout: 6000 });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: path.join(OUT, 'd1024-explore.png') });
  {
    const boxes = await Promise.all(['[data-testid=sound-toggle]', '[data-testid=sonar-button]', '[data-testid=photo-button]', '.whisper-anchor'].map((s) => boxOf(page, s)));
    check('1024x768 exploring controls fit the viewport', boxes.every((b) => inside(b, 1024, 768)), JSON.stringify(boxes.map((b) => b && [Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)])));
  }
  await ctx.close();
}

// ---------------------------------------------------------------------------
// C. Landscape phones
// ---------------------------------------------------------------------------
for (const phone of [{ w: 844, h: 390, name: 'land844' }, { w: 667, h: 375, name: 'land667' }]) {
  const ctx = await browser.newContext({ viewport: { width: phone.w, height: phone.h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await openPage(ctx, phone.name);
  const tapSel = async (sel) => {
    const b = await boxOf(page, sel);
    await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
  };
  await page.screenshot({ path: path.join(OUT, `${phone.name}-arrival.png`) });
  {
    const cta = await boxOf(page, '[data-testid=begin-descent]');
    const rail = await boxOf(page, '.depth-rail');
    const title = await boxOf(page, '.hero__title');
    const actions = await boxOf(page, '.topbar__actions');
    const ov = await noOverflow(page);
    check(
      `${phone.w}x${phone.h} landscape arrival fits`,
      inside(cta, phone.w, phone.h) && inside(rail, phone.w, phone.h) && inside(title, phone.w, phone.h) && inside(actions, phone.w, phone.h) && rail.width > phone.w * 0.7 && ov.sw <= ov.iw + 1,
      `cta=${JSON.stringify(cta)} rail=${JSON.stringify(rail)}`,
    );
  }
  await tapSel('[data-testid=begin-descent]');
  await page.waitForFunction(() => window.__lumen.ui().mode === 'exploring', null, { timeout: 6000 });
  await page.waitForTimeout(1350);
  await page.screenshot({ path: path.join(OUT, `${phone.name}-explore.png`) });
  {
    const boxes = await Promise.all(['[data-testid=sound-toggle]', '[data-testid=open-settings]', '[data-testid=sonar-button]', '[data-testid=photo-button]', '.depth-rail'].map((s) => boxOf(page, s)));
    check(`${phone.w}x${phone.h} landscape exploring chrome fits`, boxes.every((b) => inside(b, phone.w, phone.h)), JSON.stringify(boxes.map((b) => b && [Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)])));
  }
  await tapSel('[data-testid=open-guide]');
  await page.waitForTimeout(650);
  await settle(page, '[data-testid=guide-panel]');
  {
    const gb = await boxOf(page, '[data-testid=guide-panel]');
    await page.screenshot({ path: path.join(OUT, `${phone.name}-guide.png`) });
    check(`${phone.w}x${phone.h} landscape field guide fits`, gb && gb.y >= -1 && gb.y + gb.height <= phone.h + 1, JSON.stringify(gb));
  }
  await ctx.close();
}

// ---------------------------------------------------------------------------
// D. Small portrait 320x568
// ---------------------------------------------------------------------------
{
  const w = 320;
  const h = 568;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await openPage(ctx, 'narrow320');
  const tapSel = async (sel) => {
    const b = await boxOf(page, sel);
    await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
  };
  await page.screenshot({ path: path.join(OUT, 'p320-arrival.png') });
  {
    const cta = await boxOf(page, '[data-testid=begin-descent]');
    const rail = await boxOf(page, '.depth-rail');
    const title = await boxOf(page, '.hero__title');
    const ov = await noOverflow(page);
    check('320x568 arrival fits without overflow', inside(cta, w, h) && inside(rail, w, h) && inside(title, w, h) && ov.sw <= ov.iw + 1, `cta=${JSON.stringify(cta)} rail=${JSON.stringify(rail)} title=${JSON.stringify(title)}`);
  }
  await tapSel('[data-testid=begin-descent]');
  await page.waitForFunction(() => window.__lumen.ui().mode === 'exploring', null, { timeout: 6000 });
  await page.waitForTimeout(1300);
  await page.screenshot({ path: path.join(OUT, 'p320-explore.png') });
  {
    const boxes = await Promise.all(['[data-testid=sound-toggle]', '[data-testid=open-settings]', '[data-testid=sonar-button]', '[data-testid=photo-button]'].map((s) => boxOf(page, s)));
    const sum = boxes.every((b) => inside(b, w, h));
    const overlap = boxes.slice(0, 2).some((a) => boxes.slice(2).some((b) => a.x + a.width > b.x + 0.5));
    check('320px exploring controls fit and clusters do not collide', sum && !overlap, JSON.stringify(boxes.map((b) => b && [Math.round(b.x), Math.round(b.width)])));
  }
  await tapSel('[data-testid=open-guide]');
  await page.waitForTimeout(650);
  await settle(page, '[data-testid=guide-panel]');
  {
    const gb = await boxOf(page, '[data-testid=guide-panel]');
    await page.screenshot({ path: path.join(OUT, 'p320-guide.png') });
    check('320x568 field guide sheet fits', gb && gb.width >= 319 && gb.y >= -1 && gb.y + gb.height <= h + 1, JSON.stringify(gb));
  }
  await ctx.close();
}

// ---------------------------------------------------------------------------
// E. Reduced motion preference + calm toggle persistence
// ---------------------------------------------------------------------------
{
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' });
  const page = await openPage(ctx, 'calm');
  const initialCalm = await page.evaluate(() => document.querySelector('.app').classList.contains('is-calm'));
  check('system reduced-motion preference starts the piece in calm mode', initialCalm === true);
  await page.locator('[data-testid=open-settings]').click({ force: true });
  await page.waitForTimeout(520);
  await page.locator('[data-testid=motion-switch]').click({ force: true });
  await page.waitForTimeout(300);
  const stored = await page.evaluate(() => {
    try {
      return JSON.parse(localStorage.getItem('lumen.settings.v1') || '{}').reducedMotion;
    } catch {
      return 'err';
    }
  });
  const classAfter = await page.evaluate(() => document.querySelector('.app').classList.contains('is-calm'));
  check('calm mode can be switched off and persists', stored === false && classAfter === false, `stored=${stored} classCalm=${classAfter}`);
  await ctx.close();
}

// ---------------------------------------------------------------------------
check('no console or page errors across viewport runs', consoleErrors.length === 0, consoleErrors.slice(0, 4).join(' | '));

const passed = results.filter((r) => r.ok).length;
console.log(`\n${passed}/${results.length} viewport checks passed${failed ? ` — ${failed} FAILED` : ''}. Screenshots: ${OUT}`);
fs.writeFileSync(path.join(OUT, 'qa-views-report.json'), JSON.stringify({ url: URL, passed, total: results.length, failed, results, consoleErrors }, null, 2));
await browser.close();
process.exit(failed ? 1 : 0);
