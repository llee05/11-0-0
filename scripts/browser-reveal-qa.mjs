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
  if (process.env.QA_REVEAL_OFFLINE === '1') {
    await page.getByRole('button', {name: 'Saves & offline'}).click();
    await page.getByRole('button', {name: 'Make available offline'}).click();
    await page.waitForFunction(() => document.querySelector('#offline-status')?.textContent.includes('available offline on this device'), {}, {timeout: 35000});
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
    await page.keyboard.press('Escape');
    await context.setOffline(true);
    await page.reload();
  }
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
  const report = expected.rounds[0].find(m => m.a === 'YOU' || m.b === 'YOU'), us = report.a === 'YOU';
  const scores = report.boards.map(board => us ? board.score : 1 - board.score);
  const label = n => String(n).replace('0.5', '½').replace('.5', '½');
  // The completed report supplies board outcomes; only the revealed prefix may
  // contribute to the visible score. Pending rows must disclose no outcome.
  async function assertVisibleBoards(count) {
    let points = 0;
    for (let i = 0; i < 4; i++) {
      const row = page.locator('.reveal-boards li').nth(i);
      assert.equal(await row.locator('.reveal-board-number').textContent(), `Board ${i + 1}`);
      assert.equal(await row.locator('.board-score').textContent(), i < count
        ? `${label(scores[i])} – ${label(1 - scores[i])}` : 'Pending');
      if (i >= count) assert.deepEqual(await row.locator('[data-own-note],[data-other-note]').allTextContents(), ['', '']);
      if (i < count) points += scores[i];
    }
    assert.equal(await page.locator('#reveal-score').textContent(), `${label(points)} – ${label(count - points)}`);
    assert.equal(await page.locator('#reveal-progress').textContent(), `${count} of 4 boards revealed`);
    const commentary = await page.locator('#reveal-commentary').textContent();
    const standing = page.locator('#reveal-commentary .reveal-standing');
    assert.equal(await standing.isVisible(), count === 4);
    if (count === 4) {
      assert.match(await standing.textContent(), /#\d+ in the standings/);
      assert.equal(commentary.match(/in the standings/g).length, 1);
    }
    assert.ok(commentary.endsWith(`Match score: ${label(points)} to ${label(count - points)}.`));
    if (count) assert.match(commentary, new RegExp(`Board ${count}[: ]`));
    if (count > 0 && count < 3) {
      assert.ok(commentary.includes(points === count / 2 ? 'The match is level.'
        : points > count / 2 ? 'Your team leads.' : 'Your team trails.'));
    }
    if (count < 4) {
      assert.doesNotMatch(commentary, /#\d+|champions/);
      assert.equal(await page.locator('.tournament-story,.tournament-stats,.round-tabs,.mini-leaderboard,.board-result').count(), 0);
      assert.equal(await page.getByRole('button', {name: 'View match report'}).isDisabled(), true);
      assert.doesNotMatch(commentary, /Two match points for your team|One match point each|No match points this round|Tiebreaks separate/);
    } else {
      const early = scores[0] + scores[1] + scores[2];
      const deciding = early > 2 || early < 1 ? 3 : 4;
      assert.match(await page.locator(`[data-reveal-board="${deciding}"]`).textContent(), /match win|match draw|for the opposition/);
      assert.match(commentary, /#\d+ in the standings/);
    }
  }
  await assertVisibleBoards(0);
  assert.equal(await page.locator('.tournament-stats,.round-tabs,.mini-leaderboard').count(), 0);
  assert.equal(await page.locator('.reveal-boards .revealed').count(), 0);
  await page.waitForTimeout(2200);
  assert.equal(await page.locator('.reveal-boards .revealed').count(), 0, 'Reduced motion waits for input');
  for (const width of [320, 390, 820, 1440]) {
    await page.setViewportSize({width, height: 1000});
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `Reveal fits ${width}px`);
    for (const row of await page.locator('.reveal-boards li').all()) {
      const [player, score, opponent] = await row.locator(':scope > div, .board-score').evaluateAll(nodes =>
        nodes.map(node => node.getBoundingClientRect().toJSON()));
      assert.ok(player.right <= score.left && score.right <= opponent.left, `Opposing players flank score at ${width}px`);
      assert.ok(Math.max(player.top, opponent.top) < Math.min(player.bottom, opponent.bottom));
    }
  }
  const next = page.getByRole('button', {name: 'Next board', exact: true});
  const live = await page.locator('#reveal-commentary').elementHandle();
  assert.ok(live);
  await next.focus(); await page.keyboard.press('Enter');
  assert.equal(await page.locator('.reveal-boards .revealed').count(), 1);
  await assertVisibleBoards(1);
  assert.equal(await live.evaluate(node => node.isConnected && node === document.querySelector('#reveal-commentary')), true);
  assert.equal(await next.evaluate(node => node === document.activeElement), true);
  await next.tap();
  assert.equal(await page.locator('.reveal-boards .revealed').count(), 2);
  await assertVisibleBoards(2);
  assert.equal(await live.evaluate(node => node.isConnected && node === document.querySelector('#reveal-commentary')), true);
  await next.tap();
  await assertVisibleBoards(3);
  await page.getByRole('button', {name: 'Skip to end'}).tap();
  assert.equal(await page.locator('.reveal-boards .revealed').count(), 4);
  await assertVisibleBoards(4);
  assert.equal(await live.evaluate(node => node.isConnected && node === document.querySelector('#reveal-commentary')), true);
  await live.dispose();
  assert.equal(await page.getByRole('button', {name: 'View match report'}).evaluate(node => node === document.activeElement), true);
  await page.getByRole('button', {name: 'View match report'}).click();
  assert.equal(await page.locator('.board-result').count(), 4);
  assert.equal(await page.evaluate(() => localStorage.getItem('11-0-0:save:v4')), saved);
  for (const width of [320, 390]) {
    await page.setViewportSize({width, height: 844});
    const board = page.locator('.board-result').first();
    const [own, other] = await board.locator(':scope > div').evaluateAll(sides =>
      sides.map(side => side.getBoundingClientRect().toJSON()));
    assert.equal(own.top, other.top);
    assert.ok(own.right <= other.left);
    assert.deepEqual(await board.locator('.board-side:visible').allTextContents(), ['YOUR PLAYER', 'Opposition']);
  }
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
  await page.getByRole('button', {name: 'Start automatic reveal'}).click();
  await page.waitForFunction(previous => document.querySelectorAll('.reveal-boards .revealed').length > previous, count);
  assert.equal(await page.locator('.reveal-boards .revealed').count(), count + 1, 'Resuming advances the next board automatically');
  await page.getByRole('button', {name: 'Pause automatic reveal'}).click();
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.reveal-boards .revealed').count(), 4);
  const secondSaved = await page.evaluate(() => localStorage.getItem('11-0-0:save:v4'));
  await page.reload();
  await page.getByRole('button', {name: 'Play round 3'}).waitFor();
  assert.equal(await page.locator('.match-reveal').count(), 0);
  assert.equal(await page.locator('.board-result').count(), 4);
  assert.equal(await page.evaluate(() => localStorage.getItem('11-0-0:save:v4')), secondSaved);
  // Match preparation offers the same choice. Reloading mid-reveal opens its report.
  await page.getByRole('button', {name: 'Match sheet'}).click();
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
  const stakes = await page.locator('.next-round .planning-note').innerText();
  assert.ok(await page.locator('.next-round .round-stakes').isVisible());
  await page.getByRole('button', {name: 'Match sheet'}).click();
  assert.ok((await page.locator('#dialog').textContent()).includes(stakes));
  assert.match(await page.locator('.lineup-advice').textContent(), /no weight to recovery/);
  assert.equal(await page.locator('.reserve-options .next-cost').count(), 0);
  await page.keyboard.press('Escape');
  await page.getByRole('button', {name: 'Reveal boards', exact: true}).click();
  await page.locator('.match-reveal').waitFor();
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('11-0-0:save:v4')).phase === 'results'
    && JSON.parse(localStorage.getItem('11-0-0:best-runs:v2'))?.runs.length === 1);
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('11-0-0:save:v4')).tournament), finalExpected);
  assert.equal(await page.locator('.tournament-story,.tournament-stats').count(), 0);
  assert.ok((await page.locator('#reveal-commentary').textContent()).includes(stakes));
  await page.getByRole('button', {name: 'Skip to end'}).click();
  const rank = await page.evaluate(() => JSON.parse(localStorage.getItem('11-0-0:best-runs:v2')).runs[0].rank);
  assert.ok((await page.locator('#reveal-commentary').textContent()).includes(`#${rank} `));
  await page.getByRole('button', {name: 'View match report'}).click();
  await page.getByRole('button', {name: 'Copy result'}).waitFor();
  await page.reload();
  await page.getByRole('button', {name: 'Copy result'}).waitFor();
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('11-0-0:best-runs:v2')).runs.length), 1);
  assert.deepEqual(errors, []);
  console.log(`Reveal QA passed (${process.env.QA_REVEAL_OFFLINE === '1' ? 'offline release' : 'online'}): instant parity, ordered scores/commentary, hidden outcomes, manual/reduced-motion, timed/pause/resume, keyboard/touch/skip, mobile layout, saved reports and reloads.`);
} finally {await browser.close();}
