import './balance-lock.mjs';
import assert from 'node:assert/strict';
import * as data from '../src/data/index.js';
import { createWorld, step } from '../src/sim/world.js';
import { hasMatchParams } from '../src/shell/config.js';

const seen = new WeakSet();
function frozen(value, path) {
  if (!value || typeof value !== 'object' || seen.has(value)) return;
  seen.add(value);
  assert(Object.isFrozen(value), path);
  for (const [k,v] of Object.entries(value)) frozen(v, path + '.' + k);
}
for (const [k,v] of Object.entries(data)) frozen(v, k);
const override = { balance: { economy: { homeIncome: 999 } }, factions: { veil: { incomeMul: 999 } } };
const before = JSON.stringify(data);
assert.throws(() => data.applyOverrides(override), /基础数值已锁定/);
assert.equal(hasMatchParams('?data=' + encodeURIComponent(JSON.stringify(override))), false);
assert.equal(Reflect.set(data.FACTIONS.veil.starter[0], 1, 999), false);
assert.equal(Reflect.set(data.UNIT_DEFS.helios_frigate, 'hp', 999), false);
assert.equal(Reflect.deleteProperty(data.HULLS, 'helios_frigate'), false);
assert.equal(JSON.stringify(data), before);

let cases = 0;
for (const n of [2,3,4,5,6]) {
  const factions = ['helios','veil','lumen','ash','helios','veil'].slice(0,n);
  for (const mode of ['classic','core','invasion','endless']) {
    if (mode === 'invasion' && n < 4) continue;
    for (const level of ['basic','default','expert','ultra','mixed']) {
      const ai = factions.map((_,i) => level === 'mixed' ? (i ? 'basic' : 'default') : level);
      const w = createWorld({seed: 3000, factions, ai, endgame: mode, endless: mode === 'endless'});
      const low = level === 'basic' && !w.endless;
      assert.equal(w.endgame.id, w.endless ? 'classic' : mode);
      assert.equal(!!w.endgame.def.basicPace, low);
      if (!low) assert.equal(w.endgame.def, data.ENDGAMES[w.endgame.id]);
      frozen(w.cfg, 'cfg');
      frozen(w.endgame.def, 'endgame');
      assert.equal(Reflect.set(w.cfg.economy, 'homeIncome', 999), false);
      assert.equal(Reflect.set(w, 'cfg', {}), false);
      assert.equal(Reflect.set(w, 'mapDef', {}), false);
      assert.equal(Reflect.set(w, 'endgame', {}), false);
      assert.equal(Reflect.set(w.endgame, 'def', {}), false);
      for (const f of w.factions) {
        frozen(f.def, f.id);
        assert.equal(Reflect.set(f, 'def', {}), false);
      }
      step(w);
      assert.equal(w.tick, 1);
      cases++;
    }
  }
}
assert.equal(JSON.stringify(data), before);
console.log('PASS 基础数值锁，覆盖 ' + cases + ' 个开局，含四档、混档、三种终局和无间断模式');
