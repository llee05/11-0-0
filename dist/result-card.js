// Shareable result cards derived only from a completed report (HISTORY_VERSION 1).
// Pure data and SVG markup: no DOM, storage, clock or network access.
import {copy} from './content.js';
import {difficultyId} from './tournament-difficulties.js';
import {tournamentStory, tournamentReview, titleDetails} from './tournament-story.js';

export const RESULT_CARD_VERSION = 1;
export const CARD_WIDTH = 1080;
export const CARD_HEIGHT = 1350;

const half = n => (n === 0.5 ? '½' : String(n).replace('.5', '½'));
const xml = value => String(value).replace(/[&<>"']/g, c =>
  ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c]);
const percent = chance => Math.round(chance * 100) || '<1';
const ownBoard = (match, board) => (match.a === 'YOU' ? board.a : board.b);

function notableBoards(run, story, review) {
  const notable = [];
  const leader = story.players[0];
  notable.push({kind: 'top-scorer', round: null, board: null, playerId: leader.id, opponent: null,
    result: leader.points, games: leader.games});
  if (story.upset) {
    const match = run.rounds[story.upset.round - 1].match;
    notable.push({kind: 'upset', round: story.upset.round, board: story.upset.board,
      playerId: ownBoard(match, match.boards[story.upset.board - 1]).id, opponent: story.upset.opponent,
      result: 1, chance: story.upset.win});
  }
  const clincher = review.clincher;
  // A board that settled a narrow match: match wins first, then board wins, then the
  // lowest recorded win chance. Remaining ties use the earlier round.
  const decisive = review.decisive
    .filter(entry => entry.match !== 'loss' && entry.score > 0 && entry.round !== clincher?.round)
    .sort((a, b) => (a.match === 'win' ? 0 : 1) - (b.match === 'win' ? 0 : 1) || b.score - a.score ||
      (a.win ?? 1) - (b.win ?? 1) || a.round - b.round)[0];
  if (decisive) notable.push({kind: 'decisive', round: decisive.round, board: decisive.board,
    playerId: decisive.playerId, opponent: decisive.opponent, result: decisive.score,
    match: decisive.match, points: decisive.points});
  if (clincher) notable.push({kind: 'clincher', round: clincher.round, board: clincher.board,
    playerId: clincher.playerId, opponent: clincher.opponent, result: clincher.score, perfect: clincher.perfect});
  return notable;
}

export function resultCard(run) {
  const story = tournamentStory(run), review = tournamentReview(run, story);
  const title = titleDetails(run.standings);
  const totals = new Map(story.players.map(p => [p.id, p]));
  return {
    version: RESULT_CARD_VERSION,
    teamName: run.teamName,
    mode: run.mode,
    difficulty: difficultyId(run.difficulty),
    format: run.format ?? 'swiss',
    fieldSize: run.standings.length,
    rounds: run.rounds.length,
    rank: run.rank,
    summary: {...run.summary},
    perfect: !!title?.perfect,
    champion: run.rank === 1,
    titleMargin: title ? {margin: title.margin, runnerUp: title.runnerUp, breaker: title.breaker} : null,
    squad: run.squad.map(p => ({
      id: p.id, name: p.name, flag: p.flag,
      nation: p.offerKind === 'legends' ? copy.resultCard.legends : p.federation,
      year: p.year, rating: p.rating, rawRating: p.rawRating ?? null,
      trait: p.trait, traitName: p.trait ? p.traitInfo.name : null,
      score: totals.get(p.id)?.points ?? 0, games: totals.get(p.id)?.games ?? 0,
    })),
    notable: notableBoards(run, story, review),
    identity: {rulesVersion: run.rulesVersion, catalogueRelease: run.catalogueRelease, seed: run.seed},
  };
}

const nameOf = (card, id) => card.squad.find(p => p.id === id)?.name ?? '';

