// Fragment links keep the app's root or static subpath unchanged, including offline.
import {DAILY_VERSION, validDailyDate} from './daily-challenge.js';
import {RULES_VERSION} from './engine-rules.js';
import {DIFFICULTIES, difficultyId, OPPONENT_POLICY} from './tournament-difficulties.js';

const fields = ['daily', 'date', 'difficulty', 'catalogue', 'rules', 'field'];
const identifier = value => typeof value === 'string' && /^[a-z0-9][a-z0-9._/-]{0,255}$/i.test(value);
const validTarget = target => !!target && Number.isInteger(target.version) && target.version > 0 && target.version <= 999999 &&
  validDailyDate(target.date) && DIFFICULTIES.includes(target.difficulty) &&
  identifier(target.catalogueRelease) && identifier(target.rulesVersion) && identifier(target.opponentPolicy);

export const dailyLinkTarget = (date, difficulty, catalogueRelease) => ({
  version: DAILY_VERSION, date, difficulty, catalogueRelease,
  rulesVersion: RULES_VERSION, opponentPolicy: OPPONENT_POLICY,
});

export function dailyLinkForGame(game) {
  if (!game.challenge) return null;
  return {...dailyLinkTarget(game.challenge.date, difficultyId(game.challenge.difficulty),
    game.recordCatalogueRelease ?? game.catalogueRelease), version: game.challenge.version,
    rulesVersion: game.rulesVersion, opponentPolicy: game.tournament?.opponentPolicy ?? OPPONENT_POLICY};
}

export function encodeDailyLink(base, target) {
  if (!validTarget(target)) throw new Error('Invalid daily link.');
  const url = new URL(base);
  url.search = '';
  url.hash = new URLSearchParams({daily: String(target.version), date: target.date,
    difficulty: target.difficulty, catalogue: target.catalogueRelease,
    rules: target.rulesVersion, field: target.opponentPolicy}).toString();
  return url.href;
}

// Unrelated anchors return null; malformed challenge links remain visible errors.
export function decodeDailyLink(url) {
  const hash = new URL(url).hash.slice(1), params = new URLSearchParams(hash);
  if (!params.has('daily')) return null;
  if (hash.length > 2048 || [...params.keys()].some(key => !fields.includes(key)) ||
    fields.some(key => params.getAll(key).length !== 1) || !/^[1-9]\d{0,5}$/.test(params.get('daily')))
    return {invalid: true};
  const target = {version: Number(params.get('daily')), date: params.get('date'),
    difficulty: params.get('difficulty'), catalogueRelease: params.get('catalogue'),
    rulesVersion: params.get('rules'), opponentPolicy: params.get('field')};
  return validTarget(target) ? target : {invalid: true};
}

// Entry never changes a game or ledger. The existing career writer enforces the
// first result per date/difficulty, independently of link and catalogue versions.
export function dailyLinkDecision(target, game, career, confirmed = false) {
  if (!validTarget(target)) return {status: 'invalid'};
  if (target.version !== DAILY_VERSION || target.catalogueRelease !== game.catalogueRelease ||
    target.rulesVersion !== RULES_VERSION || target.opponentPolicy !== OPPONENT_POLICY)
    return {status: 'mismatch'};
  const recorded = career.records.find(record => record.daily?.date === target.date &&
    difficultyId(record.difficulty) === target.difficulty);
  const progress = game.phase !== 'draft' || game.squad.some(Boolean) || game.offer || game.challenge;
  return {status: progress && !confirmed ? 'confirm' : 'start', recorded};
}
