// GitHub CI: desktop/mobile records, nested dialogs and the offline static subpath.
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
const pw = await import(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const chromium = pw.chromium || pw.default?.chromium;
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_PATH || ['/usr/bin/chromium', '/usr/bin/google-chrome', '/usr/bin/chromium-browser'].find(p => existsSync(p));
const browser = await chromium.launch({...(executablePath ? {executablePath} : {}), headless: true, args: ['--no-sandbox']});
try {
  const context = await browser.newContext({viewport: {width: 1440, height: 1000}}), page = await context.newPage();
  const errors = [], failures = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('response', r => {if (r.status() >= 400) failures.push(`${r.status()} ${r.url()}`);});
  await page.goto(process.env.QA_URL || 'http://localhost:4173/');
  await page.getByRole('button', {name: 'Complete my team'}).waitFor();
  await page.getByRole('button', {name: 'Complete my team'}).click();
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('11-0-0:save:v4') || '{}').squad?.filter(Boolean).length === 5);
  if (process.env.QA_RECORDS_OFFLINE === '1') {
    await page.getByRole('button', {name: 'Saves & offline'}).click();
    await page.getByRole('button', {name: 'Make available offline', exact: true}).click();
    await page.waitForFunction(() => document.querySelector('#offline-status')?.textContent.includes('available offline on this device'), {}, {timeout: 35000});
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
    await page.keyboard.press('Escape');
    await context.setOffline(true); await page.reload();
    await page.getByRole('button', {name: 'Enter the Olympiad'}).waitFor();
  }
  const saved = await page.evaluate(() => Object.fromEntries(Object.keys(localStorage).filter(k => /save:|best-runs:|career:/.test(k)).map(k => [k, localStorage.getItem(k)])));
  const openPerson = async query => {
    await page.locator('.game-toolbar [data-action="explorer"]').click();
    await page.locator('#player-search').fill(query);
    const opener = page.locator('#explorer-results [data-action="player-bio"]').first();
    await opener.click();
    await page.locator('#player-dialog').waitFor({state: 'visible'});
    return opener;
  };
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({width, height: 900});
    const opener = await openPerson('Carlsen');
    await page.waitForFunction(() => {const el = document.querySelector('#player-dialog img.bio-portrait'); return el?.complete && el.naturalWidth > 0;});
    assert.match(await page.locator('.bio-credit').textContent(), /Photo:.*CC|Photo:.*Public domain/);
    assert.equal(await page.locator('.bio-credit a').count(), 2);
    const ratings = page.locator('#bio-tab-ratings');
    await ratings.click();
    assert.equal(await page.locator('#bio-panel-ratings').isVisible(), true);
    assert.equal(await page.locator('.rating-history svg[role="img"]').isVisible(), true);
    assert.match(await page.locator('#bio-panel-ratings').textContent(), /fictional balance values/);
    assert.ok(await page.locator('#player-dialog').evaluate(el => el.scrollWidth <= el.clientWidth), `${width}px record fits`);
    const bounds = await page.locator('.rating-history svg').boundingBox();
    assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= width, `${width}px graph fits`);
    await page.locator('.rating-observations summary').click();
    assert.ok(await page.locator('.rating-observations tbody tr').count() >= 2);
    assert.ok(await page.locator('.rating-observations tbody a').count() >= 2);
    assert.match(await page.locator('.rating-observations tbody').textContent(), /2004-01-01.*2484/s);
    await ratings.focus();
    await page.keyboard.press(width > 760 ? 'ArrowDown' : 'ArrowRight');
    assert.equal(await page.locator('#bio-tab-games').getAttribute('aria-selected'), 'true');
    assert.equal(await page.locator('#bio-tab-games').evaluate(el => el === document.activeElement), true);
    assert.match(await page.locator('#bio-panel-games').textContent(), /Dubai.*2021.*Game 6/s);
    assert.match(await page.locator('#bio-panel-games').textContent(), /Ian Nepomniachtchi/);
    assert.ok(await page.locator('#bio-panel-games a[href^="https://www.fide.com/"]').count() > 0);
    await page.locator('#bio-tab-style').click();
    assert.match(await page.locator('#bio-panel-style').textContent(), /Style in practice/);
    await page.keyboard.press('Escape');
    assert.equal(await opener.evaluate(el => el === document.activeElement), true);
    assert.equal(await page.locator('#dialog').isVisible(), true);
    await page.keyboard.press('Escape');
  }
  // A licensed-photo exclusion keeps its initials; selected-source history remains available.
  await openPerson('Capablanca');
  assert.equal(await page.locator('#player-dialog .player-initials').count(), 1);
  assert.equal(await page.locator('#player-dialog img').count(), 0);
  await page.locator('#bio-tab-games').click();
  assert.match(await page.locator('#bio-panel-games').textContent(), /Buenos Aires.*1927/s);
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
  assert.deepEqual(await page.evaluate(() => Object.fromEntries(Object.keys(localStorage).filter(k => /save:|best-runs:|career:/.test(k)).map(k => [k, localStorage.getItem(k)]))), saved);
  assert.deepEqual(errors, []); assert.deepEqual(failures, []);
  await context.close();
  console.log('Player record browser QA passed.');
} finally { await browser.close(); }
