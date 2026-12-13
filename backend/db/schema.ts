import {sql} from 'drizzle-orm';
import { sqliteTable, text, integer, real, uniqueIndex, index } from 'drizzle-orm/sqlite-core';

export const sources = sqliteTable('rating_sources', {
  id: text('id').primaryKey(),
  kind: text('kind').notNull(),
  url: text('url').notNull(),
  listDate: text('list_date').notNull(),
  sha256: text('sha256').notNull(),
  notes: text('notes').notNull(),
});
export const periods = sqliteTable('rating_periods', {
  year: integer('year').primaryKey(),
  sourceId: text('source_id').notNull().references(() => sources.id),
  referenceMedian: real('reference_median').notNull(),
  adjustment: real('adjustment').notNull(),
});
export const snapshots = sqliteTable('country_snapshots', {
  id: text('id').primaryKey(),
  federation: text('federation').notNull(),
  countryName: text('country_name').notNull(),
  flag: text('flag').notNull(),
  year: integer('year').notNull().references(() => periods.year),
  listedCount: integer('listed_count').notNull(),
  kind: text('kind').notNull().default('country'),
  periodLabel: text('period_label'),
});
export const people = sqliteTable('players', {
  id: text('id').primaryKey(),
  fideId: text('fide_id'),
  name: text('name').notNull(),
});
export const editions = sqliteTable('snapshot_players', {
  id: text('id').primaryKey(),
  snapshotId: text('snapshot_id').notNull().references(() => snapshots.id),
  personId: text('person_id').notNull().references(() => people.id),
  rank: integer('rank').notNull(),
  rawRating: integer('raw_rating').notNull(),
  rating: integer('rating').notNull(),
  title: text('title'),
  editionYear: integer('edition_year'),
  sourceId: text('source_id').references(() => sources.id),
}, table => [uniqueIndex('snapshot_rank_unique').on(table.snapshotId, table.rank), uniqueIndex('snapshot_person_unique').on(table.snapshotId, table.personId)]);
export const metadata = sqliteTable('catalogue_metadata', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
});

// Optional global leaderboard. Migrations are shared; Sites catalogue use is unchanged.
export const leaderboardAccounts = sqliteTable('leaderboard_accounts', {
  id: text('id').primaryKey(), provider: text('provider').notNull(), subject: text('subject').notNull(),
  displayName: text('display_name').notNull(), createdAt: integer('created_at').notNull(),
}, table => [uniqueIndex('leaderboard_identity').on(table.provider,table.subject)]);
export const leaderboardSessions = sqliteTable('leaderboard_sessions', {
  hash: text('hash').primaryKey(), accountId: text('account_id').notNull().references(()=>leaderboardAccounts.id),
  expiresAt: integer('expires_at').notNull(),
}, table => [index('leaderboard_sessions_expiry').on(table.expiresAt)]);
export const leaderboardOAuth = sqliteTable('leaderboard_oauth', {
  hash: text('hash').primaryKey(), verifier: text('verifier').notNull(), returnTo: text('return_to').notNull(),
  clientChallenge: text('client_challenge').notNull(), clientState: text('client_state').notNull(),
  expiresAt: integer('expires_at').notNull(),
}, table => [index('leaderboard_oauth_expiry').on(table.expiresAt)]);
export const leaderboardCodes = sqliteTable('leaderboard_codes', {
  hash: text('hash').primaryKey(), accountId: text('account_id').notNull().references(()=>leaderboardAccounts.id),
  clientChallenge: text('client_challenge').notNull(), expiresAt: integer('expires_at').notNull(),
}, table => [index('leaderboard_codes_expiry').on(table.expiresAt)]);
export const leaderboardRateLimits = sqliteTable('leaderboard_rate_limits', {
  key: text('key').primaryKey(), count: integer('count').notNull(), expiresAt: integer('expires_at').notNull(),
}, table => [index('leaderboard_rate_limits_expiry').on(table.expiresAt)]);
export const leaderboardRuns = sqliteTable('leaderboard_runs', {
  id: text('id').primaryKey(), accountId: text('account_id').notNull().references(()=>leaderboardAccounts.id),
  seed: integer('seed').notNull(), difficulty: text('difficulty').notNull(), format: text('format').notNull(),
  catalogueRelease: text('catalogue_release').notNull(), rulesVersion: text('rules_version').notNull(),
  opponentPolicy: text('opponent_policy').notNull(), replayVersion: integer('replay_version').notNull(),
  issuedAt: integer('issued_at').notNull(), status: text('status').notNull().default('issued'),
  completedAt: text('completed_at'), mp: integer('mp'), wins: integer('wins'), rank: integer('rank'),
  sb: real('sb'), bp: real('bp'), replayWallMs: real('replay_wall_ms'), decisions: text('decisions'),
});
// One materialized best per account/board; replacing it is an atomic conditional UPSERT.
export const leaderboardBest = sqliteTable('leaderboard_best', {
  board: text('board').notNull(), accountId: text('account_id').notNull().references(()=>leaderboardAccounts.id),
  runId: text('run_id').notNull().references(()=>leaderboardRuns.id),
  completedAt: text('completed_at').notNull(), mp: integer('mp').notNull(), wins: integer('wins').notNull(),
  rank: integer('rank').notNull(), sb: real('sb').notNull(), bp: real('bp').notNull(),
},table=>[uniqueIndex('leaderboard_best_account').on(table.board,table.accountId),
  index('leaderboard_best_order').on(table.board,sql`${table.mp} desc`,sql`${table.wins} desc`,table.rank,sql`${table.sb} desc`,sql`${table.bp} desc`,table.completedAt,table.runId)]);
