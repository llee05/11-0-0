import {readCareer,writeCareer,careerRecord,addCareerRecord,CAREER_KEY,LEGACY_CAREER_KEY} from './career.js';
// Browser saves, best-run persistence and portable backup controls.
import { copy } from './content.js';
import {
  HISTORY_KEY, LEGACY_HISTORY_KEY,
  parseRunHistory,
  keepBestRuns,
  serializeRunHistory,
  snapshotRun,
} from './run-history.js';
import { ui } from './app-state.js';
import { endMatchReveal } from './app-reveal.js';
import { initialState, restoreSave } from './engine.js';
import { carriedForward } from './engine-save.js';
import {
  createSaveStore, preserveBackup, recoverCompletedSave, compactBackups, preserveCompactBackup, quotaExceeded,
} from './browser-saves.js';
import { $, toast, render, modal } from './app-ui.js';
import { esc } from './app-markup.js';
import { serializeBackup, MAX_BACKUP_SIZE, parseBackup } from './portable-save.js';
import { offlineControls } from './app-offline.js';
const SAVE_KEY = '11-0-0:save:v4';
const BACKUP_KEYS = [SAVE_KEY, HISTORY_KEY, CAREER_KEY].map((key) => `${key}:backup`);
let historyWritable = true,
  recordedTournament = null;
const withBrowserLock = (name, fn) =>
  navigator.locks
    ? navigator.locks.request(
        `11-0-0:${name}`,
        fn,
      )
    : Promise.resolve().then(fn);
let storageConflict = false,
  pendingBackup = null;
