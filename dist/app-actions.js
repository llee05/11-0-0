import {rankedAction,completeRankedDraft,finishRankedRun} from './ranked-run.js';
// Draft and tournament actions, reset confirmation and clipboard sharing.
import { copy } from './content.js';
import { ui } from './app-state.js';
import {
  initialState,
  drawOffer,
  completeDraft,
  quickSim,
  ROUND_COUNT,
  applyRecommendedLineup,
  simulateRound,
  standings,
  playerById,
} from './engine.js';
import { $, render, toast, modal } from './app-ui.js';
import { count, esc } from './app-markup.js';
import { canMutate } from './app-storage.js';
import { ordinal } from './app-reports.js';
import { beginMatchReveal, endMatchReveal } from './app-reveal.js';
export function newDraft() {
  endMatchReveal();
  ui.state = initialState();
  ui.selectedSlot = 0;
  ui.swapSlot = null;
  ui.selectedRound = null;
  ui.view = 'matches';
  ui.busy = false;
  $('#dialog').close();
  render();
  // Reduced motion also applies to scripted scrolling.
  window.scrollTo({
    top: 0,
    behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
  });
  toast(copy.actions.newDraft);
}
export function reset() {
  if (!count() && !ui.state.offer) {
    newDraft();
    return;
  }
  modal(
    `<h2 id="dialog-title">${copy.actions.reset}</h2>` +
      `<p class="dialog-lead">${copy.actions.resetHelp}</p>` +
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
  if(ui.state.ranked)ui.state=rankedAction(ui.state,{type:reroll?'reroll':'draw'});
  else {ui.state = drawOffer(ui.state);if (reroll) ui.state.rerolls--;}
  ui.busy = false;
  render();
  // The old draw button is gone. Announce the offer before its controls.
  $('.hero h1')?.focus();
}
export function quick() {
  if (count())
    modal(
    `<h2 id="dialog-title">${copy.actions.finishDraft}</h2>` +
        `<p class="dialog-lead">${copy.actions.quickHelp}</p>` +
        `<button class="primary-button" data-action="confirm-quick">Complete my team <span>→</span></button>` +
        `<button class="secondary-button" data-action="close">Back to the draft</button>`,
    );
  else quickDraft();
}
export function quickDraft() {
  ui.state = ui.state.ranked ? completeRankedDraft(ui.state) : completeDraft(ui.state);
  $('#dialog').close();
  render();
  $('[data-action="start"]')?.focus();
  toast(copy.actions.squadReady);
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
    ui.state = ui.state.ranked ? finishRankedRun(ui.state) : quickSim(ui.state);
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
export async function advance(all = false, reveal = false) {
  if (ui.busy || ui.reveal || ui.state.phase !== 'tournament') return;
  ui.busy = true;
  render();
  await new Promise((r) => setTimeout(r, all ? 650 : 400));
  try {
    if (!canMutate()) return;
    const before = reveal && !all ? standings(ui.state.tournament) : null;
    do {
      if (all) ui.state.tournament = applyRecommendedLineup(ui.state.tournament);
      if(ui.state.ranked)ui.state=rankedAction(ui.state,{type:'play',lineup:ui.state.tournament.squad});
      else ui.state.tournament = simulateRound(ui.state.tournament);
    } while (all && ui.state.tournament.round < 11);
    ui.selectedRound = ui.state.tournament.round;
    ui.view = 'matches';
    if (ui.state.tournament.round === 11) ui.state.phase = 'results';
    if (reveal && !all) {
      const t = ui.state.tournament, rows = standings(t), own = rows.find(team => team.id === 'YOU');
      const match = t.rounds.at(-1).find(match => match.a === 'YOU' || match.b === 'YOU');
      ui.revealOpponent = t.teams.find(team => team.id === (match.a === 'YOU' ? match.b : match.a)).name;
      beginMatchReveal(match, {
        round: t.round, before, after: rows,
        tiedOnMatchPoints: rows.some(team => team.id !== 'YOU' && team.mp === own.mp),
      });
    }
  } catch {
    toast('The round could not be completed. Your progress is saved.');
  } finally {
    ui.busy = false;
    render();
    if (ui.reveal) {
      $('#reveal-title')?.focus({preventScroll: true});
      window.scrollTo({top: 0, behavior: 'auto'});
    } else if (ui.state.phase === 'results') {
      $('.tournament-hero h1')?.focus({preventScroll: true});
      window.scrollTo({top: 0, behavior: 'auto'});
    } else {
      $('.round-actions [data-action="next"]')?.focus();
    }
  }
}
export async function share() {
  const t = ui.state.tournament,
    me = t.teams.find((x) => x.id === 'YOU'),
    rank = standings(t).findIndex((x) => x.id === 'YOU') + 1;
  const link = `${copy.actions.shareLink} ${location.origin}${location.pathname}`;
  const result =
    `11–0–0 · Fantasy Chess Olympiad\n${ui.state.teamName}: ${me.w}–${me.d}–${me.l} | ${
      ordinal(rank)
    } · ${copy.difficulty.names[t.difficulty]} / ${t.teams.length} | ${me.mp} match points\n${
      t.squad
        .slice(0, 4)
        .map((id) => playerById(id).name)
        .join(' · ')
    }\n${link}`;
  await copyShare(result,copy.actions.share,copy.actions.resultToCopy,copy.actions.copied);
}
async function copyShare(text,title,label,copied) {
  try {
    await navigator.clipboard.writeText(text);
    toast(copied);
  } catch {
    modal(
    `<h2 id="dialog-title">${title}</h2>` +
        `<textarea class="share-text" readonly aria-label="${label}">${
          esc(text)
        }</textarea><button class="primary-button" data-action="close">${copy.actions.done} <span>✓</span></button>`,
    );
    $('.share-text').select();
  }
}
