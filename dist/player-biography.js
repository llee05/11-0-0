// Sourced reference content and markup. No simulation or browser state.
import { PLAYER_BIOS } from './player-bios-data.js';
import { copy } from './content.js';

const esc = value => String(value ?? '').replace(/[&<>"']/g, c =>
  ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fact = (label, value) => `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`;
const sourceLinks = sources => sources.filter(url => /^https?:\/\//.test(url)).map((url, i) =>
  `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${copy.biography.source} ${i + 1} ↗</a>`).join(' · ');
const sourced = field => `${esc(field.text)} <small class="bio-citations">${sourceLinks(field.sources)}</small>`;

export function initials(name) {
  return String(name).trim().split(/\s+/u).filter(Boolean).slice(0, 2).map(s => [...s][0]).join('');
}
export function biographyFor(player, locale = 'en') {
  return PLAYER_BIOS.players[player.personId]?.[locale] ?? null;
}
export function playerName(player, portrait = false) {
  if (!player?.id) return esc(player?.name);
  const photo = biographyFor(player)?.portrait;
  const reference = Object.fromEntries(['id', 'personId', 'name', 'flag', 'federation', 'title', 'year', 'rawRating', 'estimated', 'source'].map(key => [key, player[key]]));
  return `<button type="button" class="player-name${portrait ? ' player-identity' : ''}" data-action="player-bio" data-id="${esc(player.id)}" data-player="${esc(JSON.stringify(reference))}" aria-label="${esc(copy.biography.open + ' ' + player.name)}">${portrait
    ? photo ? `<img class="player-thumb" src="./${esc(photo.path)}" width="36" height="44" alt="" loading="lazy">`
      : `<span class="player-thumb player-initials" aria-hidden="true">${esc(initials(player.name))}</span>`
    : ''}<span>${esc(player.name)}</span></button>`;
}

export function ageOn(birthDate, date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate || '') || !/^\d{4}-\d{2}-\d{2}$/.test(date || '')) return null;
  const age = Number(date.slice(0, 4)) - Number(birthDate.slice(0, 4)) - (date.slice(5) < birthDate.slice(5) ? 1 : 0);
  return age >= 0 ? age : null;
}

export function biographyMarkup(player, editions = []) {
  const bio = biographyFor(player), date = player.source?.date;
  const age = (!bio?.deathDate || date <= bio.deathDate.value) && ageOn(bio?.birthDate?.value, date);
  const observed = editions.filter(p => p.personId === player.personId && p.estimated === player.estimated &&
    p.source?.date <= date && Number.isInteger(p.rawRating));
  const highest = observed.sort((a, b) => b.rawRating - a.rawRating || a.source.date.localeCompare(b.source.date))[0];
  const peak = !player.estimated && bio?.peakRating?.date <= date ? bio.peakRating : null;
  const photo = bio?.portrait;
  const earlier = bio?.olympiads?.filter(o => o.year < player.year) || [];
  const field = (key, title) => bio?.[key] ? `<section><h3>${esc(title)}</h3><p>${sourced(bio[key])}</p></section>` : '';
  return `<div class="bio-sheet"><header class="bio-heading">${photo
    ? `<img class="bio-portrait" src="./${esc(photo.path)}" width="88" height="110" alt="${esc(bio.fullName?.text || player.name)}">`
    : `<span class="bio-portrait player-initials" aria-hidden="true">${esc(initials(player.name))}</span>`}
    <div><span class="section-number">${esc(copy.biography.player)}</span><h2 id="player-dialog-title">${esc(bio?.fullName?.text || player.name)}</h2>
    <p>${esc(player.flag)} ${esc(player.federation || copy.biography.legends)}${player.title ? ` · ${esc(player.title)}` : ''}</p></div></header>
    <dl class="bio-stats">${fact(copy.biography.edition, date || player.year)}${age !== null && age !== false ? fact(copy.biography.age, age) : ''}
    ${fact(player.estimated ? copy.biography.estimate : copy.biography.fide, player.rawRating)}
    ${peak ? fact(copy.biography.publishedPeak, peak.value + ' · ' + peak.date) : highest ? fact(copy.biography.highestSampled, highest.rawRating + ' · ' + highest.source.date) : ''}</dl>
    <p class="bio-note">${esc(copy.biography.snapshotNote)} ${sourceLinks([player.source?.url].filter(Boolean))}</p>
    ${peak ? `<p class="bio-note">${sourceLinks(peak.sources)}</p>` : highest ? `<p class="bio-note">${esc(copy.biography.peakNote)} ${sourceLinks([highest.source.url])}</p>` : ''}
    ${bio?.biography ? `<section><h3>${copy.biography.career}</h3><p>${sourced(bio.biography)}</p></section>` : ''}
    ${field('style', copy.biography.style)}${field('openings', copy.biography.openings)}
    ${earlier.length ? `<details class="bio-olympiads"><summary>${copy.biography.olympiads} (${earlier.length})</summary><ul>${earlier.map(o => `<li>${o.year} · ${sourced(o)}</li>`).join('')}</ul></details>` : ''}
    ${bio?.achievements?.length ? `<section><h3>${copy.biography.achievements}</h3><ul>${bio.achievements.map(a => `<li>${sourced(a)}</li>`).join('')}</ul></section>` : ''}
    ${photo ? `<p class="bio-credit">${esc(copy.biography.photo)} ${esc(photo.author)} · <a href="${esc(photo.licenceUrl)}" target="_blank" rel="noopener noreferrer">${esc(photo.licence)}</a> · <a href="${esc(photo.source)}" target="_blank" rel="noopener noreferrer">${copy.biography.original} ↗</a> · ${esc(photo.changes)}</p>` : ''}
    ${bio?.birthDate && age !== null && age !== false ? `<p class="bio-note">${copy.biography.birthSource} ${sourceLinks(bio.birthDate.sources)}</p>` : ''}
    ${bio?.fullName ? `<p class="bio-note">${copy.biography.nameSource} ${sourceLinks(bio.fullName.sources)}</p>` : ''}
    </div>`;
}

// Own native dialog keeps planning/reference dialogs and their focus intact.
export function biographyDialog(dialog, content, lookup, render) {
  let trigger = null;
  dialog.addEventListener('close', () => {
    if (trigger?.isConnected) trigger.focus({preventScroll: true});
    trigger = null;
  });
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    dialog.close();
  });
  dialog.addEventListener('click', event => {
    if (event.target.closest('[data-bio-close]')) dialog.close();
    else if (event.target === dialog) {
      const r = dialog.getBoundingClientRect();
      if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.close();
    }
  });
  return (id, opener) => {
    const player = lookup(id);
    if (!player || dialog.open) return;
    trigger = opener;
    content.innerHTML = `<button type="button" class="dialog-close" data-bio-close aria-label="${esc(copy.biography.close)}">×</button>${render(player)}`;
    dialog.showModal();
    dialog.scrollTop = 0;
    content.querySelector('[data-bio-close]').focus({preventScroll: true});
  };
}
