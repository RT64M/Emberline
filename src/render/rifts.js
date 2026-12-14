import { gravityBase, gravityGlow, singularityBase, singularityGlow } from './gravity-light.js';
import { MAT } from './gl/materials.js';
// 外敌入侵的场上画面（sim/systems/invasion.js、gravity.js、fields.js）：黑洞、引力井、力场、节点侵蚀，以及电弧的折线闪电。
// 两层：base 画在普通层（黑洞的黑芯、3D 模式下绕着转的碎石），glow 画在发光层（吸积环、视界光圈、漩涡、力场边缘、侵蚀进度）。
// 几何与模型两种画面都画全：几何画面只用线条与光团；模型画面再加 3D 碎块、更密的旋入光点与力场上的符文。
import { plasmaDisc } from './spectacle.js';
import { createModel, ngon } from './models/build.js';

const TAU = Math.PI * 2;

// 折线闪电：从 (x0, y0) 到 (x1, y1)，按 seed 与时间抖动，每段 seg 长、最大偏离 amp
export function jagged(ctx, x0, y0, x1, y1, seg, amp, seed) {
  const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1, n = Math.max(2, Math.min(14, Math.round(L / seg)));
  const nx = -dy / L, ny = dx / L;
  ctx.beginPath(); ctx.moveTo(x0, y0);
  for (let i = 1; i < n; i++) {
    const t = i / n, o = Math.sin(seed * 12.9898 + i * 78.233) * 43758.5453, j = ((o - Math.floor(o)) * 2 - 1) * amp * Math.sin(Math.PI * t);
    ctx.lineTo(x0 + dx * t + nx * j, y0 + dy * t + ny * j);
  }
  ctx.lineTo(x1, y1);
}

// 黑洞周围的碎石：几块黑曜石碎片（3D 模式）
const rock = (() => { const m = createModel(); m.gem(ngon(0, 0, 1, 5, 0.3, 0.7), [0.15, 0.1, 0.6], { mat: 'obsidian' }); return m.finish(); })();

// 一个黑洞此刻的大小：诞生时 grow 秒涨满，散去前最后 1.5 秒收拢
function holeK(g, t) {
  const born = g.grow > 0 ? Math.min(1, (t - g.born) / g.grow) : 1, end = Math.min(1, Math.max(0, (g.until - t) / 1.5));
  return Math.min(born, end);
}

