// Browser dialogs, notifications and the main render boundary.
// Re-export shared markup for callers of the established UI module.
export * from './app-markup.js';
import { copy } from './content.js';
import { ui } from './app-state.js';
import { count } from './app-markup.js';
import { initialState } from './engine.js';
import { rememberCompletedRun, save } from './app-storage.js';
import { renderDraft } from './app-draft.js';
import { renderTournament } from './app-tournament.js';
export const $ = (s) => document.querySelector(s);
export function toast(message) {
  $('#toast').textContent = message;
  $('#toast').classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('#toast').classList.remove('visible'), 4000);
}
export function render() {
  rememberCompletedRun();
  const focus = document.activeElement;
  const focusData = {
      ...focus?.dataset,
    },
    focusAction = focusData.action;
  $('#main').innerHTML = ui.state.phase === 'draft' ? renderDraft() : renderTournament();
  const name = $('#scorebook-team-name');
  name.disabled = ui.state.phase !== 'draft';
  const named = count() || ui.state.teamName !== initialState().teamName;
  name.textContent = named ? ui.state.teamName : 'Name your team';
  name.setAttribute('aria-label', name.textContent + (name.disabled ? '' : copy.draft.rename));
  name.classList.toggle('empty-name', !named);
  save();
  if (focusAction) {
    const candidates = [
      ...document.querySelectorAll(
        `[data-action="${focusAction}"]`,
      ),
    ];
    candidates
      .find(
        (el) =>
          !el.disabled &&
          Object.entries(focusData).every(([key, value]) => el.dataset[key] === value),
      )
      ?.focus({
        preventScroll: true,
      });
  }
}
export function modal(html, wide = false) {
  if (!$('#dialog').open) ui.dialogTrigger = document.activeElement;
  $('#dialog').classList.toggle('history-dialog', wide === true);
  $('#dialog').classList.toggle('planning-dialog', wide === 'planning' || wide === 'compare');
  $('#dialog').classList.toggle('compare-dialog', wide === 'compare');
  $('#dialog-content').innerHTML =
    `<button class="dialog-close" data-action="close" aria-label="Close dialog">×</button>${
      html
    }`;
  if (!$('#dialog').open) $('#dialog').showModal();
  $('#dialog').scrollTop = 0;
  $('#dialog .dialog-close').focus({
    preventScroll: true,
  });
}
let toastTimer;
