// Draft and tournament actions, reset confirmation and clipboard sharing.
import { ui } from './app-state.js';
import {
  initialState,
  createOffer,
  completeDraft,
  quickSim,
  ROUND_COUNT,
  applyRecommendedLineup,
  simulateRound,
  standings,
  playerById,
} from './engine.js';
import { $, render, toast, count, modal, esc } from './app-ui.js';
import { canMutate } from './app-storage.js';
import { ordinal } from './app-tournament.js';
export function newDraft() {
  ui.state = initialState();
  ui.selectedSlot = 0;
  ui.swapSlot = null;
  ui.selectedRound = null;
  ui.view = 'matches';
  ui.busy = false;
  $('#dialog').close();
  render();
  window.scrollTo({
    top: 0,
    behavior: 'smooth',
  });
  toast('A fresh board. A new possibility.');
}
export function reset() {
  if (!count() && !ui.state.offer) {
    newDraft();
    return;
  }
  modal(
    `<span class="section-number">A CLEAN SLATE</span><h2 id="dialog-title">One more run?</h2>` +
      `<p class="dialog-lead">This replaces your current team and tournament with a fresh draft. Your three ` +
      `best completed runs stay in Best runs.</p>` +
      `<button class="primary-button" data-action="confirm-reset">Start a new draft <span>→</span></button>` +
      `<button class="secondary-button" data-action="close">Keep my team</button>`,
  );
}
export async function spin(reroll = false) {
  if (
    ui.busy ||
    count() >= 5 ||
    (!reroll && ui.state.offer) ||
    (reroll && (!ui.state.offer || !ui.state.rerolls))
  )
    return;
  ui.busy = true;
  render();
  await new Promise((r) => setTimeout(r, 550));
  if (!canMutate()) {
    ui.busy = false;
    render();
    return;
  }
  ui.state.offer = createOffer(ui.state.squad);
  if (reroll) ui.state.rerolls--;
  ui.busy = false;
  render();
  document.querySelector('.candidate')?.focus({
    preventScroll: true,
  });
}
export function quick() {
  if (count())
    modal(
      `<span class="section-number">BUILD A COMPETITIVE FIVE</span>` +
        `<h2 id="dialog-title">Finish the draft?</h2>` +
        `<p class="dialog-lead">Keep your existing picks. The assistant weighs ratings, traits, playing ` +
        `styles and stamina for the remaining boards.</p>` +
        `<button class="primary-button" data-action="confirm-quick">Complete my team <span>→</span></button>` +
        `<button class="secondary-button" data-action="close">Back to the draft</button>`,
    );
  else quickDraft();
}
export function quickDraft() {
  ui.state = completeDraft(ui.state);
  $('#dialog').close();
  render();
  toast('Your five are ready. Review your lineup and enter the Olympiad.');
}
export async function runQuickSim() {
  if (ui.busy || ui.state.phase !== 'draft') return;
  ui.busy = true;
  ui.quickSimRunning = true;
  render();
  try {
    // Let the browser show the busy state before the synchronous simulation.
    await new Promise((resolve) => setTimeout(resolve, 30));
    if (!canMutate()) return;
    ui.state = quickSim(ui.state);
    ui.selectedRound = ROUND_COUNT;
    ui.view = 'matches';
    ui.swapSlot = null;
    $('#dialog').close();
  } catch {
    toast('Quick sim could not finish. Your draft is saved.');
  } finally {
    ui.busy = false;
    ui.quickSimRunning = false;
    render();
  }
  if (ui.state.phase === 'results') {
    window.scrollTo({
      top: 0,
      behavior: 'auto',
    });
    const heading = $('h1');
    heading?.setAttribute('tabindex', '-1');
    heading?.focus({
      preventScroll: true,
    });
  }
}
export async function advance(all = false) {
  if (ui.busy || ui.state.phase !== 'tournament') return;
  ui.busy = true;
  render();
  await new Promise((r) => setTimeout(r, all ? 650 : 400));
  try {
    if (!canMutate()) return;
    do {
      if (all) ui.state.tournament = applyRecommendedLineup(ui.state.tournament);
      ui.state.tournament = simulateRound(ui.state.tournament);
    } while (all && ui.state.tournament.round < 11);
    ui.selectedRound = ui.state.tournament.round;
    ui.view = 'matches';
    if (ui.state.tournament.round === 11) ui.state.phase = 'results';
  } catch {
    toast('The round could not be completed. Your progress is saved.');
  } finally {
    ui.busy = false;
    render();
  }
}
export async function share() {
  const t = ui.state.tournament,
    me = t.teams.find((x) => x.id === 'YOU'),
    rank = standings(t).findIndex((x) => x.id === 'YOU') + 1;
  const result =
    `11–0–0 · Fantasy Chess Olympiad\n${ui.state.teamName}: ${me.w}–${me.d}–${me.l} | ${
      ordinal(rank)
    } / ${t.teams.length} | ${me.mp} match points\n${
      t.squad
        .slice(0, 4)
        .map((id) => playerById(id).name)
        .join(' · ')
    }\nBuild your dream team: ${location.origin}${location.pathname}`;
  try {
    await navigator.clipboard.writeText(result);
    toast('Result copied. Your dream team deserves an audience.');
  } catch {
    modal(
      `<span class="section-number">YOUR OLYMPIAD RESULT</span>` +
        `<h2 id="dialog-title">A run worth sharing.</h2><p class="dialog-lead">Copy your result below.</p>` +
        `<textarea class="share-text" readonly aria-label="Result to copy">${
          esc(result)
        }</textarea><button class="primary-button" data-action="close">Done <span>✓</span></button>`,
    );
    $('.share-text').select();
  }
}