export function notableLine(card, entry) {
  const text = copy.resultCard, name = nameOf(card, entry.playerId);
  if (entry.kind === 'top-scorer') return text.topScorer(name, half(entry.result), entry.games);
  if (entry.kind === 'upset') return text.upset(entry.round, entry.board, name, entry.opponent, percent(entry.chance));
  const verb = text.verbs[entry.result](entry.opponent);
  if (entry.kind === 'clincher') return text.clincher(entry.round, entry.board, name, verb, entry.perfect);
  const score = `${half(entry.points)}–${half(4 - entry.points)}`;
  return text.decisive[entry.match](entry.round, entry.board, name, verb, score);
}

function headline(card) {
  const text = copy.resultCard, place = text.placeLine(text.ordinal(card.rank), card.fieldSize);
  return {
    record: text.recordLine(card.summary.w, card.summary.d, card.summary.l), place,
    banner: card.perfect ? text.perfect : card.champion ? text.champion : text.finish,
    margin: !card.titleMargin ? '' : card.titleMargin.margin
      ? text.margin(card.titleMargin.margin, card.titleMargin.runnerUp) : text.tiebreak(card.titleMargin.runnerUp),
    meta: copy.resultCard.textMeta(copy.difficulty.names[card.difficulty], copy.replay.formats[card.format],
      text.modes[card.mode]),
  };
}

// Plain text for clipboards and Web Share. The caller adds the link.
export function resultCardText(card, link = '') {
  const text = copy.resultCard, head = headline(card);
  return [
    text.heading,
    text.textSummary(card.teamName, head.record, head.place, card.summary.mp),
    head.meta,
    text.textSquad(card.squad.map(p => p.name).join(' · ')),
    ...card.notable.map(entry => notableLine(card, entry)),
    link && `${text.link} ${link}`,
  ].filter(Boolean).join('\n');
}

