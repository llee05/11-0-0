// Focused hosting checks; use browser-qa.mjs for the complete gameplay flow.
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
const home=new URL(process.env.QA_URL||'http://localhost:4174/11-0-0/');
assert.ok(home.pathname.endsWith('/'),'QA_URL must end with /');
const pw=await import(process.env.PLAYWRIGHT_MODULE||'playwright-core');
const chromium=pw.chromium||pw.default?.chromium;
const executablePath=process.env.PLAYWRIGHT_CHROMIUM_PATH||['/usr/bin/chromium','/usr/bin/google-chrome','/usr/bin/chromium-browser'].find(p=>existsSync(p));
const browser=await chromium.launch({...(executablePath?{executablePath}:{}),headless:true,args:['--no-sandbox']});
try{
  const context=await browser.newContext({viewport:{width:390,height:844}});
  const page=await context.newPage(),requests=[],responses=[],errors=[];
  page.on('request',request=>requests.push(new URL(request.url())));
  page.on('response',response=>responses.push(response.status()));
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(home.href);await page.getByRole('button',{name:'Complete my team'}).waitFor();
  await page.evaluate(()=>document.fonts.ready);
  assert.equal(await page.locator('meta[name="catalogue-url"]').getAttribute('content'),'./catalog.json');
  assert.ok(requests.some(url=>url.pathname===home.pathname+'catalog.json'));
  assert.ok(requests.every(url=>url.origin===home.origin&&url.pathname.startsWith(home.pathname)),requests.map(url=>url.href).join('\n'));
  assert.ok(responses.every(status=>status===200));assert.deepEqual(errors,[]);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));

  for(const asset of ['catalog.json','sw.js','app.js','content.js',
  'app-state.js','app-theme.js','app-storage.js','app-offline.js','app-ui.js','app-draft.js',
  'app-tournament.js','app-catalogue.js','app-planning.js','app-actions.js','app-events.js',
  'career.js','app-replay.js','tournament-difficulties.js','tournament-formats.js','engine.js','tournament-rules.js','rating-rules.js','traits.js','player-profile.js','run-history.js','tournament-story.js','player-explorer.js','browser-saves.js','portable-save.js','styles.css','favicon.svg','king.svg','knight.svg','fonts/BarlowSemiCondensed-Bold.ttf','fonts/BarlowSemiCondensed-Medium.ttf','fonts/BarlowSemiCondensed-OFL.txt','fonts/BarlowSemiCondensed-Regular.ttf','fonts/BarlowSemiCondensed-SemiBold.ttf','fonts/Caveat-OFL.txt','fonts/Caveat-VF.ttf',
  'fonts/ScorebookSymbols.ttf','fonts/NotoFlags.ttf','fonts/Noto-OFL.txt']){
    const response=await context.request.get(new URL(asset,home).href);
    assert.equal(response.status(),200,asset);
    if(asset==='catalog.json')assert.match(response.headers()['content-type'],/^application\/json/);
    if(asset.endsWith('.js'))assert.match(response.headers()['content-type'],/^(?:text|application)\/javascript/);
  }
  for(const path of ['/api/catalog',home.pathname+'api/catalog',home.pathname+'.openai/hosting.json',home.pathname+'server/index.js',home.pathname+'data/fide-snapshots.json']){
    assert.equal((await context.request.get(new URL(path,home).href)).status(),404,path);
  }
  if(home.pathname!=='/'){
    assert.equal((await context.request.get(new URL('/catalog.json',home).href)).status(),404);
    const redirect=await context.request.get(home.href.slice(0,-1),{maxRedirects:0});
    assert.equal(redirect.status(),308);assert.equal(redirect.headers().location,home.pathname);
  }

  await page.getByRole('button',{name:'Complete my team'}).click();
  assert.equal(await page.locator('.squad-slot.filled').count(),5);
  await page.locator('[data-action="quick-sim"]').click();
  await page.getByRole('button',{name:'Copy result'}).waitFor();
  await page.getByRole('button',{name:'Best runs',exact:true}).click();
  assert.equal(await page.locator('.run-card').count(),1);
  await page.locator('[data-action="run-details"]').click();
  assert.equal(await page.locator('.run-detail .board-result').count(),4);
  await page.keyboard.press('Escape');
  const saved=await page.evaluate(()=>localStorage.getItem('11-0-0:save:v4'));
  const records=await page.evaluate(()=>localStorage.getItem('11-0-0:best-runs:v2'));
  const catalogueURL=new URL('catalog.json',home).href;
  // Missing and malformed exports preserve saves and recover via the retry link.
  for(const [status,body] of [[503,'Unavailable'],[200,'{"metadata":null}']]){
    await page.route(catalogueURL,route=>route.fulfill({status,contentType:'application/json',body}));
    await page.reload();await page.getByRole('heading',{name:'Player catalogue unavailable'}).waitFor();
    assert.equal(await page.evaluate(()=>localStorage.getItem('11-0-0:save:v4')),saved);
    assert.equal(await page.evaluate(()=>localStorage.getItem('11-0-0:best-runs:v2')),records);
    await page.unroute(catalogueURL);
    await page.getByRole('link',{name:'Try again'}).click();
    await page.getByRole('button',{name:'Copy result'}).waitFor();
    assert.equal(await page.evaluate(()=>localStorage.getItem('11-0-0:save:v4')),saved);
    assert.equal(await page.evaluate(()=>localStorage.getItem('11-0-0:best-runs:v2')),records);
  }
  assert.deepEqual(errors,['Catalogue unavailable','Invalid rating catalogue.']);
  if(process.env.QA_CLOUDFLARE==='1'){
    // Run against Wrangler Pages to exercise _headers and platform 404 behavior.
    assert.equal(home.pathname,'/','Cloudflare release uses a root domain');
    const response=await context.request.get(home.href),headers=response.headers();
    assert.equal(headers['x-content-type-options'],'nosniff');
    assert.equal(headers['referrer-policy'],'strict-origin-when-cross-origin');
    assert.equal(headers['x-frame-options'],'DENY');
    const missing=await page.goto(new URL('missing/nested/page',home).href);
    assert.equal(missing.status(),404);
    await page.getByRole('heading',{name:'Page not found'}).waitFor();
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await page.getByRole('link',{name:'Return to the game →'}).click();
    await page.getByRole('button',{name:'Copy result'}).waitFor();
    assert.equal(await page.evaluate(()=>localStorage.getItem('11-0-0:save:v4')),saved);
    assert.equal(await page.evaluate(()=>localStorage.getItem('11-0-0:best-runs:v2')),records);
  }
  console.log(`Static hosting QA passed: ${home.href} · relative assets, JSON catalogue, no API/backend, mobile layout, best-run reports, game/record preservation and catalogue retry${process.env.QA_CLOUDFLARE==='1'?', Cloudflare headers and nested 404 recovery':''}.`);
}finally{await browser.close();}
