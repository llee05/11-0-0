// Optional QA driver: npm install --no-save playwright-core
// Use an existing Chromium installation; no browser download is required.
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {existsSync} from 'node:fs';
const pw=await import(process.env.PLAYWRIGHT_MODULE||'playwright-core');
const chromium=pw.chromium||pw.default?.chromium;
const executablePath=process.env.PLAYWRIGHT_CHROMIUM_PATH||['/usr/bin/chromium','/usr/bin/google-chrome','/usr/bin/chromium-browser'].find(p=>existsSync(p));
const browser=await chromium.launch({...(executablePath?{executablePath}:{}),headless:true,args:['--no-sandbox']});
const waitForSavedSquad=async(targetPage,expected)=>{
  await targetPage.waitForFunction(expected=>JSON.stringify(JSON.parse(localStorage.getItem('11-0-0:save:v4')||'{}')?.tournament?.squad)===JSON.stringify(expected),expected);
};
const artifacts=process.env.QA_ARTIFACTS||'/tmp/eleven-zero-zero-qa/screenshots';
await mkdir(artifacts,{recursive:true});
const url=process.env.QA_URL||'http://localhost:4173';
// Ask Chromium which faces actually painted the catalogue and the scorebook.
// document.fonts.check alone also succeeds for missing glyphs using system fonts.
async function checkScorebookFonts(page){
  const session=await page.context().newCDPSession(page);
  await session.send('DOM.enable');
  await session.send('CSS.enable');
  const flagCount=await page.evaluate(async()=>{
    const response=await fetch(document.querySelector('meta[name="catalogue-url"]').content);
    const data=JSON.stringify(await response.json());
    const flags=[...new Set(data.match(/[🇦-🇿]{2}/gu))];
    const labels='11–0–0 · ±½ ВМавеикнорс←↑→↓↗↺⇅⊞▤◇◎●◷♔♕♖♗♘♙♜♞✎✓✦✧⚑';
    const probe=document.createElement('div');
    probe.id='font-probe';
    probe.style.overflowWrap='anywhere';
    for(const sample of [Array.from(new Set(data.replace(/[🇦-🇿]/gu,'')+labels)).join(''),flags.join('')]){
      const row=document.createElement('p');
      row.textContent=sample;
      probe.append(row);
    }
    document.body.append(probe);
    await document.fonts.load('17px '+getComputedStyle(probe).fontFamily,probe.textContent);
    await document.fonts.ready;
    return flags.length;
  });
  const {root}=await session.send('DOM.getDocument');
  const {nodeIds}=await session.send('DOM.querySelectorAll',{nodeId:root.nodeId,selector:'#font-probe p'});
  assert.equal(nodeIds.length,2);
  for(const [i,nodeId] of nodeIds.entries()){
    const {fonts}=await session.send('CSS.getPlatformFontsForNode',{nodeId});
    assert.ok(fonts.length && fonts.every(f=>f.isCustomFont),JSON.stringify(fonts));
    if(i===1)assert.equal(fonts.reduce((n,f)=>n+f.glyphCount,0),flagCount,'Each flag renders as one glyph');
  }
  await page.locator('#font-probe').evaluate(el=>el.remove());
  await session.detach();
}
// Check real tab stops and rendered text on both paper palettes. All sampled
// text is normal size, so use the WCAG AA threshold of 4.5:1 throughout.
async function checkDraftAccess(browser, url) {
  const page = await browser.newPage({reducedMotion:'reduce'});
  await page.goto(url);
  await page.locator('[data-action="spin"]').waitFor();
  await page.evaluate(()=>document.fonts.ready);
  const tabTo = async selector => {
    await page.keyboard.press('Tab');
    assert.ok(await page.evaluate(s=>document.activeElement.matches(s),selector), `Tab should reach ${selector}`);
  };
  const checkPalette = async selectors => {
    for (const theme of ['light','dark']) {
      await page.emulateMedia({colorScheme:theme});
      await page.waitForFunction(t=>document.documentElement.dataset.theme===t,theme);
      const checks = await page.evaluate(selectors => {
        const luminance = rgb => rgb.match(/\d+/g).slice(0,3).reduce((total,channel,i)=>{
          const v = Number(channel)/255;
          return total + [0.2126,0.7152,0.0722][i]*(v<=0.04045 ? v/12.92 : ((v+0.055)/1.055)**2.4);
        },0);
        return selectors.map(selector=>{
          const el=document.querySelector(selector);
          let paper=el;
          while (getComputedStyle(paper).backgroundColor==='rgba(0, 0, 0, 0)') paper=paper.parentElement;
          const ink=luminance(getComputedStyle(el).color), bg=luminance(getComputedStyle(paper).backgroundColor);
          return [selector,(Math.max(ink,bg)+0.05)/(Math.min(ink,bg)+0.05)];
        });
      }, selectors);
      for (const [selector,contrast] of checks) assert.ok(contrast>=4.5,`${theme} ${selector} contrast ${contrast}`);
    }
  };
  for (const width of [320,390,1440]) {
    await page.setViewportSize({width,height:width===1440 ? 960 : 740});
    const draw=await page.locator('[data-action="spin"]').boundingBox();
    assert.ok(draw.y>=0 && draw.y+draw.height<=page.viewportSize().height, `Draw fits on first screen at ${width}`);
    assert.equal(await page.locator('.format-notes').evaluate(el=>el.open),false);
    await checkPalette(['.nav-item','.draft-pick','.format-notes summary','.mode-switch [aria-pressed=true] span','[data-action="spin"]','.slot-label']);
  }
  await page.locator('.skip-link').focus();
  await page.keyboard.press('Enter');
  await tabTo('#tournament-format');
  await tabTo('#tournament-difficulty');
  await tabTo('.format-notes summary');
  await page.keyboard.press('Enter');
  assert.ok(await page.locator('.format-notes a').isVisible());
  await page.keyboard.press('Space');
  await tabTo('[data-mode="classic"]');
  await tabTo('[data-mode="expert"]');
  await tabTo('[data-action="spin"]');
  await page.keyboard.press('Enter');
  await page.locator('.candidate').first().waitFor();
  assert.ok(await page.locator('.hero h1').evaluate(h=>h===document.activeElement));
  await page.locator('[data-action="snapshot-source"]').focus();
  await tabTo('.candidate .player-name');
  await tabTo('.candidate-notes summary');
  await page.keyboard.press('Enter');
  assert.ok(await page.locator('.candidate .draft-fit').first().isVisible());
  await page.keyboard.press('Enter');
  await tabTo('.candidate .entry-action');
  for (const width of [1440,850,600,390,320]) {
    await page.setViewportSize({width,height:960});
    await checkPalette(['.candidate .source-rating','.candidate .form-chip','.candidate .trait-badge','.candidate-notes summary','.candidate .entry-action']);
    const cards = await page.locator('.candidate').evaluateAll(nodes=>nodes.map(node=>{
      const {x,y}=node.getBoundingClientRect();
      return {x,y,fits:[node,...node.querySelectorAll('.player-profile,.player-name,.entry-action')].every(el=>el.scrollWidth<=el.clientWidth+1)};
    }));
    assert.equal(cards.length,5);
    assert.ok(cards.every(c=>c.fits),`Draft rows fit at ${width}px`);
    if(width<=390)assert.ok(cards[0].y===cards[1].y && cards[0].x<cards[1].x && cards[4].y>cards[3].y);
  }
  await page.keyboard.press('Enter');
  await page.locator('.squad-slot.filled').waitFor();
  assert.ok(await page.locator('[data-action="spin"]').evaluate(el=>el===document.activeElement));
  await tabTo('[data-action="quick"]');
  await tabTo('[data-action="quick-sim"]');
  await tabTo('[data-action="slot"]');
  await page.close();
}
const errors=[];
try {
  await checkDraftAccess(browser, url);
  const context=await browser.newContext({viewport:{width:1440,height:1100},colorScheme:'light',permissions:['clipboard-read','clipboard-write']});
  const page=await context.newPage();
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(url);await page.evaluate(()=>document.fonts.ready);
  await page.getByRole('button',{name:'Complete my team'}).waitFor();
  await checkScorebookFonts(page);
  const themeToggle=page.getByRole('button',{name:'Dark mode',exact:true});
  const savedBeforeTheme=await page.evaluate(()=>localStorage.getItem('11-0-0:save:v4'));
  assert.equal(await themeToggle.getAttribute('aria-pressed'),'false');
  await page.emulateMedia({colorScheme:'dark'});
  await page.waitForFunction(()=>document.documentElement.dataset.theme==='dark');
  assert.equal(await themeToggle.getAttribute('aria-pressed'),'true');
  await themeToggle.focus();await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(()=>localStorage.getItem('11-0-0:theme')),'light');
  await page.emulateMedia({colorScheme:'light'});await page.emulateMedia({colorScheme:'dark'});
  assert.equal(await themeToggle.getAttribute('aria-pressed'),'false');
  await page.reload();await page.getByRole('button',{name:'Complete my team'}).waitFor();
  assert.equal(await themeToggle.getAttribute('aria-pressed'),'false');
  assert.equal(await page.evaluate(()=>localStorage.getItem('11-0-0:save:v4')),savedBeforeTheme);
  await themeToggle.click();
  assert.equal(await page.evaluate(()=>getComputedStyle(document.body).backgroundColor),'rgb(28, 40, 48)');
  await page.screenshot({path:`${artifacts}/desktop-dark-draft.png`,fullPage:true});
  for(const width of [320,375,600,768,1050]){
    await page.setViewportSize({width,height:900});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`Theme toggle fits at ${width}px`);
    for(const button of await page.locator('.header-inner nav button').all()){
      const bounds=await button.boundingBox();
      assert.ok(bounds.x>=0&&bounds.x+bounds.width<=width,`${await button.getAttribute('aria-label')||await button.textContent()} fits at ${width}px`);
    }
  }
  await page.setViewportSize({width:375,height:900});
  await page.screenshot({path:`${artifacts}/mobile-dark-draft.png`,fullPage:true});
  await page.setViewportSize({width:1440,height:1100});
  const otherTab=await context.newPage();await otherTab.goto(url);
  await otherTab.getByRole('button',{name:'Complete my team'}).waitFor();
  assert.equal(await otherTab.getByRole('button',{name:'Dark mode',exact:true}).getAttribute('aria-pressed'),'true');
  await otherTab.getByRole('button',{name:'Dark mode',exact:true}).click();
  await page.waitForFunction(()=>document.documentElement.dataset.theme==='light');
  await otherTab.close();
  await page.locator('#tournament-difficulty').selectOption('grandmaster');
  assert.ok((await page.locator('.rating-notice').textContent()).includes('not estimates'));
  await page.getByRole('button',{name:'How ratings work'}).click();
  assert.ok((await page.getByRole('dialog').textContent()).includes('2743'));
  assert.ok((await page.getByRole('dialog').textContent()).includes('2840'));
  await page.keyboard.press('Escape');
  await page.getByRole('button',{name:'Best runs',exact:true}).click();
  assert.equal(await page.locator('.run-card').count(),0);
  assert.ok((await page.getByRole('dialog').textContent()).includes('No completed tournaments'));
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.squad-budget,.slot-cost,.price').count(),0);
  assert.equal(await page.title(),'11–0–0 · The Fantasy Chess Olympiad');
  await page.screenshot({path:`${artifacts}/desktop-draft.png`,fullPage:true});
  await page.getByRole('button',{name:'How to play'}).click();
  await page.getByRole('dialog').waitFor({state:'visible'});
  await page.keyboard.press('Escape');
  assert.equal(await page.getByRole('dialog').isVisible(),false);
  await page.getByRole('button',{name:'PLAYER TRAITS'}).click();
  assert.equal(await page.locator('.profile-guide').count(),1);
  assert.equal(await page.locator('.style-guide article').count(),4);
  assert.equal(await page.locator('.trait-guide article').count(),25);
  assert.equal(await page.locator('.career-list article').count(),116);
  const profileGuide=await page.locator('.profile-guide').textContent();
  assert.ok(profileGuide.includes('0.5 effective Elo per point'));
  assert.ok(profileGuide.includes('6 Elo per level'));
  assert.ok(profileGuide.includes('±16, ±12, ±8, ±4, ±2 Elo'));
  assert.ok((await page.locator('.career-list').textContent()).includes('Bobby Fischer'));
  await page.locator('.career-list').getByRole('button',{name:'Player details: Bobby Fischer',exact:true}).click();
  assert.ok((await page.locator('#player-dialog').textContent()).includes('Robert James Fischer'));
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.career-list').isVisible(),true);
  for(const name of ['Ian Nepomniachtchi','Alireza Firouzja','Paul Keres','Yasser Seirawan'])assert.ok((await page.locator('.career-list').textContent()).includes(name));
  await page.keyboard.press('Escape');
  await page.getByRole('button',{name:'COUNTRIES & YEARS'}).click();
  assert.equal(await page.locator('#archive-year option').count(),51);
  assert.ok((await page.getByRole('dialog').textContent()).includes('source rating of 2700 or higher'));
  const catalogue=await page.evaluate(async()=>await (await fetch(document.querySelector('meta[name="catalogue-url"]')?.content||'/api/catalog')).json());
  assert.ok(catalogue.players.every(p=>!Object.hasOwn(p,'cost')));
  assert.equal(catalogue.metadata.snapshotCount,281);
  assert.equal(catalogue.metadata.countryCount,33);
  assert.equal(catalogue.metadata.legendCount,8);
  assert.equal(catalogue.metadata.normalization,'era-balanced-1');
  assert.equal(await page.locator('.legends-grid button').count(),8);
  await page.locator('[data-id="LEGENDS-4"][data-action="archive-country"]').click();
  assert.ok((await page.getByRole('dialog').textContent()).includes('no national affiliation'));
  const morphy=page.locator('.source-roster>div').filter({hasText:'Paul Morphy'});
  assert.ok((await morphy.textContent()).includes('2743'));
  assert.ok((await morphy.textContent()).includes('1859-06-01'));
  await page.getByRole('button',{name:'Explore other years'}).click();
  await page.getByLabel('EXPLORE A SNAPSHOT YEAR').selectOption('1944');
  assert.ok((await page.locator('.archive-summary').textContent()).includes('No audited country top five'));
  assert.equal(await page.locator('#archive-countries [data-action="archive-country"]').count(),0);
  await page.getByLabel('EXPLORE A SNAPSHOT YEAR').selectOption('2024');
  await page.locator('[data-id="USA-2024"][data-action="archive-country"]').click();
  assert.ok((await page.locator('.source-roster').textContent()).includes('2804'));
  await page.getByRole('button',{name:'Explore other years'}).click();
  assert.ok(catalogue.nations.every(n=>n.kind!=='country'||n.players.some(id=>catalogue.players.find(p=>p.id===id).rawRating>=catalogue.metadata.minimumTopRating)));
  assert.equal(await page.locator('[data-id="AUS-2026"][data-action="archive-country"]').count(),0);
  assert.equal(await page.locator('[data-id="MGL-2026"][data-action="archive-country"]').count(),0);
  await page.locator('[data-id="USA-2026"][data-action="archive-country"]').click();
  assert.equal(await page.locator('.source-roster>div').count(),5);
  assert.ok((await page.locator('.source-roster').textContent()).includes('Hikaru Nakamura'));
  assert.ok((await page.locator('.source-roster').textContent()).includes('2810'));
  assert.ok((await page.locator('.source-roster').textContent()).includes('Career · Resourceful defender'));
  for(const [country,year,name,trait] of [['FRA',2026,'Firouzja','Intuitive player'],['RUS',2026,'Nepomniachtchi','Dynamic player'],['ENG',2018,'Adams','Positional technician'],['IND',2026,'Erigaisi','Initiative hunter']]){
    await page.getByRole('button',{name:'Explore other years'}).click();
    await page.getByLabel('EXPLORE A SNAPSHOT YEAR').selectOption(String(year));
    await page.locator(`[data-id="${country}-${year}"][data-action="archive-country"]`).click();
    const row=page.locator('.source-roster>div').filter({hasText:name});
    assert.equal(await row.count(),1);
    assert.ok((await row.textContent()).includes(`Career · ${trait}`));
  }
  await page.getByRole('button',{name:'Explore other years'}).click();
  await page.getByLabel('EXPLORE A SNAPSHOT YEAR').selectOption('2022');
  await page.locator('[data-id="USA-2022"][data-action="archive-country"]').click();
  assert.ok(!(await page.locator('.source-roster').textContent()).includes('Nakamura'));
  assert.ok((await page.locator('.source-roster').textContent()).includes('Fabiano Caruana'));
  await page.getByRole('button',{name:'Explore other years'}).click();
  await page.getByLabel('EXPLORE A SNAPSHOT YEAR').selectOption('1927');
  assert.ok((await page.locator('.archive-summary').textContent()).includes('No country snapshot has a source rating of 2700 or higher'));
  assert.equal(await page.locator('#archive-countries [data-action="archive-country"]').count(),0);
  await page.getByLabel('EXPLORE A SNAPSHOT YEAR').selectOption('1932');
  await page.locator('[data-id="USA-1932"][data-action="archive-country"]').click();
  assert.equal(await page.locator('.source-roster>div').count(),5);
  assert.ok((await page.locator('.source-roster').textContent()).includes('Isaac Kashdan'));
  assert.equal(await page.locator('.source-roster small').first().textContent(),'SOURCE ESTIMATE');
  for(const [year,country,name] of [['1934','USA','Frank Marshall'],['1966','HUN','Lajos Portisch'],['1942','USA','Reuben Fine']]){
    await page.getByRole('button',{name:'Explore other years'}).click();
    await page.getByLabel('EXPLORE A SNAPSHOT YEAR').selectOption(year);
    await page.locator(`[data-id="${country}-${year}"][data-action="archive-country"]`).click();
    assert.equal(await page.locator('.source-roster>div').count(),5);
    assert.ok((await page.locator('.source-roster').textContent()).includes(name));
  }
  await page.getByRole('button',{name:'Explore other years'}).click();
  await page.getByLabel('EXPLORE A SNAPSHOT YEAR').selectOption('1974');
  assert.equal(await page.locator('[data-id="MGL-1974"][data-action="archive-country"]').count(),0);
  await page.locator('[data-id="USA-1974"][data-action="archive-country"]').click();
  assert.ok((await page.locator('.source-roster').textContent()).includes('2780'));
  assert.ok(!(await page.locator('.source-roster').textContent()).includes('→'));
  await page.keyboard.press('Escape');
  await page.getByRole('button',{name:'ALL-TIME FIELD'}).click();
  assert.equal(await page.getByRole('dialog').locator('[data-action="field-team"]').count(),49);
  for(const id of ['alltime:RUS:A','alltime:URS:A','alltime:RUS:B','alltime:URS:B']){
    assert.equal(await page.getByRole('dialog').locator(`[data-action="field-team"][data-id="${id}"]`).count(),1);
  }
  await page.getByRole('dialog').locator('[data-action="field-team"][data-id="alltime:USA:A"]').click();
  assert.equal(await page.locator('.field-roster>div').count(),5);
  assert.ok((await page.locator('.field-roster').textContent()).includes('Fischer'));
  assert.ok((await page.locator('.field-roster').textContent()).includes('Caruana'));
  const usaLeader=catalogue.players.find(p=>p.id===catalogue.opponents.find(t=>t.id==='alltime:USA:A').players[0]);
  await page.locator('.field-roster [data-action="archive-country"]').first().click();
  assert.ok((await page.locator('.source-roster').textContent()).includes(usaLeader.name));
  await page.keyboard.press('Escape');
  await page.getByRole('button',{name:/: rename team$/}).click();
  await page.getByLabel('TEAM NAME',{exact:true}).fill('Queensland Knights');
  await page.getByRole('button',{name:'Save team name'}).click();
  await page.getByRole('button',{name:'Expert Ratings hidden'}).click();
  await page.getByRole('button',{name:'Classic Ratings visible'}).click();
  await page.locator('[data-action="slot"][data-slot="4"]').click();
  await page.getByRole('button',{name:'Draw an offer'}).click();
  await page.locator('.candidate').first().waitFor();
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4')||'{}')?.offer?.profiles);
  const firstOffer=await page.locator('.nation-code').textContent();
  assert.match(firstOffer,/^[A-Z0-9]{3,4}$/);
  assert.equal(await page.locator('.candidate').count(),5);
  assert.equal(await page.locator('.price,.slot-cost').count(),0);
  assert.equal(await page.locator('.candidate .trait-badge').count(),5);
  assert.equal(await page.locator('.candidate .profile-levels').count(),5);
  assert.equal(await page.locator('.candidate .form-chip').count(),5);
  const offeredProfiles=await page.evaluate(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4')).offer.profiles);
  const offeredTraits=await page.evaluate(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4')).offer.traits);
  await page.reload();await page.locator('.candidate').first().waitFor();
  assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4')).offer.traits),offeredTraits);
  assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4')).offer.profiles),offeredProfiles);
  await page.getByRole('button',{name:'Redraw offer'}).click();
  await page.waitForFunction(()=>document.querySelector('.reroll-button')?.textContent.includes('1 left'));
  assert.ok((await page.getByRole('button',{name:'Redraw offer'}).textContent()).includes('1 left'));
  await page.screenshot({path:`${artifacts}/desktop-offer.png`,fullPage:true});
  await page.locator('[data-action="slot"][data-slot="4"]').click();
  const selectedId=await page.locator('.candidate .entry-action:not([disabled])').first().getAttribute('data-id');
  const selectedProfile=await page.evaluate(id=>JSON.parse(localStorage.getItem('11-0-0:save:v4')).offer.profiles[id],selectedId);
  const selectedTrait=await page.evaluate(id=>JSON.parse(localStorage.getItem('11-0-0:save:v4')).offer.traits[id],selectedId);
  await page.locator('.candidate .entry-action:not([disabled])').first().click();
  assert.ok(await page.locator('.reserve-slot').evaluate(el=>el.classList.contains('filled')));
  await page.waitForFunction(id=>JSON.parse(localStorage.getItem('11-0-0:save:v4')||'{}')?.squad?.[4]===id,selectedId);
  await page.reload();
  await page.locator('.squad-slot.filled').first().waitFor();
  assert.equal(await page.locator('.squad-slot.filled').count(),1);
  assert.equal(await page.evaluate(id=>JSON.parse(localStorage.getItem('11-0-0:save:v4')).traits[id],selectedId),selectedTrait);
  assert.deepEqual(await page.evaluate(id=>JSON.parse(localStorage.getItem('11-0-0:save:v4')).profiles[id],selectedId),selectedProfile);
  assert.ok((await page.getByRole('button',{name:/: rename team$/}).textContent()).includes('Queensland Knights'));
  for(let i=1;i<5;i++){
    await page.getByRole('button',{name:'Draw an offer'}).click();
    await page.locator('.candidate .entry-action:not([disabled])').first().click();
  }
  assert.equal(await page.locator('.squad-slot.filled').count(),5);
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4')||'{}')?.squad?.filter(Boolean).length===5);
  await page.getByRole('button',{name:'Team profiles'}).click();
  assert.equal(await page.locator('.team-profiles>article').count(),5);
  assert.equal(await page.locator('.team-profiles .profile-levels').count(),5);
  assert.ok(!(await page.getByRole('dialog').textContent()).includes('Captaincy'));
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('[data-action="captain"],[data-action="captain-pick"],.captain-marker').count(),0);
  assert.equal(await page.evaluate(()=>Object.hasOwn(JSON.parse(localStorage.getItem('11-0-0:save:v4')),'captain')),false);
  await page.getByRole('button',{name:'Enter the Olympiad'}).click();
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4')||'{}')?.phase==='tournament');
  const beforeOrdering=await page.evaluate(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4')));
  const originalOrder=beforeOrdering.tournament.squad;
  const initialFixtures=await page.evaluate(async()=>{const {roundFixtures}=await import('/engine.js');return roundFixtures(JSON.parse(localStorage.getItem('11-0-0:save:v4')).tournament);});
  await page.locator('.round-actions [data-action="board-order"]').click();
  assert.equal(await page.locator('.board-order-row').count(),4);
  assert.equal(await page.locator('.board-order-row option').count(),16);
  const firstPlayer=catalogue.players.find(p=>p.id===originalOrder[0]).name;
  assert.ok(await page.getByRole('button',{name:`Move ${firstPlayer} up one board`,exact:true}).isDisabled());
  await page.getByRole('button',{name:`Move ${firstPlayer} down one board`,exact:true}).click();
  assert.equal(await page.getByLabel('Board 2',{exact:true}).inputValue(),originalOrder[0]);
  assert.equal(await page.getByLabel('Board 2',{exact:true}).evaluate(el=>el===document.activeElement),true);
  await page.getByRole('button',{name:`Move ${firstPlayer} up one board`,exact:true}).click();
  await waitForSavedSquad(page,originalOrder);
  assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4')).tournament.squad),originalOrder);
  assert.equal(await page.locator('.board-order-opponent').count(),4);
  await page.getByLabel('Board 1',{exact:true}).selectOption(originalOrder[3]);
  const customOrder=[originalOrder[3],originalOrder[1],originalOrder[2],originalOrder[0],originalOrder[4]];
  assert.equal(await page.getByLabel('Board 1',{exact:true}).evaluate(el=>el===document.activeElement),true);
  await waitForSavedSquad(page,customOrder);
  assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4')).tournament.squad),customOrder);
  await page.getByLabel('Board 1',{exact:true}).press('Home');
  await page.getByLabel('Board 1',{exact:true}).press('ArrowDown');
  await page.getByLabel('Board 1',{exact:true}).press('ArrowDown');
  assert.equal(await page.getByLabel('Board 1',{exact:true}).inputValue(),originalOrder[2]);
  await page.getByRole('button',{name:'Order by rating',exact:true}).click();
  await waitForSavedSquad(page,originalOrder);
  await page.getByLabel('Board 1',{exact:true}).selectOption(originalOrder[3]);
  await waitForSavedSquad(page,customOrder);
  assert.deepEqual(await page.evaluate(async()=>{const {roundFixtures}=await import('/engine.js');return roundFixtures(JSON.parse(localStorage.getItem('11-0-0:save:v4')).tournament);}),initialFixtures);
  // Read-only swap consequences use the exact simulation resolver, on GitHub CI.
  const placementSave=await page.evaluate(()=>localStorage.getItem('11-0-0:save:v4'));
  assert.equal(await page.locator('.placement-options').count(),4);
  assert.equal(await page.locator('.matchup-status').count(),8);
  assert.equal(await page.locator('.forecast-load').count(),8);
  const placement=page.locator('.placement-options').first();
  await placement.locator('summary').focus();await page.keyboard.press('Enter');
  assert.equal(await placement.evaluate(el=>el.open),true);
  assert.equal(await placement.locator('tbody tr').count(),3);
  const expectedChanges=await page.evaluate(async()=>{
    const {boardPlacementOptions}=await import('/squad-strategy.js');
    const t=JSON.parse(localStorage.getItem('11-0-0:save:v4')).tournament;
    return boardPlacementOptions(t)[0].map(option=>{const n=Number(option.change.toFixed(2));return `${n>0?'+':''}${n}`;});
  });
  assert.deepEqual(await placement.locator('.placement-estimate').allTextContents(),expectedChanges);
  assert.equal(await placement.locator('.swap-scores').count(), 3);
  for (const line of await placement.locator('.swap-scores').allTextContents())
    assert.match(line, /^Board 1 [+-]?[\d.]+ · Board [234] [+-]?[\d.]+$/);
  for(const width of [320,390,1440]){
    await page.setViewportSize({width,height:844});
    assert.ok(await page.locator('#dialog').evaluate(el=>el.scrollWidth<=el.clientWidth),`swap comparison at ${width}px`);
    assert.ok(await placement.evaluate(el=>el.scrollWidth<=el.clientWidth));
  }
  assert.equal(await page.evaluate(()=>localStorage.getItem('11-0-0:save:v4')),placementSave);
  await page.keyboard.press('Enter');
  await page.screenshot({path:`${artifacts}/desktop-board-order.png`,fullPage:true});
  await page.keyboard.press('Escape');
  await page.waitForFunction(()=>document.activeElement.matches('.round-actions [data-action="board-order"]'));
  assert.equal(await page.locator('.round-actions [data-action="board-order"]').evaluate(el=>el===document.activeElement),true);
  await page.reload();await page.getByRole('button',{name:'Play round 1'}).waitFor();
  assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4')).tournament.squad),customOrder);
  await page.locator('.round-actions [data-action="board-order"]').click();
  for(const width of [320,390]){
    await page.setViewportSize({width,height:844});
    assert.ok(await page.locator('#dialog').evaluate(el=>el.scrollWidth<=el.clientWidth));
    await page.getByLabel('Board 2',{exact:true}).selectOption(customOrder[2]);
    await page.getByLabel('Board 2',{exact:true}).selectOption(customOrder[1]);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  }
  await page.screenshot({path:`${artifacts}/mobile-board-order.png`,fullPage:true});
  await page.getByRole('button',{name:'Order by rating',exact:true}).click();
  await waitForSavedSquad(page,originalOrder);
  assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4')).tournament.squad),originalOrder);
  await page.getByLabel('Board 1',{exact:true}).selectOption(originalOrder[3]);
  await waitForSavedSquad(page,customOrder);
  assert.equal(await page.locator('.preparation-summary').count(),1);
  assert.equal(await page.locator('.lineup-advice').count(),1);
  assert.equal(await page.locator('.match-forecast article').count(),4);
  assert.ok((await page.locator('.match-forecast article').first().textContent()).includes(beforeOrdering.tournament.teams[0].players.map(id=>({id,name:catalogue.players.find(p=>p.id===id).name})).find(p=>p.id===customOrder[0]).name));
  await page.keyboard.press('Escape');await page.setViewportSize({width:1440,height:1100});
  await page.getByRole('button',{name:'All-time field'}).click();
  assert.equal(await page.getByRole('dialog').locator('[data-action="field-team"]').count(),49);
  await page.getByRole('dialog').locator('[data-action="field-team"][data-id="alltime:USA:A"]').click();
  assert.equal(await page.locator('.field-roster .profile-levels').count(),5);
  assert.equal(await page.locator('.field-roster .form-chip').count(),5);
  assert.equal(await page.locator('.field-roster .fatigue-status').count(),5);
  assert.ok((await page.locator('.field-roster').textContent()).includes('Resting next round'));
  assert.equal(await page.locator('.field-roster .captain-marker').count(),0);
  await page.keyboard.press('Escape');
  const aiProfiles=await page.evaluate(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4')).tournament.teams.slice(1).map(t=>t.profiles));
  const aiTraits=await page.evaluate(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4')).tournament.teams.slice(1).map(t=>t.traits));
  await page.getByRole('button',{name:'Match sheet'}).click();
  assert.equal(await page.locator('.match-forecast article').count(),4);
  assert.equal(await page.locator('.match-forecast .trait-badge').count(),8);
  assert.equal(await page.locator('.match-forecast .profile-levels').count(),8);
  assert.equal(await page.locator('.match-forecast .rating-calculation').count(),8);
  assert.equal(await page.locator('.match-forecast .piece-colour').count(),8);
  assert.equal(await page.locator('.match-forecast .odds-bar').count(),4);
  for(const width of [320,390,1440]){await page.setViewportSize({width,height:1000});assert.ok(await page.locator('#dialog').evaluate(el=>el.scrollWidth<=el.clientWidth));}
  assert.equal(await page.locator('.preview-captains,[data-action="captain"]').count(),0);
  assert.ok(!(await page.getByRole('dialog').textContent()).includes('CAPTAIN'));
  await page.getByRole('button',{name:'Review team profiles'}).click();
  assert.equal(await page.locator('.team-profiles>article').count(),5);
  assert.equal(await page.locator('#dialog').evaluate(el=>el.scrollTop),0);
  assert.equal(await page.locator('.dialog-close').evaluate(el=>el===document.activeElement),true);
  await page.keyboard.press('Escape');
  await page.getByRole('button',{name:'Match sheet'}).click();
  await page.screenshot({path:`${artifacts}/desktop-match-preview.png`,fullPage:true});
  await page.keyboard.press('Escape');
  await page.getByRole('button',{name:'Play round 1'}).click();
  await page.locator('.match-score').waitFor();
  const playedOrder=await page.evaluate(()=>{const t=JSON.parse(localStorage.getItem('11-0-0:save:v4')).tournament,m=t.rounds[0].find(m=>m.a==='YOU'||m.b==='YOU');return m.boards.map(b=>m.a==='YOU'?b.a.id:b.b.id);});
  assert.deepEqual(playedOrder,customOrder.slice(0,4));
  assert.equal(await page.locator('.board-result').count(),4);
  assert.equal(await page.locator('.board-result .trait-badge').count(),8);
  assert.equal(await page.locator('.board-result .board-breakdown').count(),8);
  const beforeBreakdown=await page.evaluate(()=>localStorage.getItem('11-0-0:save:v4'));
  const breakdown=page.locator('.board-result .board-breakdown').first();
  await breakdown.locator('summary').focus();await page.keyboard.press('Enter');
  assert.equal(await breakdown.evaluate(el=>el.open),true);
  assert.ok((await breakdown.textContent()).includes('PERFORMANCE'));
  await page.keyboard.press('Enter');
  assert.equal(await breakdown.evaluate(el=>el.open),false);
  assert.equal(await page.evaluate(()=>localStorage.getItem('11-0-0:save:v4')),beforeBreakdown);
  assert.equal(await page.locator('.board-condition').count(),4);
  assert.equal(await page.locator('.board-result .profile-levels').count(),8);
  await page.getByRole('button',{name:'Rotate reserve'}).click();
  assert.equal(await page.locator('#rest-player option').count(),5);
  const loadsBefore=await page.evaluate(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4')).tournament.loads);
  await page.getByRole('button',{name:'Use recommended lineup'}).click();
  assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4')).tournament.loads),loadsBefore);
  await page.keyboard.press('Escape');
  await page.getByRole('button',{name:'Rotate reserve'}).click();
  const lineupBeforeReserve=await page.evaluate(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4')).tournament.squad);
  await page.getByLabel('REST THIS ROUND').selectOption((await page.evaluate(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4')).tournament.squad))[0]);
  await page.keyboard.press('Escape');
  const expectedRestOrder=[lineupBeforeReserve[4],...lineupBeforeReserve.slice(1,4),lineupBeforeReserve[0]];
  await waitForSavedSquad(page,expectedRestOrder);
  assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4')).tournament.squad),expectedRestOrder);
  assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4')).tournament.loads),loadsBefore);
  await page.getByRole('button',{name:'Play round 2'}).click();
  await page.getByRole('button',{name:'Play round 3'}).waitFor();
  await page.getByRole('group',{name:'Select round',exact:true}).getByRole('button',{name:/^01/}).click();
  assert.ok((await page.locator('.match-heading').textContent()).includes('ROUND 01'));
  assert.equal(await page.locator('.round-tabs [aria-pressed=true]').getAttribute('data-round'),'1');
  await page.locator('.mini-leaderboard [data-view="standings"]').focus();
  await page.keyboard.press('Enter');
  assert.ok(await page.locator('.view-tabs [data-view="standings"][aria-pressed=true]').evaluate(el=>el===document.activeElement));
  await page.getByRole('button',{name:'Match reports',exact:true}).click();
  await page.getByRole('button',{name:'Full standings',exact:true}).click();
  assert.equal(await page.locator('.crosstable tbody tr').count(),50);
  for (const width of [320,390,1440]) {
    await page.setViewportSize({width,height:1000});
    assert.ok(await page.locator('.crosstable th.optional').isVisible(),`SB is visible at ${width}px`);
    assert.ok(await page.locator('.crosstable').evaluate(t=>t.scrollWidth<=t.clientWidth+1));
  }
  await page.getByRole('button',{name:'Match reports',exact:true}).click();
  await page.screenshot({path:`${artifacts}/desktop-tournament.png`,fullPage:true});
  await page.reload();
  await page.getByRole('button',{name:'Play round 3'}).waitFor();
  assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4')).tournament.teams.slice(1).map(t=>t.traits)),aiTraits);
  assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4')).tournament.teams.slice(1).map(t=>t.profiles)),aiProfiles);
  await page.getByRole('button',{name:'Auto-rotate & finish'}).click();
  await page.getByRole('button',{name:'Copy result'}).waitFor();
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4')||'{}')?.phase==='results'&&JSON.parse(localStorage.getItem('11-0-0:best-runs:v2')||'{}')?.runs?.length===1);
  assert.ok(await page.locator('.tournament-hero h1').evaluate(el=>el===document.activeElement));
  assert.equal(await page.locator('.round-tabs button:not([disabled])').count(),11);
  const completedSave=await page.evaluate(()=>localStorage.getItem('11-0-0:save:v4'));
  const firstRecord=await page.evaluate(()=>JSON.parse(localStorage.getItem('11-0-0:best-runs:v2')).runs[0]);
  assert.equal(firstRecord.teamName,'Queensland Knights');
  assert.equal(firstRecord.rounds.length,11);
  await page.getByRole('button',{name:'Best runs',exact:true}).click();
  assert.equal(await page.locator('.run-card').count(),1);
  await page.screenshot({path:`${artifacts}/desktop-best-runs.png`,fullPage:true});
  await page.locator('[data-action="run-details"]').click();
  assert.equal(await page.locator('.run-detail .board-result').count(),4);
  assert.equal(await page.locator('[data-action="run-round"]').count(),11);
  await page.locator('[data-action="run-round"][data-round="1"]').click();
  assert.ok((await page.locator('.run-detail .match-heading').textContent()).includes('ROUND 01'));
  const archivedBreakdown=page.locator('.run-detail .board-breakdown').first();
  await archivedBreakdown.locator('summary').focus();await page.keyboard.press('Enter');
  assert.equal(await archivedBreakdown.evaluate(el=>el.open),true);
  assert.ok((await archivedBreakdown.textContent()).includes('FORM AFTER GAME'));
  await page.locator('.run-fixtures summary').click();
  assert.equal(await page.locator('.run-fixtures>div').count(),25);
  await page.locator('[data-action="run-view"][data-view="standings"]').click();
  assert.equal(await page.locator('.run-detail .crosstable tbody tr').count(),50);
  await page.locator('[data-action="run-view"][data-view="squad"]').click();
  assert.equal(await page.locator('.run-detail .team-profiles>article').count(),5);
  assert.equal(await page.locator('.run-detail .team-profiles a').count(),5);
  await page.screenshot({path:`${artifacts}/desktop-best-run-squad.png`,fullPage:true});
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(()=>localStorage.getItem('11-0-0:save:v4')),completedSave);
  await page.reload();await page.getByRole('button',{name:'Copy result'}).waitFor();
  assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('11-0-0:best-runs:v2')).runs),[firstRecord]);
  await page.getByRole('button',{name:'Copy result'}).click();
  const copied=await page.evaluate(()=>navigator.clipboard.readText());
  assert.ok(copied.includes('Queensland Knights'));
  await page.screenshot({path:`${artifacts}/desktop-results.png`,fullPage:true});
  await page.getByRole('button',{name:'Build another team'}).click();
  await page.getByRole('button',{name:'Keep my team'}).click();
  assert.ok(await page.getByRole('button',{name:'Copy result'}).isVisible());
  await page.getByRole('button',{name:'Build another team'}).click();
  await page.getByRole('button',{name:'Start a new draft'}).click();
  assert.equal(await page.locator('.squad-slot.filled').count(),0);
  assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('11-0-0:best-runs:v2')).runs),[firstRecord]);
  // Expert and auto-draft paths, plus mobile layout and a full playthrough.
  await page.setViewportSize({width:390,height:844});
  await page.getByRole('button',{name:'Best runs',exact:true}).click();
  await page.locator('#history-difficulty').selectOption('grandmaster');
  await page.locator('[data-action="run-details"]').click();
  for(const width of [320,390]){
    await page.setViewportSize({width,height:844});
    for(const view of ['matches','standings','squad']){
      await page.locator(`[data-action="run-view"][data-view="${view}"]`).click();
      assert.ok(await page.locator('#dialog').evaluate(el=>el.scrollWidth<=el.clientWidth),`saved ${view} at ${width}px`);
      if(view==='matches'){
        // Team names include long single words (Czechoslovakia is a catalogue opponent;
        // your own name is free text). They must wrap whatever face paints them,
        // rather than depend on which squad and field this run happened to draw.
        assert.ok(await page.locator('#dialog').evaluate(el=>{
          const names=[...el.querySelectorAll('.match-score>div>strong')],saved=names.map(n=>n.textContent);
          names.forEach(n=>{n.textContent='Czechoslovakia';});
          const fits=names.length===2&&el.scrollWidth<=el.clientWidth;
          names.forEach((n,i)=>{n.textContent=saved[i];});
          return fits;
        }),`long team names wrap in saved matches at ${width}px`);
        const rounds=page.locator('#dialog .round-tabs button');
        assert.equal(await rounds.count(),11);
        assert.ok(await rounds.evaluateAll(buttons=>buttons.every(button=>button.getBoundingClientRect().width>=24)));
      }
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
    }
  }
  await page.screenshot({path:`${artifacts}/mobile-best-run-squad.png`,fullPage:true});
  await page.keyboard.press('Escape');
  await page.getByRole('button',{name:'PLAYER TRAITS'}).click();
  assert.ok(await page.evaluate(()=>document.querySelector('#dialog').scrollWidth<=document.querySelector('#dialog').clientWidth));
  await page.keyboard.press('Escape');
  await page.getByRole('button',{name:'ALL-TIME FIELD'}).click();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
  await page.getByRole('dialog').locator('[data-action="field-team"][data-id="alltime:USA:A"]').click();
  await page.screenshot({path:`${artifacts}/mobile-all-time-roster.png`,fullPage:true});
  assert.ok(await page.evaluate(()=>document.querySelector('#dialog').scrollWidth<=document.querySelector('#dialog').clientWidth));
  await page.keyboard.press('Escape');
  await page.getByRole('button',{name:'Expert Ratings hidden'}).click();
  await page.getByRole('button',{name:'Draw an offer'}).click();
  await page.locator('.candidate').first().waitFor();
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4')||'{}')?.offer?.profiles);
  assert.ok((await page.locator('.candidate-rating').first().textContent()).includes('????'));
  await page.screenshot({path:`${artifacts}/mobile-draft.png`,fullPage:true});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
  await page.getByRole('button',{name:'Complete my team'}).click();
  assert.equal(await page.locator('.squad-slot.filled').count(),5);
  await page.setViewportSize({width:320,height:740});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
  assert.ok(await page.locator('.squad-slot.filled .player-profile').evaluateAll(nodes=>nodes.every(node=>node.getBoundingClientRect().bottom<=node.closest('.squad-slot').getBoundingClientRect().bottom)));
  await page.screenshot({path:`${artifacts}/mobile-complete-squad.png`,fullPage:true});
  await page.setViewportSize({width:390,height:844});
  await page.getByRole('button',{name:'Enter the Olympiad'}).click();
  await page.getByRole('button',{name:'Match sheet'}).click();
  assert.ok(await page.evaluate(()=>document.querySelector('#dialog').scrollWidth<=document.querySelector('#dialog').clientWidth));
  const expertPlanningSave=await page.evaluate(()=>localStorage.getItem('11-0-0:save:v4'));
  assert.equal(await page.locator('.placement-options').count(),4);
  assert.equal(await page.locator('.placement-estimate').count(),0);
  assert.equal(await page.locator('.swap-scores').count(),0);
  const expertPlacement=page.locator('.placement-options').first();
  await expertPlacement.locator('summary').focus();await page.keyboard.press('Enter');
  assert.equal(await expertPlacement.evaluate(el=>el.open),true);
  assert.match(await expertPlacement.textContent(),/Rating-derived estimates are hidden/);
  assert.ok(!/Elo|Team change|%/.test(await expertPlacement.textContent()));
  for(const width of [320,390,1440]){
    await page.setViewportSize({width,height:844});
    assert.ok(await page.locator('#dialog').evaluate(el=>el.scrollWidth<=el.clientWidth));
  }
  assert.equal(await page.evaluate(()=>localStorage.getItem('11-0-0:save:v4')),expertPlanningSave);
  await page.screenshot({path:`${artifacts}/mobile-match-preview.png`,fullPage:true});
  await page.getByRole('button',{name:'Review team profiles'}).click();
  assert.equal(await page.locator('.team-profiles>article').count(),5);
  assert.equal(await page.locator('#dialog').evaluate(el=>el.scrollTop),0);
  assert.equal(await page.locator('.dialog-close').evaluate(el=>el===document.activeElement),true);
  assert.ok(await page.evaluate(()=>document.querySelector('#dialog').scrollWidth<=document.querySelector('#dialog').clientWidth));
  await page.screenshot({path:`${artifacts}/mobile-team-profiles.png`,fullPage:true});
  await page.keyboard.press('Escape');
  await page.getByRole('button',{name:'Match sheet'}).click();
  assert.equal(await page.locator('#rest-player').count(),1);
  await page.getByLabel('REST THIS ROUND').selectOption((await page.evaluate(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4')).tournament.squad))[0]);
  await page.keyboard.press('Escape');
  await page.getByRole('button',{name:'Auto-rotate & finish'}).click();
  await page.getByRole('button',{name:'Copy result'}).waitFor();
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4')||'{}')?.phase==='results');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
  await page.getByRole('button',{name:'Full standings',exact:true}).click();
  assert.equal(await page.locator('.crosstable tbody tr').count(),50);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
  await page.getByRole('button',{name:'Match reports',exact:true}).click();
  await page.screenshot({path:`${artifacts}/mobile-results.png`,fullPage:true});
  await page.setViewportSize({width:320,height:740});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
  const results=await page.evaluate(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4')));
  assert.ok(results.tournament.teams.every(team=>!Object.hasOwn(team,'captain')&&team.players.every(id=>team.loads[id]>=0&&team.loads[id]<=100&&!Object.hasOwn(team.profiles[id],'captaincy'))));
  assert.ok(results.tournament.teams.slice(1).some(team=>{const played=new Set(results.tournament.rounds.flatMap(round=>round.filter(m=>m.a===team.id||m.b===team.id).flatMap(m=>m.boards.map(b=>m.a===team.id?b.a.id:b.b.id))));return played.size===5;}));
  await page.reload();await page.getByRole('button',{name:'Copy result'}).waitFor();
  assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4'))),results);
  const legacyContext=await browser.newContext();
  await legacyContext.addInitScript(()=>{localStorage.setItem('11-0-0:save:v3','legacy-save');localStorage.setItem('11-0-0:save:v4','{broken');});
  const legacyPage=await legacyContext.newPage();await legacyPage.goto(url);await legacyPage.getByRole('button',{name:'Complete my team'}).waitFor();
  assert.equal(await legacyPage.evaluate(()=>localStorage.getItem('11-0-0:save:v3')),'legacy-save');
  assert.equal(await legacyPage.evaluate(()=>localStorage.getItem('11-0-0:save:v4:backup')),'{broken');
  assert.equal(await legacyPage.evaluate(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4')).version),4);
  await legacyContext.close();
  const oldRulesContext=await browser.newContext();
  const oldRulesSave=JSON.stringify({...results,rulesVersion:results.rulesVersion.replace(/squad-profiles-\d+/,'squad-profiles-3')});
  assert.notEqual(JSON.parse(oldRulesSave).rulesVersion,results.rulesVersion);
  await oldRulesContext.addInitScript(saved=>localStorage.setItem('11-0-0:save:v4',saved),oldRulesSave);
  const oldRulesPage=await oldRulesContext.newPage();await oldRulesPage.goto(url);await oldRulesPage.getByRole('button',{name:'Complete my team'}).waitFor();
  assert.equal(await oldRulesPage.evaluate(()=>localStorage.getItem('11-0-0:save:v4:backup')),oldRulesSave);
  assert.equal(await oldRulesPage.locator('.squad-slot.filled').count(),0);
  assert.equal(await oldRulesPage.evaluate(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4')).rulesVersion),results.rulesVersion);
  await oldRulesContext.close();
  const compatibleContext=await browser.newContext();
  const compatibleSave={...beforeOrdering,rulesVersion:beforeOrdering.rulesVersion.replace(/olympiad-\d+/,'olympiad-6')};
  await compatibleContext.addInitScript(saved=>localStorage.setItem('11-0-0:save:v4',JSON.stringify(saved)),compatibleSave);
  const compatiblePage=await compatibleContext.newPage();await compatiblePage.goto(url);await compatiblePage.getByRole('button',{name:'Complete my team'}).waitFor();
  const upgraded=await compatiblePage.evaluate(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4')));
  assert.equal(upgraded.rulesVersion,beforeOrdering.rulesVersion);assert.equal(upgraded.phase,'draft');assert.equal(upgraded.tournament,null);
  assert.deepEqual(JSON.parse(await compatiblePage.evaluate(()=>localStorage.getItem('11-0-0:save:v4:backup'))),compatibleSave);
  await compatibleContext.close();
  const completedLegacy=await page.evaluate(async saved=>{
    const {simulateRound}=await import('/engine.js'),{snapshotRun}=await import('/run-history.js');
    let tournament=saved.tournament;while(tournament.round<11)tournament=simulateRound(tournament);
    const game={...saved,phase:'results',tournament,rulesVersion:saved.rulesVersion.replace(/olympiad-\d+/,'olympiad-6')};
    return {game,record:snapshotRun(game,'2026-10-20T12:00:00.000Z')};
  },beforeOrdering);
  const completedContext=await browser.newContext();
  await completedContext.addInitScript(({game,record})=>{localStorage.setItem('11-0-0:save:v4',JSON.stringify(game));localStorage.setItem('11-0-0:best-runs:v2',JSON.stringify({version:1,runs:[record]}));},completedLegacy);
  const completedPage=await completedContext.newPage();await completedPage.goto(url);await completedPage.getByRole('button',{name:'Complete my team'}).waitFor();
  assert.notEqual(await completedPage.evaluate(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4')).rulesVersion),completedLegacy.game.rulesVersion);
  assert.deepEqual(await completedPage.evaluate(()=>JSON.parse(localStorage.getItem('11-0-0:best-runs:v2')).runs),[completedLegacy.record]);
  assert.deepEqual(JSON.parse(await completedPage.evaluate(()=>localStorage.getItem('11-0-0:save:v4:backup'))),completedLegacy.game);
  await completedContext.close();
  // Quick Sim is available before drafting and preserves partial or full squads.
  const quickContext=await browser.newContext({viewport:{width:1440,height:1100}});
  const quickPage=await quickContext.newPage();quickPage.on('pageerror',error=>errors.push(error.message));
  await quickPage.goto(url);await quickPage.locator('[data-action="quick-sim"]').waitFor();
  await quickPage.locator('[data-action="quick-sim"]').click();
  await quickPage.getByRole('button',{name:'Copy result'}).waitFor();
  await quickPage.waitForFunction(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4')||'{}')?.phase==='results'&&JSON.parse(localStorage.getItem('11-0-0:best-runs:v2')||'{}')?.runs?.length===1);
  let quickSave=await quickPage.evaluate(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4')));
  assert.equal(await quickPage.evaluate(()=>JSON.parse(localStorage.getItem('11-0-0:best-runs:v2')).runs.length),1);
  assert.equal(quickSave.phase,'results');assert.equal(quickSave.tournament.round,11);
  assert.equal(quickSave.tournament.teams.length,50);
  assert.equal(await quickPage.locator('.round-tabs button:not([disabled])').count(),11);
  await quickPage.getByRole('button',{name:'Full standings',exact:true}).click();
  assert.equal(await quickPage.locator('.crosstable tbody tr').count(),50);
  await quickPage.screenshot({path:`${artifacts}/desktop-quick-sim-results.png`,fullPage:true});
  await quickPage.reload();await quickPage.getByRole('button',{name:'Copy result'}).waitFor();
  assert.deepEqual(await quickPage.evaluate(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4'))),quickSave);
  await quickPage.getByRole('button',{name:'Build another team'}).click();
  await quickPage.getByRole('button',{name:'Start a new draft'}).click();
  await quickPage.setViewportSize({width:320,height:740});
  assert.ok(await quickPage.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
  await quickPage.getByRole('button',{name:'Draw an offer'}).click();
  await quickPage.locator('.candidate .entry-action:not([disabled])').first().click();
  await quickPage.waitForFunction(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4')||'{}')?.squad?.some(Boolean));
  const partial=await quickPage.evaluate(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4')));
  await quickPage.screenshot({path:`${artifacts}/mobile-quick-sim-draft.png`,fullPage:true});
  await quickPage.locator('[data-action="quick-sim"]').click();
  await quickPage.getByRole('button',{name:'Copy result'}).waitFor();
  await quickPage.waitForFunction(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4')||'{}')?.phase==='results');
  quickSave=await quickPage.evaluate(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4')));
  for(const id of partial.squad.filter(Boolean)){
    assert.ok(quickSave.squad.includes(id));
    assert.equal(quickSave.traits[id],partial.traits[id]);
    assert.deepEqual(quickSave.profiles[id],partial.profiles[id]);
  }
  assert.ok(await quickPage.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
  await quickPage.getByRole('button',{name:'Build another team'}).click();
  await quickPage.getByRole('button',{name:'Start a new draft'}).click();
  await quickPage.getByRole('button',{name:'Complete my team'}).click();
  await quickPage.waitForFunction(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4')||'{}')?.squad?.filter(Boolean).length===5);
  const full=await quickPage.evaluate(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4')));
  await quickPage.locator('[data-action="quick-sim"]').click();
  await quickPage.getByRole('button',{name:'Copy result'}).waitFor();
  await quickPage.waitForFunction(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4')||'{}')?.phase==='results');
  quickSave=await quickPage.evaluate(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4')));
  assert.deepEqual(quickSave.squad,full.squad);
  assert.deepEqual(quickSave.traits,full.traits);assert.deepEqual(quickSave.profiles,full.profiles);
  assert.equal(quickSave.tournament.rounds.length,11);
  await quickPage.waitForFunction(()=>JSON.parse(localStorage.getItem('11-0-0:best-runs:v2')||'{}')?.runs?.length===3);
  assert.equal(await quickPage.evaluate(()=>JSON.parse(localStorage.getItem('11-0-0:best-runs:v2')).runs.length),3);
  await quickPage.getByRole('button',{name:'Build another team'}).click();
  await quickPage.getByRole('button',{name:'Start a new draft'}).click();
  await quickPage.locator('[data-action="quick-sim"]').click();
  await quickPage.getByRole('button',{name:'Copy result'}).waitFor();
  await quickPage.waitForFunction(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4')||'{}')?.phase==='results');
  const topThree=await quickPage.evaluate(()=>JSON.parse(localStorage.getItem('11-0-0:best-runs:v2')).runs);
  assert.equal(topThree.length,3);assert.equal(new Set(topThree.map(r=>r.id)).size,3);
  await quickPage.reload();await quickPage.getByRole('button',{name:'Copy result'}).waitFor();
  assert.deepEqual(await quickPage.evaluate(()=>JSON.parse(localStorage.getItem('11-0-0:best-runs:v2')).runs),topThree);
  await quickContext.close();
  // Old reports are independent of current player IDs and active-save rules.
  const historicContext=await browser.newContext();
  const historic=structuredClone(firstRecord);historic.catalogueRelease='retired-catalogue';historic.rulesVersion='retired-rules';
  historic.formElo=9;
  const retired=new Set(historic.squad.map(p=>p.id));
  for(const p of historic.squad){p.id=`retired:${p.id}`;p.personId=`retired:${p.personId}`;}
  for(const round of historic.rounds)for(const board of round.match.boards)for(const side of ['a','b']){
    if(retired.has(board[side].id)){board[side].id=`retired:${board[side].id}`;board[side].personId=`retired:${board[side].personId}`;}
  }
  await historicContext.addInitScript(run=>localStorage.setItem('11-0-0:best-runs:v2',JSON.stringify({version:1,runs:[run]})),historic);
  const historicPage=await historicContext.newPage();historicPage.on('pageerror',error=>errors.push(error.message));
  await historicPage.goto(url);await historicPage.getByRole('button',{name:'Complete my team'}).waitFor();
  // The first draft save is written after the first render, under the save lock;
  // compare against it, not against the empty store it may still be racing.
  await historicPage.waitForFunction(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4'))?.phase==='draft');
  const freshSave=await historicPage.evaluate(()=>localStorage.getItem('11-0-0:save:v4'));
  await historicPage.getByRole('button',{name:'Best runs',exact:true}).click();
  await historicPage.locator('#history-difficulty').selectOption('grandmaster');
  await historicPage.locator('[data-action="run-details"]').click();
  assert.equal(await historicPage.locator('.run-detail .board-result').count(),4);
  await historicPage.locator('[data-action="run-view"][data-view="squad"]').click();
  assert.equal(await historicPage.locator('.run-detail .team-profiles>article').count(),5);
  assert.equal(await historicPage.locator('.run-detail .career-trait').count(),historic.squad.filter(p=>p.traitInfo.career).length);
  assert.equal(await historicPage.evaluate(()=>localStorage.getItem('11-0-0:save:v4')),freshSave);
  await historicContext.close();
  const corruptContext=await browser.newContext();
  await corruptContext.addInitScript(()=>localStorage.setItem('11-0-0:best-runs:v2','{broken-history'));
  const corruptPage=await corruptContext.newPage();corruptPage.on('pageerror',error=>errors.push(error.message));
  await corruptPage.goto(url);await corruptPage.getByRole('button',{name:'Complete my team'}).waitFor();
  assert.equal(await corruptPage.evaluate(()=>localStorage.getItem('11-0-0:best-runs:v2:backup')),'{broken-history');
  await corruptPage.locator('[data-action="quick-sim"]').click();await corruptPage.getByRole('button',{name:'Copy result'}).waitFor();
  await corruptPage.waitForFunction(()=>JSON.parse(localStorage.getItem('11-0-0:best-runs:v2')||'{}')?.runs?.length===1);
  assert.equal(await corruptPage.evaluate(()=>JSON.parse(localStorage.getItem('11-0-0:best-runs:v2')).runs.length),1);
  await corruptContext.close();
  const quotaContext=await browser.newContext();
  await quotaContext.addInitScript(()=>{
    const original=Storage.prototype.setItem;
    Storage.prototype.setItem=function(key,value){if(key==='11-0-0:best-runs:v2')throw new DOMException('Quota exceeded','QuotaExceededError');return original.call(this,key,value);};
  });
  const quotaPage=await quotaContext.newPage();quotaPage.on('pageerror',error=>errors.push(error.message));
  await quotaPage.goto(url);await quotaPage.locator('[data-action="quick-sim"]').click();await quotaPage.getByRole('button',{name:'Copy result'}).waitFor();
  // The result renders before the independent Best runs and active-save locks settle.
  await quotaPage.locator('#toast.visible').filter({hasText:'browser storage could not save it'}).waitFor();
  assert.ok((await quotaPage.locator('#toast').textContent()).includes('browser storage could not save it'));
  await quotaPage.waitForFunction(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4')||'{}')?.phase==='results');
  assert.equal(await quotaPage.evaluate(()=>JSON.parse(localStorage.getItem('11-0-0:save:v4')).phase),'results');
  await quotaPage.getByRole('button',{name:'Best runs',exact:true}).click();assert.equal(await quotaPage.locator('.run-card').count(),1);
  await quotaContext.close();
  // Observable layout contract: every source/game/effective value and label
  // fits its forecast column. Seed 6 on Grandmaster produces fractional effective ratings,
  // rejecting a non-wrapping row that overflows even when integer rows fit.
  const fractionalContext=await browser.newContext();
  const fractionalPage=await fractionalContext.newPage();
  fractionalPage.on('pageerror',error=>errors.push(error.message));
  await fractionalPage.goto(url);
  await fractionalPage.getByRole('button',{name:'Complete my team'}).waitFor();
  await fractionalPage.evaluate(async()=>{
    const e=await import('/engine.js'),rng=e.random(6);
    let state=e.initialState();
    state.difficulty='grandmaster';
    for(let slot=0;slot<5;slot++){
      state=e.drawOffer(state,rng);
      const id=state.offer.players.find(id=>e.canDraft(e.playerById(id),state.squad));
      state=e.selectPlayer(state,id,slot);
    }
    state={...state,phase:'tournament',tournament:e.startTournament(state.squad,state.teamName,6,state.traits,state.profiles,state.format,state.difficulty)};
    localStorage.setItem('11-0-0:save:v4',JSON.stringify(state));
  });
  await fractionalPage.reload();
  await fractionalPage.getByRole('button',{name:'Play round 1'}).waitFor();
  await fractionalPage.evaluate(()=>document.fonts.ready);
  for(const action of ['preview','board-order']){
    await fractionalPage.locator(`.round-actions [data-action="${action}"]`).click();
    assert.ok(await fractionalPage.locator('.forecast-ratings>span:last-child').evaluateAll(values=>values.some(value=>Number(value.firstChild.textContent)%1!==0)));
    for(const width of [320,390,768,1440]){
      await fractionalPage.setViewportSize({width,height:844});
      const assertRatingsFit=async()=>{
        assert.ok(await fractionalPage.locator('#dialog').evaluate(el=>el.scrollWidth<=el.clientWidth),`${action} dialog fits at ${width}px`);
        assert.ok(await fractionalPage.locator('.forecast-ratings').evaluateAll(rows=>rows.every(row=>{
          const bounds=row.getBoundingClientRect();
          return [...row.children].every(child=>{
            const box=child.getBoundingClientRect();
            return box.left>=bounds.left&&box.right<=bounds.right&&child.scrollWidth<=child.clientWidth;
          });
        })),`Both teams' rating values and labels fit at ${width}px`);
      };
      await assertRatingsFit();
      await fractionalPage.locator('[data-action="board-move"][data-slot="0"][data-direction="1"]').click();
      await assertRatingsFit();
    }
    await fractionalPage.keyboard.press('Escape');
  }
  await fractionalContext.close();
  assert.deepEqual(errors,[]);
  console.log('Browser QA passed: manual board order, native keyboard controls and focus return, stable fixtures, reloads, exact-slot substitutions and era-rating disclaimers, incompatible-save backups and independent old-report preservation; system theme, keyboard theme toggle, preference persistence, cross-tab updates and responsive theme controls; top-three personal records, complete archived reports/standings/squads, reset and reload persistence, deduplication, old-catalogue independence, corrupt-history backup and storage failure recovery; stamina/style/form/consistency, profiles, traits, saves, previews, source catalogue, manual and quick drafts/simulation, expert mode, rotation, rounds, standings, sharing, reset, and 320/390/1440px layouts.');
  console.log(`Screenshots: ${artifacts}`);
} finally {await browser.close();}
