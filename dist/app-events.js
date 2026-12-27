import {rankedAction,orderRankedDraft} from './ranked-run.js';
import {leaderboardView,leaderboardEvent} from './app-leaderboard.js';
import {validDifficulty} from './tournament-difficulties.js';
import {careerView} from './app-replay.js';
import {formatById} from './tournament-formats.js';
// Delegated browser events; game changes use the existing engine functions.
import { biographyDialog, biographyMarkup } from './player-biography.js';
import { copy } from './content.js';
import { ui } from './app-state.js';
import {
  canMutate,
  dataDialog,
  loadLatest,
  downloadBackup,
  importBackup,
  previewBackup,
} from './app-storage.js';
import { enableOffline, useOfflineUpdate } from './app-offline.js';
import { endMatchReveal } from './app-reveal.js';
import { runHistory, runDetails } from './app-run-history.js';
import { runComparison } from './app-run-comparison.js';
import { resultCardDialog, downloadCard, shareCard, copyCardText } from './app-result-card.js';
import { rules, teamProfiles, traitsGuide, ratingGuide } from './app-guides.js';
import { playerExplorer, playerHistory, renderPeople } from './app-player-explorer.js';
import {
  archive,
  allTimeField,
  allTimeTeam,
  snapshotSource,
  renderArchiveYear,
  recordEditions,
} from './app-catalogue.js';
import { matchPreview, arrangeBoards, rotate, matchPreparation } from './app-planning.js';
import { compareDraft } from './app-draft.js';
import { specialistOrder } from './squad-strategy.js';
import { modal, $, render, toast } from './app-ui.js';
import { count, esc } from './app-markup.js';
import {
  spin,
  quick,
  quickDraft,
  runQuickSim,
  advance,
  reset,
  newDraft,
  share,
} from './app-actions.js';
import {
  selectPlayer,
  playerById,
  sortBoards,
  startTournament,
  setBoardOrder,
  applyRecommendedLineup,
  rotateReserve,
} from './engine.js';
export function registerEvents() {
  const showBiography = biographyDialog($('#player-dialog'), $('#player-dialog-content'), value =>
    typeof value === 'object' ? value : playerById(value), p => biographyMarkup(p, recordEditions));
  document.addEventListener('click', async (event) => {
    // Opening or reading matchup notes must never enter the candidate.
    if (event.target.closest('.candidate-notes')) return;
    const target = event.target.closest('[data-action]') || event.target.closest('.squad-slot')?.querySelector('.slot-control') || event.target.closest('.candidate')?.querySelector('.entry-action');
    if (!target || target.disabled) return;
    const action = target.dataset.action;
    if (action === 'player-bio') {
      const draftLink = ui.state.mode === 'expert' && target.closest('.candidate, .comparison-card, .squad-slot');
      showBiography(draftLink ? target.dataset.id : JSON.parse(target.dataset.player), target);
      return;
    }
    if (ui.busy && !['rules', 'about', 'close', 'data', 'export-backup'].includes(action))
      return;
    const changesGame = [
      'spin',
      'reroll',
      'mode',
      'pick',
      'slot',
      'sort',
      'team-name',
      'quick',
      'confirm-quick',
      'quick-sim',
      'start',
      'next',
      'reveal',
      'finish',
      'board-move',
      'board-sort',
      'recommend-lineup',
      'rotate-pick',
      'reset',
      'confirm-reset',
      'plan-play',
      'plan-reveal',
      'import-game',
    ];
    if (ui.reveal && changesGame.includes(action)) return;
    if (changesGame.includes(action) && !canMutate()) return;
    if (action === 'data') dataDialog();
    if (action === 'enable-offline') await enableOffline();
    if (action === 'offline-update') await useOfflineUpdate();
    if (action === 'load-latest') await loadLatest();
    if (action === 'export-backup') downloadBackup(ui.state, ui.bestRuns, ui.career);
    if (action === 'export-original' && ui.initialSaveRaw) {
      const url = URL.createObjectURL(
          new Blob([ui.initialSaveRaw], {
            type: 'application/json',
          }),
        ),
        link = document.createElement('a');
      link.href = url;
      link.download = '11-0-0-previous-save.json';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
    if (action === 'export-reports') downloadBackup(null, ui.bestRuns, ui.career);
    if (action === 'export-run') {
      const run = ui.bestRuns.find((r) => r.id === target.dataset.id);
      if (run) downloadBackup(null, [run]);
    }
    if (action === 'import-game') await importBackup(true);
    if (action === 'import-reports') await importBackup(false);
    if(action==='leaderboard'){await leaderboardView();return;}
    if(action?.startsWith('leaderboard-')){await leaderboardEvent(action,target);return;}
    if (action === 'history') runHistory();
    if (action === 'compare-runs') runComparison(target.dataset.id);
    if (action === 'career') careerView();
    if (action === 'run-details') {
      ui.runRound = 11;
      ui.runView = 'matches';
      runDetails(target.dataset.id);
    }
    if (action === 'run-round') {
      ui.runView = 'matches';
      ui.runRound = Number(target.dataset.round);
      runDetails(target.dataset.id);
      document
        .querySelector(
          `[data-action="run-round"][data-round="${ui.runRound}"]`,
        )
        ?.focus({
          preventScroll: true,
        });
    }
    if (action === 'run-view') {
      ui.runView = target.dataset.view;
      runDetails(target.dataset.id);
      document
        .querySelector(
          `[data-action="run-view"][data-view="${ui.runView}"]`,
        )
        ?.focus({
          preventScroll: true,
        });
    }
    if (action === 'rules') rules();
    if (action === 'profiles') teamProfiles();
    if (action === 'traits') traitsGuide();
    if (action === 'preview') matchPreview();
    if (action === 'explorer') playerExplorer();
    if (action === 'player-history') playerHistory(target.dataset.id);
    if (action === 'explorer-more') {
      ui.explorerLimit += 60;
      renderPeople();
    }
    if (action === 'draft-compare') compareDraft();
    if (action === 'rating-guide') ratingGuide();
    if (action === 'archive') archive();
    if (action === 'field') allTimeField();
    if (action === 'field-team') allTimeTeam(target.dataset.id);
    if (action === 'archive-country') snapshotSource(target.dataset.id);
    if (action === 'snapshot-source') snapshotSource();
    if (action === 'about')
      modal(
        `<h2 id="dialog-title">${copy.events.about}</h2>` +
          `<p class="dialog-lead">${copy.events.aboutHelp}</p>` +
          `<p>${copy.events.aboutData}</p>` +
          `<button class="primary-button" data-action="close">Back to the board <span>→</span></button>`,
      );
    if (action === 'close') $('#dialog').close();
    if (action === 'spin') await spin();
    if (action === 'reroll') await spin(true);
    if (action === 'mode' && !count() && !ui.state.offer) {
      ui.state.mode = target.dataset.mode;
      render();
    }
    if (action === 'pick') {
      const old = count();
      if (ui.state.squad[ui.selectedSlot]) ui.selectedSlot = ui.state.squad.indexOf(null);
      ui.state = ui.state.ranked ? rankedAction(ui.state,{type:'pick',id:target.dataset.id,slot:ui.selectedSlot}) : selectPlayer(ui.state, target.dataset.id, ui.selectedSlot);
      if (count() > old) {
        if ($('#dialog').open) $('#dialog').close();
        const p = playerById(target.dataset.id);
        ui.selectedSlot = Math.max(0, ui.state.squad.indexOf(null));
        ui.swapSlot = null;
        render();
        toast(
          `${p.name} joins your team.`,
        );
        document
          .querySelector(count() === 5 ? '[data-action="start"]' : '[data-action="spin"]')
          ?.focus();
      }
    }
    if (action === 'slot' && ui.state.phase === 'draft') {
      const i = Number(target.dataset.slot);
      if (!ui.state.squad[i]) {
        ui.selectedSlot = i;
        ui.swapSlot = null;
      } else if (ui.swapSlot === null) {
        ui.swapSlot = i;
        toast('Select another filled slot to swap, or an empty slot to draft.');
      } else {
        if(ui.state.ranked&&ui.swapSlot!==i)ui.state=rankedAction(ui.state,{type:'swap',a:ui.swapSlot,b:i});
        else [ui.state.squad[ui.swapSlot], ui.state.squad[i]] = [
          ui.state.squad[i],
          ui.state.squad[ui.swapSlot],
        ];
        ui.swapSlot = null;
      }
      render();
    }
    if (action === 'sort') {
      if (ui.state.mode === 'expert' && count() < 5) {
        toast('Automatic ordering is available when the draft is complete.');
        return;
      }
      if(ui.state.ranked)ui.state=orderRankedDraft(ui.state,sortBoards(ui.state.squad));
      else ui.state.squad = sortBoards(ui.state.squad);
      ui.selectedSlot = Math.max(0, ui.state.squad.indexOf(null));
      ui.swapSlot = null;
      render();
      toast('Your active boards are ordered by game rating.');
    }
    if (action === 'team-name' && ui.state.phase === 'draft')
      modal(
        `<h2 id="dialog-title">${copy.events.teamName}</h2>` +
          `<form id="team-form"><label class="input-label" for="team-name">TEAM NAME</label>` +
          `<input id="team-name" name="teamName" value="${
            esc(ui.state.teamName)
          }" maxlength="30" required autocomplete="off">` +
          `<button class="primary-button" type="submit">Save team name <span>✓</span></button></form>`,
      );
    if (action === 'quick') quick();
    if (action === 'confirm-quick') quickDraft();
    if (action === 'quick-sim') await runQuickSim();
    if (action === 'start' && count() === 5) {
      if(ui.state.ranked)ui.state=rankedAction(ui.state,{type:'start'});
      else ui.state.tournament = startTournament(
        ui.state.squad,
        ui.state.teamName,
        undefined,
        ui.state.traits,
        ui.state.profiles,
        ui.state.format,
        ui.state.difficulty,
      );
      ui.state.squad = [...ui.state.tournament.squad];
      ui.state.phase = 'tournament';
      ui.selectedRound = null;
      render();
      $('.tournament-hero h1')?.focus({preventScroll: true});
      window.scrollTo({
        top: 0,
        behavior: 'smooth',
      });
    }
    if (action === 'next') await advance();
    if (action === 'reveal') await advance(false, true);
    if (action === 'reveal-next') ui.reveal?.next();
    if (action === 'reveal-pause' && ui.reveal) ui.reveal.setPaused(!ui.reveal.paused);
    if (action === 'reveal-skip') ui.reveal?.skip();
    if (action === 'reveal-report' && ui.reveal) {
      endMatchReveal();
      render();
      $('.match-panel')?.scrollIntoView({block: 'start', behavior: 'auto'});
      $('.match-heading-title')?.setAttribute('tabindex', '-1');
      $('.match-heading-title')?.focus({preventScroll: true});
    }
    if (action === 'finish') await advance(true);
    if (action === 'story-round') {
      ui.selectedRound = Number(target.dataset.round);
      ui.view = 'matches';
      render();
      $('.match-panel').scrollIntoView({
        block: 'start',
      });
      document
        .querySelector(
          `[data-action="round"][data-round="${ui.selectedRound}"]`,
        )
        ?.focus({
          preventScroll: true,
        });
    }
    if (action === 'round') {
      ui.selectedRound = Number(target.dataset.round);
      render();
    }
    if (action === 'view') {
      ui.view = target.dataset.view;
      render();
      if (target.closest('.mini-leaderboard')) {
        $('.match-panel').scrollIntoView({block: 'start'});
        $('.view-tabs [aria-pressed="true"]').focus({preventScroll: true});
      }
    }
    if (action === 'board-order') arrangeBoards(0);
    if (action === 'board-move' && ui.state.phase === 'tournament' && !ui.busy) {
      const from = Number(target.dataset.slot),
        to = from + Number(target.dataset.direction),
        order = ui.state.tournament.squad.slice(0, 4);
      if (to < 0 || to > 3) return;
      [order[from], order[to]] = [order[to], order[from]];
      ui.state.tournament = setBoardOrder(ui.state.tournament, order);
      render();
      arrangeBoards(
        to,
        `${playerById(order[to]).name} moved to board ${to + 1}. Your lineup is saved.`,
      );
    }
    if (action === 'board-specialist' && ui.state.phase === 'tournament' && !ui.busy) {
      const plan = specialistOrder(ui.state.tournament);
      if (!plan) return;
      ui.state.tournament = setBoardOrder(ui.state.tournament, plan.order);
      render();
      arrangeBoards(null, copy.planning.specialistApplied);
      $('#board-order-0')?.focus();
    }
    if (action === 'board-sort' && ui.state.phase === 'tournament' && !ui.busy) {
      const t = ui.state.tournament,
        active = t.teams
          .find((team) => team.id === 'YOU')
          .players.filter((id) => t.squad.slice(0, 4).includes(id));
      ui.state.tournament = setBoardOrder(t, sortBoards([...active, t.squad[4]]).slice(0, 4));
      render();
      arrangeBoards(null, 'Boards ordered by game rating.');
      $('#dialog [data-action="board-sort"]').focus();
    }
    if (action === 'rotate' || action === 'preview-rotate') rotate();
    if (action === 'recommend-lineup') {
      ui.state.tournament = applyRecommendedLineup(ui.state.tournament);
      render();
      matchPreparation(null, copy.events.recommended);
      $('#dialog [data-action="recommend-lineup"]').focus();
    }
    if (action === 'plan-play' || action === 'plan-reveal') {
      $('#dialog').close();
      await advance(false, action === 'plan-reveal');
    }
    if (action === 'rotate-pick') {
      ui.state.tournament = rotateReserve(ui.state.tournament, Number(target.dataset.slot));
      $('#dialog').close();
      render();
      toast('Reserve rotated in. Your other boards keep their positions.');
    }
    if (action === 'reset') reset();
    if (action === 'confirm-reset') newDraft();
    if (action === 'share') await share();
    if (action === 'result-card') resultCardDialog(target.dataset.id);
    if (action === 'card-download') await downloadCard();
    if (action === 'card-share') await shareCard();
    if (action === 'card-copy') await copyCardText();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) ui.reveal?.setPaused(true);
  });
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', event => {
    if (event.matches) ui.reveal?.setPaused(true);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && ui.reveal && !$('#dialog').open && !$('#player-dialog').open) {
      event.preventDefault();
      ui.reveal.skip();
    }
  });
  document.addEventListener('submit', async (event) => {
    if(event.target.id==='leaderboard-name-form'){event.preventDefault();await leaderboardEvent('leaderboard-name',event.target);return;}
    if (event.target.id !== 'team-form') return;
    event.preventDefault();
    if (ui.state.phase !== 'draft' || !canMutate()) return;
    const name = $('#team-name').value.trim();
    if (!name) {
      $('#team-name').setCustomValidity(copy.events.nameRequired);
      $('#team-name').reportValidity();
      return;
    }
    ui.state.teamName = name;
    $('#dialog').close();
    render();
  });
  document.addEventListener('change', async (event) => {
    if(event.target.matches('[data-leaderboard-control]')){await leaderboardEvent('leaderboard-filter',event.target);return;}
    if (event.target.matches('[data-run-comparison]')) {
      const id = event.target.id;
      runComparison($('#compare-run-0').value, $('#compare-run-1').value);
      $(`#${id}`)?.focus({preventScroll: true});
      return;
    }
    if (event.target.id === 'tournament-difficulty') {
      if(!ui.state.ranked&&ui.state.phase==='draft'&&!ui.busy&&validDifficulty(event.target.value)&&canMutate()) {
        ui.state.difficulty=event.target.value;render();$('#tournament-difficulty')?.focus({preventScroll:true});
      }
      return;
    }
    if(['career-difficulty','history-difficulty'].includes(event.target.id)&&validDifficulty(event.target.value)) {
      const id=event.target.id;
      ui.recordDifficulty=event.target.value;if(id==='career-difficulty')careerView();else runHistory();
      $(`#${id}`)?.focus({preventScroll:true});return;
    }
    if (event.target.id === 'tournament-format') {
      if (!ui.state.ranked && ui.state.phase === 'draft' && !ui.busy && formatById(event.target.value) && canMutate()) {
        ui.state.format = event.target.value;
        render();
        $('#tournament-format')?.focus({preventScroll:true});
      }
      return;
    }
    if (event.target.id === 'backup-file') await previewBackup(event.target.files[0]);
    if (
      (event.target.id === 'rest-player' || event.target.matches('[data-board-order]')) &&
      !canMutate()
    )
      return;
    if (event.target.id === 'rest-player' && ui.state.phase === 'tournament' && !ui.busy) {
      const slot = ui.state.tournament.squad.indexOf(event.target.value);
      if (slot >= 0 && slot < 4) {
        ui.state.tournament = rotateReserve(ui.state.tournament, slot);
        render();
        matchPreparation(null, 'Reserve changed. Your other boards keep their positions.');
        $('#rest-player').focus();
      }
    }
    if (event.target.id === 'player-country' || event.target.id === 'player-era') {
      ui.explorerFilters[event.target.id === 'player-country' ? 'country' : 'era'] =
        event.target.value;
      ui.explorerLimit = 60;
      renderPeople();
    }
    if (event.target.id === 'archive-year') renderArchiveYear(event.target.value);
    if (event.target.matches('[data-board-order]') && ui.state.phase === 'tournament' && !ui.busy) {
      const from = Number(event.target.dataset.boardOrder),
        order = ui.state.tournament.squad.slice(0, 4),
        to = order.indexOf(event.target.value);
      if (to < 0 || from < 0 || from > 3) return;
      [order[from], order[to]] = [order[to], order[from]];
      ui.state.tournament = setBoardOrder(ui.state.tournament, order);
      render();
      arrangeBoards(
        from,
        `Boards ${from + 1} and ${to + 1} swapped. Your lineup is saved.`,
      );
    }
  });
  $('#dialog').addEventListener('close', () => {
    if (ui.boardOrderDialogActive) {
      ui.boardOrderDialogActive = false;
      document
        .querySelector(
          `[data-action="${ui.planningTrigger}"]`,
        )
        ?.focus({
          preventScroll: true,
        });
    } else if (
      ui.dialogTrigger &&
      typeof ui.dialogTrigger.focus === 'function' &&
      ui.dialogTrigger.isConnected
    ) {
      ui.dialogTrigger.focus({
        preventScroll: true,
      });
    }
    ui.dialogTrigger = null;
  });
  document.addEventListener('input', (event) => {
    if (event.target.id === 'player-search') {
      ui.explorerFilters.query = event.target.value;
      ui.explorerLimit = 60;
      renderPeople();
    }
    if (event.target.id === 'team-name') event.target.setCustomValidity('');
  });
  $('#dialog').addEventListener('click', (event) => {
    if (event.target === $('#dialog')) {
      const rect = $('#dialog').getBoundingClientRect();
      if (
        event.clientX < rect.left ||
        event.clientX > rect.right ||
        event.clientY < rect.top ||
        event.clientY > rect.bottom
      )
        $('#dialog').close();
    }
  });
}
