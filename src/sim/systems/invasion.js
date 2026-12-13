// 第三方入侵（data/endgames.js 的 invasion）：异次元恶魔「深渊军团」从裂隙里杀进来。
// 阶段 I.phase：
//   idle      预告前后，什么都没发生
//   vanguard  先遣队：按战力从低到高逐家在母星背后降一小股，一股比一股强；只骚扰节点与前沿设施，打不下建筑；各家照常互打
//   rift      地图中心炸成黑洞（systems/gravity.js 的 kind 'hole'），把附近的舰船拉进视界；中心节点被吞没
//   active    黑洞散去，露出巢门、船坞、母舰与舰队；全场停火——所有参战势力并成一个阵营（world.team），只与入侵者为敌；
//             节点各家之间不再互抢（nodes.js 的 world.nodesFrozen，无主的仍可占）、不能复国、母星没了舰队照打（victory.js 的 world.lastStand）。
//             之后按 minor 陆续再开几个小裂隙，各露出一座前哨与一支舰队；最后一个现身后入侵者逐渐狂暴
// 没有时限：打到入侵者（舰船与建筑）全灭或所有势力覆灭为止（world.holdEnd 让 victory 不在只剩一家时收场），按入侵期间的得分排名决胜。
// 得分：击毁一艘入侵舰 / 一座入侵建筑得它的 score（data/hulls.js、facilities.js），按各家对它造成的伤害比例分摊（伤害记在 u.taken，
// 见 damage.js；打在力场上的记到发生器上，见 fields.js）。
// 入侵者会侵蚀节点：占满后吞噬（节点永久消失）或抽干（入侵者得钱，用来在船坞造舰）。各家告急或全场劣势时另有额外增援（reinforce.js 的 arrive）。
// 入侵者作为一个特殊势力挂在势力列表末尾（F.invader，alive 恒为假，不参与经济、研发与胜负），它的编队由这里直接下令。
import { invasionBudget } from '../basic-endgames.js';
import { FACTIONS, UNIT_DEFS } from '../../data/index.js';
import { createRng } from '../rng.js';
import { createUnit, createSquad, joinSquad } from '../entities.js';
import { endMatch } from './victory.js';
import { foe } from '../relations.js';
import { addWell } from './gravity.js';
import { arrive } from './reinforce.js';
import { atan2, cos, hypot, pow, sin } from '../math.js';

const TAU = Math.PI * 2;
const NODE_EVERY = 10;   // 节点侵蚀每多少步结算一次

// brain：入侵者用的整套 AI（由 world.js 传入默认 AI，系统层不直接引用 AI 层）
export function setup(world, { brain }) {
  const iv = world.endgame.def.invader, base = FACTIONS.veil, idx = world.factions.length;
  const F = {
    idx, id: 'invader', invader: true, brain, alive: false, diedAt: 0, killedBy: -1,
    def: { ...base, name: iv.name, short: iv.short, motto: iv.motto, color: iv.color, style: iv.style, roster: iv.roster, doctrine: { ...base.doctrine, ...iv.doctrine } },
    name: iv.name, short: iv.short, color: iv.color,
    credits: 0, income: 0, nodes: 0, buildMul: 1,
    home: null, body: null, homeAng: 0, rally: { x: world.cx, y: world.cy },
    facs: [], facSlots: [], platforms: [], reserve: null,
    tech: { known: {}, level: 1, current: null, share: 0 }, reinforce: { done: true, since: -1, at: -Infinity, count: 0 },
    exile: null, revivals: 0, strength: 0, ships: 0,
    stats: { built: 0, valueBuilt: 0, lost: 0, valueLost: 0, kills: 0, valueKilled: 0, dmg: 0, facLost: 0, intercepts: 0, capLost: 0, nodesLost: 0 },
  };
  world.factions.push(F);
  world.team.push(idx);
  F.reserve = createSquad(world, idx, 'reserve', world.cx, world.cy);
  for (const E of world.factions) { E.score = 0; E.invKills = 0; }
  const def = world.endgame.def, nMinor = def.minor.count[Math.max(0, Math.min(def.minor.count.length - 1, world.sides - (def.minSides || 4)))];
  world.invasion = {
    phase: 'idle', f: idx, rng: createRng(Math.imul((world.seed >>> 0) ^ 0x1a5e0f00, 0x85ebca6b) >>> 0),
    total: 0, spawned: 0, at: Infinity, revealAt: Infinity, lastWaveAt: 0, retargetAt: 0, result: null,
    rifts: [],                  // 开着的裂隙：{ well, x, y, main, revealed }
    minor: { total: nMinor, opened: 0, revealed: 0 },
    structs: [],                // 入侵者的建筑
    corrupt: new Map(),         // 节点 → 侵蚀进度（0…1）
    devoured: 0, drained: 0,
    comeback: { global: false, local: world.factions.map(() => ({ n: 0, at: -Infinity })) },
    taskN: 0,
  };
}

