// Opt-in offline preparation and service-worker updates.
import { esc, $, toast } from './app-ui.js';
import { ui } from './app-state.js';
import { canMutate } from './app-storage.js';
let offlineRegistration = null,
  offlineMessage = 'Enable offline play to keep this release and its catalogue on this device.',
  offlineBusy = false;
export function offlineControls() {
  return (
    `<section class="offline-controls"><h3>Play without a connection</h3>` +
    `<p id="offline-status" role="status">${
      esc(offlineMessage)
    }</p><div class="data-actions"><button class="secondary-button" data-action="enable-offline" ${
      offlineBusy || !('serviceWorker' in navigator) ? 'disabled' : ''
    }>${
      offlineBusy
        ? 'Preparing offline play…'
        : offlineRegistration?.active
          ? 'Check for offline updates'
          : 'Make available offline'
    }</button>${
      offlineRegistration?.waiting
        ? '<button class="primary-button" data-action="offline-update">Reload with the update</button>'
        : ''
    }</div><p class="planning-note">Offline play starts after preparation succeeds. Updates wait until ` +
    `you choose to reload or close the old tabs. Download a backup to keep a separate copy of your ` +
    `progress.</p></section>`
  );
}
function refreshOfflineControls() {
  const box = $('#offline-controls');
  if (box) box.innerHTML = offlineControls();
}
function watchOfflineRegistration(registration) {
  offlineRegistration = registration;
  const refresh = () => {
    offlineMessage = registration.waiting
      ? 'An offline update is ready. Your current game is saved before reloading.'
      : registration.active
        ? 'This release is available offline on this device.'
        : 'Preparing offline play…';
    refreshOfflineControls();
  };
  const watch = () => {
    registration.installing?.addEventListener('statechange', () => {
      const worker = registration.installing;
      refresh();
      if (worker?.state === 'redundant') {
        offlineMessage = 'Offline preparation did not finish. Check your connection and try again.';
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
  offlineMessage = 'Preparing this release and its catalogue…';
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
          () => reject(new Error('Preparation is taking too long. Try again when connected.')),
          30000,
        );
        const finish = () => {
          if (['installed', 'activated'].includes(worker.state)) {
            clearTimeout(timer);
            resolve();
          } else if (worker.state === 'redundant') {
            clearTimeout(timer);
            reject(
              new Error(
                'The release changed or a download failed. Try preparing offline play again.',
              ),
            );
          }
        };
        worker.addEventListener('statechange', finish);
        finish();
      });
    offlineMessage = registration.waiting
      ? 'An offline update is ready. Reload when you are ready.'
      : registration.active
        ? 'This release is available offline on this device.'
        : 'Finishing offline preparation…';
  } catch (error) {
    offlineMessage =
      error.message || 'Offline preparation could not finish. Try again when connected.';
  } finally {
    offlineBusy = false;
    refreshOfflineControls();
  }
}
export async function useOfflineUpdate() {
  if (!offlineRegistration?.waiting) return;
  await ui.saveStore?.flush();
  if (!canMutate() || ui.storageFailed || ui.backupBlocked) {
    toast('Download your current game or load the latest save before updating.');
    return;
  }
  navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), {
    once: true,
  });
  offlineRegistration.waiting.postMessage({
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
