import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {PLAYER_BIOS} from '../dist/player-bios-data.js';
import {CAREER_PROFILES} from '../dist/traits.js';
import {ageOn, biographyFor, biographyMarkup, playerName, biographyDialog} from '../dist/player-biography.js';
import {BROWSER_ASSETS} from '../scripts/browser-assets.mjs';

const validDate = value => /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  new Date(value).toISOString().slice(0,10) === value;
function sources(field) {
  assert.ok(Array.isArray(field.sources) && field.sources.length > 0);
  for (const url of field.sources) assert.match(url, /^https?:\/\/[^\s]+$/);
}
function textFact(field) {
  assert.ok(typeof field.text === 'string' && field.text.trim().length > 0);
  sources(field);
}

test('biography data covers the sourced career batch with localised, cited 60–450 word biographies', () => {
  assert.equal(PLAYER_BIOS.schemaVersion, 1);
  assert.deepEqual(Object.keys(PLAYER_BIOS.players).sort(), CAREER_PROFILES.map(p=>p.personId).sort());
  const allowed = ['fullName','biography','style','openings','achievements','birthDate','deathDate','peakRating','portrait','olympiads'];
  for (const [id, locales] of Object.entries(PLAYER_BIOS.players)) {
    assert.ok(locales.en, id);
    for (const [locale, record] of Object.entries(locales)) {
      assert.match(locale, /^[a-z]{2}(?:-[A-Z]{2})?$/);
      assert.ok(Object.keys(record).every(key => allowed.includes(key)), id);
      for (const key of ['fullName','biography','style']) textFact(record[key]);
      const words = record.biography.text.trim().split(/\s+/u).length;
      assert.ok(words >= 60 && words <= 450, `${id}: ${words} words`);
      if (record.openings) textFact(record.openings);
      assert.ok(record.achievements.length >= 2 && record.achievements.length <= 3, id);
      record.achievements.forEach(textFact);
      for (const key of ['birthDate','deathDate']) if (record[key]) {
        assert.ok(validDate(record[key].value), id); sources(record[key]);
      }
      if (record.peakRating) {
        assert.ok(Number.isInteger(record.peakRating.value) && record.peakRating.value > 2000);
        assert.ok(validDate(record.peakRating.date)); sources(record.peakRating);
      }
      const years = new Set();
      for (const entry of record.olympiads || []) {
        assert.ok(Number.isInteger(entry.year) && entry.year >= 1927);
        assert.ok(!years.has(entry.year), id); years.add(entry.year); textFact(entry);
      }
    }
  }
});

test('OlimpBase medals survive extraction, publication and the earlier-appearance view', () => {
  const url = 'https://www.olimpbase.org/players/npv393vg.html';
  const expected = [
    {year: 2016, text: 'USA · Board 1 · Team gold, Individual bronze', sources: [url]},
    {year: 2018, text: 'USA · Board 1 · Team silver, Individual silver', sources: [url]},
  ];
  const parsed = JSON.parse(execFileSync('python3', ['-B', '-c',
    `import json, pathlib, runpy
extract = runpy.run_path('scripts/import-biography-olympiads.py')['appearances']
print(json.dumps(extract(pathlib.Path('tests/fixtures/caruana-olympiads.html').read_text(), '${url}')))`,
  ], {encoding: 'utf8'}));
  assert.deepEqual(parsed, expected);
  const player = {...carlsen, personId: 'fide:2020009', name: 'Fabiano Caruana'};
  const records = biographyFor(player).olympiads;
  for (const entry of expected) assert.deepEqual(records.find(o => o.year === entry.year), entry);
  assert.match(biographyMarkup(player), /2018 · USA · Board 1 · Team silver, Individual silver/);
});