export function step(world) {
  const I = world.invasion, def = world.endgame.def;
  if (world.over) return;
  const t = world.time;
  if (I.phase === 'idle') {
    if (!I.warned && t >= def.warnAt) { I.warned = true; world.events.push({ t: 'invSoon', secs: def.vanguard.at - def.warnAt }); }
    if (t >= def.vanguard.at) vanguard(world, I, def);
    return;
  }
  if (I.phase === 'vanguard' && I.vanQueue.length && t >= I.vanNext) nextVanguard(world, I, def);
  if (I.phase === 'vanguard' && t >= def.arriveAt) openMain(world, I, def);
  // 裂隙散去：现身
  for (const R of I.rifts) if (!R.revealed && t >= R.well.until) { R.revealed = true; R.main ? reveal(world, I, def, R) : revealMinor(world, I, def, R); }
  if (I.phase === 'active') {
    const M = def.minor;
    if (I.minor.opened < I.minor.total && t >= I.revealAt + M.first + I.minor.opened * M.every) openMinor(world, I, def);
    economy(world, I, def);
    if (world.tick % 60 === 0) comeback(world, I, def);
  }
  prepBuilt(world, I, def);
  if (world.tick % NODE_EVERY === 0) corrupt(world, I, def);
  score(world, I);

  const allIn = I.phase === 'active' && I.minor.revealed >= I.minor.total;
  const R = world.rage;
  if (allIn && R && R.from < 0 && t >= I.lastWaveAt + def.enrageAfter) {
    R.from = t;
    world.events.push({ t: 'invRage', k: 1 });
  }
  if (R && R.from >= 0) {
    // 狂暴：伤害每 enrageDouble 秒翻倍，保证打到一方全灭；每翻一倍播报一次
    const x = (t - R.from) / def.enrageDouble;
    if (Math.floor(x) > R.step) { R.step = Math.floor(x); world.events.push({ t: 'invRage', k: pow(2, R.step) }); }
    R.k = def.dmgMul * pow(2, x);
  }
  if (t >= I.retargetAt) { I.retargetAt = t + def.retargetEvery; launch(world, I, def); command(world, I); }

  if (I.phase !== 'active') return;
  // 收场：所有裂隙都已现身且入侵者（舰船与建筑）全灭——击退；或所有势力覆灭——沦陷。两种都按得分排名
  const left = world.units.some((u) => u.alive && u.f === I.f);
  const standing = world.factions.some((F) => F.alive && !F.invader);
  if ((allIn && !left) || !standing) {
    I.phase = I.result = standing ? 'repelled' : 'overrun';
    world.events.push({ t: 'invEnd', result: I.result });
    if (def.partialCredit) creditUnfinished(world, I, def.partialCredit);
    endMatch(world, ranking(world)[0].idx, 'invasion');
  }
}

