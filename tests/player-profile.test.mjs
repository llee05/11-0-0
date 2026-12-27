import test from 'node:test';
import assert from 'node:assert/strict';
import {STYLES,SWINGS,FORM_ELO,fixedProfile,rollProfile,rollProfiles,validProfile,validProfiles,profileFatigue,nextFatigue,validFatigue,performanceSwing,styleEffect,nextForm,restedForm,performanceSeed} from '../dist/player-profile.js';
import {random} from '../dist/engine.js';

const unknown={id:'u',personId:'unprofiled',rating:2600};
test('profiles roll bounded attributes and form, while career presets stay fixed across editions',()=>{
  const magnus={id:'magnus-2026',personId:'fide:1503014'};
  const expected=fixedProfile(magnus);
  assert.equal(expected.stamina,5);
  for(let seed=0;seed<100;seed++){
    assert.ok(validProfile(rollProfile(unknown,random(seed)),unknown));
    const profile=rollProfile(magnus,random(seed));
    assert.ok(validProfile(profile,magnus));
    for(const key of Object.keys(expected))assert.equal(profile[key],expected[key]);
    assert.deepEqual(fixedProfile({...magnus,id:'magnus-2014'}),expected);
  }
  assert.equal(rollProfile(unknown,()=>0).form,-2);
  assert.equal(rollProfile(unknown,()=>0.999).form,2);
  const map=rollProfiles([unknown],random(1));assert.ok(validProfiles(['u'],map,()=>unknown));
  for(const profile of [{...map.u,stamina:0},{...map.u,captaincy:6},{...map.u,consistency:1.5},{...map.u,form:3},{...map.u,style:'made-up'},{...map.u,extra:true}])assert.equal(validProfile(profile,unknown),false);
  assert.equal(validProfiles(['u'],{},()=>unknown),false);
  assert.equal(validProfile({...rollProfile(magnus,()=>0),stamina:1},magnus),false);
});
test('fatigue accumulates by stamina, persists across rest and has bounded penalties',()=>{
  assert.equal(nextFatigue(0,true,{stamina:1}),13);
  assert.equal(nextFatigue(0,true,{stamina:5}),9);
  assert.equal(nextFatigue(95,true,{stamina:1}),100);
  assert.equal(nextFatigue(70,false,{stamina:1}),40);
  assert.equal(nextFatigue(20,false,{stamina:5}),0);
  assert.equal(profileFatigue(null,24),0);
  assert.equal(profileFatigue(null,70),23);
  assert.equal(profileFatigue('grinder',70),11.5);
  assert.equal(profileFatigue(null,100),38);
  assert.equal(profileFatigue('grinder',100),19);
  assert.equal(profileFatigue(null,25),0.5);
  assert.equal(profileFatigue('grinder',25),0.25);
  for(const invalid of [-1,101,1.5,NaN,'20'])assert.equal(validFatigue(invalid),false);
});
test('profiles contain gameplay attributes without captaincy',()=>{
  for(const player of [unknown,{id:'magnus',personId:'fide:1503014'}]){
    const profile=rollProfile(player,random(3));
    assert.deepEqual(Object.keys(profile).sort(),['consistency','form','stamina','style']);
    assert.equal(validProfile({...profile,captaincy:5},player),false);
  }
});
test('styles have symmetric rules, consistency narrows daily swings and form evolves around expectations',()=>{
  assert.equal(FORM_ELO*2,12);
  assert.deepEqual(SWINGS.slice(1),[16,12,8,4,2]);
  for(const a of STYLES)for(const b of STYLES)for(const kind of ['sharp','quiet','technical','theory']){
    const effect=styleEffect(a.id,b.id,{kind});
    assert.ok(Math.abs(effect.bonus)<=16&&Math.abs(effect.draw)<=0.04);
  }
  for(let c=1;c<=5;c++){
    assert.equal(performanceSwing(c,()=>0),-SWINGS[c]);
    assert.equal(performanceSwing(c,()=>0.99999),SWINGS[c]);
    assert.equal(performanceSwing(c,()=>0.5),0);
  }
  assert.equal(nextForm(0,1,0.5),1);assert.equal(nextForm(0,0,0.5),-1);
  assert.equal(nextForm(0,0.5,0.2),1);assert.equal(nextForm(0,0.5,0.8),-1);
  assert.equal(nextForm(0,0.5,0.5),0);assert.equal(nextForm(2,1,0.1),2);
  assert.equal(nextForm(-2,0,0.9),-2);assert.equal(restedForm(-2),-1);assert.equal(restedForm(2),1);
  assert.equal(performanceSeed(1,2,'YOU','p'),performanceSeed(1,2,'YOU','p'));
  assert.notEqual(performanceSeed(1,2,'YOU','p'),performanceSeed(1,3,'YOU','p'));
  assert.notEqual(performanceSeed(1,2,'YOU','p'),performanceSeed(1,2,'AI','p'));
});

test('condition outlooks split the reference outlook by board condition without changing it', async () => {
  const {profileOutlook, conditionOutlook, CONDITIONS} = await import('../dist/player-profile.js');
  const {TRAITS} = await import('../dist/traits.js');
  assert.equal(CONDITIONS.reduce((sum, c) => sum + c.weight, 0), 1);
  for (const trait of [null, ...TRAITS.map(t => t.id)]) for (const style of STYLES.map(s => s.id)) for (const rating of [2600, 2720, 2850]) {
    const split = conditionOutlook(trait, style, rating), whole = profileOutlook(trait, style, rating);
    assert.equal(split.length, CONDITIONS.length);
    const bonus = split.reduce((sum, c, i) => sum + CONDITIONS[i].weight * c.bonus, 0), draw = split.reduce((sum, c, i) => sum + CONDITIONS[i].weight * c.draw, 0);
    assert.ok(Math.abs(bonus - whole.bonus) < 1e-9, `${trait} ${style}`);
    assert.ok(Math.abs(draw - whole.draw) < 1e-12);
  }
  // A rook-ending specialist peaks only in rook endings.
  const rook = conditionOutlook('rook', 'positional', 2720);
  assert.ok(rook[3].bonus > rook[4].bonus + 60);
});

test('an explicit scouting population resolves both sides of a counter without changing the default outlook', async () => {
  const {conditionOutlook, CONDITIONS} = await import('../dist/player-profile.js');
  const reference = conditionOutlook('counterattacker', 'defensive', 2720);
  const sharp = CONDITIONS.findIndex(c => c.kind === 'sharp');
  const attackers = [{trait: 'attacker', style: 'attacking', weight: 1}];
  const quiet = [{trait: 'positional', style: 'positional', weight: 1}];
  // In sharp play the counter and defensive style give 64+12. The attacker
  // receives 64+16. The positional opponent instead takes the -12/-6 costs.
  const versusAttacker = conditionOutlook('counterattacker', 'defensive', 2720, attackers)[sharp];
  assert.equal(versusAttacker.bonus, -4);
  assert.equal(conditionOutlook('counterattacker', 'defensive', 2720, quiet)[sharp].bonus, 18);
  const reverse = conditionOutlook('attacker', 'attacking', 2720,
    [{trait: 'counterattacker', style: 'defensive', weight: 1}])[sharp];
  assert.equal(reverse.bonus, 4);
  assert.deepEqual(conditionOutlook('counterattacker', 'defensive', 2720), reference);
});
