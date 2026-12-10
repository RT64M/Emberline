// 第三方入侵（data/endgames.js 的 invasion）：到点后一支外来舰队闯入，全场停火——所有参战势力并成一个阵营（world.team），
// 只与入侵者为敌；节点冻结（nodes.js 的 world.nodesFrozen）、不能复国、母星没了舰队照打（victory.js 的 world.lastStand）。
// 没有时限：打到入侵者全灭或所有势力覆灭为止（world.holdEnd 让 victory 不在只剩一家时收场），按入侵期间的得分排名决胜。
// 得分：击毁一艘入侵舰得它的 score（data/hulls.js），按各家对它造成的伤害比例分摊（伤害记在 u.taken，见 damage.js）。
// 入侵者作为一个特殊势力挂在势力列表末尾（F.invader，alive 恒为假，不参与经济、研发与胜负），它的编队由这里直接下令。
import { FACTIONS, UNIT_DEFS } from '../../data/index.js';
import { createRng } from '../rng.js';
import { createUnit, createSquad, joinSquad } from '../entities.js';
import { endMatch } from './victory.js';
import { foe } from '../relations.js';

const TAU = Math.PI * 2;

// brain：入侵者用的整套 AI（由 world.js 传入默认 AI，系统层不直接引用 AI 层）
export function setup(world, { brain }) {
  const iv = world.endgame.def.invader, base = FACTIONS.veil, idx = world.factions.length;
  const F = {
    idx, id: 'invader', invader: true, brain, alive: false, diedAt: 0, killedBy: -1,
    def: { ...base, name: iv.name, short: iv.short, motto: iv.motto, color: iv.color, roster: iv.roster, doctrine: { ...base.doctrine, ...iv.doctrine } },
    name: iv.name, short: iv.short, color: iv.color,
    credits: 0, income: 0, nodes: 0, buildMul: 1,
    home: null, body: null, homeAng: 0, rally: { x: world.cx, y: world.cy },
    facs: [], facSlots: [], platforms: [], reserve: null,
    tech: { known: {}, level: 1, current: null }, reinforce: { done: true, since: -1, at: -Infinity, count: 0 },
    exile: null, revivals: 0, strength: 0, ships: 0,
    ai: { threat: 0, threatX: 0, threatY: 0, threatBy: -1, homeStr: 0, enemyShare: { S: 0.34, M: 0.33, L: 0.33 }, want: null, lastLaunch: -999, focus: -1, stance: 'attack', techShare: 0, techMode: 'even', hurtBy: -1, hurtAt: -99 },
    stats: { built: 0, valueBuilt: 0, lost: 0, valueLost: 0, kills: 0, valueKilled: 0, dmg: 0, facLost: 0, intercepts: 0, capLost: 0, nodesLost: 0 },
  };
  world.factions.push(F);
  world.team.push(idx);
  F.reserve = createSquad(world, idx, 'reserve', world.cx, world.cy);
  for (const E of world.factions) { E.score = 0; E.invKills = 0; }
  world.invasion = {
    phase: 'idle', f: idx, rng: createRng(Math.imul((world.seed >>> 0) ^ 0x1a5e0f00, 0x85ebca6b) >>> 0),
    waves: world.endgame.def.waves.map(() => false), total: 0, spawned: 0, lastWaveAt: 0, retargetAt: 0, result: null,
  };
}

