// 飞行中的弹药：炮弹直飞，导弹制导；与单位、小行星碰撞。
import { angDiff, clamp, segDist2, atan2, cos, hypot, sin } from '../math.js';
import { applyDamage } from './damage.js';
import { hitRock, blastRocks } from './asteroids.js';
import { foe } from '../relations.js';
import { addWell } from './gravity.js';
import { fieldBlock } from './fields.js';

const MAX_UNIT_RADIUS = 130;

// 丢失目标后的再索敌：只看弹头前方一个锥形里的近处目标，而且次数有限——
// 目标被打掉后，导弹不该掉头去追半个战场外的另一艘船。
function retarget(world, p) {
  const mc = world.cfg.missile, r = mc.seekRadius;
  p.seeks = (p.seeks || 0) + 1;
  const us = world.grid.query(p.x, p.y, r, world.scratch);
  let best = null, bd = r * r;
  for (const t of us) {
    if (!t.alive || !foe(world, t.f, p.f) || p.w.targets.indexOf(t.cls) < 0) continue;
    const dx = t.x - p.x, dy = t.y - p.y, d2 = dx * dx + dy * dy;
    if (d2 >= bd || Math.abs(angDiff(atan2(dy, dx), p.rot)) > mc.seekCone) continue;
    bd = d2; best = t;
  }
  p.tgt = best;
}

// 引力弹（w.well）落点张开一个引力场（systems/gravity.js）：命中、撞上小行星、飞到尽头都算落点
function wellAt(world, p) {
  const o = p.w.well;
  addWell(world, { kind: 'well', x: p.x, y: p.y, r: o.r, pull: o.pull, dps: o.dps, slow: o.slow, life: o.life, edge: o.edge ?? 0.3, f: p.f, owner: p.owner, w: p.w, collapse: o.collapse || null });
}

function detonate(world, p, hit) {
  const w = p.w;
  p.alive = false;
  if (w.well) wellAt(world, p);
  const owner = p.owner;
  if (hit) applyDamage(world, hit, w.dmg, w, owner);
  if (w.blast) {
    const us = world.grid.query(p.x, p.y, w.blast + MAX_UNIT_RADIUS, world.scratch2);
    for (const t of us) {
      if (!t.alive || !foe(world, t.f, p.f) || t === hit) continue;
      const d = hypot(t.x - p.x, t.y - p.y) - t.radius;
      if (d < w.blast) applyDamage(world, t, w.dmg * 0.5 * (1 - Math.max(0, d) / w.blast), w, owner);
    }
    blastRocks(world, p.x, p.y, w.blast, w.dmg, p.f, null);
  }
  world.events.push({ t: 'impact', x: p.x, y: p.y, size: w.size, blast: w.blast || 0, f: p.f, sup: !!w.super });
}

export function projectiles(world) {
  const { dt, tick } = world;
  for (const p of world.projectiles) {
    if (!p.alive) continue;
    p.px = p.x;
    p.py = p.y;
    p.claim = 0;
    p.life -= dt;
    if (p.life <= 0) { p.alive = false; if (p.missile) world.events.push({ t: 'fizzle', x: p.x, y: p.y }); else if (p.w.well) wellAt(world, p); continue; }

    if (p.missile) {
      const w = p.w;
      if (p.tgt && !p.tgt.alive) p.tgt = null;
      if (!p.tgt && (p.seeks || 0) < world.cfg.missile.maxSeeks && (tick + p.id) % 8 === 0) retarget(world, p);
      if (p.sp < w.speed) p.sp = Math.min(w.speed, p.sp + w.accel * dt);
      const t = p.tgt;
      if (t) {
        const d = hypot(t.x - p.x, t.y - p.y);
        const tt = Math.min(1.5, d / p.sp);
        const want = atan2(t.y + t.vy * tt - p.y, t.x + t.vx * tt - p.x);
        // 过载上限：飞得越快，同样的横向加速度能换来的转向越少，高速导弹因此会被急转的目标甩开
        const turn = Math.min(w.turnRate, (w.overload ?? Infinity) / Math.max(p.sp, 1));
        p.rot += clamp(angDiff(want, p.rot), -turn * dt, turn * dt);
      }
      p.vx = cos(p.rot) * p.sp;
      p.vy = sin(p.rot) * p.sp;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.x < 0 || p.y < 0 || p.x > world.size || p.y > world.size) { p.alive = false; continue; }
    // 穿进敌方力场：在圈边被拦下（引力弹照样在拦下的地方张开引力场）
    if (fieldBlock(world, p)) {
      p.alive = false;
      if (p.w.well) wellAt(world, p);
      world.events.push({ t: 'impact', x: p.x, y: p.y, size: p.w.size, blast: 0, f: p.f, field: true });
      continue;
    }

    const step = p.sp * dt;
    const us = world.grid.query(p.x, p.y, MAX_UNIT_RADIUS + step, world.scratch);
    let hit = null;
    for (const t of us) {
      if (!t.alive || !foe(world, t.f, p.f)) continue;
      const rr = t.radius * 0.85 + p.w.size;
      if (segDist2(t.x, t.y, p.px, p.py, p.x, p.y) < rr * rr) { hit = t; break; }
    }
    if (hit) { detonate(world, p, hit); continue; }

    const as = world.agrid.query(p.x, p.y, 180, world.scratch);
    for (const a of as) {
      const dx = a.x - p.x, dy = a.y - p.y;
      if (a.dead || dx * dx + dy * dy >= a.r * a.r * 0.8) continue;
      // 被小行星挡下：弹药消失，石头扣耐久（打穿就碎）；带溅射的弹头顺带波及附近的石头
      const w = p.w;
      p.alive = false;
      if (w.well) wellAt(world, p);
      world.events.push({ t: 'impact', x: p.x, y: p.y, size: w.size, blast: w.blast || 0, f: p.f, rock: true });
      // 先结算周围已有的岩石，免得同一次爆炸又打到直击刚生出的碎块。
      if (w.blast) blastRocks(world, p.x, p.y, w.blast, w.dmg, p.f, a);
      hitRock(world, a, w.dmg, atan2(p.vy, p.vx), p.f);
      break;
    }
  }
}
