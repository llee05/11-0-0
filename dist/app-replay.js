// Career and tournament-format views. Browser persistence stays in app-storage.
import {DIFFICULTIES,difficultyId} from './tournament-difficulties.js';
import {copy} from './content.js';
import {ui} from './app-state.js';
import {CATALOGUE} from './engine.js';
import {esc} from './app-markup.js';
import {modal} from './app-ui.js';
import {careerStats,ACHIEVEMENTS} from './career.js';
import {FORMATS,formatById} from './tournament-formats.js';
const c = copy.replay, d = copy.difficulty;
export const difficultySelect = (id,selected) => `<label for="${id}">${id==='tournament-difficulty'?d.label:d.records}</label><select id="${id}" ${ui.busy||(id==='tournament-difficulty'&&ui.state.ranked)?'disabled':''}>${DIFFICULTIES.map(value=>`<option value="${value}" ${value===selected?'selected':''}>${d.names[value]}</option>`).join('')}</select>`;
export const recordsDifficulty = () => ui.recordDifficulty ?? difficultyId(ui.state.difficulty);

export function replayControls() {
  const format = formatById(ui.state.format), difficulty = difficultyId(ui.state.difficulty);
  return `<section class="replay-controls" aria-label="${c.format}"><label for="tournament-format">${c.format}</label><select id="tournament-format" ${ui.busy||ui.state.ranked ? 'disabled' : ''}>${FORMATS.map(f=>
      `<option value="${f.id}" ${f.id === format.id ? 'selected' : ''}>${c.formats[f.id]}</option>`).join('')}</select>
    ${difficultySelect('tournament-difficulty',difficulty)}
    <details class="format-notes"><summary>${c.fieldSize(format.teams,format.rounds)}</summary>
    <p>${d.notes[difficulty]} ${d.shared}</p><p>${c.formatNotes[format.id]} <a href="${format.source.url}" target="_blank" rel="noopener">${c.basis} ↗</a></p>
    <p>${copy.draft.poolSize(CATALOGUE.countrySnapshotCount.toLocaleString(), CATALOGUE.legendCount)}</p></details></section>`;
}
export function tournamentStamp() {
  const f = formatById(ui.state.tournament?.format);
  return `<p class="format-stamp">${c.formats[f.id]} · ${d.names[difficultyId(ui.state.tournament?.difficulty)]}</p>`;
}
export function careerView() {
  const difficulty=recordsDifficulty(), stats = careerStats(ui.career,difficulty);
  const record = r => `${r.w}–${r.d}–${r.l}`;
  modal(`<h2 id="dialog-title">${c.career}</h2>${difficultySelect("career-difficulty",difficulty)}<p class="dialog-lead">${c.careerHelp}</p>${ui.careerNotice ? `<p role="status">${esc(ui.careerNotice)}</p>` : ''}
    <div class="career-metrics"><div><span>${c.played}</span><strong>${stats.played}</strong></div><div><span>${c.won}</span><strong>${stats.won}</strong></div>
    <div><span>${c.matches}</span><strong>${record(stats.matches)}</strong></div><div><span>${c.boards}</span><strong>${record(stats.boards)}</strong></div></div><p>${c.recordOrder}</p>
    ${stats.played ? '' : `<p>${c.noCareer}</p>`}<h3>${c.best}</h3><div class="career-best">${FORMATS.map(f=>
      `<p><strong>${c.formats[f.id]}</strong><br>${stats.best[f.id] ? c.bestResult(stats.best[f.id]) : c.noBest}</p>`).join('')}</div>
    <h3>${c.achievements}</h3><div class="career-awards">${ACHIEVEMENTS.map(id=>{
      const date = stats.achievements[id];
      return `<article class="${date ? 'earned' : ''}"><h4>${c.awards[id][0]}</h4><p>${c.awards[id][1]}</p><small>${date ? c.earned(esc(date.slice(0,10))) : c.locked}</small></article>`;
    }).join('')}</div>`,true);
}
