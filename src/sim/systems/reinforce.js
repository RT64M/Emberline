// 增援：每局抽一条全场通用的条件（world.reinforce，data/reinforcements.js），哪个势力满足，一支舰队就跃迁到它母星外侧并编入预备队。
import { UNIT_DEFS } from '../../data/index.js';
import { createUnit, joinSquad } from '../entities.js';

const others = (world, F, pick) => {
  let top = 0;
  for (const E of world.factions) if (E.alive && E !== F) top = Math.max(top, pick(E));
  return top;
};

// 判定方式注册表：返回条件此刻是否成立。新的判定方式在这里加一项。
const TESTS = {
  facilities: (w, F, c) => F.facs.filter((f) => !f.def.nodeStructure).length <= c.atMost,
  homeHp: (w, F, c) => F.home.hp < F.home.maxHp * c.below,   // 母星已毁（流亡中）也算
  strengthRatio: (w, F, c) => F.strength < others(w, F, (E) => E.strength) * c.below,
  nodes: (w, F, c) => F.nodes <= c.atMost,
  ships: (w, F, c) => F.ships <= c.atMost,
  stat: (w, F, c) => F.stats[c.stat] >= c.atLeast,
  threat: (w, F) => F.ai.threat > 0,
  incomeRatio: (w, F, c) => F.income < others(w, F, (E) => E.income) * c.below,
};

function arrive(world, F) {
  const rc = world.cfg.reinforce, c = world.reinforce.cond, rng = world.rng;
  // 规模跟着全局战力走：场上存活势力的平均战力越高，来的舰队越大
  let sum0 = 0, alive = 0;
  for (const E of world.factions) if (E.alive) { sum0 += E.strength; alive++; }
  let value = Math.max(rc.min, (sum0 / Math.max(1, alive)) * rc.share) * c.power * rng.range(rc.jitter[0], rc.jitter[1]);
  const total = value;
  // 从母星背向战场中心的一侧跃迁进来
  const dx = F.home.x - world.cx, dy = F.home.y - world.cy, d = Math.hypot(dx, dy) || 1;
  const x = F.home.x + (dx / d) * rc.spawnDist, y = F.home.y + (dy / d) * rc.spawnDist;
  const face = Math.atan2(-dy, -dx);
  // 按排产权重随机编成；不含旗舰，也不让单艘舰吃掉一半以上的规模
  const pool = F.def.roster.filter(([id]) => !UNIT_DEFS[id].limit && UNIT_DEFS[id].cost <= total * 0.5);
  let cheapest = Infinity, sum = 0;
  for (const [id, wgt] of pool) { cheapest = Math.min(cheapest, UNIT_DEFS[id].cost); sum += wgt; }
  let n = 0;
  while (value >= cheapest && n < rc.maxShips) {
    let r = rng.next() * sum, id = pool[pool.length - 1][0];
    for (const [pid, wgt] of pool) { r -= wgt; if (r <= 0) { id = pid; break; } }
    const cost = UNIT_DEFS[id].cost;
    if (cost > value) { id = pool.find(([pid]) => UNIT_DEFS[pid].cost <= value)[0]; }
    value -= UNIT_DEFS[id].cost;
    const a = rng.range(0, Math.PI * 2), r2 = Math.sqrt(rng.next()) * rc.scatter;
    const u = createUnit(world, id, F.idx, x + Math.cos(a) * r2, y + Math.sin(a) * r2, face);
    joinSquad(u, F.reserve);
    F.stats.built++;
    n++;
  }
  F.reinforce.done = true;
  F.reinforce.at = world.time;
  world.events.push({ t: 'reinforce', f: F.idx, x, y, value: total - value, ships: n, cond: c });
}

export function reinforce(world) {
  const rc = world.cfg.reinforce;
  if (world.tick % rc.checkEvery !== 0 || world.over) return;
  for (const F of world.factions) {
    const R = F.reinforce;
    if (!F.alive || R.done) continue;
    const c = world.reinforce.cond;
    // 只帮弱者：场上最强的一方不触发
    const ok = world.time >= (c.after || 0) && F.strength <= others(world, F, (E) => E.strength) && TESTS[c.kind](world, F, c);
    if (!ok) { R.since = -1; continue; }
    if (R.since < 0) R.since = world.time;
    if (world.time - R.since >= (c.hold || 0)) arrive(world, F);
  }
}