// Approximate Barlow Semi Condensed advance widths in ems. Strings estimated to
// exceed their box are compressed with textLength, so output depends only on the data.
const NARROW = /[ilj.,:;'!|ıf t()\[\]1·]/u, WIDE = /[mwMW@%—]/u;
export function textWidth(value, size) {
  let ems = 0;
  for (const c of String(value)) ems += NARROW.test(c) ? 0.26 : WIDE.test(c) ? 0.72 :
    /\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(c) ? 0.6 : /[A-Z0-9]/.test(c) ? 0.52 : 0.45;
  return ems * size;
}
function fitted(value, size, max, attributes = '') {
  const fit = textWidth(value, size) > max ? ` textLength="${max}" lengthAdjust="spacingAndGlyphs"` : '';
  return `<text font-size="${size}"${fit} ${attributes}>${xml(value)}</text>`;
}

const INK = '#263e53', MUTED = '#59584d', LINE = '#c7d3d4', EMPHASIS = '#264b73', WARM = '#645025';

export function resultCardSvg(card, {fontCss = ''} = {}) {
  const text = copy.resultCard, head = headline(card);
  const label = text.label(card.teamName, head.record, head.place);
  const stats = [
    [text.record, head.record, ''],
    [text.place, text.ordinal(card.rank), text.outOf(card.fieldSize)],
    [text.matchPoints, String(card.summary.mp), text.outOf(card.rounds * 2)],
    [text.boardPoints, half(card.summary.bp), text.outOf(card.rounds * 4)],
  ];
  const squad = card.squad.map((p, i) => {
    const y = 690 + i * 76;
    const edition = text.edition(p.nation, p.year, p.rating) + ` · ${p.traitName ?? text.noTrait}`;
    return `<g transform="translate(0 ${y})">` +
      `<text x="100" y="0" font-size="22" fill="${MUTED}" font-weight="600">${i === 4 ? text.reserve : `0${i + 1}`}</text>` +
      fitted(`${p.flag} ${p.name}`, 34, 620, `x="160" y="0" font-weight="600" fill="${INK}"`) +
      fitted(edition, 20, 640, `x="160" y="30" fill="${MUTED}"`) +
      `<text x="980" y="0" font-size="34" font-weight="700" fill="${EMPHASIS}" text-anchor="end">${xml(text.score(half(p.score), p.games))}</text>` +
      `<line x1="100" x2="980" y1="48" y2="48" stroke="${LINE}" stroke-width="1"/></g>`;
  }).join('');
  const notable = card.notable.slice(0, 4).map((entry, i) =>
    fitted(notableLine(card, entry), 24, 880, `x="100" y="${1130 + i * 36}" fill="${INK}"`)).join('');
  const identity = text.identity(card.identity.seed, card.identity.rulesVersion, String(card.identity.catalogueRelease).slice(0, 12));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${CARD_WIDTH} ${CARD_HEIGHT}" width="${CARD_WIDTH}" height="${CARD_HEIGHT}" role="img" aria-labelledby="result-card-title" class="result-card-svg">` +
    `<title id="result-card-title">${xml(label)}</title>` +
    `<style>${fontCss}.result-card-svg text{font-family:'Card Sans','Barlow Semi Condensed','Card Symbols','Scorebook Symbols','Card Flags','Scorebook Flags',Arial,sans-serif}</style>` +
    `<defs><pattern id="result-card-grid" width="24" height="24" patternUnits="userSpaceOnUse"><path d="M24 0H0V24" fill="none" stroke="#8aa2b2" stroke-opacity=".14" stroke-width="1"/></pattern></defs>` +
    `<rect width="${CARD_WIDTH}" height="${CARD_HEIGHT}" fill="#f7f0df"/><rect width="${CARD_WIDTH}" height="${CARD_HEIGHT}" fill="url(#result-card-grid)"/>` +
    `<rect width="36" height="${CARD_HEIGHT}" fill="#344a50"/><line x1="66" x2="66" y1="0" y2="${CARD_HEIGHT}" stroke="#b76250" stroke-opacity=".5" stroke-width="2"/>` +
    `<text x="100" y="96" font-size="54" font-weight="700" fill="${INK}" letter-spacing="-1">${xml(text.brand)}</text>` +
    `<text x="980" y="92" font-size="20" font-weight="600" fill="${MUTED}" letter-spacing="2" text-anchor="end">${xml(text.subtitle)}</text>` +
    `<line x1="100" x2="980" y1="124" y2="124" stroke="${INK}" stroke-width="3"/>` +
    fitted(card.teamName, 72, 880, `x="100" y="218" font-weight="600" fill="${INK}"`) +
    fitted(head.meta, 26, 880, `x="100" y="264" fill="${MUTED}"`) +
    `<text x="100" y="330" font-size="24" font-weight="600" letter-spacing="2" fill="${card.perfect ? WARM : EMPHASIS}">${xml(head.banner)}</text>` +
    (head.margin ? fitted(head.margin, 22, 880, `x="100" y="364" fill="${INK}"`) : '') +
    stats.map(([name, value, total], i) => {
      const x = 100 + i * 225;
      return `<g transform="translate(${x} 420)">${i ? `<line x1="-16" x2="-16" y1="-6" y2="118" stroke="${LINE}"/>` : ''}` +
        `<text y="12" font-size="18" fill="${MUTED}" letter-spacing="1">${xml(name)}</text>` +
        `<text y="92" font-size="${i ? 66 : 62}" font-weight="700" fill="${EMPHASIS}">${xml(value)}` +
        (total ? `<tspan font-size="26" font-weight="400" fill="${MUTED}" dx="8">${xml(total)}</tspan>` : '') + `</text></g>`;
    }).join('') +
    `<line x1="100" x2="980" y1="580" y2="580" stroke="${INK}" stroke-width="1"/>` +
    `<text x="100" y="634" font-size="20" font-weight="600" letter-spacing="2" fill="${MUTED}">${xml(text.squad)}</text>${squad}` +
    `<text x="100" y="1084" font-size="20" font-weight="600" letter-spacing="2" fill="${MUTED}">${xml(text.notable)}</text>${notable}` +
    `<line x1="100" x2="980" y1="1262" y2="1262" stroke="${INK}" stroke-width="2"/>` +
    fitted(identity, 17, 880, `x="100" y="1294" fill="${MUTED}"`) +
    fitted(text.disclaimer, 17, 880, `x="100" y="1322" fill="${MUTED}"`) +
    `</svg>`;
}
