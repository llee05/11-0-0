// Read-only reference views. Catalogue observations and saved players stay immutable.
import {copy} from './content.js';

const esc = value => String(value ?? '').replace(/[&<>"']/g, c =>
  ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const validDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;

export function ratingHistory(player, editions = []) {
  // An archived edition can survive catalogue changes. Include it only when its ID
  // is absent; never invent an era adjustment for records that stored source Elo only.
  const candidates = editions.some(p => p.id === player.id) ? editions : [...editions, player];
  const seen = new Set();
  return candidates.filter(p => p.personId === player.personId && validDate(p.source?.date) &&
    Number.isInteger(p.rawRating) && p.rawRating > 0 && Number.isInteger(p.rating) && p.rating > 0)
    .slice().sort((a, b) => a.source.date.localeCompare(b.source.date) ||
      Number(b.id === player.id) - Number(a.id === player.id) || a.id.localeCompare(b.id))
    .filter(p => {
      const key = JSON.stringify([p.source.date, !!p.estimated, p.rawRating, p.rating]);
      if (seen.has(key)) return false;
      seen.add(key); return true;
    }).map(p => ({id: p.id, date: p.source.date, time: Date.parse(p.source.date),
      rawRating: p.rawRating, rating: p.rating, estimated: !!p.estimated, source: p.source.url}));
}

export function ratingPlot(points) {
  if (!points.length) return null;
  const times = points.map(p => p.time), ratings = points.flatMap(p => [p.rawRating, p.rating]);
  const first = Math.min(...times), last = Math.max(...times);
  const min = Math.floor((Math.min(...ratings) - 25) / 50) * 50;
  const max = Math.ceil((Math.max(...ratings) + 25) / 50) * 50;
  return {min, max, points: points.map(p => ({...p,
    x: first === last ? 198 : 52 + (p.time - first) / (last - first) * 292,
    rawY: 182 - (p.rawRating - min) / (max - min) * 160,
    gameY: 182 - (p.rating - min) / (max - min) * 160,
  }))};
}

export function ratingHistoryMarkup(player, editions = []) {
  const points = ratingHistory(player, editions);
  // A single observation cannot describe a rating history.
  if (new Set(points.map(p => p.date)).size < 2) return '';
  const c = copy.playerRecords, plot = ratingPlot(points), first = points[0], last = points.at(-1);
  const number = n => n.toFixed(2);
  const lines = [false, true].flatMap(estimated => {
    const series = plot.points.filter(p => p.estimated === estimated);
    if (!series.length) return [];
    return ['raw', 'game'].map(kind => `<polyline class="rating-${kind}" points="${series.map(p => `${number(p.x)},${number(p[kind === 'raw' ? 'rawY' : 'gameY'])}`).join(' ')}"/>`);
  }).join('');
  const ticks = [plot.min, (plot.min + plot.max) / 2, plot.max].map(value => {
    const y = number(182 - (value - plot.min) / (plot.max - plot.min) * 160);
    return `<line class="rating-grid" x1="52" x2="344" y1="${y}" y2="${y}"/><text x="42" y="${number(Number(y) + 4)}" text-anchor="end">${value}</text>`;
  }).join('');
  const selected = points.find(p => p.id === player.id);
  return `<h3>${c.ratings}</h3><p class="bio-note">${c.historyNote}</p>
    <figure class="rating-history"><figcaption>${esc(c.range(points.length, first.date, last.date))}</figcaption>
    <svg viewBox="0 0 360 220" role="img" aria-label="${esc(c.graphLabel(player.name))}">
    <desc>${esc(c.sourceRating)}; ${esc(c.gameRating)}. ${esc(c.historyNote)}</desc>
    ${ticks}${lines}${plot.points.map(p => `<circle class="rating-raw-point" cx="${number(p.x)}" cy="${number(p.rawY)}" r="3"><title>${esc(c.point(p.date, p.rawRating, p.rating))}</title></circle><circle class="rating-game-point" cx="${number(p.x)}" cy="${number(p.gameY)}" r="3"><title>${esc(c.point(p.date, p.rawRating, p.rating))}</title></circle>`).join('')}
    ${plot.points.filter(p => p.id === selected?.id).map(p => `<circle class="rating-selected" cx="${number(p.x)}" cy="${number(p.gameY)}" r="7"/>`).join('')}
    <text x="52" y="210">${first.date.slice(0, 4)}</text><text x="344" y="210" text-anchor="end">${last.date.slice(0, 4)}</text></svg>
    <div class="rating-legend"><span class="rating-source-key">${c.sourceRating}</span><span class="rating-game-key">${c.gameRating}</span>${selected ? `<span class="rating-selected-key">${c.selected}</span>` : ''}</div></figure>
    <p class="bio-note">${c.gameNote}</p>${points.some(p => p.estimated) ? `<p class="bio-note">${c.estimateNote}</p>` : ''}
    <details class="rating-observations"><summary>${c.observations}</summary><div class="rating-table-scroll" tabindex="0" role="region" aria-label="${c.observations}"><table>
    <thead><tr><th scope="col">${c.date}</th><th scope="col">${c.sourceRating}</th><th scope="col">${c.gameRating}</th><th scope="col">${c.basis}</th></tr></thead>
    <tbody>${points.map(p => `<tr${p.id === selected?.id ? ' class="rating-opened"' : ''}><th scope="row">${esc(p.date)}${p.id === selected?.id ? ` · ${c.selected}` : ''}</th><td>${p.rawRating}</td><td>${p.rating}</td><td>${esc(p.estimated ? c.estimate : c.fide)}${/^https?:\/\//.test(p.source) ? ` · <a href="${esc(p.source)}" target="_blank" rel="noopener noreferrer">${copy.biography.source} ↗</a>` : ''}</td></tr>`).join('')}</tbody></table></div></details>`;
}

export function notableGamesFor(personId) {
  return copy.playerRecords.notableGames.filter(g => g.white.id === personId || g.black.id === personId);
}

export function notableGamesMarkup(personId) {
  const games = notableGamesFor(personId), c = copy.playerRecords;
  if (!games.length) return '';
  return `<h3>${c.games}</h3><p class="bio-note">${c.gamesNote}</p><div class="notable-games">${games.map(g =>
    `<article><h4>${esc(g.event)} · ${g.year} · ${esc(c.gameNumber(g.round))}</h4>
    <p>${c.white}: ${esc(g.white.name)}<br>${c.black}: ${esc(g.black.name)}</p>
    <p>${c.result}: <strong>${esc(g.result)}</strong></p>
    <div class="bio-source-links">${g.sources.map((url, i) => `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${copy.biography.source} ${i + 1} ↗</a>`).join(' · ')}</div></article>`).join('')}</div>`;
}
