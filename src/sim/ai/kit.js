import { foe } from '../relations.js';
import { cos, hypot, sin } from '../math.js';

// AI 公共工具：各套 AI 都可以直接用的感知查询与几何。只读世界状态，不做任何决定。
// 阵型几何、轨道预判、编队目标点都只在这里定义一处；镜头（ui/director.js）也读 orderPoint。

// 脱战巡航的统一判定；忽略机动目标不等于已经脱离敌方火力。
export function cruiseFactor(world, u) {
  const ac = world.cfg.ai;
  if (world.time - u.lastHit < ac.cruiseHitGrace || u.mounts.some(m => m.tgt?.alive && foe(world, m.tgt.f, u.f))) return 1;
  const t = u.ai.focus;
  if (t?.alive && foe(world, t.f, u.f)) {
    let reach = 0;
    for (const m of t.mounts) if (m.w.targets.includes(u.cls)) reach = Math.max(reach, m.w.range);
    if (hypot(t.x - u.x, t.y - u.y) - u.radius <= reach + u.def.speed * ac.cruiseContactLead) return 1;
  }
  return ac.cruiseBySides?.[world.sides] ?? ac.cruise;
}

// 编队命令此刻指向的位置：目标单位、目标编队的重心、节点（在公转，得追着走）或固定点。
export function orderPoint(sq, out) {
  const o = sq.order;
  if (o.unit && o.unit.alive) { out.x = o.unit.x; out.y = o.unit.y; }
  else if (o.sq && !o.sq.dead && o.sq.members.length) { out.x = o.sq.cx; out.y = o.sq.cy; }
  else if (o.node) { out.x = o.node.x; out.y = o.node.y; }   // 节点在公转，得追着走
  else { out.x = o.x; out.y = o.y; }
  return out;
}

// 阵型几何的唯一来源：每排 cols 艘排成短楔，排与排向后错开 rearSpacing。
const WING_STEP_BACK = 46, WING_STEP_SIDE = 54;

export function formationSlot(sq, i, cfg, out) {
  // 大编队用数个短楔排开，避免后队拖得太长。
  const cols = cfg.wingRanks * 2 + 1;
  const j = i % cols, rank = (j + 1) >> 1, side = j & 1 ? 1 : -1;
  const fx = -rank * WING_STEP_BACK - Math.floor(i / cols) * cfg.rearSpacing, fy = j === 0 ? 0 : side * rank * WING_STEP_SIDE;
  const c = cos(sq.heading), s = sin(sq.heading);
  out.x = sq.ax + fx * c - fy * s;
  out.y = sq.ay + fx * s + fy * c;
}

// n 艘舰全部站到阵位时，重心落在锚点后方多远（左右对称，只有纵向偏移）。
// 等人判断要扣掉这一段，否则百艘以上的编队即使到齐也永远「落后」，锚点卡死。
export function formationDepth(n, cfg) {
  if (n <= 0) return 0;
  const cols = cfg.wingRanks * 2 + 1;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const j = i % cols;
    sum += ((j + 1) >> 1) * WING_STEP_BACK + Math.floor(i / cols) * cfg.rearSpacing;
  }
  return sum / n;
}

// 双星、三星和卫星都要把父轨道一起向前推，不能只沿当前速度走直线。
export function orbitAt(body, seconds, out) {
  const o = body.orbit;
  if (!o) { out.x = body.x; out.y = body.y; return out; }
  orbitAt(o.parent, seconds, out);
  const a = o.a + o.w * seconds;
  out.x += cos(a) * o.r;
  out.y += sin(a) * o.r;
  return out;
}

export function interceptOrbit(body, x, y, speed, horizon, out) {
  let t = Math.min(horizon, hypot(body.x - x, body.y - y) / speed);
  orbitAt(body, t, out);
  t = Math.min(horizon, hypot(out.x - x, out.y - y) / speed);
  orbitAt(body, t, out);
  return t;
}

// 某点周围对 f 有敌意的战力（含建筑的折算火力）
export function hostileStrength(world, x, y, r, f, owner = -1, crossfire = 1) {
  const us = world.grid.query(x, y, r, world.scratch);
  const ac = world.cfg.ai;
  let s = 0;
  for (const u of us) {
    if (!u.alive || !foe(world, u.f, f)) continue;
    const dx = u.x - x, dy = u.y - y;
    if (dx * dx + dy * dy > r * r) continue;
    const power = u.isHome ? ac.homeGuardValue : u.isStructure ? 30 : u.value * (u.hp / u.maxHp);
    s += u.f === owner ? power : power * crossfire;
  }
  return s;
}