// 入侵前已出局者只能按出局先后排在参战者后面，不能靠开战前击毁值夺冠。
export function ranking(world) {
  const arrived = world.invasion.at;
  const entered = (F) => !F.diedAt || F.diedAt >= arrived;
  return world.factions.filter((F) => !F.invader).sort((a, b) => {
    const aa = entered(a), bb = entered(b);
    if (aa !== bb) return Number(bb) - Number(aa);
    if (!aa) return b.diedAt - a.diedAt || a.idx - b.idx;
    return b.score - a.score || b.invKills - a.invKills || b.stats.valueKilled - a.stats.valueKilled || a.idx - b.idx;
  });
}

const live = (world) => world.factions.filter((F) => F.alive && !F.invader);

// ── 阶段 ──

// 先遣队：定下登陆顺序（战力从低到高）与每股的兵力（一股比一股强），第一股马上降，之后每 every 秒一股（nextVanguard）；只骚扰，不停火
function vanguard(world, I, def) {
  const V = def.vanguard;
  I.phase = 'vanguard';
  I.at = world.time;
  const order = live(world).sort((a, b) => a.strength - b.strength || a.idx - b.idx);
  let prev = 0;
  I.vanQueue = order.map((F, i) => {
    const k = order.length > 1 ? i / (order.length - 1) : 0;
    prev = Math.max(V.min, F.strength * (V.share[0] + (V.share[1] - V.share[0]) * k), prev * V.grow);
    return { f: F.idx, budget: prev };
  });
  I.vanN = order.length;
  I.vanNext = world.time;
  nextVanguard(world, I, def);
}

function nextVanguard(world, I, def) {
  const V = def.vanguard;
  let F = null, budget = 0;
  while (I.vanQueue.length && !F) { const q = I.vanQueue.shift(), G = world.factions[q.f]; if (G.alive) { F = G; budget = q.budget; } }
  I.vanNext = world.time + V.every;
  if (!F) return;
  const i = I.vanN - I.vanQueue.length - 1;
  const b = F.home.alive ? F.home : F.body, a = atan2(b.y - world.cy, b.x - world.cx);
  const x = b.x + cos(a) * V.dist, y = b.y + sin(a) * V.dist;
  // 凑船会超出预算一点（最后一艘照样买），所以按上一股实际花了多少再抬一次，保证一股比一股强
  const hulls = compose(world, I, Math.max(budget, (I.vanLast || 0) * V.grow), V.roster, V.maxShips);
  I.vanLast = hulls.reduce((s, h) => s + UNIT_DEFS[h].cost, 0);
  const sq = spawnGroup(world, I, x, y, a + Math.PI, hulls, F.idx, V.scatter);
  sq.task = 'harass';
  for (const u of sq.members) u.raider = V.structFloor;
  world.events.push({ t: 'invVanguard', to: F.idx, n: i + 1, of: I.vanN, x, y, sq });
}

// 主裂隙：中心炸成黑洞，吞没中心的节点。低档在黑洞消散时按剩余战力复算一次。
function openMain(world, I, def) {
  I.phase = 'rift';
  let sum = 0;
  for (const F of live(world)) sum += F.strength;
  I.total = def.basicPace ? invasionBudget(world) : Math.max(def.minGroup || 300 * world.sides, sum * def.strength);
  const R = def.rift;
  const well = addWell(world, { kind: 'hole', x: world.cx, y: world.cy, r: R.r, horizon: R.horizon, pull: R.pull, edge: R.edge, grow: R.grow, life: R.life, f: I.f });
  I.rifts.push({ well, x: world.cx, y: world.cy, main: true, revealed: false });
  for (const nd of world.nodes.slice()) if (hypot(nd.x - world.cx, nd.y - world.cy) < R.horizon * 3) consume(world, I, nd, true, null);
  world.events.push({ t: 'invRift', x: world.cx, y: world.cy, r: R.r, main: true, total: I.total });
}

