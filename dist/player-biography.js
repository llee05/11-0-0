// Sourced reference content and markup. No simulation or browser state.
import { PLAYER_BIOS } from './player-bios-data.js';
import { copy } from './content.js';
import {ratingHistoryMarkup, ratingHistory, notableGamesFor, notableGamesMarkup} from './player-records.js';

const esc = value => String(value ?? '').replace(/[&<>"']/g, c =>
  ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fact = (label, value) => `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`;
const sourceLinks = sources => sources.filter(url => /^https?:\/\//.test(url)).map((url, i) =>
  `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${copy.biography.source} ${i + 1} ↗</a>`).join(' · ');
const references = sources => `<details class="bio-citations"><summary>${copy.biography.sources}</summary>${sourceLinks(sources)}</details>`;
const sourced = field => `${esc(field.text)}${references(field.sources)}`;
const paragraphs = text => text.split(/\n\s*\n/u).filter(p => p.trim()).map(p => `<p>${esc(p)}</p>`).join('');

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
  reference.rating = player.baseRating ?? (Object.hasOwn(player, 'performance') ? undefined : player.rating);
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
  const styleContext = copy.playerRecords.styles[player.personId];
  const games = notableGamesFor(player.personId);
  const history = ratingHistoryMarkup(player, editions);
  const earlier = bio?.olympiads?.filter(o => o.year < player.year) || [];
  const field = (key, title) => bio?.[key] ? `<section><h3>${esc(title)}</h3>${paragraphs(bio[key].text)}${references(bio[key].sources)}</section>` : '';
  const achievements = bio?.achievements?.length ? `<ul>${bio.achievements.map(a => `<li>${sourced(a)}</li>`).join('')}</ul>` : '';
  const sourceGroups = [
    [copy.biography.editionScope, [player.source?.url].filter(Boolean)],
    ...(peak ? [[copy.biography.publishedPeak, peak.sources]] : highest ? [[copy.biography.highestSampled, [highest.source.url]]] : []),
    ...['biography', 'style', 'openings'].filter(key => bio?.[key]).map(key =>
      [copy.biography[{biography: 'career', style: 'style', openings: 'openings'}[key]], bio[key].sources]),
    ...(styleContext ? [[copy.playerRecords.styleContext, styleContext.sources]] : []),
    ...games.map(g => [`${g.event} · ${g.year} · ${copy.playerRecords.gameNumber(g.round)}`, g.sources]),
    ...(history ? [[copy.playerRecords.ratings, ratingHistory(player, editions).map(p => p.source).filter(Boolean)]] : []),
    ...(bio?.achievements || []).map(a => [a.text, a.sources]),
    ...earlier.map(o => [o.year + ' · ' + o.text, o.sources]),
    ...(bio?.birthDate && age !== null && age !== false ? [[copy.biography.birthSource, bio.birthDate.sources]] : []),
    ...(bio?.fullName ? [[copy.biography.nameSource, bio.fullName.sources]] : []),
  ];
  const allSources = [...new Set(sourceGroups.flatMap(([, sources]) => sources))];
  const keySources = `<h3>${copy.biography.keySources}</h3><div class="bio-source-links">${sourceLinks(allSources.slice(0, 2))}</div>
    ${allSources.length > 2 ? `<details class="bio-more-sources"><summary>${copy.biography.moreSources} (${allSources.length - 2})</summary>${sourceLinks(allSources.slice(2))}</details>` : ''}`;
  const overview = `${bio?.biography ? `<span class="bio-scope">${copy.biography.careerScope}</span><h3>${copy.biography.career}</h3>
    <div class="bio-narrative">${paragraphs(bio.biography.text)}${references(bio.biography.sources)}</div>` : `<h3>${copy.biography.editionRecord}</h3>`}
    <div class="bio-overview-grid">${achievements ? `<section><h3>${copy.biography.achievements}</h3>${achievements}</section>` : ''}<section>${keySources}</section></div>`;
  const sections = [
    ['overview', bio?.biography ? copy.biography.career : copy.biography.editionRecord, overview],
    ...(bio?.style || bio?.openings || styleContext ? [['style', copy.biography.style, `<span class="bio-scope">${copy.biography.careerScope}</span>${field('style', copy.biography.style)}${styleContext ? `<section><h3>${copy.playerRecords.styleContext}</h3>${paragraphs(styleContext.text)}${references(styleContext.sources)}</section>` : ''}${field('openings', copy.biography.openings)}`]] : []),
    ...(history ? [['ratings', copy.playerRecords.ratings, `<span class="bio-scope">${copy.playerRecords.historyScope}</span>${history}`]] : []),
    ...(games.length ? [['games', copy.playerRecords.games, `<span class="bio-scope">${copy.biography.careerScope}</span>${notableGamesMarkup(player.personId)}`]] : []),
    ...(earlier.length ? [['olympiads', `${copy.biography.olympiadTab} (${earlier.length})`, `<span class="bio-scope">${copy.biography.editionScope} · ${esc(date || player.year)}</span><h3>${copy.biography.olympiads}</h3><ul>${earlier.map(o => `<li>${o.year} · ${sourced(o)}</li>`).join('')}</ul>`]] : []),
    ...(achievements ? [['achievements', copy.biography.achievementsTab, `<span class="bio-scope">${copy.biography.careerScope}</span><h3>${copy.biography.achievements}</h3>${achievements}`]] : []),
    ['sources', copy.biography.sources, `<h3>${copy.biography.sources}</h3>${sourceGroups.map(([label, sources]) => `<section class="bio-source-group"><h4>${esc(label)}</h4>${sourceLinks(sources)}</section>`).join('')}`],
  ];
  return `<div class="bio-sheet"><header class="bio-heading"><div class="bio-identity">${photo
    ? `<img class="bio-portrait" src="./${esc(photo.path)}" width="104" height="130" alt="${esc(bio.fullName?.text || player.name)}">`
    : `<span class="bio-portrait player-initials" aria-hidden="true">${esc(initials(player.name))}</span>`}
    <div><span class="section-number">${esc(copy.biography.player)}</span><h2 id="player-dialog-title">${esc(bio?.fullName?.text || player.name)}</h2>
    <p>${esc(player.flag)} ${esc(player.federation || copy.biography.legends)}${player.title ? ` · ${esc(player.title)}` : ''}</p></div></div>
    <dl class="bio-stats">${fact(copy.biography.edition, date || player.year)}${age !== null && age !== false ? fact(copy.biography.age, age) : ''}
    ${fact(player.estimated ? copy.biography.estimate : copy.biography.fide, player.rawRating)}
    ${peak ? fact(copy.biography.publishedPeak, peak.value + ' · ' + peak.date) : highest ? fact(copy.biography.highestSampled, highest.rawRating + ' · ' + highest.source.date) : ''}</dl></header>
    <details class="bio-edition-note" open><summary>${copy.biography.editionScope}</summary><p class="bio-note">${esc(copy.biography.snapshotNote)} ${sourceLinks([player.source?.url].filter(Boolean))}</p>
    ${!peak && highest ? `<details class="bio-rating-note"><summary>${copy.biography.highestSampled}</summary><p class="bio-note">${esc(copy.biography.peakNote)} ${sourceLinks([highest.source.url])}</p></details>` : ''}</details>
    <div class="bio-layout"><div class="bio-navigation" role="tablist" aria-label="${copy.biography.navigation}" aria-orientation="vertical">${sections.map(([id, label], i) =>
      `<button type="button" role="tab" id="bio-tab-${id}" data-bio-tab="${id}" aria-controls="bio-panel-${id}" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}">${esc(label)}</button>`).join('')}</div>
    <div class="bio-panels">${sections.map(([id, , body], i) => `<div role="tabpanel" class="bio-panel" id="bio-panel-${id}" aria-labelledby="bio-tab-${id}" tabindex="0"${i ? ' hidden' : ''}>${body}</div>`).join('')}</div></div>
    ${photo ? `<p class="bio-credit">${esc(copy.biography.photo)} ${esc(photo.author)} · <a href="${esc(photo.licenceUrl)}" target="_blank" rel="noopener noreferrer">${esc(photo.licence)}</a> · <a href="${esc(photo.source)}" target="_blank" rel="noopener noreferrer">${copy.biography.original} ↗</a> · ${esc(photo.changes)}</p>` : ''}
    </div>`;
}

// Own native dialog keeps planning/reference dialogs and their focus intact.
export function biographyDialog(dialog, content, lookup, render) {
  let trigger = null;
  const mobile = dialog.ownerDocument?.defaultView.matchMedia('(max-width: 760px)');
  const orient = () => {
    content.querySelector('[role="tablist"]')?.setAttribute('aria-orientation', mobile?.matches ? 'horizontal' : 'vertical');
    const note = content.querySelector('.bio-edition-note');
    if (note) note.open = !mobile?.matches;
  };
  mobile?.addEventListener('change', orient);
  const selectTab = tab => {
    for (const item of content.querySelectorAll('[data-bio-tab]')) {
      const selected = item === tab;
      item.setAttribute('aria-selected', String(selected));
      item.tabIndex = selected ? 0 : -1;
      content.querySelector(`#${item.getAttribute('aria-controls')}`).hidden = !selected;
    }
    const panels = content.querySelector('.bio-panels');
    if (panels) panels.scrollTop = 0;
    tab.focus({preventScroll: true});
    // Keep the selected mobile tab visible without moving the dialog's header.
    const list = tab.parentElement;
    if (list.scrollWidth > list.clientWidth) list.scrollLeft = tab.offsetLeft - list.offsetLeft - 8;
  };
  dialog.addEventListener('keydown', event => {
    const tab = event.target.closest('[data-bio-tab]');
    if (!tab) return;
    const vertical = tab.parentElement.getAttribute('aria-orientation') === 'vertical';
    const previous = vertical ? 'ArrowUp' : 'ArrowLeft', next = vertical ? 'ArrowDown' : 'ArrowRight';
    if (![previous, next, 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const tabs = [...content.querySelectorAll('[data-bio-tab]')];
    const index = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 :
      (tabs.indexOf(tab) + (event.key === next ? 1 : -1) + tabs.length) % tabs.length;
    selectTab(tabs[index]);
  });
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
    else if (event.target.closest('[data-bio-tab]')) selectTab(event.target.closest('[data-bio-tab]'));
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
    if (mobile) orient();
    dialog.showModal();
    dialog.scrollTop = 0;
    content.scrollTop = 0;
    content.querySelector('[data-bio-close]').focus({preventScroll: true});
  };
}
