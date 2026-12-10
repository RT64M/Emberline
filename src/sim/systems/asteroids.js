// 小行星碎裂：炮弹、导弹打在小行星上扣它的耐久，打穿后裂成更小的碎块（碎块还能再被打碎），最小的化为尘埃。
// 数值见 balance.asteroid。碎块的数量、大小、方向都由原石头的种子推出，不消耗随机数——
// 关掉（enabled = false）时，对局与没有这个系统时逐 tick 一致。
// 小行星：{ x, y, r, seed, orbit, hp, maxHp, hitAt?, born?, drift?: { vx, vy } }
//   born 是碎块诞生的时刻（原生的石头没有），drift 是碎块还在飞散时的速度，停下后清掉。
import { TAU } from '../math.js';

// 由种子派生的 [0, 1) 小数；k 区分同一颗石头的不同用途
function hash01(seed, k) {
  let h = Math.imul((seed | 0) ^ Math.imul(k + 1, 0x9e3779b1), 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

const toughness = (ac, r) => ac.hp * r * r;   // 耐久按面积给

export function initAsteroids(world) {
  const ac = world.cfg.asteroid;
  for (const a of world.asteroids) a.hp = a.maxHp = toughness(ac, a.r);
}

// 一发弹药打在小行星上（弹药本身已被挡下）。ang 是来弹方向，碎块会顺着它略偏
export function hitRock(world, a, dmg, ang, f) {
  if (!world.cfg.asteroid.enabled || a.dead) return;
  a.hp -= dmg;
  a.hitAt = world.time;
  if (a.hp <= 0) shatter(world, a, ang, f);
}

// 带溅射的弹头爆炸：范围内的小行星按距离衰减吃一半伤害（与伤舰船的算法一致）。skip 是直接被打中的那颗
export function blastRocks(world, x, y, blast, dmg, f, skip) {
  if (!world.cfg.asteroid.enabled) return;
  for (const a of world.agrid.query(x, y, blast + 180, world.scratch2)) {
    if (a.dead || a === skip) continue;
    const d = Math.hypot(a.x - x, a.y - y) - a.r;
    if (d < blast) hitRock(world, a, dmg * 0.5 * (1 - Math.max(0, d) / blast), Math.atan2(a.y - y, a.x - x), f);
  }
}

// 打穿：够大的裂成 2–3 块小一号的碎块，从原位置向外飞散；太小的碎块不保留
function shatter(world, a, ang, f) {
  const ac = world.cfg.asteroid, o = a.orbit, kids = [];
  a.dead = true;
  if (a.r >= ac.splitMin) {
    const n = ac.pieces[0] + Math.floor(hash01(a.seed, 0) * (ac.pieces[1] - ac.pieces[0] + 1));
    const base = hash01(a.seed, 1) * TAU;
    for (let i = 0; i < n; i++) {
      const r = a.r * (ac.scale[0] + (ac.scale[1] - ac.scale[0]) * hash01(a.seed, 2 + i));
      if (r < ac.minPiece) continue;
      const th = base + (i + 0.6 * (hash01(a.seed, 10 + i) - 0.5)) * TAU / n;
      const off = (a.r - r) * 0.7;
      const x = a.x + Math.cos(th) * off, y = a.y + Math.sin(th) * off;
      const sp = ac.drift * (0.7 + 0.6 * hash01(a.seed, 20 + i));
      const dx = x - o.parent.x, dy = y - o.parent.y;
      kids.push({
        r, seed: Math.floor(hash01(a.seed, 30 + i) * 1e6),
        orbit: { parent: o.parent, r: Math.hypot(dx, dy), a: Math.atan2(dy, dx), w: o.w },
        x, y, px: x, py: y, hp: toughness(ac, r), maxHp: toughness(ac, r), born: world.time,
        drift: { vx: Math.cos(th) * sp + Math.cos(ang) * sp * ac.carry, vy: Math.sin(th) * sp + Math.sin(ang) * sp * ac.carry },
      });
    }
  }
  world.events.push({ t: 'rockBreak', x: a.x, y: a.y, r: a.r, seed: a.seed, pieces: kids.length, f, ang });
  pruneRocks(world, kids);
}

// 去掉标了 dead 的小行星、加入新碎块，并重建小行星网格（彗星撞石也用它）
export function pruneRocks(world, add) {
  world.asteroids = world.asteroids.filter((a) => !a.dead);
  world.bodies = world.bodies.filter((b) => !b.dead);
  if (add) for (const k of add) { world.asteroids.push(k); world.bodies.push(k); }
  world.agrid.clear();
  for (const a of world.asteroids) world.agrid.insert(a);
}

// 碎块飞散：在公转位置上叠一段逐渐减速的位移，再把新位置折回轨道参数；停下后照常公转。由 orbits 在推进轨道体时调用
export function driftRock(b, dt, decay) {
  const d = b.drift, o = b.orbit;
  b.x += d.vx * dt;
  b.y += d.vy * dt;
  const dx = b.x - o.parent.x, dy = b.y - o.parent.y;
  o.r = Math.hypot(dx, dy);
  o.a = Math.atan2(dy, dx);
  const k = Math.exp(-dt / decay);
  d.vx *= k;
  d.vy *= k;
  if (d.vx * d.vx + d.vy * d.vy < 4) b.drift = null;
}
