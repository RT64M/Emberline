import standard from './default/index.js';
import medium from './medium.js';
import basic from './basic.js';
import ultra from './ultra.js';
import expert from './expert.js';
export const BRAINS = Object.freeze({default: medium, basic, expert, ultra, template: standard, challenge: null});
let factory, reference;
export function isolatedSeats(ids,n) {
  if(!ids?.includes('challenge'))return 0;
  let count=0;
  for(let i=0;i<n;i++) if(ids[i]==='challenge'||(reference && (ids[i]||'default')==='default'))count++;
  return count;
}
export function installChallenge(makeSeat, baseline) { factory = makeSeat; reference = baseline; }
export function referenceSeat(parallel) { return reference?.(parallel); }
export function makeChallenge(parallel) {
  if (!factory) throw Error('Challenge runtime missing. Use tools/headless.mjs or the challenge viewer.');
  return factory(parallel);
}
