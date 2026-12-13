// 武器系统：每个挂点独立索敌、转动炮塔、开火。
// 一艘舰的主炮和近防因此会同时对付不同的目标。
import { angDiff, clamp, atan2, hypot } from '../math.js';
import { createProjectile, localToWorld } from '../entities.js';
import { applyDamage } from './damage.js';
import { foe } from '../relations.js';

const P = { x: 0, y: 0 };
const PI = Math.PI;

function inArc(u, m, worldAng) {
  return m.arc >= PI - 1e-6 || Math.abs(angDiff(worldAng - u.rot, m.base)) <= m.arc;
}

function matches(only, t) {
  return only.targetId != null ? t.id === only.targetId : t.cls === only.cls;
}

// 只在本步确实有指定对象或限定类别时建索引。类别桶按势力分组；
// 桶尾的阵亡对象惰性剔除，避免同一帧内已击毁的最后一艘仍算存活。
function targetIndex(world) {
  const ids = new Map(), classes = new Map();
  for (const t of world.units) {
    if (!t.alive) continue;
    ids.set(t.id, t);
    let groups = classes.get(t.cls);
    if (!groups) classes.set(t.cls, groups = []);
    (groups[t.f] ??= []).push(t);
  }
  return { ids, classes };
}

function hasEnemy(world, groups, f) {
  if (!groups) return false;
  for (let i = 0; i < groups.length; i++) {
    const list = groups[i];
    if (!list || !foe(world, f, i)) continue;
    while (list.length && !list[list.length - 1].alive) list.pop();
    if (list.length) return true;
  }
  return false;
}

// ID 直接查表；类别只在全局有敌人时查询本舰可达范围内的候选。
function waitReason(world, u, only, index) {
  let candidates, cls = only.cls;
  if (only.targetId != null) {
    const t = index.ids.get(only.targetId);
    if (!t?.alive) return 'target_lost';
    if (!foe(world, t.f, u.f)) return 'not_targetable';
    candidates = [t];
    cls = t.cls;
  } else {
    if (!hasEnemy(world, index.classes.get(cls), u.f)) return 'target_lost';
    let range = 0;
    for (const m of u.mounts) if (m.w.targets.includes(cls)) range = Math.max(range, m.w.range);
    if (!range) return 'not_targetable';
    candidates = world.grid.query(u.x, u.y, range + 130, world.scratch);
  }
  let reason = only.targetId != null ? 'not_targetable' : 'out_of_range';
  for (const t of candidates) {
    if (!t.alive || t.cls !== cls || !foe(world, t.f, u.f)) continue;
    const dx = t.x - u.x, dy = t.y - u.y;
    const d = Math.sqrt(dx * dx + dy * dy) - t.radius;
    for (const m of u.mounts) {
      if (!m.w.targets.includes(cls)) continue;
      if (reason === 'not_targetable') reason = 'out_of_range';
      if (d > m.w.range) continue;
      if (reason === 'out_of_range') reason = 'out_of_arc';
      if (m.arc < PI && !inArc(u, m, atan2(dy, dx))) continue;
      if (m.cd <= 0) return 'aiming';
      reason = 'cooldown';
    }
  }
  return reason;
}

// 显式优先是硬选择，默认 focusId 仍走原有软评分。新锁定用标称射程。
function canPrioritize(world, u, m, t) {
  if (!t?.alive || !foe(world, u.f, t.f) || !m.w.targets.includes(t.cls)) return false;
  const dx = t.x - u.x, dy = t.y - u.y;
  return Math.sqrt(dx * dx + dy * dy) - t.radius <= m.w.range &&
    (m.arc >= PI || inArc(u, m, atan2(dy, dx)));
}

function cancelBurst(m) {
  // burstGap 只用于同一轮内部；放弃剩余次数不能提前获得下一轮。
  if (m.burst > 0) m.cd = m.w.cd;
  m.burst = 0;
}