// 黑洞散去：露出巢门、船坞、母舰与舰队；全场停火
function reveal(world, I, def, R) {
  if (def.basicPace) I.total = invasionBudget(world);
  begin(world, I, def);
  const M = def.main, iv = def.invader, x = R.x, y = R.y;
  const gate = structure(world, I, M.gate, x, y, 0);
  const a0 = I.rng.next() * TAU;
  for (let k = 0; k < M.forges; k++) {
    const a = a0 + (k / M.forges) * TAU;
    structure(world, I, M.forge, x + cos(a) * M.forgeDist, y + sin(a) * M.forgeDist, a);
  }
  moveOrder(F(world, I).reserve, 'hold', x, y, null, -1);
  // 母舰带主力，从中心朝最强的一家压过去；其余分几股朝各家
  const homes = live(world);
  const strong = homes.reduce((a, b) => (b.strength > a.strength ? b : a), homes[0]);
  const budget = I.total * M.share;
  const face = strong ? atan2(strong.body.y - y, strong.body.x - x) : 0;
  const mainSq = spawnGroup(world, I, x + cos(face) * M.fleetDist, y + sin(face) * M.fleetDist, face,
    [iv.mothership, ...compose(world, I, Math.max(0, budget * 0.5 - UNIT_DEFS[iv.mothership].cost), iv.roster, def.maxShips - 1)], strong ? strong.idx : -1, def.scatter);
  mainSq.task = 'siege';
  const others = homes.filter((E) => E !== strong);
  others.forEach((E, i) => {
    const a = atan2(E.body.y - y, E.body.x - x);
    const sq = spawnGroup(world, I, x + cos(a) * M.fleetDist, y + sin(a) * M.fleetDist, a,
      compose(world, I, (budget * 0.5) / Math.max(1, others.length), iv.roster, Math.floor(def.maxShips / Math.max(1, others.length))), E.idx, def.scatter);
    sq.task = i % 2 ? 'corrupt' : 'siege';
  });
  I.revealAt = I.lastWaveAt = world.time;
  world.events.push({ t: 'invArrive', total: I.total, x, y, gate });
  world.events.push({ t: 'invReveal', x, y, main: true });
}

// 停火：所有参战势力并成一个阵营，入侵者自成一个
function begin(world, I, def) {
  I.phase = 'active';
  for (let i = 0; i < world.team.length; i++) world.team[i] = i === I.f ? 1 : 0;
  // 关系已经切换，马上解除正在连发的炮塔与在途导弹的旧锁定。
  for (const u of world.units) for (const m of u.mounts) {
    if (m.tgt && !foe(world, u.f, m.tgt.f) || m.tgtP && !foe(world, u.f, m.tgtP.f)) {
      m.tgt = m.tgtP = null;
      m.burst = 0;
    }
  }
  for (const p of world.projectiles) if (p.tgt && !foe(world, p.f, p.tgt.f)) p.tgt = null;
  world.lastStand = true;
  world.holdEnd = true;
  world.nodesFrozen = true;
  world.rage = { f: I.f, k: def.dmgMul, from: -1, step: 0 };   // 入侵者的伤害倍率（damage.js），狂暴后逐渐翻倍
  // 正在流亡的不再复国，直接作为无家舰队参战（victory.js 按 lastStand 处理）
  for (const F of world.factions) if (F.exile) { F.exile = null; F.homeless = true; }
  // 各家编队立即重选目标（停火后原来的目标多半成了盟友）
  for (const sq of world.squads) { sq.retargetAt = 0; sq.recalled = false; }
}

// 小裂隙：找一个离各家母星都够远的地方开一个小黑洞
function openMinor(world, I, def) {
  const M = def.minor, homes = world.factions.filter((F) => !F.invader).map((F) => (F.home.alive ? F.home : F.body));
  const taken = I.rifts.map((R) => R);
  // 只在星系圆盘里选：半径取离中心最远的母星或节点（地图是正方形，四角在星系外面）
  let sys = 0;
  for (const h of homes) sys = Math.max(sys, hypot(h.x - world.cx, h.y - world.cy));
  for (const nd of world.nodes) sys = Math.max(sys, hypot(nd.x - world.cx, nd.y - world.cy));
  sys = Math.min(sys, world.size / 2 - M.margin);
  let best = null, bs = -Infinity;
  for (let k = 0; k < M.tries; k++) {
    const a = I.rng.next() * TAU, d = Math.sqrt(I.rng.next()) * sys;
    const x = world.cx + cos(a) * d, y = world.cy + sin(a) * d;
    let near = Infinity;
    for (const h of homes) near = Math.min(near, hypot(h.x - x, h.y - y) / M.minHome);
    for (const R of taken) near = Math.min(near, hypot(R.x - x, R.y - y) / (M.r * 1.2));
    if (near > bs) { bs = near; best = { x, y }; }
    if (near >= 1.4) break;
  }
  I.minor.opened++;
  const well = addWell(world, { kind: 'hole', x: best.x, y: best.y, r: M.r, horizon: M.horizon, pull: M.pull, edge: M.edge, grow: M.grow, life: M.life, f: I.f });
  I.rifts.push({ well, x: best.x, y: best.y, main: false, revealed: false });
  world.events.push({ t: 'invRift', x: best.x, y: best.y, r: M.r, main: false, n: I.minor.opened, of: I.minor.total });
}

