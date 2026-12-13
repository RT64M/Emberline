// 构图在 CSS 像素中求解。坐标来自对局的只读快照，不写回模拟或抽取随机数。
import { foe } from '../sim/relations.js';

export const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

export function unitWeight(u) {
  if (u.isHome) return 22;
  if (u.def.flagship) return 18;
  if (u.prod) return 8;
  if (u.isStructure) return 3.5;
  switch (u.def.tier) {
    case 'capital': return 9.5;
    case 'large': return 5;
    case 'medium': return 2.4;
    default: return 1;
  }
}

// 一艘舰和同一个目标之间只记一条线，避免多个挂点给同一段动作重复投票。
export function actionLines(world) {
  const lines = [];
  for (const a of world.units) {
    if (!a.alive || !a.mounts?.length) continue;
    const seen = new Set();
    for (const m of a.mounts) {
      const b = m.tgt;
      if (!b?.alive || m.w.kind === 'pd' || !foe(world, a.f, b.f) || seen.has(b)) continue;
      seen.add(b);
      const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2;
      const active = m.cd > m.w.cd * 0.45 || world.time - b.lastHit < 1.5;
      const weight = Math.sqrt(unitWeight(a) * unitWeight(b));
      const score = (active ? 1 : 0.72) * (1.5 + weight + (m.w.super ? 5 : 0));
      lines.push({ a, b, x, y, score });
    }
  }
  return lines;
}

// HUD 安全区。无 DOM 的测试和预渲染也可以调用；实机用 ResizeObserver 的测量值。
export function aperture(cam, sides, hud, clean, detail) {
  const w = cam.vw, h = cam.vh;
  const narrow = w <= 600, short = h <= 560;
  let top = hud?.top ?? (narrow && sides > 4 ? 158 : short || narrow ? 82 : w <= 900 ? 120 : 174);
  let bottom = hud?.bottom ?? (narrow ? 86 : short ? 48 : 70);
  let left = 0, right = 0;
  if (clean) {
    top = bottom = h * 0.045;
  } else {
    if (w > 900 && !short) {
      left = Math.min(202, w * 0.14);
      right = detail ? Math.min(235, w * 0.16) : w * 0.052;
    }
    if (detail && narrow && !short) bottom = Math.max(bottom, h * 0.28);
    if (detail && short) right = Math.min(220, w * 0.25);
  }
  top = Math.min(top, h * 0.30);
  bottom = Math.min(bottom, h * 0.30);
  return {
    w: Math.max(50, (w - left - right) * 0.91),
    h: Math.max(50, (h - top - bottom) * 0.90),
    dx: (left - right) / 2, dy: (top - bottom) / 2,
  };
}

const radius = p => (p.radius || 0) * (p.isStructure ? 1.06 : 1.52);

export function fit(points, view, cap, pad, floor = 0, lead = null) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of points) {
    const r = radius(p);
    x0 = Math.min(x0, p.x - r); x1 = Math.max(x1, p.x + r);
    y0 = Math.min(y0, p.y - r); y1 = Math.max(y1, p.y + r);
  }
  const w = x1 - x0, h = y1 - y0;
  const z = Math.max(floor, Math.min(cap, view.w / (w + pad * 2), view.h / (h + pad * 2)));
  // 只花费剩余的空间给航向留白，主角和对手都不被挤出画面。
  let x = (x0 + x1) / 2, y = (y0 + y1) / 2;
  if (lead) {
    const mx = Math.max(0, (view.w / z - w) * 0.39);
    const my = Math.max(0, (view.h / z - h) * 0.39);
    x += clamp(lead.x, -mx, mx);
    y += clamp(lead.y, -my, my);
  }
  return { x: x - view.dx / z, y: y - view.dy / z, z };
}

// 从实际交火线提出若干构图，给完整、将继续留在画面内的动作打分。
// 限制候选个数，避免大规模舰载机战斗时做全体单位两两配对。
export function composeFight(lines, view, anchor, { cap, floor, pad, speed, previous }) {
  const local = [];
  for (const l of lines) {
    const dist = Math.hypot(l.x - anchor.x, l.y - anchor.y);
    if (dist > 1320) continue;
    const continuity = previous && (previous.a === l.a || previous.b === l.b);
    local.push({ line: l, rank: l.score * (continuity ? 1.5 : 1) / (1 + (dist / 650) ** 2) });
  }
  if (!local.length) return null;
  local.sort((a,b) => b.rank - a.rank);
  const seeds = [anchor];
  for (const { line } of local) {
    if (seeds.length >= 7) break;
    if (seeds.every(s => Math.abs(s.x - line.x) + Math.abs(s.y - line.y) > 160)) seeds.push(line);
  }
  const ahead = Math.min(1.25, 0.58 * speed);
  const shots = [];
  for (const seed of seeds) {
    const pair = [seed.a, seed.b];
    // 预测一小段航迹，给急转和队形展开留余地。
    const forecast = pair.map(p => ({ x: p.x + (p.vx || 0) * ahead, y: p.y + (p.vy || 0) * ahead, radius: p.radius }));
    const max = fit([...pair, ...forecast], view, cap, pad).z;
    const low = Math.min(floor, Math.max(0.205, fit(pair, view, cap, 14).z));
    const high = Math.max(low, max);
    const levels = [high];
    for (let z = high; z > low * 1.16; ) {
      z = Math.max(low, z / 1.34);
      levels.push(z);
    }
    for (const z of levels) {
      const rx = view.w / (2 * z), ry = view.h / (2 * z);
      const within = p => Math.max((Math.abs(p.x - seed.x) + radius(p)) / rx,
        (Math.abs(p.y - seed.y) + radius(p)) / ry);
      let value = 0;
      const points = new Set(pair);
      for (const { line: l, rank } of local) {
        const extent = Math.max(within(l.a), within(l.b));
        if (extent >= 1.05) continue;
        value += rank * clamp((1.05 - extent) / 0.26, 0, 1);
        if (extent <= 0.93) { points.add(l.a); points.add(l.b); }
      }
      // 同等覆盖时要看得清船身，不能总是最远档获胜。稳定的主角优先。
      const keep = previous && (seed.a === previous.a || seed.b === previous.b);
      const score = (value + seed.score * 0.4) * Math.pow(z, Math.min(view.w,view.h) < 400 ? 0.42 : 0.36) * (keep ? 1.16 : 1);
      shots.push({ seed, points, score, z, low });
    }
  }
  const best = shots.reduce((a,b) => a.score >= b.score ? a : b);
  const points = [...best.points];
  const lens = Math.min(cap, best.z * (Math.min(view.w,view.h) < 400 ? 0.94 : 0.91));
  const shot = fit(points, view, lens, pad * 0.95, best.low);
  return { ...shot, points, cap: lens, pad: pad * 0.95, floor: best.low, line: best.seed };
}