function pickTarget(world, u, m, focusId, only, paused, preferred) {
  const w = m.w, r = w.range;
  m.tgt = null;
  m.tgtP = null;

  if (w.kind === 'pd') {
    // 近防优先拦截导弹；claim 让多门近防分散火力而不是全打同一枚
    const ps = world.pgrid.query(u.x, u.y, r, world.scratch);
    let best = null, bs = Infinity;
    for (const p of ps) {
      if (!p.alive || !foe(world, p.f, u.f)) continue;
      const dx = p.x - u.x, dy = p.y - u.y, d2 = dx * dx + dy * dy;
      if (d2 > r * r) continue;
      const s = d2 * (1 + 0.7 * p.claim);
      if (s < bs) { bs = s; best = p; }
    }
    if (best) { best.claim++; m.tgtP = best; return; }
  }

  if (preferred) { m.tgt = preferred; return; }
  if (paused) return; // 近防仍拦截来袭物，但不再转打小艇
  const us = world.grid.query(u.x, u.y, r + 130, world.scratch);
  let best = null, bs = Infinity;
  for (const t of us) {
    if (!t.alive || !foe(world, t.f, u.f) || (only && !matches(only, t))) continue;
    const pi = w.targets.indexOf(t.cls);
    if (pi < 0) continue;
    const dx = t.x - u.x, dy = t.y - u.y;
    const d = Math.sqrt(dx * dx + dy * dy) - t.radius;
    if (d > r) continue;
    if (m.arc < PI && !inArc(u, m, atan2(dy, dx))) continue;
    if (u.squad?.role === 'player' && u.squad.order.unit === t) { m.tgt = t; return; }
    const s = pi * 4000 + d - (t.id === focusId ? 500 : 0);
    if (s < bs) { bs = s; best = t; }
  }
  m.tgt = best;
}

// 带 judge 的武器（旗舰主炮）：冷却长、威力大，按「这一炮值不值」选目标，而不是谁近打谁。
// 评分 = 不浪费的伤害比例 ×（目标价值 + 能击毁的额外奖励 + 溅射波及的价值）× 命中把握 × 未被护卫场削减的比例
function pickJudged(world, u, m, focusId, only) {
  const w = m.w, j = w.judge, r = w.range, look = r * j.lookahead;
  m.tgt = null;
  m.tgtP = null;
  const us = world.grid.query(u.x, u.y, look + 130, world.scratch);
  let best = null, bs = 0, promising = false;
  for (const t of us) {
    if (!t.alive || !foe(world, t.f, u.f) || w.targets.indexOf(t.cls) < 0 || (only && !matches(only, t))) continue;
    const dx = t.x - u.x, dy = t.y - u.y;
    const d = Math.sqrt(dx * dx + dy * dy) - t.radius;
    if (d > look) continue;
    const ehp = t.hp + (t.shield || 0);
    const used = Math.min(1, ehp / w.dmg);                 // 打在残血目标上，多出来的伤害都是浪费
    const value = (t.isHome ? j.valueRef * 3 : t.value || j.valueRef) / j.valueRef;
    let worth = used * value + (ehp <= w.dmg ? value * 0.5 : 0);
    if (j.splash && w.blast) {
      const near = world.grid.query(t.x, t.y, w.blast + 130, world.scratch2);
      for (const o of near) {
        if (o === t || !o.alive || !foe(world, o.f, u.f)) continue;
        const od = hypot(o.x - t.x, o.y - t.y) - o.radius;
        if (od < w.blast) worth += j.splash * 0.5 * (1 - Math.max(0, od) / w.blast) * (o.value || 0) / j.valueRef;
      }
    }
    if (j.dodge && w.speed) {
      // 弹体飞得越久、目标越快越小，越容易落空
      const drift = hypot(t.vx || 0, t.vy || 0) * (Math.max(0, d) / w.speed) * j.dodge;
      worth *= t.radius / (t.radius + drift);
    }
    if (t.ward && t.wardUntil > world.time) worth *= 1 - t.ward;
    if (t.id === focusId) worth *= 1.15;
    if (d > r || (m.arc < PI && !inArc(u, m, atan2(dy, dx)))) {
      // 还打不到，但值得等：只有正在靠近的才算
      if (worth >= j.minWorth && dx * (t.vx - u.vx) + dy * (t.vy - u.vy) < 0) promising = true;
      continue;
    }
    if (u.squad?.role === 'player' && u.squad.order.unit === t) { m.tgt = t; return; }
    if (worth > bs) { bs = worth; best = t; }
  }
  if (best && bs < j.minWorth && promising && m.cd <= 0 && (m.held || 0) < j.holdMax) return;   // 扣住不发，等更好的目标进射程
  m.tgt = best;
}

