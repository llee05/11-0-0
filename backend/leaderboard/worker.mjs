import catalogue from '../../cloudflare/leaderboard/.generated/catalogue.json' with {type:'json'};
import {configureCatalogue} from '../../dist/engine.js';
import {leaderboardFetch,cleanupLeaderboard} from '../../server/leaderboard.mjs';
configureCatalogue(catalogue);
export default {
  fetch:leaderboardFetch,
  scheduled(_event,env,ctx){ctx.waitUntil(cleanupLeaderboard(env));},
};
