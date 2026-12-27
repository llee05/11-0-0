// Opt-in offline preparation and service-worker updates.
import { copy } from './content.js';
import { $, toast } from './app-ui.js';
import { esc } from './app-markup.js';
import { ui } from './app-state.js';
import { canLeaveSavedGame } from './app-storage.js';
const c = copy.offline;
let offlineRegistration = null,
  offlineMessage = c.help,
  offlineBusy = false;
export function offlineControls() {
  return (
    `<section class="offline-controls"><h3>${c.title}</h3>` +
    `<p id="offline-status" role="status">${
      esc(offlineMessage)
    }</p><div class="data-actions"><button class="secondary-button" data-action="enable-offline" ${
      offlineBusy || !('serviceWorker' in navigator) ? 'disabled' : ''
    }>${
      offlineBusy ? c.preparing : offlineRegistration?.active ? c.checkUpdates : c.prepare
    }</button>${
      offlineRegistration?.waiting
        ? `<button class="primary-button" data-action="offline-update">${c.reload}</button>`
        : ''
    }</div><p class="planning-note">${c.note}</p></section>`
  );
}
function refreshOfflineControls() {
  const box = $('#offline-controls');
  if (box) box.innerHTML = offlineControls();
}
function watchOfflineRegistration(registration) {
  offlineRegistration = registration;
  const refresh = () => {
    offlineMessage = registration.waiting ? c.updateWaiting : registration.active ? c.ready : c.preparing;
    refreshOfflineControls();
  };
  // A failed install clears registration.installing before its worker turns
  // redundant, so keep the worker itself to notice the failure.
  const watch = () => {
    const worker = registration.installing;
    worker?.addEventListener('statechange', () => {
      refresh();
      if (worker.state === 'redundant') {
        offlineMessage = c.unfinished;
        refreshOfflineControls();
      }
    });
  };
  registration.addEventListener('updatefound', watch);
  watch();
  refresh();
}
export async function enableOffline() {
  if (offlineBusy || !('serviceWorker' in navigator)) return;
  offlineBusy = true;
  offlineMessage = c.preparingRelease;
  refreshOfflineControls();
  try {
    const registration = await navigator.serviceWorker.register('./sw.js', {
      scope: './',
      updateViaCache: 'none',
    });
    watchOfflineRegistration(registration);
    await registration.update();
    const worker = registration.installing;
    if (worker)
      await new Promise((resolve, reject) => {
        const timer = setTimeout(
          () => reject(new Error(c.slow)),
          30000,
        );
        const finish = () => {
          if (['installed', 'activated'].includes(worker.state)) {
            clearTimeout(timer);
            resolve();
          } else if (worker.state === 'redundant') {
            clearTimeout(timer);
            reject(new Error(c.changed));
          }
        };
        worker.addEventListener('statechange', finish);
        finish();
      });
    offlineMessage = registration.waiting ? c.updateReady : registration.active ? c.ready : c.finishing;
  } catch (error) {
    offlineMessage = error.message || c.failed;
  } finally {
    offlineBusy = false;
    refreshOfflineControls();
  }
}
export async function useOfflineUpdate() {
  const worker = offlineRegistration?.waiting;
  if (!worker) return;
  await ui.saveStore?.flush();
  if (worker !== offlineRegistration.waiting) return;
  if (!canLeaveSavedGame()) {
    toast(c.saveFirst);
    return;
  }
  navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), {
    once: true,
  });
  worker.postMessage({
    type: 'ACTIVATE_UPDATE',
  });
}
export function initializeOffline() {
  if ('serviceWorker' in navigator)
    navigator.serviceWorker
      .getRegistration(new URL('./', location.href))
      .then((registration) => {
        if (registration) {
          watchOfflineRegistration(registration);
          registration.update().catch(() => {});
        }
      })
      .catch(() => {});
}