export function step(world) {
  const I = world.invasion, def = world.endgame.def;
  if (world.over) return;
  if (I.phase === 'idle') {
    if (!I.warned && world.time >= def.warnAt) { I.warned = true; world.events.push({ t: 'invSoon', secs: def.arriveAt - def.warnAt }); }
    if (world.time >= def.arriveAt) begin(world, I, def);
    return;
  }
  const t = world.time - I.at;
  def.waves.forEach((wv, i) => { if (!I.waves[i] && t >= wv.at) { I.waves[i] = true; spawnWave(world, I, def, wv, i); } });
  score(world, I);
  const allIn = I.waves.every(Boolean);
  const R = world.rage;
  if (allIn && R.from < 0 && world.time >= I.lastWaveAt + def.enrageAfter) {
    R.from = world.time;
    world.events.push({ t: 'invRage', k: 1 });
  }
  if (R.from >= 0) {
    // 狂暴：伤害每 enrageDouble 秒翻倍，保证打到一方全灭；每翻一倍播报一次
    const x = (world.time - R.from) / def.enrageDouble;
    if (Math.floor(x) > R.step) { R.step = Math.floor(x); world.events.push({ t: 'invRage', k: 2 ** R.step }); }
    R.k = def.dmgMul * 2 ** x;
  }
  if (world.time >= I.retargetAt) { I.retargetAt = world.time + def.retargetEvery; command(world, I); }

  // 收场：入侵者全灭（击退），或所有势力覆灭（沦陷）。两种都按得分排名
  const left = world.units.some((u) => u.alive && u.f === I.f);
  const standing = world.factions.some((F) => F.alive && !F.invader);
  if ((allIn && !left) || !standing) {
    I.phase = I.result = standing ? 'repelled' : 'overrun';
    world.events.push({ t: 'invEnd', result: I.result });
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

function begin(world, I, def) {
  I.phase = 'active';
  I.at = world.time;
  // 停火：所有参战势力并成一个阵营，入侵者自成一个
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
  let sum = 0;
  for (const F of world.factions) if (F.alive && !F.invader) sum += F.strength;
  I.total = Math.max(def.minGroup * world.sides, sum * def.strength);
  world.events.push({ t: 'invArrive', total: I.total });
}

// 从 roster 按权重挑舰，直到花完预算或到数量上限
function compose(world, I, budget, roster, cap) {
  const out = [], W = roster.reduce((s, [, w]) => s + w, 0);
  let left = budget;
  while (left > 0 && out.length < cap) {
    let r = I.rng.next() * W, id = roster[roster.length - 1][0];
    for (const [h, w] of roster) { r -= w; if (r < 0) { id = h; break; } }
    out.push(id);
    left -= UNIT_DEFS[id].cost;
  }
  return out;
}

function spawnGroup(world, I, x, y, face, hulls, goal) {
  const def = world.endgame.def, sq = createSquad(world, I.f, 'strike', x, y);
  sq.goal = goal;
  for (const id of hulls) {
    const a = I.rng.next() * TAU, d = Math.sqrt(I.rng.next()) * def.scatter;
    const u = createUnit(world, id, I.f, x + Math.cos(a) * d, y + Math.sin(a) * d, face);
    u.taken = new Array(world.sides).fill(0);
    u.hp = u.maxHp = u.maxHp * def.hpMul;
    u.shield = u.maxShield = u.maxShield * def.hpMul;
    joinSquad(u, sq);
    I.spawned++;
  }
  sq.launchStr = hulls.length;
  world.events.push({ t: 'invWave', f: I.f, x, y, ang: face, n: hulls.length, goal, sq, units: sq.members.slice() });
  return sq;
}

function spawnWave(world, I, def, wv, i) {
  const iv = def.invader, budget = I.total * wv.share;
  I.lastWaveAt = world.time;
  const live = world.factions.filter((F) => F.alive && !F.invader);
  if (!live.length) return;
  if (wv.landing) {
    const per = Math.max(def.minGroup, budget / live.length), cap = Math.floor(def.maxShips / live.length);
    for (const F of live) {
      const b = F.body, a = Math.atan2(b.y - world.cy, b.x - world.cx);
      const x = b.x + Math.cos(a) * def.landingDist, y = b.y + Math.sin(a) * def.landingDist;
      spawnGroup(world, I, x, y, a + Math.PI, compose(world, I, per, iv.roster, cap), F.idx);
    }
  }
  if (wv.main) {
    // 主力：母舰带一支舰队，从最强的一家背后压过来
    const F = live.reduce((a, b) => (b.strength > a.strength ? b : a));
    const b = F.body, a = Math.atan2(b.y - world.cy, b.x - world.cx), d = def.landingDist * 1.4;
    const hulls = [iv.mothership, ...compose(world, I, Math.max(0, budget - UNIT_DEFS[iv.mothership].cost), iv.roster, def.maxShips - 1)];
    spawnGroup(world, I, b.x + Math.cos(a) * d, b.y + Math.sin(a) * d, a + Math.PI, hulls, F.idx);
  }
  world.events.push({ t: 'invWaveDone', i, last: i === def.waves.length - 1 });
}

// 入侵编队的目标：先打登陆时盯上的那一家的母星；那家没了就去最近的还有母星的一家，都没了就追最近的舰队
function command(world, I) {
  for (const sq of world.squads) {
    if (sq.f !== I.f || sq.dead || !sq.members.length) continue;
    let G = sq.goal >= 0 ? world.factions[sq.goal] : null;
    if (!G || !G.alive || !G.home.alive) {
      G = null;
      let bd = Infinity;
      for (const F of world.factions) {
        if (!F.alive || F.invader || !F.home.alive) continue;
        const d = Math.hypot(F.home.x - sq.cx, F.home.y - sq.cy);
        if (d < bd) { bd = d; G = F; }
      }
      sq.goal = G ? G.idx : -1;
    }
    if (G) { sq.order = { type: 'attack', x: G.home.x, y: G.home.y, unit: G.home, node: null, sq: null, tf: G.idx }; continue; }
    let best = null, bd = Infinity;
    for (const es of world.squads) {
      if (es.f === I.f || es.dead || !es.members.length || !world.factions[es.f].alive) continue;
      const d = Math.hypot(es.cx - sq.cx, es.cy - sq.cy);
      if (d < bd) { bd = d; best = es; }
    }
    if (best) sq.order = { type: 'intercept', x: best.cx, y: best.cy, unit: null, node: null, sq: best, tf: best.f };
  }
}

// 本步被击毁的入侵舰：按伤害比例把分值分给各家
function score(world, I) {
  for (const e of world.events) {
    if (e.t !== 'death' || e.u.f !== I.f) continue;
    const u = e.u, pts = u.value > 0 ? u.def.score || 0 : 0;   // 母舰放出的舰载机不计分
    const tk = u.taken;
    let tot = 0;
    if (tk) for (const v of tk) tot += v;
    if (tot > 0) { for (let f = 0; f < tk.length; f++) if (tk[f] > 0) world.factions[f].score += (pts * tk[f]) / tot; }
    else if (e.by >= 0 && e.by < world.sides) world.factions[e.by].score += pts;
    if (e.by >= 0 && e.by < world.sides && u.value > 0) world.factions[e.by].invKills++;
    if (u.def.tier === 'flagship') world.events.push({ t: 'invMotherDown', by: e.by, x: u.x, y: u.y });
  }
}
