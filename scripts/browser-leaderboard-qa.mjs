// CI-only browser flow backed by the real API and SQL through intercepted HTTP.
// Synthetic OAuth responses use no real account, token, provider or deployment.
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {openDatabase} from '../server/sqlite.mjs';
import {readCatalogue} from '../server/catalog.mjs';
import {configureCatalogue,standings} from '../dist/engine.js';
import {leaderboardFetch} from '../server/leaderboard.mjs';
import {copy} from '../dist/content.js';
const home=process.env.QA_URL||'http://localhost:4173/',origin=new URL(home).origin;
const database=openDatabase(':memory:');configureCatalogue(await readCatalogue(database));
const sqlite=database.sqlite;
const db={prepare(sql){return {bind(...params){return {async first(){return sqlite.prepare(sql).get(...params)??null;},async run(){return sqlite.prepare(sql).run(...params);},async all(){return {results:sqlite.prepare(sql).all(...params)};}};}};},async batch(queries){sqlite.exec('BEGIN');try{const result=[];for(const query of queries)result.push(await query.run());sqlite.exec('COMMIT');return result;}catch(error){sqlite.exec('ROLLBACK');throw error;}}};
const env={LEADERBOARD_DB:db,RATE_LIMIT_SALT:'ci-only',ALLOWED_ORIGINS:origin,AUTH_RETURN_URLS:home,
  AUTH_CALLBACK_URL:'https://leaderboard.test/v1/auth/callback',OAUTH_PROVIDER:'ci',OAUTH_LABEL:'CI provider',OAUTH_CLIENT_ID:'ci-client',OAUTH_CLIENT_SECRET:'ci-placeholder',
  OAUTH_AUTHORIZE_URL:'https://oauth.test/authorize',OAUTH_TOKEN_URL:'https://oauth.test/token',OAUTH_USER_URL:'https://oauth.test/user'};
