// 低多边形建模工具：在「半径为 1、x 轴朝前、z 轴朝向镜头」的坐标系里用几种零件拼出舰体，产出逐面着色用的三角网。
// 镜头是正上方的正交投影，所以竖直的侧壁看不见：体积感全靠斜面（倒角、屋脊、穹顶）在光照下的明暗。
// 零件按调用顺序从下往上叠：后加的零件画在先加的上面（finish 把顺序倒过来交给 ctx.triangles，见 gl/context2d.js）。
import { triangulate } from '../gl/geometry.js';

const TAU = Math.PI * 2;

function area(poly) {
  let a = 0;
  for (let i = 0; i < poly.length; i++) { const [x0, y0] = poly[i], [x1, y1] = poly[(i + 1) % poly.length]; a += x0 * y1 - x1 * y0; }
  return a / 2;
}

// 把多边形每条边向内平移 d（斜接；尖角处限制外伸长度，免得穿过对边）
export function inset(poly, d) {
  if (!d) return poly.map((p) => p.slice());
  const s = area(poly) > 0 ? 1 : -1, n = poly.length;
  const nrm = poly.map(([x0, y0], i) => {
    const [x1, y1] = poly[(i + 1) % n], dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1;
    return [(-dy / L) * s, (dx / L) * s];
  });
  return poly.map(([x, y], i) => {
    const a = nrm[(i + n - 1) % n], b = nrm[i];
    let mx = a[0] + b[0], my = a[1] + b[1];
    const k = 1 + a[0] * b[0] + a[1] * b[1];
    if (k < 1e-3) { mx = b[0]; my = b[1]; } else { mx /= k; my /= k; }
    const len = Math.hypot(mx, my), lim = 2.2;
    if (len > lim) { mx *= lim / len; my *= lim / len; }
    return [x + mx * d, y + my * d];
  });
}

// 半平面裁剪（保留 sgn·y ≥ 0 的一侧），凹多边形也成立；用来把顶面沿龙骨线劈成两半做屋脊
function clipHalf(poly, sgn) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length], a = p[1] * sgn, b = q[1] * sgn;
    if (a >= 0) out.push(p);
    if ((a >= 0) !== (b >= 0)) { const t = a / (a - b); out.push([p[0] + (q[0] - p[0]) * t, 0]); }
  }
  return out;
}

