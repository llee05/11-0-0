import test from 'node:test';
import assert from 'node:assert/strict';
import {withinRoundoff,portableDigest} from './machine-roundoff.mjs';

// A Node 26 probability and its Node 22 rounding, from the 68dd9db probe.
const node26=0.3075270592518725,node22=0.3075270592518724;

test('fixture comparisons absorb only last-bit roundoff in non-integers', () => {
  const expected={round:3,score:0.5,probabilities:{win:0.24644079506751723,loss:node26},name:'A',boards:[node26,1]};
  const roundoff={round:3,score:0.5,probabilities:{win:0.24644079506751734,loss:node22},name:'A',boards:[node22,1]};
  assert.deepEqual(withinRoundoff(roundoff,expected),expected);
  assert.notDeepEqual(roundoff,expected);
  // Anything beyond roundoff, and any integer, string or shape change, still differs.
  for(const changed of [
    {...roundoff,probabilities:{...roundoff.probabilities,loss:node26+1e-12}},
    {...roundoff,score:0.5+8*Number.EPSILON},
    {...roundoff,round:4},
    {...roundoff,name:'B'},
    {...roundoff,boards:[node22,0]},
    {...roundoff,boards:[node22]},
    {...roundoff,extra:true},
  ])assert.notDeepEqual(withinRoundoff(changed,expected),expected);
  assert.notDeepEqual(withinRoundoff(1,1+4*Number.EPSILON),1+4*Number.EPSILON,'integers compare exactly');
});

test('the portable digest is shared across roundoff but not across real changes', () => {
  assert.equal(portableDigest({p:[node26,0.5,2]}),portableDigest({p:[node22,0.5,2]}));
  assert.notEqual(portableDigest({p:[node26,0.5,2]}),portableDigest({p:[node26+1e-7,0.5,2]}));
  assert.notEqual(portableDigest({p:[node26,0.5,2]}),portableDigest({p:[node26,0.5,3]}));
});
