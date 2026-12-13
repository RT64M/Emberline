// 流星雨：和彗星轮流出现的星域事件（排期在 comets.js），数值见 balance.meteor。
// 一条很宽的雨带横穿战场，几秒内陆续飞进上百颗小陨石。陨石直线飞行，撞上舰船按舰级扣固定伤害（护盾先挡，砸几次扣几次，见 balance.meteor），
// 撞上小行星就一起碎掉；陨石有耐久，近防会像拦导弹一样把它们打掉（rebuildGrids 把它们放进 pgrid）。母星不受影响，其他建筑最多被砸到残血。
// world.shower 是当前（或正在预告的）那一场，公开给界面：
//   { id, dx, dy, b, R, ex, ey, len, width, t0, dur, total, spawned, phase: 'warn' | 'pass' | 'out', hits, wrecked, shot, rocks }
// world.meteors 是在飞的陨石：{ id, x, y, px, py, vx, vy, r, hp, seed, f: -1, claim, alive }。f = -1 不属于任何势力，与所有人为敌（见 relations.js）。
import { segDist2, atan2, cos, sin } from '../math.js';
import { applyDamage } from './damage.js';
import { hitRock } from './asteroids.js';
import { pickLane } from './lanes.js';

const MAX_UNIT_RADIUS = 130;

// 选航道、排好这一场；不排在入口外的预告阶段扣任何东西
export function launchShower(world, cc, st) {
  const mc = world.cfg.meteor, t0 = st.next;
  const L = pickLane(world, st.rng, { tries: cc.candidates, offset: mc.offset, aim: mc.width / 2 });
  if (!L) { st.next += 10; return null; }
  st.next = t0 + st.rng.range(cc.interval[0], cc.interval[1]);
  return {
    id: ++st.n, dx: L.dx, dy: L.dy, b: L.b, R: L.R, ex: L.ex, ey: L.ey, len: L.len, width: mc.width,
    t0, dur: mc.dur, total: Math.round(st.rng.range(mc.count[0], mc.count[1])), spawned: 0, phase: 'warn',
    hits: 0, wrecked: 0, shot: 0, rocks: 0,
  };
}

// 在雨带里随机一处进场：偏移 o 处那条平行弦的入口，略往后错开，方向带一点抖动
function spawn(world, s, mc, rng) {
  const o = s.b + rng.range(-0.5, 0.5) * s.width;
  if (Math.abs(o) > s.R - 60) return;
  const half = Math.sqrt(s.R * s.R - o * o), back = rng.range(0, 260);
  const a = atan2(s.dy, s.dx) + rng.range(-mc.spread, mc.spread), sp = rng.range(mc.speed[0], mc.speed[1]);
  const x = world.cx - s.dy * o - s.dx * (half + back), y = world.cy + s.dx * o - s.dy * (half + back);
  const r = rng.range(mc.size[0], mc.size[1]);
  world.meteors.push({
    id: world.nextId++, x, y, px: x, py: y, vx: cos(a) * sp, vy: sin(a) * sp, sp, r,
    hp: mc.hp, seed: rng.int(1e6), f: -1, claim: 0, alive: true, life: (half * 2 + back + 400) / sp,
  });
}

export function meteors(world) {
  const s = world.shower, mc = world.cfg.meteor, rng = world.cometSched.rng, dt = world.dt;
  if (s) {
    const el = world.time - s.t0;
    if (s.phase === 'warn' && el >= 0) { s.phase = 'pass'; world.events.push({ t: 'showerEnter', s }); }
    if (s.phase === 'pass') {
      const want = Math.min(s.total, Math.floor((el / s.dur) * s.total));
      while (s.spawned < want) { s.spawned++; spawn(world, s, mc, rng); }
      if (s.spawned >= s.total) s.phase = 'out';
    }
  }

  for (const m of world.meteors) {
    if (!m.alive) continue;
    m.px = m.x; m.py = m.y; m.claim = 0;
    m.life -= dt;
    m.x += m.vx * dt; m.y += m.vy * dt;
    if (m.life <= 0) { m.alive = false; continue; }
    if (m.x < -400 || m.y < -400 || m.x > world.size + 400 || m.y > world.size + 400) continue;
    let hit = null;
    for (const t of world.grid.query(m.x, m.y, MAX_UNIT_RADIUS + m.sp * dt, world.scratch)) {
      if (!t.alive) continue;
      const rr = t.radius * 0.85 + m.r;
      if (segDist2(t.x, t.y, m.px, m.py, m.x, m.y) < rr * rr) { hit = t; break; }
    }
    if (hit) { strike(world, mc, s, m, hit); continue; }
    for (const a of world.agrid.query(m.x, m.y, 180, world.scratch)) {
      const dx = a.x - m.x, dy = a.y - m.y;
      if (a.dead || dx * dx + dy * dy >= a.r * a.r * 0.8) continue;
      m.alive = false;
      if (s) s.rocks++;
      world.events.push({ t: 'meteorHit', x: m.x, y: m.y, r: m.r, rock: true, ang: atan2(m.vy, m.vx) });
      hitRock(world, a, mc.rockDmg * (m.r / 10), atan2(m.vy, m.vx), -1);
      break;
    }
  }
  let k = 0;
  for (const m of world.meteors) {
    if (m.alive) world.meteors[k++] = m;
    else if (m.hp <= 0 && s) s.shot++;   // 被近防打掉的（weapons.js 的 pd 把耐久扣到 0）
  }
  world.meteors.length = k;

  if (s && s.phase === 'out' && !world.meteors.length) {
    world.events.push({ t: 'showerGone', s });
    world.shower = null;
  }
}

// 砸中一个单位：母星只溅火花；其他建筑最多砸到残血；舰船每砸中一次按舰级扣固定伤害（护盾先挡，无视装甲），不设上限
function strike(world, mc, s, m, t) {
  m.alive = false;
  const ev = { t: 'meteorHit', x: m.x, y: m.y, r: m.r, ang: atan2(m.vy, m.vx), u: t };
  world.events.push(ev);
  if (t.isHome) return;
  if (s) s.hits++;
  if (t.isStructure) {
    const floor = t.maxHp * mc.structureFloor;
    if (t.hp > floor) t.hp = Math.max(floor, t.hp - t.maxHp * 0.03);
    return;
  }
  // 陨石不算交战受击：不刷新 lastHit，免得 AI 把它当成挨打而撤退、脱离（用户 2026-12-11：不许用后退躲流星）
  const lastHit = t.lastHit;
  applyDamage(world, t, mc.hit[t.def.tier] ?? mc.hit.medium, ROCK, null);
  t.lastHit = lastHit;
  if (!t.alive && s) s.wrecked++;
}

const ROCK = { pierce: 1e9, shieldMul: 1 };   // 无视装甲，护盾照常吸收