const pw=await import(process.env.PLAYWRIGHT_MODULE||'playwright-core'),chromium=pw.chromium||pw.default?.chromium;
const executablePath=process.env.PLAYWRIGHT_CHROMIUM_PATH||['/usr/bin/chromium','/usr/bin/google-chrome','/usr/bin/chromium-browser'].find(path=>existsSync(path));
const browser=await chromium.launch({...(executablePath?{executablePath}:{}),headless:true,args:['--no-sandbox']});
let disconnected=false, loseNextReply=false, submissionRequests=0;
try{
  const context=await browser.newContext({viewport:{width:1440,height:1000},reducedMotion:'reduce'}),page=await context.newPage(),errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await context.route('https://leaderboard.test/**',async route=>{
    if(disconnected){await route.abort('internetdisconnected');return;}
    const req=route.request(),response=await leaderboardFetch(new Request(req.url(),{method:req.method(),headers:await req.allHeaders(),...(req.postDataBuffer()?{body:req.postDataBuffer()}:{})}),env,{
      fetcher:async url=>String(url)==='https://oauth.test/token'?Response.json({access_token:'ci-provider-token'}):Response.json({id:1,login:'CI player'}),log:()=>{},
    });
    if(req.method()==='POST'&&new URL(req.url()).pathname.endsWith('/submissions')){
      submissionRequests++;
      if(loseNextReply && response.ok){
        loseNextReply=false;
        await route.abort('connectionreset');
        return;
      }
    }
    await route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:await response.text()});
  });
  await context.route('https://oauth.test/**',async route=>{
    const state=new URL(route.request().url()).searchParams.get('state');
    await route.fulfill({status:302,headers:{Location:`${env.AUTH_CALLBACK_URL}?code=ci-code&state=${state}`},body:''});
  });
  // Exercise both browser signals: a disconnected transport and the page's
  // online indicator. Reapply the indicator to the document after SW reload.
  const network=await context.newCDPSession(page);
  const reportConnection=offline=>network.send('Network.overrideNetworkState',{
    offline,latency:0,downloadThroughput:-1,uploadThroughput:-1,
  });
  const save=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4')));
  const open=async()=>{await page.locator('nav [data-action="leaderboard"]').click();await page.waitForFunction(()=>!document.querySelector('#leaderboard-notice')?.textContent.includes('Loading'));};
  const login=async()=>{await page.getByRole('button',{name:'Sign in with CI provider'}).click();await page.getByLabel('Public display name').waitFor();assert.equal(new URL(page.url()).hash,'');};
  const begin=async()=>{await page.getByRole('button',{name:'Start ranked run',exact:true}).click();await page.getByRole('button',{name:'Start ranked run',exact:true}).click();await page.locator('.ranked-stamp').first().waitFor();await page.waitForFunction(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4')).ranked);};
  await page.goto(home);await page.locator('#tournament-format').waitFor();
  assert.equal(await page.locator('meta[name="leaderboard-api"]').getAttribute('content'),'https://leaderboard.test');
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4'))?.phase==='draft');
  const initial=await page.evaluate(()=>localStorage.getItem('11-0-0:save:v4'));
  await open();await page.getByRole('button',{name:'Sign in with CI provider'}).waitFor();
  assert.match(await page.locator('#leaderboard-content').textContent(),/No accepted results/);
  await page.locator('#leaderboard-difficulty').selectOption('master');await page.locator('#leaderboard-difficulty').selectOption('normal');
  for(const width of [320,390,1440]){await page.setViewportSize({width,height:900});assert.ok(await page.locator('#dialog').evaluate(el=>el.scrollWidth<=el.clientWidth),`${width}px leaderboard`);}
  assert.equal(await page.evaluate(()=>localStorage.getItem('11-0-0:save:v4')),initial);
  await login();await page.getByLabel('Public display name').fill('CI captain');await page.getByRole('button',{name:'Save name',exact:true}).click();
  await page.getByText('Display name saved.',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Start ranked run',exact:true}).click();await page.getByRole('button',{name:'Keep current game',exact:true}).click();
  await page.getByRole('button',{name:'Start ranked run',exact:true}).waitFor();assert.equal(await page.evaluate(()=>localStorage.getItem('11-0-0:save:v4')),initial);
  await begin();assert.equal(await page.locator('#tournament-difficulty').isDisabled(),true);assert.equal(await page.locator('#tournament-format').isDisabled(),true);
  await page.getByRole('button',{name:'Draw an offer'}).click();await page.locator('.candidate').first().waitFor();
  await page.locator('[data-action="reroll"]').click();await page.waitForFunction(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4')).rerolls===1);
  const offered=await save(),pick=page.locator('.candidate [data-action="pick"]:not([disabled])').first(),pickedId=await pick.getAttribute('data-id');
  await pick.click();await page.waitForFunction(id=>JSON.parse(localStorage.getItem('11-0-0:save:v4')).squad.includes(id),pickedId);
  await page.getByRole('button',{name:'Complete my team'}).click();await page.locator('[data-action="confirm-quick"]').click();
  await page.getByRole('button',{name:'Enter the Olympiad'}).waitFor();
  const drafted=await save();assert.deepEqual(drafted.profiles[pickedId],offered.offer.profiles[pickedId]);
  await page.reload();await page.getByRole('button',{name:'Enter the Olympiad'}).click();
  await page.locator('[data-action="board-order"]').click();const starting=await save();
  await page.locator('#rest-player').selectOption(starting.tournament.squad[0]);await page.keyboard.press('Escape');
  await page.locator('[data-action="next"]').click();await page.waitForFunction(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4')).tournament.round===1);
  const firstRound=await save();assert.equal(firstRound.ranked.seed,drafted.ranked.seed);assert.equal(firstRound.ranked.actions.filter(a=>a.type==='play').length,1);
  if(process.env.QA_LEADERBOARD_OFFLINE==='1'){
    await page.getByRole('button',{name:'Saves & offline'}).click();await page.getByRole('button',{name:'Make available offline'}).click();
    await page.waitForFunction(()=>document.querySelector('#offline-controls')?.textContent.includes('available offline'),null,{timeout:60000});
    await page.keyboard.press('Escape');await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
    disconnected=true;await context.setOffline(true);await page.reload();await page.locator('[data-action="finish"]').waitFor();
    await reportConnection(true);
    assert.equal(await page.evaluate(()=>navigator.onLine),false);
    assert.equal((await save()).ranked.id,drafted.ranked.id);
  }
  await page.locator('[data-action="finish"]').click();await page.getByRole('button',{name:'Copy result'}).waitFor();
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('11-0-0:career:v2')||'{}').records?.length===1);
  const completed=await save();assert.equal(completed.ranked.actions.filter(a=>a.type==='play').length,11);
  if(disconnected){await open();await page.getByText(copy.leaderboard.errors.offline,{exact:true}).waitFor();await page.keyboard.press('Escape');disconnected=false;await context.setOffline(false);await reportConnection(false);}
  await open();
  loseNextReply=true;
  await page.getByRole('button',{name:'Submit ranked result',exact:true}).click();
  await page.getByRole('button',{name:copy.leaderboard.check,exact:true}).click();
  await page.getByRole('button',{name:'Result submitted',exact:true}).waitFor();
  assert.equal(submissionRequests,1,'recover the committed result with a status read');
  const stored=sqlite.prepare('SELECT * FROM leaderboard_runs WHERE id=?').get(completed.ranked.id),own=completed.tournament.teams.find(t=>t.id==='YOU');
  assert.equal(stored.mp,own.mp);assert.equal(stored.rank,standings(completed.tournament).findIndex(t=>t.id==='YOU')+1);
  assert.equal(await page.locator('.leaderboard-table tbody tr').count(),1);assert.match(await page.locator('.leaderboard-table tbody').textContent(),/CI captain/);
  assert.deepEqual(await save(),completed);
  await page.keyboard.press('Escape');await page.reload();await page.getByRole('button',{name:'Copy result'}).waitFor();await open();
  await page.getByRole('button',{name:'Result submitted',exact:true}).waitFor();
  await page.getByRole('button',{name:'Sign out',exact:true}).click();await page.getByRole('button',{name:'Sign in with CI provider'}).waitFor();
  assert.equal(await page.locator('.leaderboard-table tbody tr').count(),1);await page.keyboard.press('Escape');
  await page.getByRole('button',{name:'Saves & offline'}).click();const pending=page.waitForEvent('download');await page.getByRole('button',{name:'Download game & records'}).click();
  const download=await pending,backup=readFileSync(await download.path(),'utf8'),file=JSON.parse(backup);assert.equal(file.career.records.length,1);assert.deepEqual(file.game,completed);
  const movedURL=new URL(home);movedURL.hostname=movedURL.hostname==='localhost'?'127.0.0.1':'localhost';
  const movedContext=await browser.newContext({viewport:{width:390,height:844}}),moved=await movedContext.newPage();
  await moved.goto(movedURL.href);await moved.getByRole('button',{name:'Saves & offline'}).click();
  await moved.locator('#backup-file').setInputFiles({name:'records.json',mimeType:'application/json',buffer:Buffer.from(backup)});
  await moved.getByRole('button',{name:'Replace current game & merge records'}).click();await moved.getByRole('button',{name:'Copy result'}).waitFor();
  assert.deepEqual(await moved.evaluate(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4'))),completed);
  assert.deepEqual(await moved.evaluate(()=>JSON.parse(localStorage.getItem('11-0-0:career:v2'))),file.career);await movedContext.close();
  await page.keyboard.press('Escape');await open();await login();await page.locator('#leaderboard-format').selectOption('round-robin');await begin();
  await page.getByRole('button',{name:'Quick sim',exact:false}).click();await page.getByRole('button',{name:'Copy result'}).waitFor();
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4'))?.phase==='results');
  const second=await save();assert.notEqual(second.ranked.id,completed.ranked.id);assert.equal(second.tournament.teams.length,12);
  await open();await page.getByRole('button',{name:'Submit ranked result',exact:true}).click();await page.getByRole('button',{name:'Result submitted',exact:true}).waitFor();
  assert.equal(sqlite.prepare('SELECT count(*) AS n FROM leaderboard_best').get().n,1);
  assert.deepEqual(errors,[]);console.log(`Leaderboard browser QA passed: ${home}`);
}finally{await browser.close();database.close();}
