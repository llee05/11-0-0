// Supported V8 versions can round the same stored probability differently in its
// last bit: 10 ** x changed between Node 22 and Node 26. Fixtures recorded on one
// engine therefore compare under the rule validSave and carryForward use
// (dist/engine-save.js): integers, strings and structure exactly, non-integers
// within 4 machine epsilons.
import {createHash} from 'node:crypto';

const close=(a,b)=>!Number.isInteger(a)&&!Number.isInteger(b)&&
  Math.abs(a-b)<=4*Number.EPSILON*Math.max(1,Math.abs(a),Math.abs(b));

// actual with each non-integer that is within roundoff of expected's value replaced
// by that value, so assert.deepEqual reports only genuine differences.
export function withinRoundoff(actual,expected){
  if(typeof actual==='number'&&typeof expected==='number')return actual!==expected&&close(actual,expected)?expected:actual;
  if(Array.isArray(actual))return Array.isArray(expected)?actual.map((v,i)=>withinRoundoff(v,expected[i])):actual;
  if(actual&&typeof actual==='object'&&expected&&typeof expected==='object'&&!Array.isArray(expected))
    return Object.fromEntries(Object.entries(actual).map(([k,v])=>[k,Object.hasOwn(expected,k)?withinRoundoff(v,expected[k]):v]));
  return actual;
}

// A digest that every supported engine computes alike: non-integers rounded to nine
// significant digits, everything else exact.
export const portableDigest=value=>createHash('sha256').update(JSON.stringify(value,
  (_,v)=>typeof v==='number'&&!Number.isInteger(v)?Number(v.toPrecision(9)):v)).digest('hex');

// The V8 line (major.minor) that fixes how this engine rounds.
export const V8_LINE=process.versions.v8.split('.').slice(0,2).join('.');