// 弹道种类注册表：新增一种开火方式在这里加一项。
const FIRE = {
  shell(world, u, m, t, x, y) {
    const w = m.w;
    const ang = u.rot + m.ang + (world.rng.next() * 2 - 1) * w.spread;
    createProjectile(world, w, u.f, x, y, ang, null, u);
    if (w.size >= 2.5) world.events.push({ t: 'fire', k: 'shell', w: m.wid, x, y, f: u.f, big: w.size >= 4, sup: !!w.super, ang });
  },
  missile(world, u, m, t, x, y) {
    createProjectile(world, m.w, u.f, x, y, u.rot + m.ang, t, u);
    world.events.push({ t: 'fire', k: 'missile', w: m.wid, x, y, f: u.f, big: m.w.size >= 4, sup: !!m.w.super, ang: u.rot + m.ang });
  },
  beam(world, u, m, t, x, y) {
    const w = m.w;
    world.beams.push({ u, m, t, tx: t.x, ty: t.y, ttl: 0.22, life: 0.22, f: u.f, width: w.width, arc: !!w.arc });
    if (w.width >= 2.4 || w.arc) world.events.push({ t: 'fire', k: 'beam', w: m.wid, x, y, f: u.f, big: w.width >= 4, sup: !!w.super, tx: t.x, ty: t.y, width: w.width });
    // 电弧打在被引力缠绕的敌舰（导体，见 gravity.js）上伤害更高
    applyDamage(world, t, w.dmg * (w.conductor && t.gravUntil > world.time ? w.conductor : 1), w, u);
    if (w.chain) chain(world, u, t, w);
  },
  pd(world, u, m, t, x, y) {
    const w = m.w;
    const isP = t === m.tgtP;
    const hit = world.rng.next() < (isP ? w.acc : w.accShip);
    world.events.push({ t: 'pd', x1: x, y1: y, x2: t.x, y2: t.y, f: u.f, hit, laser: !!w.laser, arc: !!w.arc });
    if (!hit) return;
    if (isP) {
      t.hp -= w.dmg;
      if (t.hp <= 0) { t.alive = false; world.factions[u.f].stats.intercepts++; world.events.push({ t: 'intercept', x: t.x, y: t.y, f: t.f }); }
    } else applyDamage(world, t, w.dmg, w, u);
  },
};

// 连锁电弧：命中后跳向附近还没被这一道电弧打过的敌人，每跳伤害乘 falloff。
// 与引力井配合：从导体（被引力缠绕的敌舰）出发的一跳射程加倍；跳到导体上不衰减，且整道电弧额外多跳 extra 次（只加一次）。
function chain(world, u, first, w) {
  const c = w.chain, time = world.time, hit = [first];
  let from = first, dmg = w.dmg, left = c.jumps, bonus = false;
  while (left-- > 0) {
    const cond = from.gravUntil > time, r = c.range * (cond ? c.conductor.range : 1);
    const us = world.grid.query(from.x, from.y, r + 130, world.scratch2);
    let best = null, bs = Infinity;
    for (const t of us) {
      if (!t.alive || !foe(world, u.f, t.f) || hit.includes(t) || w.targets.indexOf(t.cls) < 0) continue;
      const d = hypot(t.x - from.x, t.y - from.y) - t.radius;
      // 同样够得着时优先跳导体
      const s = d - (t.gravUntil > time ? r : 0);
      if (d <= r && s < bs) { bs = s; best = t; }
    }
    if (!best) break;
    const toCond = best.gravUntil > time;
    if (!toCond) dmg *= c.falloff;
    else if (!bonus) { bonus = true; left += c.conductor.extra; }
    hit.push(best);
    world.beams.push({ u: null, from, fx: from.x, fy: from.y, m: null, t: best, tx: best.x, ty: best.y, ttl: 0.22, life: 0.22, f: u.f, width: w.width * 0.8, arc: true });
    applyDamage(world, best, dmg, w, u);
    from = best;
  }
}