export const rect = (x0, x1, y0, y1) => [[x1, y0], [x1, y1], [x0, y1], [x0, y0]];
export const ngon = (cx, cy, r, n, rot = 0, sy = 1) => Array.from({ length: n }, (_, i) => { const a = rot + (i / n) * TAU; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r * sy]; });
// 把多边形绕原点转 a、再平移 (dx, dy)
export const place = (poly, a = 0, dx = 0, dy = 0) => { const c = Math.cos(a), s = Math.sin(a); return poly.map(([x, y]) => [x * c - y * s + dx, x * s + y * c + dy]); };
// 沿一条折线中心线、两侧各 half[i] 宽的条带（触须、肋骨、吊臂、渐细的支架）
export function strip(center, half) {
  const L = [], R = [], n = center.length;
  for (let i = 0; i < n; i++) {
    const a = center[Math.max(0, i - 1)], b = center[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1;
    const w = Array.isArray(half) ? half[i] : half, nx = (-dy / d) * w, ny = (dx / d) * w;
    L.push([center[i][0] + nx, center[i][1] + ny]); R.push([center[i][0] - nx, center[i][1] - ny]);
  }
  return [...L, ...R.reverse()];
}
// 圆环上从 a0 到 a1 的一段（r0 内径、r1 外径）
export function band(cx, cy, r0, r1, a0, a1, n = 6) {
  const o = [], i = [];
  for (let k = 0; k <= n; k++) { const a = a0 + ((a1 - a0) * k) / n; o.push([cx + Math.cos(a) * r1, cy + Math.sin(a) * r1]); i.push([cx + Math.cos(a) * r0, cy + Math.sin(a) * r0]); }
  return [...o, ...i.reverse()];
}
// 起伏的圆形轮廓：半径在 r0..r1 之间按 sin(i·k + ph) 起伏（巢丘、岩块、拼凑的平台）
export const lumpy = (cx, cy, n, r0, r1, k = 1.7, ph = 0) => Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU, r = r0 + (r1 - r0) * (0.5 + 0.5 * Math.sin(i * k + ph)); return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; });
// 点集的凸包（逆时针）
export function hull(points) {
  const P = points.map((p) => [p[0], p[1]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (P.length < 3) return P;
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const p of P) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
  for (const p of P.slice().reverse()) { while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}
// ── 按炮座生成轮廓（pads：[{ x, y, r, d, a }]，见 models/index.js 的 padsOf）──
// 外圈的星尖：同一方位上只留最远的那个炮座（按方位排好）
export function tips(pads, minD = 0.45, tol = 0.2) {
  const out = [];
  for (const p of pads.filter((q) => q.d > minD).sort((a, b) => a.a - b.a)) {
    const prev = out.find((q) => Math.abs(Math.atan2(Math.sin(q.a - p.a), Math.cos(q.a - p.a))) < tol);
    if (!prev) out.push(p); else if (p.d > prev.d) out[out.indexOf(prev)] = p;
  }
  return out.sort((a, b) => a.a - b.a);
}
// 棱堡星形：每个星尖一个尖角（包住炮座），相邻星尖之间收进到 notch 倍半径；星尖不足三个时退回炮座包络
export function star(pads, { notch = 0.55, grow = 0.05, minD = 0.45 } = {}) {
  const T = tips(pads, minD);
  if (T.length < 3) return padHull(pads, grow);
  const pts = [];
  T.forEach((p, i) => {
    const q = T[(i + 1) % T.length], R = p.d + p.r + grow, w = (p.r + grow) / p.d;
    pts.push([Math.cos(p.a - w * 1.4) * p.d * 0.92, Math.sin(p.a - w * 1.4) * p.d * 0.92], [Math.cos(p.a) * R, Math.sin(p.a) * R], [Math.cos(p.a + w * 1.4) * p.d * 0.92, Math.sin(p.a + w * 1.4) * p.d * 0.92]);
    let mid = (p.a + q.a) / 2;
    if (q.a < p.a) mid += Math.PI;
    const nd = Math.min(p.d, q.d) * notch;
    pts.push([Math.cos(mid) * nd, Math.sin(mid) * nd]);
  });
  return pts;
}
// 炮座包络：每个炮座外扩 grow 后取凸包
export function padHull(pads, grow = 0.06, extra = []) {
  const pts = [...extra];
  for (const p of pads) for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU; pts.push([p.x + Math.cos(a) * (p.r + grow), p.y + Math.sin(a) * (p.r + grow)]); }
  return hull(pts);
}
// 标记自由造型的建筑模型：外形不照 shapes.js 的几何轮廓，renderer 不再按那条轮廓描边
export const free = (model) => ((model.free = true), model);
// 上下对称的轮廓：只写 y ≥ 0 的半边（从舰首到舰尾），自动补出另一半
export const sym = (half) => {
  const back = half.slice().reverse().filter(([, y]) => Math.abs(y) > 1e-9).map(([x, y]) => [x, -y]);
  return [...half, ...back];
};

export function createModel() {
  const T = [];   // 每个三角形：[x0, y0, z0, x1, y1, z1, x2, y2, z2, 材质]
  const tri = (a, b, c, mat) => T.push([a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], mat]);
  // 平面多边形（可带逐顶点高度），三角化后加入
  function flat(poly, zOf, mat) {
    if (poly.length < 3) return;
    const pts = [];
    for (const [x, y] of poly) pts.push(x, y);
    const t = triangulate(pts);
    const P = poly.map(([x, y]) => [x, y, zOf(x, y)]);
    for (let i = 0; i < t.length; i += 3) tri(P[t[i]], P[t[i + 1]], P[t[i + 2]], mat);
  }

  const M = {
    // 一层装甲：底边轮廓在 z0，向内收 bevel 后在 z1 形成顶面；ridge > 0 时顶面沿 x 轴起一道屋脊（两侧各一个斜面）
    layer(poly, { z0 = 0, z1 = 0.1, bevel = 0.08, ridge = 0, top = 'hull', side = 'plate' } = {}) {
      const inner = inset(poly, bevel);
      for (let i = 0; i < poly.length; i++) {
        const j = (i + 1) % poly.length, a = poly[i], b = poly[j], c = inner[j], d = inner[i];
        tri([a[0], a[1], z0], [b[0], b[1], z0], [c[0], c[1], z1], side);
        tri([a[0], a[1], z0], [c[0], c[1], z1], [d[0], d[1], z1], side);
      }
      if (ridge > 0) {
        let W = 1e-6;
        for (const [, y] of inner) W = Math.max(W, Math.abs(y));
        const z = (x, y) => z1 + ridge * (1 - Math.abs(y) / W);
        flat(clipHalf(inner, 1), z, top);
        flat(clipHalf(inner, -1), z, top);
      } else flat(inner, () => z1, top);
      return M;
    },
    box(x0, x1, y0, y1, o) { return M.layer(rect(x0, x1, y0, y1), o); },
    // 圆润的外壳：沿四分之一圆的剖面向内收 rings 圈，边缘陡、顶上平缓（甲壳、肉囊、母星以外的球面零件）
    // round 是收进去的总宽度，h 是隆起高度；ridge 同 layer，在顶面再起一道脊
    shell(poly, { z0 = 0, h = 0.15, round = 0.15, rings = 3, top = 'hull', side = top, ridge = 0 } = {}) {
      let prev = poly, pz = z0;
      for (let k = 1; k <= rings; k++) {
        const th = (k / rings) * Math.PI / 2, ring = inset(poly, round * (1 - Math.cos(th))), z = z0 + h * Math.sin(th);
        for (let i = 0; i < poly.length; i++) {
          const j = (i + 1) % poly.length, a = prev[i], b = prev[j], c = ring[j], d = ring[i];
          tri([a[0], a[1], pz], [b[0], b[1], pz], [c[0], c[1], z], k === rings ? side : side);
          tri([a[0], a[1], pz], [c[0], c[1], z], [d[0], d[1], z], side);
        }
        prev = ring; pz = z;
      }
      if (ridge > 0) {
        let W = 1e-6;
        for (const [, y] of prev) W = Math.max(W, Math.abs(y));
        const zf = (x, y) => pz + ridge * (1 - Math.abs(y) / W);
        flat(clipHalf(prev, 1), zf, top);
        flat(clipHalf(prev, -1), zf, top);
      } else flat(prev, () => pz, top);
      return M;
    },
    // 晶体 / 尖顶：每条底边连到顶点 apex = [x, y, z]，切面分明
    gem(poly, apex, { z0 = 0, mat = 'crystal' } = {}) {
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i], b = poly[(i + 1) % poly.length];
        tri([a[0], a[1], z0], [b[0], b[1], z0], apex, mat);
      }
      return M;
    },
    // 圆台 / 穹顶：n 边形外圈在 z0，收到 k 倍半径处到 z1，再封顶
    dome(cx, cy, r, { n = 8, z0 = 0, z1 = 0.1, k = 0.45, top = 'hull', side = 'plate', rot = Math.PI / 8 } = {}) {
      return M.layer(ngon(cx, cy, r, n, rot), { z0, z1, bevel: r * (1 - k), top, side });
    },
    // 贴花：贴在 z 高度上的平面多边形（涂装、灯带、格栅）
    decal(poly, z, mat) { flat(poly, () => z, mat); return M; },
    // 左右对称地各做一次：f(sgn) 里用 sgn 翻转 y
    mirror(f) { f(1); f(-1); return M; },
    finish() { return finishModel(T); },
  };
  return M;
}

// 逐三角形算出向上的法线，顶点只留 x, y；顺序倒过来，让上层零件先画（见文件头）
function finishModel(T) {
  const n = T.length, pts = new Float32Array(n * 6), nrm = new Float32Array(n * 3), mat = new Array(n);
  for (let i = 0; i < n; i++) {
    const t = T[n - 1 - i];
    const ux = t[3] - t[0], uy = t[4] - t[1], uz = t[5] - t[2], vx = t[6] - t[0], vy = t[7] - t[1], vz = t[8] - t[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const L = Math.hypot(nx, ny, nz) || 1, s = nz < 0 ? -1 / L : 1 / L;
    nrm[i * 3] = nx * s; nrm[i * 3 + 1] = ny * s; nrm[i * 3 + 2] = nz * s;
    pts.set([t[0], t[1], t[3], t[4], t[6], t[7]], i * 6);
    mat[i] = t[9];
  }
  return { n, pts, nrm, mat, shades: new Map() };
}
