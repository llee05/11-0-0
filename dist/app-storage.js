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
import { createSaveStore } from './browser-saves.js';
import { $, toast, render, modal } from './app-ui.js';
import { esc } from './app-markup.js';
import { serializeBackup, MAX_BACKUP_SIZE, parseBackup } from './portable-save.js';
import { offlineControls } from './app-offline.js';
const SAVE_KEY = '11-0-0:save:v4';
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
export function initializeStorage() {
  try {
    const previous = localStorage.getItem(HISTORY_KEY) ?? localStorage.getItem(LEGACY_HISTORY_KEY);
    if (previous) {
      try {
        ui.bestRuns = parseRunHistory(previous);
      } catch {
        localStorage.setItem(
          `${HISTORY_KEY}:backup`,
          previous,
        );
        ui.historyNotice =
          'Your unreadable best-run records were preserved in a backup. New completed runs can be recorded.';
      }
    }
  } catch {
    historyWritable = false;
    ui.historyNotice =
      'Best-run records could not be loaded. Browser storage is unavailable; new records will last for this tab only.';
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
  try {
    const previous = localStorage.getItem(SAVE_KEY);
    ui.initialSaveRaw = previous;
    if (previous) {
      let saved;
      try {
        saved = JSON.parse(previous);
      } catch {
        /* Preserve malformed saves too. */
      }
      const restored = restoreSave(saved);
      if (restored) ui.state = restored;
      else {
        localStorage.setItem(
          `${SAVE_KEY}:backup`,
          previous,
        );
        ui.saveNotice =
          'The game rules or archive have changed. Your previous save is preserved in a backup; a fresh draft is ready.';
      }
    } else if (
      localStorage.getItem('11-0-0:save:v3') ||
      localStorage.getItem('11-0-0:save:v2') ||
      localStorage.getItem('11-0-0:save:v1')
    )
      ui.saveNotice =
        copy.storage.oldRules;
  } catch {
    ui.backupBlocked = ui.initialSaveRaw !== null; /* Never replace a save whose backup failed. */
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
function saveStatus() {
  const el = $('#save-status');
  el.hidden = !storageConflict && !ui.storageFailed && !ui.backupBlocked;
  el.innerHTML = ui.backupBlocked
    ? '<p>Your previous save could not be backed up. Its original browser copy is preserved; this new game ' +
      'lasts in this tab until you download it.</p>' +
      '<button class="text-button" data-action="export-original">Download previous save</button>' +
      '<button class="secondary-button" data-action="export-backup">Download this game</button>'
    : storageConflict
      ? '<p>Another tab updated this game. This tab is paused so it cannot overwrite newer progress.</p>' +
        '<button class="secondary-button" data-action="load-latest">Load latest game</button>' +
        '<button class="text-button" data-action="export-backup">Export this tab’s game</button>'
      : ui.storageFailed
        ? '<p>Browser storage could not save your game. Keep this tab open or download a backup.</p>' +
          '<button class="secondary-button" data-action="export-backup">Download backup</button>'
        : '';
}
function conflict() {
  storageConflict = true;
  saveStatus();
}
export function canMutate() {
  if (storageConflict) {
    toast('Load the latest game or export this tab’s game before continuing.');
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
    .catch(() => {
      if (!ui.storageFailed)
        toast('Browser storage is unavailable. Keep this tab open or download a backup.');
      ui.storageFailed = true;
      saveStatus();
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
        localStorage.setItem(
          `${HISTORY_KEY}:backup`,
          raw,
        );
      }
    }
    ui.bestRuns = runs.reduce(keepBestRuns, stored);
    localStorage.setItem(HISTORY_KEY, serializeRunHistory(ui.bestRuns));
  });
}
export function rememberCompletedRun() {
  if (ui.state.phase !== 'results' || recordedTournament === ui.state.tournament) return;
  recordedTournament = ui.state.tournament;
  const run = snapshotRun(ui.state),
    next = keepBestRuns(ui.bestRuns, run);
  const record = careerRecord(run);
  // Serialise cross-tab merges separately from active-save writes and Best runs.
  withBrowserLock('career', () => {
    ui.career = writeCareer(localStorage, [...ui.career.records, record]);
    ui.careerNotice = '';
  }).catch(() => {
    if (!ui.career.records.some(r=>r.id === record.id)) ui.career.records.push(record);
    ui.careerNotice = copy.replay.storageFailure;
    toast(ui.careerNotice);
  });
  if (next === ui.bestRuns) return;
  ui.bestRuns = next;
  persistRuns(ui.bestRuns).catch(() =>
    toast('Your best-run record is available in this tab, but browser storage could not save it.'),
  );
}
export async function loadLatest() {
  try {
    await ui.saveStore?.flush();
    const raw = localStorage.getItem(SAVE_KEY),
      latest = raw ? restoreSave(JSON.parse(raw)) : initialState();
    if (!latest)
      throw new Error(
        'The latest game uses incompatible rules. Export this tab’s game before reloading the app.',
      );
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
    toast(error.message || 'The latest game could not be loaded. Your current tab is unchanged.');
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
    toast(error.message || 'The backup could not be created.');
  }
}
export function dataDialog() {
  modal(
    `<h2 id="dialog-title">${copy.storage.title}</h2>` +
      `<p class="dialog-lead">${copy.storage.help}</p><div class="data-actions">` +
      `<button class="primary-button" data-action="export-backup">${copy.storage.downloadAll}</button>` +
      `<button class="secondary-button" data-action="export-reports">${copy.storage.downloadRecords}</button></div>` +
      `<label class="input-label" for="backup-file">IMPORT A BACKUP OR REPORT FILE</label>` +
      `<input id="backup-file" type="file" accept="application/json,.json">` +
      `<p class="planning-note">${copy.storage.backupHelp}</p><div id="backup-preview" role="status"></div><div id="offline-controls">${
        offlineControls()
      }</div><button class="primary-button" data-action="close">Back to the game →</button>`,
  );
}
export async function previewBackup(file) {
  pendingBackup = null;
  if (!file) return;
  try {
    if (file.size > MAX_BACKUP_SIZE) throw new Error('Choose a backup smaller than 10 MB.');
    pendingBackup = parseBackup(await file.text());
    const p = pendingBackup;
    $('#backup-preview').innerHTML =
      `<h3>${copy.storage.preview}</h3><p>${
        p.game
          ? `${esc(p.game.teamName)} · ${esc(p.game.phase)}${
            p.game.tournament
              ? ` · round ${p.game.tournament.round} of 11`
              : ''
          }`
          : p.hasGame
            ? 'The active game uses another catalogue or rules version. Your current game will stay in place.'
            : copy.storage.recordsOnly
      }</p><p>${p.career ? copy.storage.careerCount(p.career.records.length) + ' · ' : ''}${p.runs.length} completed ${
        p.runs.length === 1 ? 'report' : 'reports'
      } · exported ${esc(new Date(p.exportedAt).toLocaleDateString())}</p>${
        p.game
          ? `<button class="primary-button" data-action="import-game">${copy.storage.replaceAll}</button>`
          : ''
      }${
        (p.runs.length || p.career?.records.length)
          ? `<button class="secondary-button" data-action="import-reports">${copy.storage.mergeRecords}</button>`
          : ''
      }<p class="planning-note">${copy.storage.preserveBeforeImport}</p>`;
  } catch (error) {
    $('#backup-preview').textContent = error.message || 'This file could not be read.';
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
    if (oldGame)
      localStorage.setItem(
        `${SAVE_KEY}:backup`,
        oldGame,
      );
    if (oldHistory)
      localStorage.setItem(
        `${HISTORY_KEY}:backup`,
        oldHistory,
      );
    if (oldCareer) localStorage.setItem(`${CAREER_KEY}:backup`, oldCareer);
    if (includeGame) {
      if (!ui.saveStore)
        throw new Error('Browser storage is unavailable. Import left your game unchanged.');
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
      if (raw) localStorage.setItem(`${CAREER_KEY}:backup`, raw);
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
    } else toast(error.message || 'Import could not be saved. Your game is unchanged.');
  }
}