export function weapons(world) {
  const { dt, tick } = world;
  let index;
  for (const u of world.units) {
    if (!u.alive || u.building) continue;
    const order = u.fire.order ?? u.squad?.order.fire;
    const mode = order?.mode ?? 'priority';
    const priority = mode === 'priority' ? order?.targetId : null;
    const focusId = mode === 'priority' && priority == null ? u.fire.focusId : null;
    const target = priority != null ? (index ??= targetIndex(world)).ids.get(priority) : null;
    const only = mode === 'restricted' ? order : null;
    const paused = mode === 'pause';
    let fired = false, waiting = null;
    const ms = u.mounts;
    for (let i = 0; i < ms.length; i++) {
      const m = ms[i], w = m.w;
      if (m.cd > 0) m.cd -= dt;
      if (m.flash > 0) m.flash -= dt;

      // 许可在本步生效，旧锁定和连发都不能绕过；拦截锁定独立于对舰许可。
      if (m.tgt && (order || m.ordered)) {
        const old = m.tgt;
        if (paused || !old.alive || !foe(world, u.f, old.f) || !w.targets.includes(old.cls) ||
            (only && !matches(only, old))) {
          m.tgt = null;
          cancelBurst(m);
        }
      }
      const preferred = target && canPrioritize(world, u, m, target) ? target : null;
      if (preferred && m.tgt && m.tgt !== preferred) cancelBurst(m);
      let t = m.tgtP || m.tgt;
      let valid = !!t && t.alive;
      if (valid) {
        const dx = t.x - u.x, dy = t.y - u.y;
        const d = Math.sqrt(dx * dx + dy * dy) - (t.radius || 0);
        const range = w.range * 1.03; // 所有许可共用锁定保持容差
        if (d > range || (m.arc < PI && !inArc(u, m, atan2(dy, dx)))) valid = false;
      }
      // 连发途中不换目标；否则定期重选，目标失效时尽快重选（都按 id 错开，避免同一步扎堆）
      const due = valid ? (tick + u.id * 3 + i * 5) % 12 === 0 : (tick + u.id + i) % 4 === 0;
      if (m.burst <= 0 && (due || (preferred && t !== preferred && !m.tgtP))) {
        if (w.judge && !paused && !preferred) pickJudged(world, u, m, focusId, only);
        else pickTarget(world, u, m, focusId, only, paused, preferred);
        t = m.tgtP || m.tgt;
        valid = !!t;
        m.ordered = !!order;
      } else if (order && m.tgt) {
        // 撤销覆盖后，旧锁仍须检查易手和类别，直至下次自主索敌。
        m.ordered = true;
      }
      if (!valid) {
        if (w.judge && m.cd <= 0) m.held = (m.held || 0) + dt;   // 已装填却没开火的时间，扣发有上限
        if (m.ordered || order) cancelBurst(m); else m.burst = 0;
        m.ang += clamp(angDiff(m.base, m.ang), -w.turn * dt * 0.4, w.turn * dt * 0.4);
        continue;
      }

      if (only && m.tgt) waiting = m.cd > 0 ? waiting ?? 'cooldown' : 'aiming';
      localToWorld(u, m.ox, m.oy, P);
      let ax = t.x, ay = t.y;
      if (w.kind === 'shell') {
        const tt = hypot(ax - P.x, ay - P.y) / w.speed;
        ax += t.vx * tt;
        ay += t.vy * tt;
      }
      const want = atan2(ay - P.y, ax - P.x);
      let rel = angDiff(want, u.rot);
      if (m.arc < PI) rel = m.base + clamp(angDiff(rel, m.base), -m.arc, m.arc);
      m.ang += clamp(angDiff(rel, m.ang), -w.turn * dt, w.turn * dt);

      if (m.cd <= 0 && Math.abs(angDiff(want, u.rot + m.ang)) < (w.kind === 'missile' ? 0.7 : 0.07)) {
        if (m.burst <= 0) m.burst = w.burst || 1;
        m.burst--;
        // 冷却带一点抖动，让齐射逐渐错开，不至于全舰队同一帧开火
        m.cd = m.burst > 0 ? w.burstGap : w.cd * (0.93 + 0.14 * world.rng.next());
        m.flash = 0.09;
        m.held = 0;
        if (m.tgt) fired = true;
        FIRE[w.kind](world, u, m, t, P.x, P.y);
      }
    }
    u.fire.wait = only && !fired ? waiting ?? waitReason(world, u, only, index ??= targetIndex(world)) : null;
  }
}