function revealMinor(world, I, def, R) {
  const M = def.minor, iv = def.invader;
  structure(world, I, M.outpost, R.x, R.y, 0);
  // 舰队朝最近的一家
  let G = null, bd = Infinity;
  for (const E of live(world)) { const b = E.home.alive ? E.home : E.body, d = hypot(b.x - R.x, b.y - R.y); if (d < bd) { bd = d; G = E; } }
  const a = G ? atan2(G.body.y - R.y, G.body.x - R.x) : 0;
  const sq = spawnGroup(world, I, R.x + cos(a) * 420, R.y + sin(a) * 420, a, compose(world, I, I.total * M.share, iv.roster, def.maxShips), G ? G.idx : -1, def.scatter);
  sq.task = I.minor.revealed % 2 ? 'corrupt' : 'siege';
  I.minor.revealed++;
  I.lastWaveAt = world.time;
  world.events.push({ t: 'invReveal', x: R.x, y: R.y, main: false, last: I.minor.revealed >= I.minor.total });
}

// ── 单位 ──

const F = (world, I) => world.factions[I.f];

// 从 roster 按权重挑舰，直到花完预算或到数量上限
function compose(world, I, budget, roster, cap) {
  const out = [], W = roster.reduce((s, [, w]) => s + w, 0);
  let left = budget;
  while (left > 0 && out.length < cap) {
    out.push(pickHull(I, roster, W));
    left -= UNIT_DEFS[out[out.length - 1]].cost;
  }
  return out;
}
function pickHull(I, roster, W) {
  let r = I.rng.next() * W, id = roster[roster.length - 1][0];
  for (const [h, w] of roster) { r -= w; if (r < 0) { id = h; break; } }
  return id;
}

// 入侵舰：记伤害来源（计分），船体与力场乘 hpMul
function prep(world, u, def) {
  u.taken = new Array(world.sides).fill(0);
  u.hp = u.maxHp = Math.round(u.maxHp * def.hpMul);   // 取整：面板上的船体值不出小数
  if (u.field) u.field.hp = u.field.max = Math.round(u.field.max * def.hpMul);
}

function spawnGroup(world, I, x, y, face, hulls, goal, scatter) {
  const def = world.endgame.def, sq = createSquad(world, I.f, 'strike', x, y);
  sq.goal = goal;
  for (const id of hulls) {
    const a = I.rng.next() * TAU, d = Math.sqrt(I.rng.next()) * scatter;
    const u = createUnit(world, id, I.f, x + cos(a) * d, y + sin(a) * d, face);
    prep(world, u, def);
    joinSquad(u, sq);
    I.spawned++;
  }
  sq.launchStr = hulls.length;
  world.events.push({ t: 'invWave', f: I.f, x, y, ang: face, n: hulls.length, goal, sq, units: sq.members.slice() });
  return sq;
}

// 入侵建筑：固定在原地；有机库的配一支不会因为空着就解散的守卫编队（production.js 的 kidSquad）
function structure(world, I, id, x, y, rot) {
  const u = createUnit(world, id, I.f, x, y, rot);
  u.taken = new Array(world.sides).fill(0);
  if (u.hangar) {
    const sq = createSquad(world, I.f, 'strike', x, y);
    sq.keep = true;
    sq.task = 'guard';
    sq.post = u;
    u.kidSquad = sq;
  }
  I.structs.push(u);
  world.events.push({ t: 'invStructure', u });
  return u;
}

