// AI 调度门面：每个势力挂一套 AI（F.brain），按槽位分派——运营 economy、指挥 command、战斗 combat。
// 一套 AI 没写的槽位或函数回落到默认 AI，所以挑战者可以只改其中一块。各槽位的调用时机与要写的字段见 brains/template/index.js。
// 这里保留的只有引擎的活：调用节奏、局势感知、编队成员清理与战力统计、流亡与出局势力的处理。
import { BRAINS } from './brains/index.js';
import { assess } from './perception.js';

const SLOTS = ['economy', 'command', 'combat'];

// 把一套 AI 的各槽位与默认 AI 逐个函数合并
function compose(id) {
  const brain = BRAINS[id];
  if (!brain) throw new Error(`未知 AI：${id}（可选：${Object.keys(BRAINS).join(', ')}）`);
  const out = { id };
  for (const slot of SLOTS) out[slot] = { ...BRAINS.default[slot], ...brain[slot] };
  return out;
}

// ids：与参战势力同序的 AI 名字，缺的或空的用 default。
export function resolveBrains(ids, n) {
  return Array.from({ length: n }, (_, i) => compose(ids?.[i] || 'default'));
}

export const brainIds = () => Object.keys(BRAINS);

export function strategic(world) {
  const every = world.cfg.ai.thinkEvery;
  for (const F of world.factions) {
    if (!F.alive || F.exile || (world.tick + F.idx * 7) % every !== 0) continue;   // 流亡中由 exile 系统直接指挥回防
    assess(world, F);
    F.brain.economy.think(world, F);
    F.brain.command.think(world, F);
  }
}

export function squads(world) {
  const list = world.squads;
  let k = 0;
  for (let i = 0; i < list.length; i++) {
    const sq = list[i];
    if (sq.dead) continue;
    const ms = sq.members;
    let n = 0, active = 0, str = 0;
    for (let j = 0; j < ms.length; j++) {
      const u = ms[j];
      if (!u.alive) continue;
      ms[n++] = u;
      // 撤退中的舰不算能当场作战的兵力
      if (u.ai.state === 'retreat') continue;
      active++;
      str += u.value * (u.hp / u.maxHp);
    }
    ms.length = n;
    if (n === 0 && sq.role !== 'reserve') { sq.dead = true; continue; }
    list[k++] = sq;
    sq.str = str;
    if (active === 0) continue;
    world.factions[sq.f].brain.combat.squad(world, sq);
  }
  list.length = k;
}

export function ships(world) {
  for (const u of world.units) {
    if (!u.alive || !u.mobile || u.isStructure) continue;
    const F = world.factions[u.f];
    if (!F.alive && !F.invader) { u.ctl.speed = 0; continue; }   // 入侵者不算参战势力（alive 为假），但它的舰照常行动
    F.brain.combat.ship(world, u, F);
  }
}
