// Build/server configuration changes generated HTML, never maintained source.
import {leaderboardURL} from '../dist/leaderboard-client.js';
export function configureLeaderboard(html,value=process.env.LEADERBOARD_API_URL){
  if(value===undefined)return html;
  const api=leaderboardURL(value)??'';
  const marker=/<meta name="leaderboard-api" content="[^"]*">/g;
  if([...html.matchAll(marker)].length!==1)throw new Error('Expected one leaderboard API marker.');
  return html.replace(marker,`<meta name="leaderboard-api" content="${api}">`);
}