// 船坞造出来的舰：与跃迁来的一样乘 hpMul、记伤害来源
function prepBuilt(world, I, def) {
  for (const e of world.events) if (e.t === 'built' && e.u.f === I.f && !e.u.taken) prep(world, e.u, def);
}

// 入侵者的经济：基础收入 + 抽干节点所得；船坞定期给空船台排上舰
function economy(world, I, def) {
  const E = def.economy, Fi = F(world, I);
  Fi.credits += E.trickle * world.dt;
  if (world.tick % Math.round(E.every / world.dt) !== 0) return;
  const roster = def.invader.roster, W = roster.reduce((s, [, w]) => s + w, 0);
  for (const u of I.structs) {
    if (!u.alive || !u.prod) continue;
    for (const s of u.prod.slots) {
      if (s.hull) continue;
      const id = pickHull(I, roster, W);
      if (Fi.credits < UNIT_DEFS[id].cost) return;
      Fi.credits -= UNIT_DEFS[id].cost;
      s.hull = id;
    }
  }
}

// 预备队（船坞下线的舰）攒够一批就编成打击部队出发
function launch(world, I, def) {
  const Fi = F(world, I), rs = Fi.reserve, n = def.economy.launch;
  if (I.phase !== 'active' || rs.members.length < n) return;
  const sq = createSquad(world, I.f, 'strike', rs.cx, rs.cy);
  for (const u of rs.members.slice()) joinSquad(u, sq);
  sq.task = I.taskN++ % 2 ? 'corrupt' : 'siege';
  sq.goal = -1;
  sq.launchStr = sq.members.length;
}

// ── 指挥 ──
// 每支编队有一个任务 sq.task：
//   harass   先遣队：打目标家的节点建筑与前沿设施，绝不打母星
//   siege    攻打目标家的母星；那家没了就去最近的，都没了就追最近的舰队
//   corrupt  去侵蚀离自己最近的、还没被吞掉的节点
//   guard    守着自己的建筑（sq.post），有敌人靠近就打
function command(world, I) {
  for (const sq of world.squads) {
    if (sq.f !== I.f || sq.dead || sq.role === 'reserve') continue;
    if (!sq.members.length && sq.task !== 'guard') continue;
    const task = sq.task || 'siege';
    if (task === 'guard') { guard(world, I, sq); continue; }
    if (task === 'harass' && harass(world, I, sq)) continue;
    if (task === 'corrupt' && corruptOrder(world, I, sq)) continue;
    siege(world, I, sq);
  }
}

function moveOrder(group, type, x, y, unit, tf, node = null, sq = null) {
  Object.assign(group.order, { type, x, y, unit, node, sq, tf });
}

function harass(world, I, sq) {
  const G = sq.goal >= 0 ? world.factions[sq.goal] : null;
  if (!G || !G.alive) return corruptOrder(world, I, sq);
  let best = null, bd = Infinity;
  for (const u of world.units) {
    if (!u.alive || u.f !== G.idx || !u.isStructure || u.isHome || u.building) continue;
    const d = hypot(u.x - sq.cx, u.y - sq.cy);
    if (d < bd) { bd = d; best = u; }
  }
  if (best) { moveOrder(sq, 'attack', best.x, best.y, best, G.idx); return true; }
  return corruptOrder(world, I, sq);
}

function corruptOrder(world, I, sq) {
  let best = null, bd = Infinity;
  for (const nd of world.nodes) {
    const d = hypot(nd.x - sq.cx, nd.y - sq.cy);
    if (d < bd) { bd = d; best = nd; }
  }
  if (!best) return false;
  moveOrder(sq, 'defend', best.x, best.y, null, best.owner, best);
  return true;
}

