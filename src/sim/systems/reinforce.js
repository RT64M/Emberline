// 增援：每局抽一条全场通用的条件（world.reinforce，data/reinforcements.js），哪个势力满足，一支舰队就跃迁到它母星外侧并编入预备队。
// 无间断模式下改用常驻的几条条件（world.reinforce.conds），任一条成立就来，冷却后可再来。两种模式都不给场上最强的一方。
// 舰船之外还拨一笔资金，并在母星的空设施位上立刻建好一座生产设施（满了或母星已毁就折成资金），让落后的一方真有本钱翻盘。
// reinforce 事件带上这批舰船（ships 是数量，units 是名单）、拨款（credits）与船坞（yard），画面据此放跃迁进场特效。
import { UNIT_DEFS } from '../../data/index.js';
import { createUnit, joinSquad, buildFacility } from '../entities.js';
import { atan2, cos, hypot, pow, sin } from '../math.js';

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
  threat: (w, F) => F.siege.active,
  incomeRatio: (w, F, c) => F.income < others(w, F, (E) => E.income) * c.below,
};

// mark 为假时不记到这家的增援状态上（入侵期间的额外增援，见 systems/invasion.js，不占用整局那一次）
export function arrive(world, F, c, mark = true) {
  const rc = world.cfg.reinforce, rng = world.rng;
  // 规模跟着全局战力走：场上存活势力的平均战力越高，来的舰队越大。
  // 无间断模式改按最强对手算：被压在流亡里的一方要能真的打回遗址，而不是一波波送给守在那里的对手
  let sum0 = 0, alive = 0;
  for (const E of world.factions) if (E.alive) { sum0 += E.strength; alive++; }
  const ec = world.endless ? world.cfg.endless : null;
  const base = ec ? others(world, F, (E) => E.strength) * (world.sides === 2 ? ec.duelShare : ec.share) : (sum0 / Math.max(1, alive)) * rc.share;
  let value = Math.max(rc.min, base) * c.power * rng.range(rc.jitter[0], rc.jitter[1]);
  const total = value;
  // 从母星背向战场中心的一侧跃迁进来
  const dx = F.home.x - world.cx, dy = F.home.y - world.cy, d = hypot(dx, dy) || 1;
  const x = F.home.x + (dx / d) * rc.spawnDist, y = F.home.y + (dy / d) * rc.spawnDist;
  const face = atan2(-dy, -dx);
  // 按排产权重随机编成；不含旗舰，也不让单艘舰吃掉一半以上的规模
  let pool = F.def.roster.filter(([id]) => !UNIT_DEFS[id].limit && UNIT_DEFS[id].cost <= total * 0.5);
  const bias = ec?.rescueCostBias?.[world.sides];
  if (bias) pool = pool.map(([id, weight]) => [id, weight * pow(UNIT_DEFS[id].cost, bias)]);
  let cheapest = Infinity, sum = 0;
  for (const [id, wgt] of pool) { cheapest = Math.min(cheapest, UNIT_DEFS[id].cost); sum += wgt; }
  let n = 0;
  const units = [];
  const maxShips = ec ? ec.maxShips : rc.maxShips;
  while (value >= cheapest && n < maxShips) {
    let r = rng.next() * sum, id = pool[pool.length - 1][0];
    for (const [pid, wgt] of pool) { r -= wgt; if (r <= 0) { id = pid; break; } }
    const cost = UNIT_DEFS[id].cost;
    if (cost > value) { id = pool.find(([pid]) => UNIT_DEFS[pid].cost <= value)[0]; }
    value -= UNIT_DEFS[id].cost;
    const a = rng.range(0, Math.PI * 2), r2 = Math.sqrt(rng.next()) * rc.scatter;
    const u = createUnit(world, id, F.idx, x + cos(a) * r2, y + sin(a) * r2, face);
    joinSquad(u, F.reserve);
    F.stats.built++;
    units.push(u);
    n++;
  }
  // 资金与船坞：按这支舰队的造价拨款；有空设施位就立刻建好一座本家生产设施，否则把设施造价折进拨款。
  // 入侵的额外增援（mark 为假）只给舰船，不拨款、不建船坞，也不占用常规那次增援
  const sent = total - value;
  let credits = 0, yard = null;
  if (mark) {
    credits = sent * rc.credits;
    if (rc.yard) {
      const slots = world.mapDef.facilitySlots;
      const own = F.facs.filter((f) => f.alive && !f.def.nodeStructure).length;
      let k = -1;
      if (F.home.alive && own < F.def.maxFacilities) {
        for (let i = 0; i < slots && k < 0; i++) { const j = (i * 3) % slots; if (!F.facSlots[j]?.alive) k = j; }
      }
      if (k >= 0) yard = buildFacility(world, F, k, true);
      else credits += UNIT_DEFS[F.def.facility].cost;
    }
    F.credits += credits;
    F.reinforce.done = true;
    F.reinforce.at = world.time;
    F.reinforce.count++;
    F.reinforce.units = units;   // 给势力层 AI：把这批援军和预备队合成一支反击编队（ai/brains/default/command.js）
  }
  world.events.push({ t: 'reinforce', f: F.idx, x, y, ang: face, value: sent, ships: n, units, cond: c, credits, yard });
}

// 结算和观测共用判定。只返回相对条件的布尔结果，不把比较用的账本带出世界。
export function reinforcementStatus(world, F) {
  const R = F.reinforce, rules = world.reinforce;
  const weak = F.strength <= others(world, F, E => E.strength);
  // 保持基线的浮点运算顺序：先求距上次到达的时间，再与冷却时长比较。
  const sinceArrival = world.time - R.at, cooldown = world.cfg.endless.cooldown;
  const cooldownLeft = world.endless ? Math.max(0, cooldown - sinceArrival) : undefined;
  const eligible = F.alive && !world.over && weak && (world.endless ? sinceArrival >= cooldown : !R.done);
  const conditions = {};
  function check(id, c) {
    const met = world.time >= (c.after ?? 0) && TESTS[c.kind](world, F, c);
    // 标准局只有不领先时才累计；无间断模式各自计时，领先或冷却期间也不暂停。
    const since = world.endless ? R.since[id] : R.since;
    const counting = met && (world.endless || (weak && !R.done));
    const elapsed = counting && since >= 0 ? world.time - since : 0;
    conditions[id] = { met, counting, elapsed, ready: eligible && met && elapsed >= (c.hold ?? 0) };
  }
  if (world.endless) for (const [id, c] of Object.entries(rules.conds)) check(id, c);
  else check(rules.id, rules.cond);
  return { eligible, conditions, cooldownLeft };
}

export function reinforce(world) {
  if (world.tick % world.cfg.reinforce.checkEvery !== 0 || world.over) return;
  const rules = world.reinforce;
  for (const F of world.factions) {
    const R = F.reinforce;
    if (!F.alive || (!world.endless && R.done)) continue;
    const { conditions } = reinforcementStatus(world, F);
    let pick = null;
    for (const [id, state] of Object.entries(conditions)) {
      const c = world.endless ? rules.conds[id] : rules.cond;
      const since = world.endless ? R.since[id] : R.since;
      const start = !state.counting ? -1 : since >= 0 ? since : world.time;
      if (world.endless) R.since[id] = start;
      else R.since = start;
      if (state.ready && (!pick || c.power > pick.power)) pick = { id, power: c.power, cond: c };
    }
    if (pick) {
      R.lastId = pick.id;
      arrive(world, F, pick.cond);
    }
  }
}
