// Run in GitHub CI against SQL hosting and an offline static subpath release.
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
const pw=await import(process.env.PLAYWRIGHT_MODULE||'playwright-core');
const chromium=pw.chromium||pw.default?.chromium;
const executablePath=process.env.PLAYWRIGHT_CHROMIUM_PATH||['/usr/bin/chromium','/usr/bin/google-chrome','/usr/bin/chromium-browser'].find(p=>existsSync(p));
const browser=await chromium.launch({...(executablePath?{executablePath}:{}),headless:true,args:['--no-sandbox']});
try {
  const context=await browser.newContext({viewport:{width:1440,height:1000}}),page=await context.newPage(),errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  const home=process.env.QA_URL||'http://localhost:4173/';
  await page.goto(home);
  await page.getByRole('combobox',{name:'Tournament format',exact:true}).selectOption('round-robin');
  await page.getByRole('button',{name:'Complete my team'}).click();
  await page.getByRole('button',{name:'Enter the Olympiad'}).click();
  assert.match(await page.locator('.format-stamp').textContent(),/Early round robin/);
  // Reserve alternatives are read-only; the existing select applies exact-slot changes.
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4')).phase==='tournament');
  const preparationSave=await page.evaluate(()=>localStorage.getItem('11-0-0:save:v4'));
  await page.locator('[data-action="board-order"]').first().click();
  await page.locator('.reserve-options summary').click();
  assert.equal(await page.locator('.reserve-options tbody tr').count(),4);
  assert.equal(await page.locator('.matchup-note').count(),8);
  assert.equal(await page.evaluate(()=>localStorage.getItem('11-0-0:save:v4')),preparationSave);
  for(const width of [320,390,1440]){
    await page.setViewportSize({width,height:900});
    assert.ok(await page.locator('#dialog').evaluate(el=>el.scrollWidth<=el.clientWidth),`${width}px reserve alternatives`);
  }
  const t=JSON.parse(preparationSave).tournament;
  const expectedChange=Number(await page.locator('.reserve-options tbody tr').first().locator('td').last().textContent());
  const initialProjection=parseFloat(await page.locator('.preparation-summary strong').textContent());
  await page.locator('#rest-player').selectOption(t.squad[0]);
  await page.waitForFunction(id=>JSON.parse(localStorage.getItem('11-0-0:save:v4')).tournament.squad[4]===id,t.squad[0]);
  const rotated=await page.evaluate(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4')).tournament);
  assert.deepEqual(rotated.squad,[t.squad[4],...t.squad.slice(1,4),t.squad[0]]);
  assert.deepEqual(rotated.loads,t.loads);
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
  await page.locator('.result-career [data-action="daily"]').click();
  const stamp=await page.locator('#dialog .daily-stamp').textContent();
  assert.match(stamp,/Daily \d{4}-\d{2}-\d{2} UTC · Seed \d+/);
  await page.locator('[data-action="daily-confirm"]').click();
  await page.locator('[data-action="daily-start"]').click();
  await page.getByRole('button',{name:'Draw an offer'}).click();
  await page.locator('.candidate').first().waitFor();
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4')).offer!==null);
  const first=await page.evaluate(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4')));
  await page.reload();await page.locator('.candidate').first().waitFor();
  assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4')).offer),first.offer);
  assert.equal(await page.locator('.replay-controls .daily-stamp').textContent(),stamp);
  assert.equal(await page.locator('.candidate .draft-fit').count(),5);
  assert.equal(await page.locator('.squad-options').count(),1);
  for(const width of [1440,390,320]){
    await page.setViewportSize({width,height:900});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${width}px daily layout`);
    assert.equal(await page.locator('.candidate').count(),5);
  }
  // Exercise the selectable fallback as well as links opened through navigation.
  await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async()=>{throw Error('Clipboard unavailable');}}}));
  await page.locator('[data-action="share-daily"]').click();
  const dailyLink=await page.getByRole('textbox',{name:'Challenge link to copy'}).inputValue();
  const linkedURL=new URL(dailyLink),linkedParams=new URLSearchParams(linkedURL.hash.slice(1));
  assert.equal(linkedURL.pathname,new URL(home).pathname);
  assert.equal(linkedParams.get('date'),first.challenge.date);
  assert.equal(linkedParams.get('difficulty'),first.difficulty);
  assert.equal(linkedParams.get('catalogue'),first.catalogueRelease);
  assert.equal(linkedParams.get('rules'),first.rulesVersion);
  await page.keyboard.press('Escape');
  const linkedSave=await page.evaluate(()=>localStorage.getItem('11-0-0:save:v4'));
  const keepLinkedSave=async()=>assert.equal(await page.evaluate(()=>localStorage.getItem('11-0-0:save:v4')),linkedSave);
  await page.goto(dailyLink);
  await page.getByRole('button',{name:/^Start this challenge/}).waitFor();
  assert.equal(await page.locator('#dialog .daily-stamp').textContent(),stamp);
  await keepLinkedSave();
  await page.locator('[data-action="daily-confirm"]').click();
  await page.getByRole('button',{name:'Keep current game',exact:true}).click();
  await keepLinkedSave();
  // Changing date and difficulty still previews first and needs confirmation.
  const alternate=new URL(dailyLink),alternateParams=new URLSearchParams(alternate.hash.slice(1));
  alternateParams.set('date','2026-12-10');alternateParams.set('difficulty','master');alternate.hash=alternateParams.toString();
  await page.goto(alternate.href);await page.locator('[data-action="daily-confirm"]').waitFor();
  assert.match(await page.locator('#dialog').textContent(),/2026-12-10/);
  assert.match(await page.locator('#dialog').textContent(),/Master/);
  await keepLinkedSave();await page.locator('[data-action="daily-confirm"]').click();
  await page.getByRole('button',{name:'Keep current game',exact:true}).click();await keepLinkedSave();
  for(const [key,value] of [['catalogue','older'],['rules','older'],['field','older'],['daily','2'],['date','2026-02-30']]){
    const wrong=new URL(dailyLink),params=new URLSearchParams(wrong.hash.slice(1));params.set(key,value);wrong.hash=params.toString();
    await page.goto(wrong.href);await page.getByRole('button',{name:'Keep current game',exact:true}).waitFor();
    assert.equal(await page.locator('[data-action="daily-confirm"],[data-action="daily-start"]').count(),0);
    assert.match(await page.locator('#dialog').textContent(),key==='date'?/incomplete or invalid/:/cannot reproduce/);
    for(const width of [1440,390,320]){
      await page.setViewportSize({width,height:900});
      assert.ok(await page.locator('#dialog').evaluate(el=>el.scrollWidth<=el.clientWidth),`${width}px linked challenge versions`);
    }
    await keepLinkedSave();await page.getByRole('button',{name:'Keep current game',exact:true}).click();
  }
  await page.goto(dailyLink);await page.locator('[data-action="daily-confirm"]').click();
  await keepLinkedSave();await page.locator('[data-action="daily-start"]').click();
  await page.getByRole('button',{name:'Draw an offer'}).click();await page.locator('.candidate').first().waitFor();
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4')).offer!==null);
  assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4')).offer),first.offer);
  await page.reload();await page.locator('.candidate').first().waitFor();
  assert.equal(await page.locator('#dialog').evaluate(el=>el.open),false,'consumed links do not reopen after reload');
  await page.locator('[data-action="quick-sim"]').click();
  await page.getByRole('button',{name:'Copy result'}).waitFor();
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('11-0-0:career:v2')).records.length===2);
  const daily=await page.evaluate(()=>JSON.parse(localStorage.getItem('11-0-0:career:v2')).records.find(r=>r.daily));
  const dailyTournament=await page.evaluate(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4')).tournament);
  assert.equal(daily.seed,first.challenge.seed);assert.equal(daily.daily.date,first.challenge.date);
  await page.locator('.result-career [data-action="daily"]').click();
  assert.equal(await page.locator('[data-action="daily-confirm"]').textContent(),'Replay today’s challenge →');
  await page.keyboard.press('Escape');
  await page.goto(dailyLink);await page.getByRole('button',{name:/^Replay this challenge/}).waitFor();
  assert.match(await page.locator('#dialog').textContent(),/Recorded result/);
  await page.locator('[data-action="daily-confirm"]').click();await page.locator('[data-action="daily-start"]').click();
  await page.getByRole('button',{name:'Draw an offer'}).click();await page.locator('.candidate').first().waitFor();
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4')).offer!==null);
  assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4')).offer),first.offer);
  await page.getByRole('button',{name:'Complete my team'}).click();
  assert.match(await page.locator('.squad-options').textContent(),/Reserve choice/);
  await page.getByRole('button',{name:'Enter the Olympiad'}).click();
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4')).phase==='tournament');
  const dailyBefore=await page.evaluate(()=>localStorage.getItem('11-0-0:save:v4'));
  await page.locator('[data-action="board-order"]').first().click();
  await page.locator('.reserve-options summary').click();
  assert.equal(await page.locator('.reserve-options tbody tr').count(),4);
  assert.equal(await page.evaluate(()=>localStorage.getItem('11-0-0:save:v4')),dailyBefore);
  await page.keyboard.press('Escape');
  await page.getByRole('button',{name:'Auto-rotate & finish'}).click();
  await page.getByRole('button',{name:'Copy result'}).waitFor();
  assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4')).tournament),dailyTournament);
  await page.reload();await page.getByRole('button',{name:'Copy result'}).waitFor();
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('11-0-0:career:v2')).records.length),2);
  await page.locator('nav [data-action="career"]').click();
  assert.equal(await page.locator('.daily-results p').count(),1);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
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
  await migration.close();assert.deepEqual(errors,[]);
  console.log(`Replay QA passed: ${home} · round robin, career, daily links, version mismatch, replacement confirmation, daily determinism, first-result retention, desktop/mobile${process.env.QA_REPLAY_OFFLINE==='1'?', offline subpath':''}.`);
} finally {await browser.close();}