function siege(world, I, sq) {
  let G = sq.goal >= 0 ? world.factions[sq.goal] : null;
  if (!G || !G.alive || !G.home.alive) {
    G = null;
    let bd = Infinity;
    for (const E of world.factions) {
      if (!E.alive || E.invader || !E.home.alive) continue;
      const d = hypot(E.home.x - sq.cx, E.home.y - sq.cy);
      if (d < bd) { bd = d; G = E; }
    }
    sq.goal = G ? G.idx : -1;
  }
  if (G) { moveOrder(sq, 'attack', G.home.x, G.home.y, G.home, G.idx); return; }
  let best = null, bd = Infinity;
  for (const es of world.squads) {
    if (es.f === I.f || es.dead || !es.members.length || !world.factions[es.f].alive) continue;
    const d = hypot(es.cx - sq.cx, es.cy - sq.cy);
    if (d < bd) { bd = d; best = es; }
  }
  if (best) moveOrder(sq, 'intercept', best.cx, best.cy, null, best.f, null, best);
}

function guard(world, I, sq) {
  const p = sq.post;
  if (!p || !p.alive) { sq.keep = false; sq.task = 'siege'; return; }
  moveOrder(sq, 'defend', p.x, p.y, null, -1);
}

// ── 节点：侵蚀、吞噬、抽干 ──
function corrupt(world, I, def) {
  const C = def.corrupt, cr0 = world.cfg.nodes.radius, step = (NODE_EVERY * world.dt) / C.time;
  for (const nd of world.nodes.slice()) {
    const cr = nd.type.captureRadius || cr0;
    const us = world.grid.query(nd.x, nd.y, cr, world.scratch);
    let inv = 0, blocked = false;
    for (const u of us) {
      if (!u.alive || u.isStructure || pow(u.x - nd.x, 2) + pow(u.y - nd.y, 2) > cr * cr) continue;
      if (u.f === I.f) inv++;
      else { blocked = true; break; }
    }
    let p = I.corrupt.get(nd) || 0;
    if (inv && !blocked) p += step * Math.min(3, inv);
    else p = Math.max(0, p - step * C.decay);
    if (p > 0) I.corrupt.set(nd, p); else I.corrupt.delete(nd);
    nd.corrupt = p;
    if (p >= 1) consume(world, I, nd, C.devour.includes(nd.typeId) || (nd.typeId === 'relay' && nd.value >= C.relayValue), def);
  }
}

// 节点建筑拆除（不算任何一方的战损）
function razeStruct(world, nd) {
  const old = nd.struct;
  if (!old || !old.alive) return;
  if (old.prod) { const O = world.factions[old.f]; O.facs = O.facs.filter((x) => x !== old); }
  old.alive = false;
  old.hp = 0;
  world.events.push({ t: 'death', u: old, by: -1, killer: null });
  nd.struct = null;
}

// devour：节点从地图上永久消失（从 world.nodes 与公转天体里拿掉，指着它的编队重选目标）；否则抽干：入侵者得钱，节点变回无主
function consume(world, I, nd, devour, def) {
  I.corrupt.delete(nd);
  nd.corrupt = 0;
  const prev = nd.owner;
  if (prev >= 0 && prev < world.sides) world.factions[prev].stats.nodesLost++;
  razeStruct(world, nd);
  if (devour) {
    nd.dead = true;
    world.nodes.splice(world.nodes.indexOf(nd), 1);
    world.bodies.splice(world.bodies.indexOf(nd), 1);
    // 指着它的编队改成原地待命（占领 / 防守指令都离不开节点），下一次决策时重选目标
    for (const sq of world.squads) if (sq.order?.node === nd) {
      moveOrder(sq, 'hold', nd.x, nd.y, null, sq.order.tf ?? -1);
      sq.retargetAt = 0;
    }
    I.devoured++;
    world.events.push({ t: 'nodeDevoured', n: nd, x: nd.x, y: nd.y, prev, f: I.f });
    return;
  }
  const gain = def.corrupt.drain * nd.value;
  F(world, I).credits += gain;
  nd.owner = -1;
  nd.capturer = -1;
  nd.progress = 0;
  nd.structAt = world.time + (nd.type.rebuild || 0);
  I.drained++;
  // 抽走的能量流向最近的入侵建筑（画面用）
  let to = null, bd = Infinity;
  for (const u of I.structs) if (u.alive) { const d = hypot(u.x - nd.x, u.y - nd.y); if (d < bd) { bd = d; to = u; } }
  world.events.push({ t: 'nodeDrained', n: nd, x: nd.x, y: nd.y, prev, gain, to, f: I.f });
}

