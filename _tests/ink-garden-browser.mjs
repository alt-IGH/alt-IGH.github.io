// Launch the local Jekyll preview first, then run with Playwright and EDGE_PATH.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const origin = 'http://127.0.0.1:18772/';
const browser = await chromium.launch({ headless: true, executablePath: process.env.EDGE_PATH });
const errors = [];
const key = 'journal-ink-garden-v1';

async function open(options) {
  const page = await browser.newPage(options);
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', route => route.request().url().startsWith(origin) ? route.continue() : route.abort());
  await page.goto(origin);
  return page;
}

try {
  const page = await open({ viewport: { width: 1440, height: 900 } });
  const garden = page.locator('.garden-toggle');
  const fibers = page.locator('.fiber-toggle');
  const field = page.locator('.garden-field');
  const particles = page.locator('.fiber-field');
  const read = () => page.evaluate(k => JSON.parse(localStorage.getItem(k) || '[]'), key);
  const ink = () => field.evaluate(el => {
    const pixels = el.getContext('2d').getImageData(0, 0, 255, 580).data;
    let sum = 0;
    for (let i = 3; i < pixels.length; i += 4) sum += pixels[i];
    return sum;
  });

  await particles.waitFor();
  await garden.click();
  await field.waitFor();
  assert.equal(await particles.count(), 0);
  await page.mouse.click(126, 503);
  assert.equal((await read()).length, 1);
  await page.waitForTimeout(210);
  const young = await ink();
  await page.waitForTimeout(2450);
  assert.ok(young > 0 && await ink() > young, 'ink grows from the root');
  const still = await field.evaluate(el => el.toDataURL());
  await page.mouse.move(75, 485);
  await page.mouse.move(160, 485, { steps: 9 });
  await page.waitForTimeout(65);
  assert.ok(await field.evaluate(el => el.toDataURL()) !== still, 'mouse bends the plant');

  await page.mouse.move(1300, 510);
  await page.mouse.down();
  await page.waitForTimeout(1300);
  await page.mouse.up();
  const group = await read();
  assert.ok(group.length >= 3 && group.some(d => d.offshoot));
  await page.waitForTimeout(780);
  assert.deepEqual(await read(), group);
  await page.mouse.dblclick(126, 503);
  const remaining = group.slice(1);
  assert.deepEqual(await read(), remaining, 'double-click clears only nearby plants');
  await page.locator('[data-post-search]').click();
  assert.deepEqual(await read(), remaining);
  await garden.click();
  await particles.waitFor();
  assert.equal(await field.count(), 0);
  await fibers.click();
  await garden.click();
  await field.waitFor();
  await page.reload();
  await field.waitFor();
  assert.equal(await particles.count(), 0);
  assert.deepEqual(await read(), remaining);
  await garden.click();
  assert.equal(await particles.count() + await field.count(), 0, 'previously disabled particles stay off');
  await garden.click();
  await field.waitFor();
  await page.locator('.post-title').first().click();
  await field.waitFor();
  await page.locator('.reading-header h1').click();
  assert.deepEqual(await read(), remaining, 'article clicks do not plant');
  await page.setViewportSize({ width: 650, height: 760 });
  await garden.waitFor({ state: 'detached' });
  assert.equal(await field.count(), 0);
  await page.setViewportSize({ width: 1440, height: 900 });
  await field.waitFor();
  // Keep far-away roots intact even though a double-click sends two pointerdowns.
  const full = Array.from({ length: 64 }, (_, i) => ({ ...remaining[0], seed: i, kind: 3, u: i ? .91 : .08, v: .5 }));
  await page.evaluate(([k, data]) => localStorage.setItem(k, JSON.stringify(data)), [key, full]);
  await page.reload();
  await field.waitFor();
  await page.mouse.click(112, 450);
  await page.locator('.garden-full').waitFor();
  assert.deepEqual(await read(), full);
  await page.mouse.dblclick(112, 450);
  assert.deepEqual(await read(), full.slice(1));
  await fibers.click();
  await particles.waitFor();
  assert.equal(await field.count(), 0);
  console.log('PASS growth, hover, hold, clearing, reading, persistence and exclusive background modes');

  for (const width of [390, 1366]) {
    const touch = await open({ viewport: { width, height: 844 }, isMobile: width === 390, hasTouch: true });
    await touch.evaluate(() => localStorage.setItem('journal-fibers', 'garden'));
    await touch.reload();
    assert.equal(await touch.locator('.paper-effects, .garden-field, .fiber-field').count(), 0);
    await touch.close();
  }
  assert.deepEqual(errors, []);
  console.log('PASS touch layouts and no page errors');
} finally {
  await browser.close();
}
