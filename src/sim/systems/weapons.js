// 武器系统：每个挂点独立索敌、转动炮塔、开火。
// 一艘舰的主炮和近防因此会同时对付不同的目标。
import { angDiff, clamp } from '../math.js';
import { createProjectile, localToWorld } from '../entities.js';
import { applyDamage } from './damage.js';
import { foe } from '../relations.js';

const P = { x: 0, y: 0 };
const PI = Math.PI;

function inArc(u, m, worldAng) {
  return m.arc >= PI - 1e-6 || Math.abs(angDiff(worldAng - u.rot, m.base)) <= m.arc;
}

function pickTarget(world, u, m) {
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

  const us = world.grid.query(u.x, u.y, r + 130, world.scratch);
  const focus = u.ai.focus;
  let best = null, bs = Infinity;
  for (const t of us) {
    if (!t.alive || !foe(world, t.f, u.f)) continue;
    const pi = w.targets.indexOf(t.cls);
    if (pi < 0) continue;
    const dx = t.x - u.x, dy = t.y - u.y;
    const d = Math.sqrt(dx * dx + dy * dy) - t.radius;
    if (d > r) continue;
    if (m.arc < PI && !inArc(u, m, Math.atan2(dy, dx))) continue;
    const s = pi * 4000 + d - (t === focus ? 500 : 0);
    if (s < bs) { bs = s; best = t; }
  }
  m.tgt = best;
}

// 带 judge 的武器（旗舰主炮）：冷却长、威力大，按「这一炮值不值」选目标，而不是谁近打谁。
// 评分 = 不浪费的伤害比例 ×（目标价值 + 能击毁的额外奖励 + 溅射波及的价值）× 命中把握 × 未被护卫场削减的比例
function pickJudged(world, u, m) {
  const w = m.w, j = w.judge, r = w.range, look = r * j.lookahead;
  m.tgt = null;
  m.tgtP = null;
  const us = world.grid.query(u.x, u.y, look + 130, world.scratch);
  const focus = u.ai.focus;
  let best = null, bs = 0, promising = false;
  for (const t of us) {
    if (!t.alive || !foe(world, t.f, u.f) || w.targets.indexOf(t.cls) < 0) continue;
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
        const od = Math.hypot(o.x - t.x, o.y - t.y) - o.radius;
        if (od < w.blast) worth += j.splash * 0.5 * (1 - Math.max(0, od) / w.blast) * (o.value || 0) / j.valueRef;
      }
    }
    if (j.dodge && w.speed) {
      // 弹体飞得越久、目标越快越小，越容易落空
      const drift = Math.hypot(t.vx || 0, t.vy || 0) * (Math.max(0, d) / w.speed) * j.dodge;
      worth *= t.radius / (t.radius + drift);
    }
    if (t.ward && t.wardUntil > world.time) worth *= 1 - t.ward;
    if (t === focus) worth *= 1.15;
    if (d > r || (m.arc < PI && !inArc(u, m, Math.atan2(dy, dx)))) {
      // 还打不到，但值得等：只有正在靠近的才算
      if (worth >= j.minWorth && dx * (t.vx - u.vx) + dy * (t.vy - u.vy) < 0) promising = true;
      continue;
    }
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
    world.beams.push({ u, m, t, tx: t.x, ty: t.y, ttl: 0.22, life: 0.22, f: u.f, width: w.width });
    if (w.width >= 2.4) world.events.push({ t: 'fire', k: 'beam', w: m.wid, x, y, f: u.f, big: w.width >= 4, sup: !!w.super, tx: t.x, ty: t.y, width: w.width });
    applyDamage(world, t, w.dmg, w, u);
  },
  pd(world, u, m, t, x, y) {
    const w = m.w;
    const isP = t === m.tgtP;
    const hit = world.rng.next() < (isP ? w.acc : w.accShip);
    world.events.push({ t: 'pd', x1: x, y1: y, x2: t.x, y2: t.y, f: u.f, hit, laser: !!w.laser });
    if (!hit) return;
    if (isP) {
      t.hp -= w.dmg;
      if (t.hp <= 0) { t.alive = false; world.factions[u.f].stats.intercepts++; world.events.push({ t: 'intercept', x: t.x, y: t.y, f: t.f }); }
    } else applyDamage(world, t, w.dmg, w, u);
  },
};

export function weapons(world) {
  const { dt, tick } = world;
  for (const u of world.units) {
    if (!u.alive || u.building) continue;
    const ms = u.mounts;
    for (let i = 0; i < ms.length; i++) {
      const m = ms[i], w = m.w;
      if (m.cd > 0) m.cd -= dt;
      if (m.flash > 0) m.flash -= dt;

      let t = m.tgtP || m.tgt;
      let valid = !!t && t.alive;
      if (valid) {
        const dx = t.x - u.x, dy = t.y - u.y;
        const d = Math.sqrt(dx * dx + dy * dy) - (t.radius || 0);
        if (d > w.range * 1.03 || (m.arc < PI && !inArc(u, m, Math.atan2(dy, dx)))) valid = false;
      }
      // 连发途中不换目标；否则定期重选，目标失效时尽快重选（都按 id 错开，避免同一步扎堆）
      if (m.burst <= 0 && (valid ? (tick + u.id * 3 + i * 5) % 12 === 0 : (tick + u.id + i) % 4 === 0)) {
        if (w.judge) pickJudged(world, u, m); else pickTarget(world, u, m);
        t = m.tgtP || m.tgt;
        valid = !!t;
      }
      if (!valid) {
        if (w.judge && m.cd <= 0) m.held = (m.held || 0) + dt;   // 已装填却没开火的时间，扣发有上限
        m.burst = 0;
        m.ang += clamp(angDiff(m.base, m.ang), -w.turn * dt * 0.4, w.turn * dt * 0.4);
        continue;
      }

      localToWorld(u, m.ox, m.oy, P);
      let ax = t.x, ay = t.y;
      if (w.kind === 'shell') {
        const tt = Math.hypot(ax - P.x, ay - P.y) / w.speed;
        ax += t.vx * tt;
        ay += t.vy * tt;
      }
      const want = Math.atan2(ay - P.y, ax - P.x);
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
        FIRE[w.kind](world, u, m, t, P.x, P.y);
      }
    }
  }
}