// ── 额外增援 ──
const COMEBACK_TEXT = {
  local: { zh: '入侵告急', en: 'Under siege by the invaders' },
  global: { zh: '联军劣势', en: 'The alliance is outmatched' },
};
function comeback(world, I, def) {
  const C = def.comeback, L = C.local, time = world.time;
  let inv = 0;
  for (const u of world.units) if (u.alive && u.f === I.f && u.mobile && !u.isStructure) inv += u.value * (u.hp / u.maxHp);
  let allied = 0;
  for (const E of live(world)) allied += E.strength;
  if (!I.comeback.global && inv > 0 && allied < inv * C.global.ratio) {
    I.comeback.global = true;
    for (const E of live(world)) arrive(world, E, { power: C.global.power, text: COMEBACK_TEXT.global, kind: 'invasion' }, false);
    return;
  }
  for (const E of live(world)) {
    const S = I.comeback.local[E.idx];
    if (S.n >= L.max || time - S.at < L.cooldown) continue;
    const h = E.home.alive ? E.home : null;
    const p = h || E.body;
    let near = 0;
    for (const u of world.units) {
      if (!u.alive || u.f !== I.f || !u.mobile || u.isStructure) continue;
      if (pow(u.x - p.x, 2) + pow(u.y - p.y, 2) < L.radius * L.radius) near += u.value * (u.hp / u.maxHp);
    }
    if (near > E.strength * L.ratio || (h && h.hp < h.maxHp * L.homeHp && near > 0)) {
      S.n++;
      S.at = time;
      arrive(world, E, { power: L.power, text: COMEBACK_TEXT.local, kind: 'invasion' }, false);
    }
  }
}

// ── 计分 ──
// 本步被击毁的入侵舰船与建筑：按伤害比例把分值分给各家
function score(world, I) {
  for (const e of world.events) {
    if (e.t !== 'death' || e.u.f !== I.f) continue;
    const u = e.u, pts = u.value > 0 || u.isStructure ? u.def.score || 0 : 0;   // 母舰、巢门放出的舰载机不计分
    const tk = u.taken;
    let tot = 0;
    if (tk) for (const v of tk) tot += v;
    if (tot > 0) { for (let f = 0; f < tk.length; f++) if (tk[f] > 0) world.factions[f].score += (pts * tk[f]) / tot; }
    else if (e.by >= 0 && e.by < world.sides) world.factions[e.by].score += pts;
    if (e.by >= 0 && e.by < world.sides && (u.value > 0 || u.isStructure)) world.factions[e.by].invKills++;
    if (u.def.tier === 'flagship') world.events.push({ t: 'invMotherDown', by: e.by, x: u.x, y: u.y });
    if (u.isStructure) world.events.push({ t: 'invStructDown', u, by: e.by, x: u.x, y: u.y });
  }
}

// 仅结算时给未被消灭的有分目标补记部分贡献。已毁目标、零造价舰载机和过量伤害不重复计分。
function creditUnfinished(world, I, fraction) {
  for (const u of world.units) {
    if (!u.alive || u.f !== I.f || !u.taken || !u.def.score || (!u.value && !u.isStructure)) continue;
    const total = u.taken.reduce((a,b)=>a+b,0);
    if (!total) continue;
    const durability = u.maxHp + (u.maxShield || 0) + (u.field?.max || 0);
    const points = u.def.score * fraction * Math.min(1, total / durability);
    for (let i=0;i<world.sides;i++) world.factions[i].score += points * u.taken[i] / total;
  }
}
