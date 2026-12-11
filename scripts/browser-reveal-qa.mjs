// CI browser coverage for presentation, keyboard/touch controls and saved results.
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
const pw = await import(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const chromium = pw.chromium || pw.default?.chromium;
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_PATH || ['/usr/bin/chromium', '/usr/bin/google-chrome', '/usr/bin/chromium-browser'].find(p => existsSync(p));
const browser = await chromium.launch({...(executablePath ? {executablePath} : {}), headless: true, args: ['--no-sandbox']});
try {
  const context = await browser.newContext({viewport: {width: 1440, height: 1000}, reducedMotion: 'reduce', hasTouch: true});
  const page = await context.newPage(), errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(process.env.QA_URL || 'http://localhost:4173/');
  await page.getByRole('button', {name: 'Complete my team'}).click();
  await page.getByRole('button', {name: 'Enter the Olympiad'}).click();
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('11-0-0:save:v4'))?.phase === 'tournament');
  const before = await page.evaluate(() => localStorage.getItem('11-0-0:save:v4'));
  const expected = await page.evaluate(async raw => {
    const {simulateRound} = await import(new URL('engine.js', location.href));
    return simulateRound(JSON.parse(raw).tournament);
  }, before);
  await page.getByRole('button', {name: 'Reveal boards', exact: true}).click();
  await page.locator('.match-reveal').waitFor();
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('11-0-0:save:v4')).tournament.round === 1);
  const saved = await page.evaluate(() => localStorage.getItem('11-0-0:save:v4'));
  assert.deepEqual(JSON.parse(saved).tournament, expected);
  assert.equal(await page.locator('.tournament-stats,.round-tabs,.mini-leaderboard').count(), 0);
  assert.equal(await page.locator('.reveal-boards .revealed').count(), 0);
  await page.waitForTimeout(2200);
  assert.equal(await page.locator('.reveal-boards .revealed').count(), 0, 'Reduced motion waits for input');
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({width, height: 1000});
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `Reveal fits ${width}px`);
  }
  const next = page.getByRole('button', {name: 'Next board', exact: true});
  const live = await page.locator('#reveal-commentary').elementHandle();
  assert.ok(live);
  await next.focus(); await page.keyboard.press('Enter');
  assert.equal(await page.locator('.reveal-boards .revealed').count(), 1);
  assert.equal(await live.evaluate(node => node.isConnected && node === document.querySelector('#reveal-commentary')), true);
  assert.equal(await next.evaluate(node => node === document.activeElement), true);
  await next.tap();
  assert.equal(await page.locator('.reveal-boards .revealed').count(), 2);
  assert.equal(await live.evaluate(node => node.isConnected && node === document.querySelector('#reveal-commentary')), true);
  const report = expected.rounds[0].find(m => m.a === 'YOU' || m.b === 'YOU'), us = report.a === 'YOU';
  for (let i = 0; i < 2; i++) {
    const score = us ? report.boards[i].score : 1 - report.boards[i].score;
    const label = n => String(n).replace('0.5', '½');
    assert.equal(await page.locator('.reveal-boards .board-score').nth(i).textContent(), `${label(score)} – ${label(1 - score)}`);
  }
  await page.getByRole('button', {name: 'Skip to end'}).tap();
  assert.equal(await page.locator('.reveal-boards .revealed').count(), 4);
  assert.equal(await live.evaluate(node => node.isConnected && node === document.querySelector('#reveal-commentary')), true);
  await live.dispose();
  assert.equal(await page.getByRole('button', {name: 'View match report'}).evaluate(node => node === document.activeElement), true);
  await page.getByRole('button', {name: 'View match report'}).click();
  assert.equal(await page.locator('.board-result').count(), 4);
  assert.equal(await page.evaluate(() => localStorage.getItem('11-0-0:save:v4')), saved);
  // Replay exactly the same pre-round save through the existing instant action.
  await page.evaluate(raw => localStorage.setItem('11-0-0:save:v4', raw), before);
  await page.reload();
  await page.getByRole('button', {name: 'Play round 1'}).click();
  await page.getByRole('button', {name: 'Play round 2'}).waitFor();
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('11-0-0:save:v4')).tournament.round === 1);
  assert.equal(await page.evaluate(() => localStorage.getItem('11-0-0:save:v4')), saved);
  // Automatic mode, pause, Escape and reload preserve that round's result.
  await page.emulateMedia({reducedMotion: 'no-preference'});
  await page.getByRole('button', {name: 'Reveal boards', exact: true}).click();
  await page.locator('.reveal-boards .revealed').first().waitFor();
  await page.getByRole('button', {name: 'Pause automatic reveal'}).click();
  const count = await page.locator('.reveal-boards .revealed').count();
  await page.waitForTimeout(2200);
  assert.equal(await page.locator('.reveal-boards .revealed').count(), count);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.reveal-boards .revealed').count(), 4);
  await page.reload();
  await page.getByRole('button', {name: 'Play round 3'}).waitFor();
  assert.equal(await page.locator('.match-reveal').count(), 0);
  assert.equal(await page.locator('.board-result').count(), 4);
  // Match preparation offers the same choice. Reloading mid-reveal opens its report.
  await page.getByRole('button', {name: 'Match sheet', exact: true}).click();
  await page.locator('[data-action="plan-reveal"]').click();
  await page.locator('.match-reveal').waitFor();
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('11-0-0:save:v4')).tournament.round === 3);
  await page.reload();
  await page.getByRole('button', {name: 'Play round 4'}).waitFor();
  assert.equal(await page.locator('.board-result').count(), 4);
  // The final round also saves and captures one Best run before presentation ends.
  const finalExpected = await page.evaluate(async () => {
    const {simulateRound} = await import(new URL('engine.js', location.href));
    const state = JSON.parse(localStorage.getItem('11-0-0:save:v4'));
    while (state.tournament.round < 10) state.tournament = simulateRound(state.tournament);
    localStorage.setItem('11-0-0:save:v4', JSON.stringify(state));
    return simulateRound(state.tournament);
  });
  await page.emulateMedia({reducedMotion: 'reduce'});
  await page.reload();
  await page.getByRole('button', {name: 'Reveal boards', exact: true}).click();
  await page.locator('.match-reveal').waitFor();
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('11-0-0:save:v4')).phase === 'results'
    && JSON.parse(localStorage.getItem('11-0-0:best-runs:v1'))?.runs.length === 1);
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('11-0-0:save:v4')).tournament), finalExpected);
  assert.equal(await page.locator('.tournament-story,.tournament-stats').count(), 0);
  await page.getByRole('button', {name: 'Skip to end'}).click();
  await page.getByRole('button', {name: 'View match report'}).click();
  await page.getByRole('button', {name: 'Copy result'}).waitFor();
  await page.reload();
  await page.getByRole('button', {name: 'Copy result'}).waitFor();
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('11-0-0:best-runs:v1')).runs.length), 1);
  assert.deepEqual(errors, []);
  console.log('Reveal QA passed: instant parity, hidden outcomes, manual/reduced-motion, timed/pause, keyboard/touch/skip, mobile layout, saved reports and reloads.');
} finally {await browser.close();}
