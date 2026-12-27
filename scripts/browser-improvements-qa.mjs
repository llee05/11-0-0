// Focused checks for comparison, discovery, reports and portable browser saves.
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
const pw=await import(process.env.PLAYWRIGHT_MODULE||'playwright-core');
const chromium=pw.chromium||pw.default?.chromium;
const executablePath=process.env.PLAYWRIGHT_CHROMIUM_PATH||['/usr/bin/chromium','/usr/bin/google-chrome','/usr/bin/chromium-browser'].find(p=>existsSync(p));
const browser=await chromium.launch({...(executablePath?{executablePath}:{}),headless:true,args:['--no-sandbox']});
try{
  const context=await browser.newContext({viewport:{width:1440,height:1000}}),page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const url=process.env.QA_URL||'http://localhost:4173/';
  await page.goto(url);await page.getByRole('button',{name:'Draw an offer'}).click();
  await page.locator('.candidate').first().waitFor();
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4'))?.offer);
  const before=await page.evaluate(()=>localStorage.getItem('11-0-0:save:v4'));
  assert.equal(await page.locator('.candidate .draft-fit').count(),5);
  const fitNotes=await page.locator('.candidate .draft-fit').allTextContents();
  assert.ok(fitNotes.every(text=>/Best conditions:|No condition preference/.test(text)));
  assert.match(await page.locator('.squad-options').textContent(),/Each player’s own style and trait apply to their board/);
  for(const summary of await page.locator('.candidate-notes summary').all()){
    await summary.focus();
    await page.keyboard.press('Enter');
  }
  assert.equal(await page.locator('.candidate .draft-fit:visible').count(),5);
  for(const width of [320,390,1440]){
    await page.setViewportSize({width,height:900});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${width}px draft options`);
    for(const note of await page.locator('.candidate .draft-fit').all())assert.ok(await note.evaluate(el=>el.scrollWidth<=el.clientWidth));
  }
  await page.getByRole('button',{name:'Compare candidates'}).click();
  assert.equal(await page.locator('.comparison-card').count(),5);
  assert.deepEqual(await page.locator('.comparison-card .draft-fit').allTextContents(),fitNotes);
  const comparisonText=await page.locator('.comparison-grid').textContent();
  assert.match(comparisonText,/squad estimate/);assert.match(comparisonText,/Player \d+(\.\d)?% · squad fit [+−-]?\d/);
  assert.equal(await page.evaluate(()=>localStorage.getItem('11-0-0:save:v4')),before);
  for(const width of [320,390,1440]){await page.setViewportSize({width,height:900});assert.ok(await page.locator('#dialog').evaluate(el=>el.scrollWidth<=el.clientWidth));}
  await page.setViewportSize({width:320,height:640});
  const cards=page.locator('.comparison-card');
  const [first,second]=await cards.evaluateAll(items=>items.slice(0,2).map(item=>item.getBoundingClientRect().toJSON()));
  assert.equal(first.top,second.top);
  assert.ok(first.right<=second.left);
  const details=cards.first().locator('.comparison-notes');
  await details.locator('summary').focus();await page.keyboard.press('Enter');
  assert.ok(await details.locator('.draft-fit').isVisible());
  assert.equal(await page.evaluate(()=>localStorage.getItem('11-0-0:save:v4')),before);
  await page.keyboard.press('Enter');
  const id=await page.locator('.comparison-card [data-action="pick"]').first().getAttribute('data-id');
  await page.locator('.comparison-card [data-action="pick"]').first().click();
  assert.equal(await page.getByRole('dialog').isVisible(),false);
  await page.waitForFunction(id=>JSON.parse(localStorage.getItem('11-0-0:save:v4')).squad.includes(id),id);
  const picked=await page.evaluate(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4')));
  assert.ok(picked.squad.includes(id));assert.deepEqual(picked.profiles[id],JSON.parse(before).offer.profiles[id]);
  await page.locator('.squad-options summary').click();
  assert.ok(await page.locator('.squad-options dd:visible').count()>0);
  await page.getByRole('button',{name:'PLAYERS & EDITIONS'}).click();
  await page.getByLabel('PLAYER, COUNTRY OR YEAR').fill('Fischer');
  const discoverySave=await page.evaluate(()=>localStorage.getItem('11-0-0:save:v4'));
  assert.ok(await page.locator('#explorer-results [data-action="player-history"]').count()>0);
  await page.locator('#explorer-results [data-action="player-history"]').first().click();
  assert.ok(await page.locator('.edition-table tbody tr').count()>1);
  assert.ok(await page.locator('.edition-table a[href^="http"]').count()>0);
  await page.setViewportSize({width:320,height:800});assert.ok(await page.locator('#dialog').evaluate(el=>el.scrollWidth<=el.clientWidth));
  await page.getByRole('button',{name:'Explore more players'}).click();
  assert.equal(await page.getByLabel('PLAYER, COUNTRY OR YEAR').inputValue(),'Fischer');
  await page.getByLabel('SOURCE ERA').selectOption('legends');assert.match(await page.locator('#explorer-results').textContent(),/No sampled editions/);
  await page.getByLabel('PLAYER, COUNTRY OR YEAR').fill('Morphy');
  await page.locator('#explorer-results [data-action="player-history"]').first().click();assert.match(await page.locator('.edition-table').textContent(),/no affiliation inferred/);
  await page.keyboard.press('Escape');assert.equal(await page.evaluate(()=>localStorage.getItem('11-0-0:save:v4')),discoverySave);
  // Two tabs share one active game. A stale tab must pause before it writes.
  const otherTab=await context.newPage();await otherTab.goto(url);await otherTab.getByRole('button',{name:'Complete my team'}).waitFor();
  await page.getByRole('button',{name:'Draw an offer'}).click();await page.locator('.candidate').first().waitFor();
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4'))?.offer);
  await otherTab.locator('#save-status').waitFor({state:'visible'});
  const fresh=await page.evaluate(()=>localStorage.getItem('11-0-0:save:v4'));
  await otherTab.getByRole('button',{name:'Complete my team'}).click();assert.equal(await otherTab.evaluate(()=>localStorage.getItem('11-0-0:save:v4')),fresh);
  await otherTab.getByRole('button',{name:'Load latest game'}).click();assert.equal(await otherTab.locator('#save-status').isVisible(),false);
  await otherTab.close();
  await page.getByRole('button',{name:'Saves & offline'}).click();
  const downloadEvent=page.waitForEvent('download');await page.getByRole('button',{name:'Download game & records'}).click();
  const download=await downloadEvent,backupPath=await download.path();
  const exported=await (await import('node:fs/promises')).readFile(backupPath,'utf8');
  assert.equal(JSON.parse(exported).game.phase,'draft');
  const beforeImport=await page.evaluate(()=>localStorage.getItem('11-0-0:save:v4'));
  await page.locator('#backup-file').setInputFiles({name:'broken.json',mimeType:'application/json',buffer:Buffer.from('{')});
  await page.waitForFunction(()=>document.querySelector('#backup-preview').textContent.includes('not valid JSON'));
  assert.equal(await page.evaluate(()=>localStorage.getItem('11-0-0:save:v4')),beforeImport);
  await page.locator('#backup-file').setInputFiles({name:'backup.json',mimeType:'application/json',buffer:Buffer.from(exported)});
  await page.getByRole('button',{name:'Replace current game & merge records'}).waitFor();
  assert.equal(await page.evaluate(()=>localStorage.getItem('11-0-0:save:v4')),beforeImport);
  await page.getByRole('button',{name:'Replace current game & merge records'}).click();await page.getByRole('dialog').waitFor({state:'hidden'});
  assert.equal(await page.evaluate(()=>localStorage.getItem('11-0-0:save:v4:backup')),beforeImport);
  const expertPage=await (await browser.newContext({viewport:{width:390,height:844}})).newPage();
  await expertPage.goto(url);await expertPage.getByRole('button',{name:'Expert Ratings hidden'}).click();
  await expertPage.getByRole('button',{name:'Draw an offer'}).click();
  await expertPage.waitForFunction(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4'))?.offer);
  const expertSave=await expertPage.evaluate(()=>localStorage.getItem('11-0-0:save:v4'));
  const expertIds=JSON.parse(expertSave).offer.players;
  const cdp=await expertPage.context().newCDPSession(expertPage);
  for (const selector of ['.candidate-list','.comparison-grid']) {
    if(selector==='.comparison-grid') await expertPage.getByRole('button',{name:'Compare candidates'}).click();
    const root=expertPage.locator(selector);
    assert.deepEqual(await root.locator('[data-action="pick"]').evaluateAll(buttons=>buttons.map(b=>b.dataset.id)),expertIds);
    assert.doesNotMatch(await root.innerHTML(),/#\d+ · |&quot;(?:rawRating|rating)&quot;:/);
    const {nodes}=await cdp.send('Accessibility.getFullAXTree');
    const exposed=nodes.filter(node=>!node.ignored).map(node=>node.name?.value || '');
    assert.doesNotMatch(exposed.join('\n'),/#\d+ · |squad estimate|Best available estimate/i);
    assert.equal(exposed.filter(name=>/^Enter /.test(name)).length,5);
    assert.equal(await expertPage.evaluate(()=>localStorage.getItem('11-0-0:save:v4')),expertSave);
  }
  await cdp.detach();
  const expertText=await expertPage.locator('.comparison-grid').textContent();
  assert.ok(!/squad estimate|squad fit|game Elo|Best available estimate/.test(expertText));
  assert.equal(await expertPage.locator('.comparison-card').count(),5);
  assert.equal(await expertPage.locator('.comparison-card .draft-fit').count(),5);
  assert.ok((await expertPage.locator('.draft-fit').allTextContents()).every(text=>!/\d|Elo|%|rank/.test(text)));
  assert.equal(await expertPage.locator('.comparison-card>p>strong').count(),0);
  assert.ok((await expertPage.locator('.comparison-outlook').allTextContents()).every(text=>text.includes('rating-derived estimates hidden')));
  await expertPage.keyboard.press('Escape');await expertPage.getByRole('button',{name:'Quick sim',exact:true}).click();await expertPage.getByRole('button',{name:'Copy result'}).waitFor();
  assert.equal(await expertPage.locator('.player-scoreboard tbody tr').count(),5);assert.equal(await expertPage.locator('.rank-trail button').count(),11);
  await expertPage.waitForFunction(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4'))?.phase==='results'&&JSON.parse(localStorage.getItem('11-0-0:best-runs:v2'))?.runs.length===1);
  const completed=await expertPage.evaluate(()=>localStorage.getItem('11-0-0:save:v4'));
  await expertPage.locator('.rank-trail button').first().click();assert.match(await expertPage.locator('.match-heading').textContent(),/ROUND 01/);
  assert.equal(await expertPage.evaluate(()=>localStorage.getItem('11-0-0:save:v4')),completed);
  await expertPage.getByRole('button',{name:'Best runs',exact:true}).click();await expertPage.getByRole('button',{name:/View tournament/}).first().click();
  await expertPage.getByRole('button',{name:'Tournament summary',exact:true}).click();assert.equal(await expertPage.locator('#dialog .rank-trail button').count(),11);
  await expertPage.locator('#dialog .rank-trail button').first().click();assert.match(await expertPage.locator('#dialog .match-heading').textContent(),/ROUND 01/);
  await expertPage.keyboard.press('Escape');assert.deepEqual(errors,[]);
  // Independent reports survive incompatible active rules and merge without duplicates.
  const file=await expertPage.evaluate(()=>({app:'11-0-0',version:1,exportedAt:new Date().toISOString(),game:{...JSON.parse(localStorage.getItem('11-0-0:save:v4')),catalogueRelease:'retired'},runs:JSON.parse(localStorage.getItem('11-0-0:best-runs:v2')).runs}));
  const activeBeforeReports=await page.evaluate(()=>localStorage.getItem('11-0-0:save:v4'));
  for(let i=0;i<2;i++){
    await page.getByRole('button',{name:'Saves & offline'}).click();
    await page.locator('#backup-file').setInputFiles({name:'old-backup.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(file))});
    await page.getByRole('button',{name:'Merge records only'}).waitFor();assert.equal(await page.locator('[data-action="import-game"]').count(),0);
    await page.getByRole('button',{name:'Merge records only'}).click();await page.getByRole('dialog').waitFor({state:'hidden'});
  }
  assert.equal(await page.evaluate(()=>localStorage.getItem('11-0-0:save:v4')),activeBeforeReports);
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('11-0-0:best-runs:v2')).runs.length),1);
  const blockedContext=await browser.newContext();
  await blockedContext.addInitScript(()=>{
    localStorage.setItem('11-0-0:save:v4','{preserve-this-broken-save');
    const set=Storage.prototype.setItem;
    Storage.prototype.setItem=function(key,value){if(key==='11-0-0:save:v4:backup')throw new Error('Backup quota');return set.call(this,key,value);};
  });
  const blocked=await blockedContext.newPage();await blocked.goto(url);await blocked.getByRole('button',{name:'Complete my team'}).click();
  assert.equal(await blocked.evaluate(()=>localStorage.getItem('11-0-0:save:v4')),'{preserve-this-broken-save');
  assert.match(await blocked.locator('#save-status').textContent(),/original browser copy is preserved/);
  console.log('Improvement QA passed: full offer comparisons, retained assignments, Expert privacy, canonical player search, source editions, backup previews and imports, stale-tab protection, player scoreboard, ranks, archived stories and responsive layouts.');
}finally{await browser.close();}
