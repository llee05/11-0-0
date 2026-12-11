// Career and daily-challenge views. Browser persistence stays in app-storage.
import {copy} from './content.js';
import {ui} from './app-state.js';
import {esc} from './app-markup.js';
import {modal} from './app-ui.js';
import {careerStats,ACHIEVEMENTS} from './career.js';
import {dailyDate,dailySeed} from './daily-challenge.js';
import {FORMATS,formatById} from './tournament-formats.js';
const c = copy.replay;
export function replayControls() {
  const challenge = ui.state.challenge, format = formatById(ui.state.format);
  return `<section class="replay-controls" aria-label="${c.format}">${challenge
    ? `<p class="daily-stamp">${esc(c.dailyLabel(challenge.date,challenge.seed))}</p>`
    : `<label for="tournament-format">${c.format}</label><select id="tournament-format" ${ui.busy ? 'disabled' : ''}>${FORMATS.map(f=>
      `<option value="${f.id}" ${f.id === format.id ? 'selected' : ''}>${c.formats[f.id]}</option>`).join('')}</select>`
  }<p>${c.formatNotes[format.id]} <a href="${format.source.url}" target="_blank" rel="noopener">${c.basis} ↗</a></p>
    <div class="replay-links"><button class="text-button" data-action="daily">${c.daily} ↗</button><button class="text-button" data-action="career">${c.career} ↗</button></div></section>`;
}
export function tournamentStamp() {
  const f = formatById(ui.state.tournament?.format);
  return `<p class="format-stamp">${c.formats[f.id]}${ui.state.challenge ? ` · ${esc(c.dailyLabel(ui.state.challenge.date,ui.state.challenge.seed))}` : ''}</p>`;
}
export function careerView() {
  const stats = careerStats(ui.career);
  const record = r => `${r.w}–${r.d}–${r.l}`;
  modal(`<h2 id="dialog-title">${c.career}</h2><p class="dialog-lead">${c.careerHelp}</p>${ui.careerNotice ? `<p role="status">${esc(ui.careerNotice)}</p>` : ''}
    <div class="career-metrics"><div><span>${c.played}</span><strong>${stats.played}</strong></div><div><span>${c.won}</span><strong>${stats.won}</strong></div>
    <div><span>${c.matches}</span><strong>${record(stats.matches)}</strong></div><div><span>${c.boards}</span><strong>${record(stats.boards)}</strong></div></div><p>${c.recordOrder}</p>
    ${stats.played ? '' : `<p>${c.noCareer}</p>`}<h3>${c.best}</h3><div class="career-best">${FORMATS.map(f=>
      `<p><strong>${c.formats[f.id]}</strong><br>${stats.best[f.id] ? c.bestResult(stats.best[f.id]) : c.noBest}</p>`).join('')}</div>
    <h3>${c.achievements}</h3><div class="career-awards">${ACHIEVEMENTS.map(id=>{
      const date = stats.achievements[id];
      return `<article class="${date ? 'earned' : ''}"><h4>${c.awards[id][0]}</h4><p>${c.awards[id][1]}</p><small>${date ? c.earned(esc(date.slice(0,10))) : c.locked}</small></article>`;
    }).join('')}</div><h3>${c.dailyHistory}</h3>${ui.career.records.some(r=>r.daily) ? `<div class="daily-results">${ui.career.records.filter(r=>r.daily).slice().reverse().map(r=>
      `<p><strong>${esc(c.dailyLabel(r.daily.date,r.seed))}</strong><br>${c.dailyResult(r)}</p>`).join('')}</div>` : `<p>${c.noDailyHistory}</p>`}
    <button class="secondary-button" data-action="daily">${c.daily} ↗</button>`,true);
}
export function dailyView() {
  const date = dailyDate(), seed = dailySeed(date), recorded = ui.career.records.find(r=>r.daily?.date === date);
  modal(`<h2 id="dialog-title">${c.dailyTitle}</h2><p class="daily-stamp">${esc(c.dailyLabel(date,seed))}</p><p>${esc(c.dailyCatalogue(ui.state.catalogueRelease))}</p>
    <p class="dialog-lead">${c.dailyHelp}</p><p>${recorded ? `${c.recorded}: ${c.dailyResult(recorded)}` : c.noDaily}</p>
    <button class="primary-button" data-action="daily-confirm" data-date="${date}">${recorded ? c.replayDaily : c.startDaily} →</button>`);
}
export function confirmDaily(date) {
  if (ui.state.squad.some(Boolean) || ui.state.offer || ui.state.phase !== 'draft') {
    modal(`<h2 id="dialog-title">${c.replaceDaily}</h2><p class="dialog-lead">${c.replaceHelp}</p>
      <button class="primary-button" data-action="daily-start" data-date="${esc(date)}">${c.startDaily} →</button>
      <button class="secondary-button" data-action="close">${c.keep}</button>`);
    return;
  }
  return true;
}