test('every committed portrait has free licence metadata, attribution, matching bytes and an offline/static allowlist entry', () => {
  const paths=[];
  for (const locales of Object.values(PLAYER_BIOS.players)) for (const record of Object.values(locales)) {
    const p=record.portrait; if (!p) continue;
    assert.match(p.path,/^portraits\/[a-z0-9-]+\.(?:jpg|png)$/);
    for (const key of ['author','licence','licenceUrl','source','changes','sha256']) assert.ok(typeof p[key]==='string' && p[key].trim());
    assert.match(p.licence,/^(?:Public domain|CC0|CC BY(?:-SA)? \d\.\d(?: [a-z]+)?)$/);
    assert.match(p.source,/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
    assert.match(p.licenceUrl,/^https:\/\/(?:creativecommons\.org|commons\.wikimedia\.org)\//);
    const bytes=readFileSync(new URL(`../dist/${p.path}`,import.meta.url));
    assert.ok(bytes.length < 100_000, p.path);
    assert.equal(createHash('sha256').update(bytes).digest('hex'),p.sha256);
    assert.ok(BROWSER_ASSETS.includes(p.path)); paths.push(p.path);
  }
  assert.ok(paths.length > 0);
  assert.deepEqual(readdirSync(new URL('../dist/portraits/',import.meta.url)).sort(),paths.map(p=>p.slice(10)).sort());
  for (const name of ['player-biography.js','player-bios-data.js']) assert.ok(BROWSER_ASSETS.includes(name));
});

test('excluded portraits use initials in names and records and leave the asset cohort', () => {
  for (const [personId, name, path] of [
    ['fide:25092340', 'Nihal Sarin', 'fide-25092340'],
    ['chessmetrics:19593', 'José Raúl Capablanca', 'chessmetrics-19593'],
    ['chessmetrics:93234', 'Aron Nimzowitsch', 'chessmetrics-93234'],
    ['chessmetrics:63804', 'Paul Keres', 'chessmetrics-63804'],
    ['fide:1170546', 'Jan-Krzysztof Duda', 'fide-1170546'],
  ]) {
    const player = {...carlsen, personId, name};
    assert.equal(biographyFor(player).portrait, undefined);
    assert.match(playerName(player, true), /player-initials/);
    const html = biographyMarkup(player);
    assert.match(html, /player-initials/);
    assert.doesNotMatch(html, /<img|bio-credit/);
    assert.ok(!BROWSER_ASSETS.includes(`portraits/${path}.jpg`));
  }
});

const carlsen = {id:'NOR-2026:fide:1503014', personId:'fide:1503014', name:'Magnus Carlsen', flag:'🇳🇴',
  federation:'NOR', title:'GM', year:2026, rawRating:2840, estimated:false,
  source:{date:'2026-01-01',url:'https://ratings.fide.com/download_lists.phtml'}};

test('reference markup uses historical source dates, distinguishes estimates and never substitutes future peaks or appearances', () => {
  const before=structuredClone(carlsen);
  const html=biographyMarkup(carlsen,[carlsen]);
  assert.match(html,/Age on source date<\/dt><dd>35/);
  assert.match(html,/Published FIDE peak by this date<\/dt><dd>2882/);
  assert.match(html,/photo|Photo/); assert.match(html,/Recorded earlier Olympiads/);
  const early={...carlsen,year:2010,source:{...carlsen.source,date:'2010-01-01'},rawRating:2810};
  const future={...carlsen,rawRating:2999};
  const older=biographyMarkup(early,[early,future]);
  assert.doesNotMatch(older,/Published FIDE peak by this date/);
  assert.match(older,/Highest sampled rating to date<\/dt><dd>2810/);
  assert.doesNotMatch(older,/2999|<li>2014|<li>2022/);
  const estimated=biographyMarkup({...early,estimated:true},[{...early,estimated:true},future]);
  assert.match(estimated,/Chessmetrics estimate/); assert.doesNotMatch(estimated,/FIDE standard rating/);
  assert.deepEqual(carlsen,before);
});

test('unprofiled and archived players retain their source stats without placeholder biographies; names and sources are escaped', () => {
  const p={...carlsen,personId:'fide:unknown',name:'<A> "Example"',source:{date:'2000-01-01',url:'javascript:alert(1)'}};
  assert.equal(biographyFor(p),null);
  assert.equal(biographyFor(carlsen,'fr'),null);
  const html=biographyMarkup(p,[p]);
  assert.match(html,/&lt;A&gt; &quot;Example&quot;/);
  assert.match(html,/player-initials/);
  assert.match(html,/FIDE standard rating<\/dt><dd>2840/);
  assert.doesNotMatch(html,/Career overview|Playing style|Career achievements|Photo:|coming soon|javascript:/i);
  const name=playerName(p,true);
  assert.match(name,/type="button"/); assert.match(name,/data-action="player-bio"/);
  assert.ok(!name.includes('<A>'));
  const raw=name.match(/data-player="([^"]+)"/)[1].replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&');
  assert.deepEqual(JSON.parse(raw).source,p.source);
});

test('age arithmetic handles birthdays and refuses missing or pre-birth dates', () => {
  assert.equal(ageOn('1990-11-30','2014-11-29'),23);
  assert.equal(ageOn('1990-11-30','2014-11-30'),24);
  assert.equal(ageOn(null,'2014-11-30'),null);
  assert.equal(ageOn('1990-11-30','1980-01-01'),null);
});

function dialogFixture() {
  const handlers=new Map(), focus=[];
  const dialog={open:false,scrollTop:9,addEventListener:(name,fn)=>handlers.set(name,fn),
    showModal(){this.open=true;},close(){this.open=false;handlers.get('close')();},
    getBoundingClientRect:()=>({left:20,right:300,top:20,bottom:500})};
  const button={focus:()=>focus.push('close')};
  const content={innerHTML:'',querySelector:()=>button};
  const trigger={isConnected:true,focus:()=>focus.push('trigger')};
  const open=biographyDialog(dialog,content,id=>id==='valid'?carlsen:null,p=>`<h2>${p.name}</h2>`);
  return {dialog,content,trigger,focus,open,emit:(type,event)=>handlers.get(type)(event)};
}
test('dialog opens without mutating game state, focuses its close control and ignores absent players', () => {
  const f=dialogFixture(); f.open('missing',f.trigger); assert.equal(f.dialog.open,false);
  f.open('valid',f.trigger); assert.equal(f.dialog.open,true); assert.equal(f.dialog.scrollTop,0);
  assert.deepEqual(f.focus,['close']); assert.match(f.content.innerHTML,/Magnus Carlsen/);
  f.open('missing',null); assert.equal(f.dialog.open,true);
});
for (const way of ['Escape','close button','outside click']) test(`dialog closes via ${way} and restores focus to its opener`, () => {
  const f=dialogFixture(); f.open('valid',f.trigger);
  if (way==='Escape') {let prevented=false;f.emit('cancel',{preventDefault:()=>{prevented=true;}});assert.equal(prevented,true);}
  else if (way==='close button') f.emit('click',{target:{closest:()=>true}});
  else {f.dialog.closest=()=>false;f.emit('click',{target:f.dialog,clientX:10,clientY:10});}
  assert.equal(f.dialog.open,false); assert.deepEqual(f.focus,['close','trigger']);
});
test('dialog padding does not close it, and a removed opener is not refocused', () => {
  const f=dialogFixture(); f.open('valid',f.trigger);f.dialog.closest=()=>false;
  f.emit('click',{target:f.dialog,clientX:30,clientY:30}); assert.equal(f.dialog.open,true);
  f.trigger.isConnected=false;f.dialog.close();assert.deepEqual(f.focus,['close']);
});

test('record navigation connects tabs and panels and keeps the career and edition scopes explicit', () => {
  const html = biographyMarkup(carlsen, [carlsen]);
  const tabs = [...html.matchAll(/role="tab" id="bio-tab-([^"]+)"[^>]+aria-controls="([^"]+)"[^>]+aria-selected="(true|false)" tabindex="(-?\d+)"/g)];
  assert.deepEqual(tabs.map(t => t[1]), ['overview', 'style', 'games', 'olympiads', 'achievements', 'sources']);
  assert.match(html, /role="tablist" aria-label="Player record sections"/);
  for (const [, id, panel, selected, tabIndex] of tabs) {
    assert.equal(panel, `bio-panel-${id}`);
    assert.equal(selected, String(id === 'overview'));
    assert.equal(tabIndex, id === 'overview' ? '0' : '-1');
    assert.ok(html.includes(`id="${panel}" aria-labelledby="bio-tab-${id}" tabindex="0"${id === 'overview' ? '' : ' hidden'}`));
  }
  assert.match(html, /Full career/);
  assert.match(html, /Source edition · 2026-01-01/);
  assert.match(html, /<details class="bio-more-sources">/);
  assert.match(html, /<details class="bio-citations"><summary>Sources<\/summary>/);
  const statsOnly = biographyMarkup({...carlsen, personId: 'unknown'}, [carlsen]);
  assert.equal([...statsOnly.matchAll(/role="tab" /g)].length, 2);
  assert.match(statsOnly, /Edition record/);
  assert.doesNotMatch(statsOnly, /Full career/);
});

test('narratives preserve paragraph boundaries and escape each paragraph', () => {
  const record = PLAYER_BIOS.players[carlsen.personId].en;
  const original = record.biography.text;
  try {
    record.biography.text = 'First <paragraph>.\n\nSecond & final paragraph.';
    const html = biographyMarkup(carlsen);
    assert.match(html, /<p>First &lt;paragraph&gt;\.<\/p><p>Second &amp; final paragraph\.<\/p>/);
  } finally { record.biography.text = original; }
});

function navigationFixture(horizontal = false) {
  const handlers = new Map(), panels = new Map();
  const list = {scrollWidth: 600, clientWidth: 300, offsetLeft: 0, scrollLeft: 0,
    orientation: horizontal ? 'horizontal' : 'vertical', getAttribute() {return this.orientation;}};
  const tabs = ['overview', 'style', 'sources'].map((id, i) => {
    panels.set(`#bio-panel-${id}`, {hidden: i !== 0});
    return {id, selected: i === 0, tabIndex: i === 0 ? 0 : -1, offsetLeft: i * 120, parentElement: list,
      closest: selector => selector === '[data-bio-tab]' ? tabs[i] : null,
      getAttribute: () => `bio-panel-${id}`, setAttribute(name, value) {this.selected = value === 'true';},
      focus() {this.focused = true;}};
  });
  const content = {querySelectorAll: () => tabs, querySelector: id => panels.get(id)};
  const dialog = {addEventListener: (name, fn) => handlers.set(name, fn)};
  biographyDialog(dialog, content, () => null, () => '');
  const key = (index, key) => {
    let prevented = false;
    handlers.get('keydown')({target: tabs[index], key, preventDefault() {prevented = true;}});
    return prevented;
  };
  return {tabs, panels, list, key, click: index => handlers.get('click')({target: tabs[index]})};
}

for (const horizontal of [false, true]) test(`${horizontal ? 'horizontal' : 'vertical'} tabs support arrows, wrapping, Home, End and pointer selection`, () => {
  const f = navigationFixture(horizontal), next = horizontal ? 'ArrowRight' : 'ArrowDown';
  assert.equal(f.key(0, next), true);
  assert.equal(f.tabs[1].selected, true);
  assert.equal(f.tabs[1].tabIndex, 0);
  assert.equal(f.tabs[1].focused, true);
  assert.equal(f.panels.get('#bio-panel-style').hidden, false);
  assert.equal(f.panels.get('#bio-panel-overview').hidden, true);
  f.key(1, 'End'); assert.equal(f.tabs[2].selected, true);
  f.key(2, next); assert.equal(f.tabs[0].selected, true);
  f.key(2, 'Home'); assert.equal(f.tabs[0].selected, true);
  assert.equal(f.key(0, 'Tab'), false);
  f.click(2); assert.equal(f.tabs[2].selected, true);
  assert.equal(f.list.scrollLeft, 232);
  assert.equal(f.tabs.filter(t => t.tabIndex === 0).length, 1);
});

test('audited peak corrections follow the official list rather than a later summary', () => {
  // The official July 1984 list rates Adorján 2580 (OlimpBase); a summary infobox gave 2570 in January.
  const peak = PLAYER_BIOS.players['historical:adorjan andras'].en.peakRating;
  assert.deepEqual(peak, {value: 2580, date: '1984-07-01', sources: ['https://www.olimpbase.org/Elo/player/A/Adorjan%2C%20Andras.html']});
});

test('career-trait rationales and biography style notes agree and keep their audited citations', () => {
  // The 25 December history audit checked every rationale against its cited page.
  for (const profile of CAREER_PROFILES) {
    const style = PLAYER_BIOS.players[profile.personId].en.style;
    assert.equal(style.text, profile.reason, profile.name);
    assert.ok(style.sources.includes(profile.source), profile.name);
  }
  // Removed or unreachable pages are cited through their current or archived copies.
  const retired = ['https://chessbase.in/news/How-Kevin-Goh-Wei-Ming-became-a-Grandmaster/1000', 'https://astrakhan2010.fide.com/',
    'https://www.englishchess.org.uk/wp-content/uploads/2025/06/Yearbook-2025-complete-compressed.pdf', 'https://mitpressbookstore.mit.edu/'];
  const cited = [...CAREER_PROFILES.map(p => p.source), ...JSON.stringify(PLAYER_BIOS).match(/"https?:[^"]+"/g).map(url => url.slice(1, -1))];
  for (const url of cited) assert.ok(!retired.some(prefix => url.startsWith(prefix)), url);
  // Goh assesses Li in the annotations attached to the interview. The game assignment predates this citation correction.
  const li = CAREER_PROFILES.find(p => p.personId === 'fide:8604436');
  assert.equal(li.trait, 'attacker');
  assert.equal(li.source, 'https://chessbase.in/news/How-Kevin-Goh-Wei-Ming-became-a-Grandmaster');
  assert.match(li.reason, /notes to their 2012 Asian Nations Cup game/);
  assert.match(li.reason, /Goh credits his opening preparation and his willingness to attack/);
});

test('audited birth dates follow primary sources', () => {
  const bio = id => PLAYER_BIOS.players[id].en;
  // Confirmed by the official Biel 2007 booklet, the player's own site and Winter's survey of the standard date.
  assert.equal(bio('fide:2803895').birthDate.value, '1978-02-10');
  assert.ok(bio('fide:2803895').birthDate.sources.some(url => url.includes('bielchessfestival.ch')));
  assert.equal(bio('fide:623539').birthDate.value, '1990-10-21');
  assert.ok(bio('fide:623539').birthDate.sources.includes('https://www.mvlchess.com/en/biography/'));
  assert.equal(bio('chessmetrics:58966').birthDate.value, '1868-05-25');
  assert.ok(bio('chessmetrics:58966').birthDate.sources.includes('https://www.chesshistory.com/winter/extra/janowsky.html'));
  // The Russian Chess Federation profile gives Smirin's birth date, previously missing.
  assert.deepEqual(bio('fide:2801990').birthDate, {value: '1968-01-12', sources: ['https://ruchess.ru/en/persons_of_day/ilia_smirin/']});
  assert.equal(ageOn(bio('fide:2801990').birthDate.value, '2001-07-01'), 33);
  // The Russian Chess Federation profile records a third consecutive Ukrainian title at the end of 1940.
  const ukraine = bio('chessmetrics:14127').achievements.find(a => a.text === 'Ukrainian champion, 1938–1940.');
  assert.ok(ukraine.sources.includes('https://www.ruchess.ru/en/persons_of_day/isaac_boleslavsky/'));
});

test('edition ages follow the federation roster for Jakovenko and omit disputed dates for Reshevsky', () => {
  const jakovenko = {...carlsen, personId: 'fide:4122356', source: {...carlsen.source, date: '2004-06-28'}};
  const html = biographyMarkup(jakovenko);
  assert.match(html, /Age on source date<\/dt><dd>21</);
  assert.ok(html.includes('https://ruchess.ru/ratings/candidates_2013.pdf#page=5'));
  const reshevsky = {...carlsen, personId: 'historical:reshevsky samuel h', year: 1972,
    source: {...carlsen.source, date: '1972-07-01'}};
  assert.doesNotMatch(biographyMarkup(reshevsky), /Age on source date|Date of birth:/);
});

test('Spassky first qualifies for the published FIDE peak on the July 1971 list', () => {
  const spassky = {...carlsen, personId: 'fide:600024', year: 1971};
  const on = date => biographyMarkup({...spassky, source: {...spassky.source, date}});
  assert.doesNotMatch(on('1971-01-01'), /Published FIDE peak by this date/);
  assert.match(on('1971-07-01'), /Published FIDE peak by this date<\/dt><dd>2690/);
  assert.ok(on('1971-07-01').includes('https://www.olimpbase.org/Elo/Elo197107e.html'));
});

test('Blübaum’s qualifying place and Nakamura’s interview have field-specific citations', () => {
  const achievements = PLAYER_BIOS.players['fide:24651516'].en.achievements;
  const grandSwiss = achievements.find(a => a.sources.includes('https://grandswiss2025.fide.com/2025/09/15/'));
  assert.match(grandSwiss.text, /on tiebreak after sharing second/);
  const interview = PLAYER_BIOS.players['fide:2016192'].en.style;
  assert.match(interview.text, /chapter 6, p\. 137\b/);
  assert.ok(interview.sources.includes('https://www.edition-olms.com/buecher/fighting-chess-with-hikaru-nakamura/'));
});