let previewSequence = 0;
export function initializeStorage() {
  try {
    const previous = localStorage.getItem(HISTORY_KEY) ?? localStorage.getItem(LEGACY_HISTORY_KEY);
    if (previous) {
      try {
        ui.bestRuns = parseRunHistory(previous);
      } catch {
        preserveBackup(localStorage, `${HISTORY_KEY}:backup`, previous);
        ui.historyNotice = copy.storage.historyUnreadable;
      }
    }
  } catch {
    historyWritable = false;
    ui.historyNotice = copy.storage.historyUnavailable;
  }
  try {
    ui.career = readCareer(localStorage);
    const recovered = ui.bestRuns.map(careerRecord);
    ui.career = recovered.reduce(addCareerRecord, ui.career);
    withBrowserLock('career', () => {
      ui.career = writeCareer(localStorage, [...ui.career.records, ...recovered]);
    }).catch(() => {ui.careerNotice = copy.replay.storageFailure; toast(ui.careerNotice);});
  } catch {ui.careerNotice = copy.replay.storageFailure;}
  ui.state = initialState();
  const initial = ui.state;
  try {
    const previous = localStorage.getItem(SAVE_KEY);
    ui.initialSaveRaw = previous;
    if (previous) restoreActiveSave(previous, (raw) => preserveBackup(localStorage, `${SAVE_KEY}:backup`, raw));
    else if (
      localStorage.getItem('11-0-0:save:v3') ||
      localStorage.getItem('11-0-0:save:v2') ||
      localStorage.getItem('11-0-0:save:v1')
    )
      ui.saveNotice =
        copy.storage.oldRules;
  } catch (error) {
    ui.backupBlocked = ui.initialSaveRaw !== null; /* Never replace a save whose backup failed. */
    if (ui.backupBlocked && quotaExceeded(error)) restoreInFullStorage(ui.initialSaveRaw, initial);
  }
  ui.selectedSlot = Math.max(0, ui.state.squad.indexOf(null));
  try {
    ui.saveStore = createSaveStore(localStorage, SAVE_KEY, ui.initialSaveRaw, (fn) =>
      withBrowserLock('active-save', fn),
    );
  } catch {}
  window.addEventListener('storage', (event) => {
    if (event.key === CAREER_KEY || event.key === null) {
      try {ui.career = readCareer(localStorage);} catch {ui.careerNotice = copy.replay.storageFailure;}
    }
    if (event.key === SAVE_KEY || event.key === null) {
      try {
        if (ui.saveStore?.changed()) conflict();
      } catch {
        ui.storageFailed = true;
        saveStatus();
      }
    }
  });
}
// Restore the stored active save, keeping its original first whenever it is
// carried forward or replaced. keep(raw) stores that backup and may throw.
function restoreActiveSave(previous, keep) {
  let saved;
  try {
    saved = JSON.parse(previous);
  } catch {
    /* Preserve malformed saves too. */
  }
  const restored = restoreSave(saved);
  if (restored) {
    // A save carried forward to updated rules keeps its original as a backup.
    if (carriedForward(saved, restored)) {
      keep(previous);
      ui.saveNotice = copy.storage.carriedForward;
    }
    ui.state = restored;
  } else {
    // Record a completed tournament before replacing its save, then keep
    // every distinct incompatible copy rather than the latest one only.
    let recovered = null;
    try {
      recovered = recoverCompletedSave(saved, ui.bestRuns, ui.career.records);
      if (recovered) recordRun(recovered.run, recovered.record);
    } catch {
      recovered = null; /* A failed record must not block the backup. */
    }
    keep(previous);
    ui.saveNotice = recovered ? copy.storage.incompatibleRecorded : copy.storage.incompatibleSave;
  }
}
// A full store cannot hold a large save beside its backup. Compact the existing
// backups and keep this one compressed if need be, then restore as usual unless
// the player or another tab has moved on meanwhile.
async function restoreInFullStorage(previous, initial) {
  try {
    const originalDraft = JSON.stringify(initial);
    const target = await preserveCompactBackup(localStorage, `${SAVE_KEY}:backup`, previous, BACKUP_KEYS);
    if (localStorage.getItem(SAVE_KEY) !== previous) {
      ui.backupBlocked = false;
      conflict();
      return;
    }
    // An edit may replace the draft or update it in place while gzip is running.
    // Once the backup is safe, persist those edits instead of restoring over them.
    if (ui.state === initial && JSON.stringify(initial) === originalDraft)
      restoreActiveSave(previous, () => target);
    ui.backupBlocked = false;
    ui.selectedSlot = Math.max(0, ui.state.squad.indexOf(null));
    saveStatus();
    render();
    if (ui.saveNotice) toast(ui.saveNotice);
  } catch {
    /* The save stays blocked with its original browser copy intact. */
  }
}
function saveStatus() {
  const el = $('#save-status');
  el.hidden = !storageConflict && !ui.storageFailed && !ui.backupBlocked;
  el.innerHTML = ui.backupBlocked
    ? `<p>${copy.storage.backupBlocked}</p>` +
      `<button class="text-button" data-action="export-original">${copy.storage.downloadPrevious}</button>` +
      `<button class="secondary-button" data-action="export-backup">${copy.storage.downloadThisGame}</button>`
    : storageConflict
      ? `<p>${copy.storage.tabConflict}</p>` +
        `<button class="secondary-button" data-action="load-latest">${copy.storage.loadLatest}</button>` +
        `<button class="text-button" data-action="export-backup">${copy.storage.exportTab}</button>`
      : ui.storageFailed
        ? `<p>${copy.storage.saveFailed}</p>` +
          `<button class="secondary-button" data-action="export-backup">${copy.storage.downloadBackup}</button>`
        : '';
}
function conflict() {
  storageConflict = true;
  saveStatus();
}
export function canMutate() {
  if (storageConflict) {
    toast(copy.storage.paused);
    return false;
  }
  try {
    if (ui.saveStore?.changed()) {
      conflict();
      return false;
    }
  } catch {
    ui.storageFailed = true;
    saveStatus();
  }
  return true;
}
export function save() {
  if (ui.backupBlocked) {
    saveStatus();
    return;
  }
  if (storageConflict) return;
  if (!ui.saveStore) {
    ui.storageFailed = true;
    saveStatus();
    return;
  }
  ui.saveStore
    .write(JSON.stringify(ui.state))
    .then((result) => {
      if (result.conflict) conflict();
      else if (ui.storageFailed) {
        ui.storageFailed = false;
        saveStatus();
      }
    })
    .catch((error) => {
      const failed = () => {
        if (!ui.storageFailed)
          toast(copy.storage.unavailable);
        ui.storageFailed = true;
        saveStatus();
      };
      // A full store may fit once uncompressed backups are compacted.
      if (quotaExceeded(error))
        compactBackups(localStorage, BACKUP_KEYS).then((released) => (released > 0 ? save() : failed()), failed);
      else failed();
    });
}
export function canLeaveSavedGame() {
  if (!canMutate()) return false;
  if (!ui.backupBlocked && !ui.storageFailed) {
    try {
      if (ui.saveStore && ui.saveStore.raw === JSON.stringify(ui.state)) return true;
    } catch {}
    ui.storageFailed = true;
  }
  saveStatus();
  return false;
}
async function persistRuns(runs) {
  return withBrowserLock('best-runs', () => {
    if (!historyWritable) throw new Error('History storage unavailable');
    const raw = localStorage.getItem(HISTORY_KEY) ?? localStorage.getItem(LEGACY_HISTORY_KEY);
    let stored = [];
    if (raw) {
      try {
        stored = parseRunHistory(raw);
      } catch {
        preserveBackup(localStorage, `${HISTORY_KEY}:backup`, raw);
      }
    }
    ui.bestRuns = runs.reduce(keepBestRuns, stored);
    localStorage.setItem(HISTORY_KEY, serializeRunHistory(ui.bestRuns));
  });
}
export function rememberCompletedRun() {
  if (ui.state.phase !== 'results' || recordedTournament === ui.state.tournament) return;
  recordedTournament = ui.state.tournament;
  const run = snapshotRun(ui.state);
  recordRun(run, careerRecord(run));
}
// Add a Career record and, when it ranks, a Best run. Either may be null.
function recordRun(run, record) {
  // Serialise cross-tab merges separately from active-save writes and Best runs.
  if (record) withBrowserLock('career', () => {
    ui.career = writeCareer(localStorage, [...ui.career.records, record]);
    ui.careerNotice = '';
  }).catch(() => {
    if (!ui.career.records.some(r=>r.id === record.id)) ui.career.records.push(record);
    ui.careerNotice = copy.replay.storageFailure;
    toast(ui.careerNotice);
  });
  if (!run) return;
  const next = keepBestRuns(ui.bestRuns, run);
  if (next === ui.bestRuns) return;
  ui.bestRuns = next;
  persistRuns(ui.bestRuns).catch(() => toast(copy.storage.bestRunTabOnly));
}
export async function loadLatest() {
  try {
    await ui.saveStore?.flush();
    const raw = localStorage.getItem(SAVE_KEY),
      latest = raw ? restoreSave(JSON.parse(raw)) : initialState();
    if (!latest)
      throw new Error(copy.storage.latestIncompatible);
    ui.state = latest;
    endMatchReveal();
    ui.saveStore?.adopt(raw);
    storageConflict = false;
    ui.selectedSlot = Math.max(0, ui.state.squad.indexOf(null));
    ui.selectedRound = null;
    ui.view = 'matches';
    ui.swapSlot = null;
    $('#dialog').close();
    saveStatus();
    render();
    toast(copy.storage.loaded);
  } catch (error) {
    toast(error.message || copy.storage.latestFailed);
  }
}
export function downloadBackup(game = ui.state, runs = ui.bestRuns, career) {
  try {
    const blob = new Blob([serializeBackup(game, runs, new Date().toISOString(), career)], {
        type: 'application/json',
      }),
      url = URL.createObjectURL(blob),
      link = document.createElement('a');
    link.href = url;
    link.download =
      `11-0-0-${game ? 'backup' : 'reports'}-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch (error) {
    toast(error.message || copy.storage.backupFailed);
  }
}
export function dataDialog() {
  previewSequence++;
  pendingBackup = null;
  modal(
    `<h2 id="dialog-title">${copy.storage.title}</h2>` +
      `<p class="dialog-lead">${copy.storage.help}</p><div class="data-actions">` +
      `<button class="primary-button" data-action="export-backup">${copy.storage.downloadAll}</button>` +
      `<button class="secondary-button" data-action="export-reports">${copy.storage.downloadRecords}</button></div>` +
      `<label class="input-label" for="backup-file">${copy.storage.importLabel}</label>` +
      `<input id="backup-file" type="file" accept="application/json,.json">` +
      `<p class="planning-note">${copy.storage.backupHelp}</p><div id="backup-preview" role="status"></div><div id="offline-controls">${
        offlineControls()
      }</div><button class="primary-button" data-action="close">${copy.storage.back}</button>`,
  );
}
export async function previewBackup(file) {
  const sequence = ++previewSequence, preview = $('#backup-preview');
  pendingBackup = null;
  preview.textContent = '';
  if (!file) return;
  try {
    if (file.size > MAX_BACKUP_SIZE) throw new Error(copy.storage.tooLarge);
    const raw = await file.text();
    if (sequence !== previewSequence || preview !== $('#backup-preview')) return;
    pendingBackup = parseBackup(raw);
    const p = pendingBackup;
    preview.innerHTML =
      `<h3>${copy.storage.preview}</h3><p>${
        p.game
          ? `${esc(p.game.teamName)} · ${esc(p.game.phase)}${
            p.game.tournament ? copy.storage.round(p.game.tournament.round) : ''
          }`
          : p.hasGame
            ? copy.storage.otherRules
            : copy.storage.recordsOnly
      }</p><p>${p.career ? copy.storage.careerCount(p.career.records.length) + ' · ' : ''}${copy.storage.reports(p.runs.length)} · ${
        copy.storage.exported(esc(new Date(p.exportedAt).toLocaleDateString()))
      }</p>${
        p.game
          ? `<button class="primary-button" data-action="import-game">${copy.storage.replaceAll}</button>`
          : ''
      }${
        (p.runs.length || p.career?.records.length)
          ? `<button class="secondary-button" data-action="import-reports">${copy.storage.mergeRecords}</button>`
          : ''
      }<p class="planning-note">${copy.storage.preserveBeforeImport}</p>`;
  } catch (error) {
    if (sequence === previewSequence) preview.textContent = error.message || copy.storage.unreadableFile;
  }
}
export async function importBackup(includeGame) {
  const p = pendingBackup;
  if (!p || (includeGame && !p.game)) return;
  try {
    await ui.saveStore?.flush();
    if (includeGame && !canMutate()) return;
    const oldGame = localStorage.getItem(SAVE_KEY),
      oldHistory = localStorage.getItem(HISTORY_KEY) ?? localStorage.getItem(LEGACY_HISTORY_KEY),
      oldCareer = localStorage.getItem(CAREER_KEY) ?? localStorage.getItem(LEGACY_CAREER_KEY);
    if (oldGame) preserveBackup(localStorage, `${SAVE_KEY}:backup`, oldGame);
    if (oldHistory) preserveBackup(localStorage, `${HISTORY_KEY}:backup`, oldHistory);
    if (oldCareer) preserveBackup(localStorage, `${CAREER_KEY}:backup`, oldCareer);
    if (includeGame) {
      if (!ui.saveStore)
        throw new Error(copy.storage.importUnavailable);
      const result = await ui.saveStore.write(JSON.stringify(p.game));
      if (!result.ok) {
        conflict();
        return;
      }
      ui.state = p.game;
      recordedTournament = null;
      ui.selectedSlot = Math.max(0, ui.state.squad.indexOf(null));
      ui.selectedRound = null;
      ui.view = 'matches';
      ui.swapSlot = null;
    }
    await persistRuns([...ui.bestRuns, ...p.runs]);
    if (p.career) await withBrowserLock('career', () => {
      // Back up inside the merge lock too, preserving any concurrent completion.
      const raw = localStorage.getItem(CAREER_KEY) ?? localStorage.getItem(LEGACY_CAREER_KEY);
      if (raw) preserveBackup(localStorage, `${CAREER_KEY}:backup`, raw);
      ui.career = writeCareer(localStorage, p.career.records);
    });
    pendingBackup = null;
    $('#dialog').close();
    render();
    toast(
      includeGame
        ? copy.storage.importedAll
        : copy.storage.importedRecords,
    );
  } catch (error) {
    if (includeGame && ui.state === p.game) {
      $('#dialog').close();
      render();
      toast(
        copy.storage.partialImport,
      );
    } else toast(error.message || copy.storage.importFailed);
  }
}