// 普通层：黑洞的黑芯与碎石
export function drawRiftBase(ctx, world, px, time, meshOn, part, rich=false) {
  const W = world.wells;
  if (!W) return;
  for (const g of W) {
    if (rich && g.kind==='well') {
      const base = g.collapse ? singularityBase : gravityBase;
      base(ctx,g,world.time,world.factions[g.f].color);
      continue;
    }
    if (g.collapse) { miniHoleBase(ctx, g, world.time); continue; }
    if (g.kind === 'well') { if (meshOn) wellBase(ctx, g, world.time, time, px, part); continue; }
    if (g.kind !== 'hole') continue;
    const k = holeK(g, world.time), h = g.horizon * (0.3 + 0.7 * k);
    // 外圈压暗：越近越黑
    for (const [rr, a] of [[g.r * 0.55, 0.12], [h * 2.4, 0.3], [h * 1.5, 0.6]]) {
      ctx.globalAlpha = a * k;
      ctx.fillStyle = '#020305';
      ctx.beginPath(); ctx.arc(g.x, g.y, rr, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#000000';
    ctx.beginPath(); ctx.arc(g.x, g.y, h, 0, TAU); ctx.fill();
    if (meshOn && part) {
      // 被卷进来的碎石：越往里转得越快
      for (let i = 0; i < 18; i++) {
        const ph = (i * 0.618) % 1, r = h * (1.3 + 2.6 * ((ph + time * 0.05) % 1)), a = i * 2.39996 + time * (1.6 * h / r);
        part(rock, g.x + Math.cos(a) * r, g.y + Math.sin(a) * r, (6 + (i % 4) * 5) * (0.4 + 0.6 * k), a * 1.7);
      }
    }
  }
  ctx.globalAlpha = 1;
}

// 发光层：吸积环、视界光圈、旋入的光点；引力井的漩涡；力场的边缘；节点侵蚀进度
export function drawRiftGlow(ctx, glow, world, px, time, meshOn, palette, view, rich=false) {
  const I = world.invasion;
  if (!I) return;
  const col = palette[I.f].color, inView = (x, y, r) => x + r > view.x0 && x - r < view.x1 && y + r > view.y0 && y - r < view.y1;
  for (const g of world.wells || []) {
    if (!inView(g.x, g.y, g.r)) continue;
    if (g.kind === 'hole') hole(ctx, glow, g, world.time, time, px, col, meshOn, rich);
    else if (rich && g.collapse) singularityGlow(ctx,g,world.time,px,col);
    else if (g.collapse) miniHole(ctx, glow, g, world.time, time, px, col, meshOn);
    else if(rich) gravityGlow(ctx,g,world.time,px,col);
    else well(ctx, glow, g, world.time, time, px, col, meshOn);
  }
  // 力场：平时只是一圈很淡的边（舰队里常有好几座，叠在一起不能乱）；挨打后一两秒内边亮起、转动的刻度浮现；快被打空时闪烁
  for (const u of world.fieldGens || []) {
    if (!u.alive || !u.field.up || u.building) continue;
    const r = u.def.field.radius;
    if (!inView(u.x, u.y, r) || r < 6 * px) continue;
    const F = u.field, f = F.hp / F.max, P = palette[u.f], hot = Math.max(0, 1 - (world.time - F.lastHit) / 1.5);
    const flick = f < 0.25 ? 0.5 + 0.5 * Math.sin(time * 30) : 1, big = u.isStructure ? 1 : 0;
    ctx.globalAlpha = (0.03 + 0.03 * big + 0.05 * hot) * flick;
    ctx.drawImage(glow(P.color), u.x - r, u.y - r, r * 2, r * 2);
    ctx.strokeStyle = P.color;
    ctx.globalAlpha = (0.08 + 0.1 * big + 0.45 * hot) * (0.5 + 0.5 * f) * flick;
    ctx.lineWidth = Math.max(1.2 * px, 1.2);
    ctx.beginPath(); ctx.arc(u.x, u.y, r, 0, TAU); ctx.stroke();
    const show = Math.max(hot, big * 0.6);
    if (show <= 0.02) continue;
    const n = meshOn ? 24 : 12, rot = time * (big ? 0.08 : 0.2) * (u.id % 2 ? 1 : -1);
    ctx.globalAlpha = show * (0.15 + 0.35 * f) * flick;
    ctx.lineWidth = Math.max(3 * px, 3);
    for (let i = 0; i < n; i++) {
      const a = rot + (i / n) * TAU;
      ctx.beginPath(); ctx.arc(u.x, u.y, r, a, a + (TAU / n) * 0.35 * f); ctx.stroke();
    }
    if (meshOn && r > 80 * px) {
      // 符文：内圈一排小三角刻痕
      ctx.globalAlpha = show * 0.25 * f * flick;
      ctx.lineWidth = Math.max(px, 1);
      for (let i = 0; i < n; i++) {
        const a = -rot * 1.5 + (i / n) * TAU, c = Math.cos(a), sn = Math.sin(a), r0 = r * 0.93, d = r * 0.025;
        ctx.beginPath(); ctx.moveTo(u.x + c * r0, u.y + sn * r0); ctx.lineTo(u.x + c * (r0 - d) - sn * d, u.y + sn * (r0 - d) + c * d); ctx.lineTo(u.x + c * (r0 - d) + sn * d, u.y + sn * (r0 - d) - c * d); ctx.closePath(); ctx.stroke();
      }
    }
  }
  // 节点侵蚀：入侵者颜色的进度弧，一圈往里收的虚线
  const nr0 = world.cfg.nodes.radius;
  for (const nd of world.nodes) {
    if (!(nd.corrupt > 0)) continue;
    const r = nd.type.captureRadius || nr0;
    if (!inView(nd.x, nd.y, r)) continue;
    ctx.strokeStyle = col;
    ctx.globalAlpha = 0.9;
    ctx.lineWidth = Math.max(4 * px, 5);
    ctx.beginPath(); ctx.arc(nd.x, nd.y, r + 10 * px, -Math.PI / 2, -Math.PI / 2 - TAU * nd.corrupt, true); ctx.stroke();
    ctx.globalAlpha = 0.35 + 0.3 * nd.corrupt;
    ctx.lineWidth = Math.max(1.5 * px, 1.5);
    ctx.setLineDash([10, 12]);
    ctx.lineDashOffset = time * 30;
    ctx.beginPath(); ctx.arc(nd.x, nd.y, r * (1 - 0.45 * ((time * 0.5) % 1)), 0, TAU); ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.globalAlpha = 1;
}

function hole(ctx, glow, g, t, time, px, col, meshOn, rich) {
  const k = holeK(g, t), h = g.horizon * (0.3 + 0.7 * k), spin = time * 0.9;
  // 视界光圈：一道亮边，外面一层邪能光晕
  const H = h * 2.2;
  ctx.globalAlpha = 0.55 * k;
  ctx.drawImage(glow(col), g.x - H, g.y - H, H * 2, H * 2);
  // 视界里是纯黑：发光层是叠加混合，这里临时换回普通混合把芯盖黑
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#000000';
  ctx.beginPath(); ctx.arc(g.x, g.y, h, 0, TAU); ctx.fill();
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = '#eaffd8';
  ctx.globalAlpha = 0.9 * k;
  ctx.lineWidth = Math.max(h * 0.05, 2 * px);
  ctx.beginPath(); ctx.arc(g.x, g.y, h * 1.04, 0, TAU); ctx.stroke();
  // 吸积环：几圈偏心的弧，越往里转得越快
  ctx.strokeStyle = col;
  if(rich)ctx.material(MAT.DISC,g.x,g.y,h*4.4,h*2.4,-.27,col,k,spin%TAU);
  else plasmaDisc(ctx,glow,g,h,time,px,col,k,meshOn);
  const rings = meshOn ? 2 : 3;
  for (let i = 0; i < rings; i++) {
    const rr = h * (1.25 + i * 0.32), a = spin * (2.4 / (1 + i * 0.5)) + i * 1.7;
    ctx.globalAlpha = (meshOn?.18:.56) * k;
    ctx.lineWidth = Math.max(h * (0.09 - i * 0.008), 1.5 * px);
    // 偏心弧：自己按点连线（WebGL 后端没有 ellipse）
    const tilt = a * 0.3, ct = Math.cos(tilt), st = Math.sin(tilt), span = 2.2 + i * 0.25;
    ctx.beginPath();
    for (let j = 0; j <= 20; j++) {
      const q = a + (span * j) / 20, ex = Math.cos(q) * rr, ey = Math.sin(q) * rr * 0.82;
      const x = g.x + ex * ct - ey * st, y = g.y + ex * st + ey * ct;
      j ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    ctx.stroke();
  }
  // 吸引范围：一圈往里收的虚线
  ctx.globalAlpha = 0.3 * k;
  ctx.lineWidth = Math.max(2 * px, 2);
  ctx.setLineDash([24, 18]);
  ctx.lineDashOffset = -time * 40;
  ctx.beginPath(); ctx.arc(g.x, g.y, g.r * (0.4 + 0.6 * k), 0, TAU); ctx.stroke();
  ctx.setLineDash([]);
  // 旋入的光点：沿对数螺线往视界里落
  const n = meshOn ? 72 : 26;
  for (let i = 0; i < n; i++) {
    const ph = ((i * 0.6180339) + time * 0.22) % 1, r = h + (g.r * 0.55 - h) * (1 - ph) * (1 - ph), a = i * 1.74632 + ph * 7;
    const x = g.x + Math.cos(a) * r, y = g.y + Math.sin(a) * r * 0.9, s = Math.max((4 + 10 * ph) * (meshOn ? 1 : 0.8), 2 * px);
    ctx.globalAlpha = (0.2 + 0.7 * ph) * k;
    ctx.drawImage(glow(i % 5 ? col : '#eaffd8'), x - s, y - s, s * 2, s * 2);
  }
}

function well(ctx, glow, g, t, time, px, col, meshOn) {
  const life = g.until - g.born, age = t - g.born, k = Math.min(1, age / 0.3, (g.until - t) / 0.5);
  if (k <= 0) return;
  if (meshOn) return wellMesh(ctx, glow, g, k, time, px, col);
  const r = g.r, spin = time * 3;
  ctx.globalAlpha = 0.08 * k;
  ctx.drawImage(glow(col), g.x - r, g.y - r, r * 2, r * 2);
  ctx.strokeStyle = col;
  // 漩涡：三条往中心卷的螺线
  const arms = meshOn ? 4 : 3;
  ctx.lineWidth = Math.max(r * 0.025, 1.5 * px);
  for (let j = 0; j < arms; j++) {
    ctx.globalAlpha = 0.38 * k;
    ctx.beginPath();
    for (let i = 0; i <= 16; i++) {
      const q = i / 16, rr = r * (1 - q * 0.92), a = spin + (j / arms) * TAU + q * 3.2;
      const x = g.x + Math.cos(a) * rr, y = g.y + Math.sin(a) * rr;
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 0.5 * k;
  ctx.lineWidth = Math.max(1.2 * px, 1.2);
  ctx.setLineDash([8, 10]);
  ctx.lineDashOffset = -time * 30;
  ctx.beginPath(); ctx.arc(g.x, g.y, r, 0, TAU); ctx.stroke();
  ctx.setLineDash([]);
  // 中心一点黑里透光的芯；奇点越接近坍缩越亮
  const c = r * (g.collapse ? 0.05 + 0.07 * (age / life) : 0.05);
  ctx.globalAlpha = 0.9 * k;
  ctx.drawImage(glow(g.collapse ? '#eaffd8' : col), g.x - c * 2, g.y - c * 2, c * 4, c * 4);
}

// 模型画面的引力井：不用线框，改成一口往下陷的「井」——
// 普通层把这片空间压暗、中心一粒黑核，卷进来的黑曜石碎片越转越快；
// 发光层是成团的光：三条旋臂上的吸积光点拖着尾巴往里落，细丝被扯向中心，核心一圈白热的光子环，不时有邪能电弧从核心窜出来。
const WELL_HOT = '#eaffd8';
const wellK = (g, t) => Math.min(1, (t - g.born) / 0.3, (g.until - t) / 0.5);
const frac = (x) => x - Math.floor(x);
function wellBase(ctx, g, t, time, px, part) {
  const k = wellK(g, t), r = g.r;
  if (k <= 0) return;
  ctx.fillStyle = '#020305';
  for (const [rr, a] of [[0.95, 0.1], [0.62, 0.16], [0.34, 0.3], [0.16, 0.5]]) {
    ctx.globalAlpha = a * k;
    ctx.beginPath(); ctx.arc(g.x, g.y, r * rr, 0, TAU); ctx.fill();
  }
  ctx.globalAlpha = k;
  ctx.fillStyle = '#000000';
  ctx.beginPath(); ctx.arc(g.x, g.y, r * 0.07, 0, TAU); ctx.fill();
  ctx.globalAlpha = 1;
  if (!part || r < 40 * px) return;
  for (let i = 0; i < 9; i++) {
    const ph = (i * 0.618 + time * 0.14) % 1, rr = r * (0.12 + 0.78 * (1 - ph) ** 1.5), a = i * 2.39996 + time * 0.8 + ph * 4.5;
    part(rock, g.x + Math.cos(a) * rr, g.y + Math.sin(a) * rr, (4 + (i % 3) * 3) * (1 - 0.6 * ph) * k, a * 2.3);
  }
}
function wellMesh(ctx, glow, g, k, time, px, col) {
  const r = g.r, x0 = g.x, y0 = g.y, small = r < 60 * px, pulse = 0.85 + 0.15 * Math.sin(time * 5 + g.id);
  const cg = glow(col), hg = glow(WELL_HOT);
  // 体积光：整片淡淡的外晕，中心一团更浓的
  ctx.globalAlpha = 0.1 * k;
  ctx.drawImage(cg, x0 - r, y0 - r, r * 2, r * 2);
  ctx.globalAlpha = 0.24 * k * pulse;
  ctx.drawImage(cg, x0 - r * 0.45, y0 - r * 0.45, r * 0.9, r * 0.9);
  // 吸积流：三条旋臂上的光点，越往里越快、越小、越亮，各拖一个更淡的尾巴
  const arms = 4, per = small ? 5 : 18;
  for (let j = 0; j < arms; j++) for (let i = 0; i < per; i++) {
    const ph = (i / per + time * 0.22 + j * 0.13) % 1;
    for (let tail = 0; tail < 2; tail++) {
      const p = Math.max(0, ph - tail * 0.03), rr = r * (0.09 + 0.86 * (1 - p) ** 1.6), a = (j / arms) * TAU + p * 3.1 + time * 0.9;
      const sz = Math.max(r * (0.04 + 0.085 * (1 - p)) * (1 + tail * 0.4), 2 * px);
      ctx.globalAlpha = (0.3 + 0.65 * p) * Math.min(1, p * 6) * k * (tail ? 0.45 : 1);
      ctx.drawImage(!tail && i % 4 === 0 ? hg : cg, x0 + Math.cos(a) * rr - sz, y0 + Math.sin(a) * rr - sz, sz * 2, sz * 2);
    }
  }
  ctx.strokeStyle = col;
  // 边缘：一圈柔和的宽边，两段亮弧绕着转
  ctx.globalAlpha = 0.06 * k; ctx.lineWidth = r * 0.09;
  ctx.beginPath(); ctx.arc(x0, y0, r * 0.96, 0, TAU); ctx.stroke();
  ctx.globalAlpha = 0.16 * k; ctx.lineWidth = Math.max(1.2 * px, r * 0.008);
  ctx.beginPath(); ctx.arc(x0, y0, r, 0, TAU); ctx.stroke();
  for (const o of [0, Math.PI]) {
    const a = time * 0.7 + o;
    ctx.globalAlpha = 0.22 * k; ctx.lineWidth = r * 0.05;
    ctx.beginPath(); ctx.arc(x0, y0, r * 0.985, a, a + 0.6); ctx.stroke();
    ctx.globalAlpha = 0.6 * k; ctx.lineWidth = Math.max(2 * px, r * 0.012);
    ctx.beginPath(); ctx.arc(x0, y0, r, a + 0.1, a + 0.5); ctx.stroke();
  }
  // 核心：贴着黑核的光子环，一团白热
  const c = r * 0.075;
  ctx.strokeStyle = WELL_HOT; ctx.globalAlpha = 0.8 * k; ctx.lineWidth = Math.max(px, c * 0.22);
  ctx.beginPath(); ctx.arc(x0, y0, c * 1.25, 0, TAU); ctx.stroke();
  ctx.globalAlpha = 0.5 * k * pulse;
  ctx.drawImage(hg, x0 - c * 3, y0 - c * 3, c * 6, c * 6);
  if (small) return;
  // 邪能电弧：从核心窜向边缘，一闪即逝
  ctx.lineJoin = 'round';
  {
    const seed = Math.floor(time * 12) + g.id * 7, h = frac(Math.sin(seed * 12.9898) * 43758.5453);
    if (h > 0.45) {
      const a = h * 19, len = r * (0.3 + 0.25 * frac(h * 7.3)), cx = Math.cos(a), cy = Math.sin(a);
      jagged(ctx, x0 + cx * c * 1.3, y0 + cy * c * 1.3, x0 + cx * len, y0 + cy * len, 9, r * 0.05, seed);
      ctx.strokeStyle = col; ctx.globalAlpha = 0.25 * k; ctx.lineWidth = Math.max(5 * px, r * 0.035); ctx.stroke();
      ctx.globalAlpha = 0.8 * k; ctx.lineWidth = Math.max(1.6 * px, r * 0.011); ctx.stroke();
      ctx.strokeStyle = WELL_HOT; ctx.lineWidth = Math.max(0.8 * px, r * 0.004); ctx.stroke();
    }
  }
  ctx.lineJoin = 'miter';
}

// 奇点（带 collapse 的引力场）：画成一个小黑洞，和舰载引力井的漩涡区分开。
// 普通层：压暗的外晕和黑芯；黑芯越接近坍缩越小（被压成一点），坍缩那一下的爆闪由 effects 的 collapse 事件画。
function miniK(g, t) {
  const life = g.until - g.born, age = t - g.born;
  return { k: Math.min(1, age / 0.25, (g.until - t) / 0.15), q: Math.min(1, Math.max(0, age / life)) };
}
function miniHoleBase(ctx, g, t) {
  const { k, q } = miniK(g, t);
  if (k <= 0) return;
  const h = g.r * (0.16 - 0.07 * q);
  for (const [rr, a] of [[g.r * 0.6, 0.18], [h * 2.2, 0.45], [h * 1.4, 0.75]]) {
    ctx.globalAlpha = a * k;
    ctx.fillStyle = '#020305';
    ctx.beginPath(); ctx.arc(g.x, g.y, rr, 0, TAU); ctx.fill();
  }
  ctx.globalAlpha = k;
  ctx.fillStyle = '#000000';
  ctx.beginPath(); ctx.arc(g.x, g.y, h, 0, TAU); ctx.fill();
  ctx.globalAlpha = 1;
}
// 发光层：斜着的吸积环（转得越来越快）、贴着视界的光子环、往里落的光点；临近坍缩时环收紧、变白
function miniHole(ctx, glow, g, t, time, px, col, meshOn) {
  const { k, q } = miniK(g, t);
  if (k <= 0) return;
  const h = g.r * (0.16 - 0.07 * q), hot = q * q, spin = time * (2 + 6 * q);
  ctx.globalAlpha = 0.1 * k;
  ctx.drawImage(glow(col), g.x - g.r, g.y - g.r, g.r * 2, g.r * 2);
  // 吸积环：一圈压扁的椭圆，亮度沿环转动
  const ra = h * (2.4 - 0.6 * q), seg = meshOn ? 40 : 24;
  ctx.lineWidth = Math.max(h * 0.35, 1.5 * px);
  for (let i = 0; i < seg; i++) {
    const a0 = (i / seg) * TAU, a1 = ((i + 1) / seg) * TAU, b = 0.5 + 0.5 * Math.cos(a0 - spin);
    ctx.globalAlpha = (0.25 + 0.65 * b) * k;
    ctx.strokeStyle = b > 0.85 || hot > 0.6 ? '#eaffd8' : col;
    ctx.beginPath();
    ctx.moveTo(g.x + Math.cos(a0) * ra, g.y + Math.sin(a0) * ra * 0.38);
    ctx.lineTo(g.x + Math.cos(a1) * ra, g.y + Math.sin(a1) * ra * 0.38);
    ctx.stroke();
  }
  // 光子环：贴着黑芯的一圈细亮边
  ctx.globalAlpha = (0.55 + 0.4 * hot) * k;
  ctx.strokeStyle = hot > 0.5 ? '#ffffff' : '#eaffd8';
  ctx.lineWidth = Math.max(h * 0.12, px);
  ctx.beginPath(); ctx.arc(g.x, g.y, h * 1.08, 0, TAU); ctx.stroke();
  // 往里落的光点
  const n = meshOn ? 18 : 10;
  for (let i = 0; i < n; i++) {
    const ph = ((i * 0.6180339) + time * 0.9) % 1, r = h * 1.1 + (g.r * 0.7 - h) * (1 - ph) * (1 - ph), a = i * 2.39996 + ph * 6;
    const x = g.x + Math.cos(a) * r, y = g.y + Math.sin(a) * r * 0.8, sz = Math.max(3 + 6 * ph, 2 * px);
    ctx.globalAlpha = (0.2 + 0.7 * ph) * k;
    ctx.drawImage(glow(i % 4 ? col : '#eaffd8'), x - sz, y - sz, sz * 2, sz * 2);
  }
}
