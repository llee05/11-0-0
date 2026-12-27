// Run in GitHub CI against SQL hosting and an offline static subpath release.
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
const pw=await import(process.env.PLAYWRIGHT_MODULE||'playwright-core');
const chromium=pw.chromium||pw.default?.chromium;
const executablePath=process.env.PLAYWRIGHT_CHROMIUM_PATH||['/usr/bin/chromium','/usr/bin/google-chrome','/usr/bin/chromium-browser'].find(p=>existsSync(p));
const browser=await chromium.launch({...(executablePath?{executablePath}:{}),headless:true,args:['--no-sandbox']});
try {
  const context=await browser.newContext({viewport:{width:1440,height:1000}}),page=await context.newPage(),errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  const home=process.env.QA_URL||'http://localhost:4173/';
  await page.goto(home);
  await page.locator('#tournament-format').waitFor();
  assert.equal(await page.getByRole('button',{name:'Daily challenge',exact:true}).count(),0);
  await page.getByRole('combobox',{name:'Tournament format',exact:true}).selectOption('round-robin');
  await page.getByRole('button',{name:'Complete my team'}).click();
  await page.getByRole('button',{name:'Enter the Olympiad'}).click();
  assert.match(await page.locator('.format-stamp').textContent(),/Early round robin/);
  // Reserve alternatives are read-only; the existing select applies exact-slot changes.
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4')).phase==='tournament');
  const preparationSave=await page.evaluate(()=>localStorage.getItem('11-0-0:save:v4'));
  await page.locator('[data-action="board-order"]').first().click();
  // The whole active order precedes the first detailed forecast in reading and tab order.
  const order=page.locator('.board-choices select');
  assert.equal(await order.count(),4);
  assert.deepEqual(await order.evaluateAll(selects=>selects.map(s=>s.value)),JSON.parse(preparationSave).tournament.squad.slice(0,4));
  assert.ok(await order.last().evaluate(s=>Boolean(s.compareDocumentPosition(document.querySelector('.forecast-pair')) & Node.DOCUMENT_POSITION_FOLLOWING)));
  assert.equal(await page.locator('.forecast-pair:visible .rating-calculation:visible').count(),8);
  await page.locator('.reserve-options summary').click();
  assert.equal(await page.locator('.reserve-options tbody tr').count(),4);
  assert.deepEqual(await page.locator('.reserve-options .rest-board').allTextContents(),
    ['Board 1','Board 2','Board 3','Board 4']);
  assert.equal(await page.locator('.reserve-options .next-cost').count(),4);
  assert.ok(await page.locator('.rotation-outlook').isVisible());
  assert.equal(await page.locator('.matchup-note').count(),8);
  assert.equal(await page.evaluate(()=>localStorage.getItem('11-0-0:save:v4')),preparationSave);
  for(const width of [320,390,1440]){
    await page.setViewportSize({width,height:900});
    assert.ok(await page.locator('#dialog').evaluate(el=>el.scrollWidth<=el.clientWidth),`${width}px reserve alternatives`);
  }
  const t=JSON.parse(preparationSave).tournament;
  const expectedChange=Number(await page.locator('.reserve-options tbody tr').first().locator('td').last().textContent());
  await page.locator('.placement-options summary').first().click();
  const initialProjection=parseFloat(await page.locator('.preparation-summary strong').textContent());
  await page.locator('#rest-player').selectOption(t.squad[0]);
  await page.waitForFunction(id=>JSON.parse(localStorage.getItem('11-0-0:save:v4')).tournament.squad[4]===id,t.squad[0]);
  const rotated=await page.evaluate(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4')).tournament);
  assert.deepEqual(rotated.squad,[t.squad[4],...t.squad.slice(1,4),t.squad[0]]);
  assert.deepEqual(rotated.loads,t.loads);
  assert.ok(await page.locator('.reserve-options').evaluate(note=>note.open));
  assert.ok(await page.locator('.placement-options').first().evaluate(note=>note.open));
  const newProjection=parseFloat(await page.locator('.preparation-summary strong').textContent());
  assert.ok(Math.abs(newProjection-initialProjection-expectedChange)<=0.02);
  assert.equal(await page.locator('#rest-player').evaluate(el=>el===document.activeElement),true);
  await page.keyboard.press('Escape');
  await page.getByRole('button',{name:'Auto-rotate & finish'}).click();
  await page.getByRole('button',{name:'Copy result'}).waitFor();
  await page.getByRole('button',{name:'Full standings',exact:true}).click();
  assert.equal(await page.locator('.crosstable tbody tr').count(),12);
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('11-0-0:career:v2')||'{}').records?.length===1);
  await page.locator('nav [data-action="career"]').click();
  assert.equal(await page.locator('.career-metrics strong').first().textContent(),'1');
  assert.equal(await page.locator('.career-awards article').count(),6);
  await page.keyboard.press('Escape');
  // Reports include the selected format and still expose all eleven rounds.
  await page.getByRole('button',{name:'Best runs',exact:true}).click();
  assert.match(await page.locator('.run-card').textContent(),/Early round robin/);
  await page.locator('[data-action="run-details"]').click();
  assert.equal(await page.locator('.run-detail .round-tabs button').count(),11);
  await page.keyboard.press('Escape');
  const retained=await page.evaluate(()=>({game:localStorage.getItem('11-0-0:save:v4'),reports:localStorage.getItem('11-0-0:best-runs:v2')}));
  const career=await page.evaluate(()=>localStorage.getItem('11-0-0:career:v2'));
  await page.reload();await page.getByRole('button',{name:'Copy result'}).waitFor();
  assert.equal(await page.evaluate(()=>localStorage.getItem('11-0-0:career:v2')),career);
  if(process.env.QA_REPLAY_OFFLINE==='1'){
    await page.getByRole('button',{name:'Saves & offline'}).click();
    await page.getByRole('button',{name:'Make available offline'}).click();
    await page.waitForFunction(()=>document.querySelector('#offline-status')?.textContent.includes('available offline on this device'),{},{timeout:35000});
    await page.waitForFunction(()=>navigator.serviceWorker.controller!==null);
    await page.keyboard.press('Escape');await context.setOffline(true);await page.reload();
    await page.getByRole('button',{name:'Copy result'}).waitFor();
  }
  await page.locator('[data-action="reset"]').first().click();
  await page.locator('[data-action="confirm-reset"]').click();
  await page.getByRole('button',{name:'Draw an offer'}).click();
  await page.locator('.candidate').first().waitFor();
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4')).offer!==null);
  const first=await page.evaluate(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4')));
  await page.reload();await page.locator('.candidate').first().waitFor();
  assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4')).offer),first.offer);
  assert.equal(await page.locator('.candidate .draft-fit').count(),5);
  assert.equal(await page.locator('.squad-options').count(),1);
  for(const width of [1440,390,320]){
    await page.setViewportSize({width,height:900});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${width}px draft layout`);
    assert.equal(await page.locator('.candidate').count(),5);
  }
  await page.getByRole('button',{name:'Complete my team'}).click();
  assert.match(await page.locator('.squad-options').textContent(),/Reserve choice/);
  await page.getByRole('button',{name:'Enter the Olympiad'}).click();
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4')).phase==='tournament');
  await page.getByRole('button',{name:'Auto-rotate & finish'}).click();
  await page.getByRole('button',{name:'Copy result'}).waitFor();
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('11-0-0:career:v2')).records.length===2);
  await page.reload();await page.getByRole('button',{name:'Copy result'}).waitFor();
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('11-0-0:career:v2')).records.length),2);
  assert.deepEqual(errors,[]);
  await context.close();
  // A retained completed save and Best run recover exactly once into a new ledger.
  // Corrupt ledger bytes are preserved before that recovery writes a replacement.
  const migration=await browser.newContext({viewport:{width:390,height:844}});
  await migration.addInitScript(({game,reports})=>{
    if(!sessionStorage.getItem('migration-initialized')){
      localStorage.setItem('11-0-0:save:v4',game);
      localStorage.setItem('11-0-0:best-runs:v2',reports);
      localStorage.setItem('11-0-0:career:v2','{broken-career');
      sessionStorage.setItem('migration-initialized','1');
    }
  },retained);
  const recovered=await migration.newPage();recovered.on('pageerror',error=>errors.push(error.message));
  await recovered.goto(home);await recovered.getByRole('button',{name:'Copy result'}).waitFor();
  await recovered.waitForFunction(()=>{try{return JSON.parse(localStorage.getItem('11-0-0:career:v2')).records?.length===1;}catch{return false;}});
  assert.equal(await recovered.evaluate(()=>localStorage.getItem('11-0-0:career:v2:backup')),'{broken-career');
  await recovered.reload();await recovered.getByRole('button',{name:'Copy result'}).waitFor();
  assert.equal(await recovered.evaluate(()=>JSON.parse(localStorage.getItem('11-0-0:career:v2')).records.length),1);
  await migration.close();
  // Retired-mode saves and reports load through browser persistence as ordinary
  // runs, keeping completed IDs and totals across reloads and report browsing.
  // Once their captured identity retires, the save is backed up and the reports remain.
  const old=JSON.parse(gunzipSync(readFileSync(new URL('../tests/fixtures/legacy-daily.json.gz',import.meta.url))));
  const legacy=await browser.newContext({viewport:{width:390,height:844}});
  await legacy.addInitScript(({completed,history,career})=>{
    if(!sessionStorage.getItem('legacy-loaded')){
      localStorage.setItem('11-0-0:save:v4',JSON.stringify(completed));
      localStorage.setItem('11-0-0:best-runs:v2',history);
      localStorage.setItem('11-0-0:career:v2',career);
      sessionStorage.setItem('legacy-loaded','1');
    }
  },old);
  const resumed=await legacy.newPage();resumed.on('pageerror',e=>errors.push(e.message));
  await resumed.goto(home);
  const copyResult=resumed.getByRole('button',{name:'Copy result'}),drawOffer=resumed.getByRole('button',{name:'Draw an offer'});
  await copyResult.or(drawOffer).first().waitFor();
  // The saves restore only under the identity they were captured with. After that identity
  // retires, the completed save is backed up unchanged and its report stays readable.
  const current=await copyResult.isVisible();
  const backups=()=>resumed.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('11-0-0:save:v4:backup')).sort());
  if(current){
    await resumed.waitForFunction(()=>!Object.hasOwn(JSON.parse(localStorage.getItem('11-0-0:save:v4')),'challenge'));
    assert.equal(await resumed.evaluate(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4')).completedRunId),old.completedRunId);
    await resumed.reload();await copyResult.waitFor();
  }else{
    assert.equal(await resumed.evaluate(()=>localStorage.getItem('11-0-0:save:v4:backup')),JSON.stringify(old.completed));
    assert.match(await resumed.locator('#toast').textContent(),/preserved in a backup.*A fresh draft is ready\.|preserved in a backup; a fresh draft is ready\./);
    assert.notEqual(await resumed.evaluate(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4')??'{}').completedRunId),old.completedRunId);
    await resumed.reload();await drawOffer.waitFor();
    assert.deepEqual(await backups(),['11-0-0:save:v4:backup']);
  }
  assert.equal(await resumed.evaluate(()=>JSON.parse(localStorage.getItem('11-0-0:career:v2')).records.length),2);
  await resumed.locator('nav [data-action="career"]').click();
  assert.equal(await resumed.locator('.career-metrics strong').first().textContent(),'1');
  await resumed.keyboard.press('Escape');
  await resumed.getByRole('button',{name:'Best runs',exact:true}).click();
  assert.equal(await resumed.locator('.run-card').count(),1);
  await resumed.locator('[data-action="run-details"]').click();
  assert.equal(await resumed.locator('.run-detail .round-tabs button').count(),11);
  if(current)assert.equal(await resumed.evaluate(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4')).completedRunId),old.completedRunId);
  await resumed.keyboard.press('Escape');
  const kept=await resumed.evaluate(()=>localStorage.getItem('11-0-0:save:v4'));
  const retiredLink=new URL(home);retiredLink.hash='daily=1&date=2026-12-11&difficulty=normal';
  await resumed.goto(retiredLink.href);
  await (current?copyResult:drawOffer).waitFor();
  assert.equal(await resumed.locator('#dialog').evaluate(el=>el.open),false);
  assert.equal(await resumed.evaluate(()=>localStorage.getItem('11-0-0:save:v4')),kept);
  if(!current)assert.deepEqual(await backups(),['11-0-0:save:v4:backup']);
  await legacy.close();assert.deepEqual(errors,[]);
  console.log(`Replay QA passed: ${home} · round robin, career, saved offers, reserve alternatives, desktop/mobile${process.env.QA_REPLAY_OFFLINE==='1'?', offline subpath':''}.`);
} finally {await browser.close();}
