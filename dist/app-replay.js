// Career and daily-challenge views. Browser persistence stays in app-storage.
import {DIFFICULTIES,difficultyId} from './tournament-difficulties.js';
import {copy} from './content.js';
import {ui} from './app-state.js';
import {esc} from './app-markup.js';
import {modal} from './app-ui.js';
import {careerStats,ACHIEVEMENTS} from './career.js';
import {dailyDate,dailySeed} from './daily-challenge.js';
import {dailyLinkTarget,decodeDailyLink,dailyLinkDecision} from './daily-links.js';
import {FORMATS,formatById} from './tournament-formats.js';
const c = copy.replay, d = copy.difficulty;
export const difficultySelect = (id,selected) => `<label for="${id}">${id==='tournament-difficulty'?d.label:id==='daily-difficulty'?d.dailyLabel:d.records}</label><select id="${id}" ${ui.busy?'disabled':''}>${DIFFICULTIES.map(value=>`<option value="${value}" ${value===selected?'selected':''}>${d.names[value]}</option>`).join('')}</select>`;
export const recordsDifficulty = () => ui.recordDifficulty ?? difficultyId(ui.state.difficulty);

export function replayControls() {
  const challenge = ui.state.challenge, format = formatById(ui.state.format), difficulty = difficultyId(ui.state.difficulty);
  return `<section class="replay-controls" aria-label="${c.format}">${challenge
    ? `<p class="daily-stamp">${esc(c.dailyLabel(challenge.date,challenge.seed))}</p>`
    : `<label for="tournament-format">${c.format}</label><select id="tournament-format" ${ui.busy ? 'disabled' : ''}>${FORMATS.map(f=>
      `<option value="${f.id}" ${f.id === format.id ? 'selected' : ''}>${c.formats[f.id]}</option>`).join('')}</select>`
  }${challenge?`<p>${d.names[difficulty]}</p>`:difficultySelect('tournament-difficulty',difficulty)}<p>${d.notes[difficulty]} ${d.shared}</p><p>${c.formatNotes[format.id]} <a href="${format.source.url}" target="_blank" rel="noopener">${c.basis} ↗</a></p>
    <div class="replay-links"><button class="text-button" data-action="daily">${c.daily} ↗</button><button class="text-button" data-action="career">${c.career} ↗</button>${challenge ? shareDailyButton() : ''}</div></section>`;
}
const shareDailyButton = () => `<button class="text-button" data-action="share-daily">${c.dailyLink.copy} ↗</button>`;
export function tournamentStamp() {
  const f = formatById(ui.state.tournament?.format);
  return `<p class="format-stamp">${c.formats[f.id]} · ${d.names[difficultyId(ui.state.tournament?.difficulty)]}${ui.state.challenge ? ` · ${esc(c.dailyLabel(ui.state.challenge.date,ui.state.challenge.seed))}` : ''}</p>${ui.state.challenge ? shareDailyButton() : ''}`;
}
export function careerView() {
  const difficulty=recordsDifficulty(), stats = careerStats(ui.career,difficulty), records=ui.career.records.filter(r=>difficultyId(r.difficulty)===difficulty);
  const record = r => `${r.w}–${r.d}–${r.l}`;
  modal(`<h2 id="dialog-title">${c.career}</h2>${difficultySelect("career-difficulty",difficulty)}<p class="dialog-lead">${c.careerHelp}</p>${ui.careerNotice ? `<p role="status">${esc(ui.careerNotice)}</p>` : ''}
    <div class="career-metrics"><div><span>${c.played}</span><strong>${stats.played}</strong></div><div><span>${c.won}</span><strong>${stats.won}</strong></div>
    <div><span>${c.matches}</span><strong>${record(stats.matches)}</strong></div><div><span>${c.boards}</span><strong>${record(stats.boards)}</strong></div></div><p>${c.recordOrder}</p>
    ${stats.played ? '' : `<p>${c.noCareer}</p>`}<h3>${c.best}</h3><div class="career-best">${FORMATS.map(f=>
      `<p><strong>${c.formats[f.id]}</strong><br>${stats.best[f.id] ? c.bestResult(stats.best[f.id]) : c.noBest}</p>`).join('')}</div>
    <h3>${c.achievements}</h3><div class="career-awards">${ACHIEVEMENTS.map(id=>{
      const date = stats.achievements[id];
      return `<article class="${date ? 'earned' : ''}"><h4>${c.awards[id][0]}</h4><p>${c.awards[id][1]}</p><small>${date ? c.earned(esc(date.slice(0,10))) : c.locked}</small></article>`;
    }).join('')}</div><h3>${c.dailyHistory}</h3>${records.some(r=>r.daily) ? `<div class="daily-results">${records.filter(r=>r.daily).slice().reverse().map(r=>
      `<p><strong>${esc(c.dailyLabel(r.daily.date,r.seed))}</strong><br>${c.dailyResult(r)}</p>`).join('')}</div>` : `<p>${c.noDailyHistory}</p>`}
    <button class="secondary-button" data-action="daily">${c.daily} ↗</button>`,true);
}
export function dailyView(difficulty = difficultyId(ui.state.difficulty)) {
  dailyTargetView(dailyLinkTarget(dailyDate(),difficulty,ui.state.catalogueRelease),true);
}
const versions = target => `<p class="daily-versions">${esc(c.dailyCatalogue(target.catalogueRelease))}<br>${esc(c.dailyLink.rules(target.version,target.rulesVersion,target.opponentPolicy))}</p>`;
export function dailyTargetView(target, today = false) {
  ui.dailyTarget = target;
  ui.dailyToday = today;
  ui.dailyConfirmation = null;
  const decision = dailyLinkDecision(target,ui.state,ui.career);
  if (decision.status === 'invalid') {
    modal(`<h2 id="dialog-title">${c.dailyTitle}</h2><p class="dialog-lead">${c.dailyLink.invalid}</p><button class="secondary-button" data-action="close">${c.keep}</button>`);
    return;
  }
  const {date,difficulty} = target, seed = dailySeed(date,difficulty);
  const heading = `<h2 id="dialog-title">${c.dailyTitle}</h2>${today ? difficultySelect('daily-difficulty',difficulty) : `<p>${d.names[difficulty]}</p>`}<p class="daily-stamp">${esc(decision.status === 'mismatch' ? c.dailyLink.date(date) : c.dailyLabel(date,seed))}</p>`;
  if (decision.status === 'mismatch') {
    modal(`${heading}<p class="dialog-lead">${c.dailyLink.mismatch}</p><h3>${c.dailyLink.requested}</h3>${versions(target)}<h3>${c.dailyLink.loaded}</h3>${versions(dailyLinkTarget(date,difficulty,ui.state.catalogueRelease))}<button class="secondary-button" data-action="close">${c.keep}</button>`);
    return;
  }
  const {recorded} = decision;
  const startLabel = today ? c.startDaily : c.dailyLink.start;
  const replayLabel = today ? c.replayDaily : c.dailyLink.replay;
  modal(`${heading}${versions(target)}
    <p class="dialog-lead">${c.dailyHelp}</p><p>${d.daily}</p><p>${recorded ? `${c.recorded}: ${c.dailyResult(recorded)}` : today ? c.noDaily : c.dailyLink.noResult}</p>
    <button class="primary-button" data-action="daily-confirm">${recorded ? replayLabel : startLabel} →</button>
    <button class="text-button" data-action="share-daily-view">${c.dailyLink.copy} ↗</button>`);
}
export function openDailyLink() {
  const target = decodeDailyLink(location.href);
  if (!target) return;
  dailyTargetView(target);
  // Consume the invitation so reloading a resumed run does not prompt again.
  history.replaceState(history.state,'',location.pathname + location.search);
}
export function confirmDaily(confirmed = false) {
  const target = ui.dailyTarget;
  if (confirmed && (ui.dailyConfirmation?.target !== target || ui.dailyConfirmation?.state !== ui.state)) return;
  const decision = dailyLinkDecision(target,ui.state,ui.career,confirmed);
  if (decision.status === 'invalid' || decision.status === 'mismatch') {
    dailyTargetView(target);
    return;
  }
  if (decision.status === 'confirm') {
    ui.dailyConfirmation = {target,state:ui.state};
    modal(`<h2 id="dialog-title">${ui.dailyToday ? c.replaceDaily : c.dailyLink.replace}</h2><p class="daily-stamp">${esc(c.dailyLabel(target.date,dailySeed(target.date,target.difficulty)))} · ${d.names[target.difficulty]}</p><p class="dialog-lead">${c.replaceHelp}</p>
      <button class="primary-button" data-action="daily-start">${ui.dailyToday ? c.startDaily : c.dailyLink.start} →</button>
      <button class="secondary-button" data-action="close">${c.keep}</button>`);
    return;
  }
  ui.dailyConfirmation = null;
  return target;
}
