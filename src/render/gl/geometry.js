// 纯几何：多边形三角化、折线描边外扩、圆弧细分。坐标一律是设备像素，不碰 GL。

// 去掉相邻重复点（以及闭合时与首点重合的末点），返回新数组
export function dedupe(pts, closed) {
  const out = [];
  for (let i = 0; i < pts.length; i += 2) {
    const n = out.length;
    if (n && Math.abs(out[n - 2] - pts[i]) < 1e-6 && Math.abs(out[n - 1] - pts[i + 1]) < 1e-6) continue;
    out.push(pts[i], pts[i + 1]);
  }
  const n = out.length;
  if (closed && n >= 4 && Math.abs(out[0] - out[n - 2]) < 1e-6 && Math.abs(out[1] - out[n - 1]) < 1e-6) out.length = n - 2;
  return out;
}

const cross = (ax, ay, bx, by, cx, cy) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);

// 简单多边形三角化：凸的直接扇形，否则剪耳。返回顶点编号的三元组数组（平铺）。
// 只依赖顶点的相对顺序，所以对同一条路径算一次就能在任意平移、旋转、等比缩放下复用。
export function triangulate(pts) {
  const n = pts.length / 2;
  if (n < 3) return [];
  let area = 0, pos = 0, neg = 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, k = (i + 2) % n;
    area += pts[i * 2] * pts[j * 2 + 1] - pts[j * 2] * pts[i * 2 + 1];
    const c = cross(pts[i * 2], pts[i * 2 + 1], pts[j * 2], pts[j * 2 + 1], pts[k * 2], pts[k * 2 + 1]);
    if (c > 1e-9) pos++; else if (c < -1e-9) neg++;
  }
  const out = [];
  if (!pos || !neg) {
    for (let i = 1; i < n - 1; i++) out.push(0, i, i + 1);
    return out;
  }
  const s = area > 0 ? 1 : -1;
  const V = Array.from({ length: n }, (_, i) => i);
  const X = (i) => pts[i * 2], Y = (i) => pts[i * 2 + 1];
  let guard = n * n;
  while (V.length > 3 && guard-- > 0) {
    let clipped = false;
    for (let i = 0; i < V.length; i++) {
      const a = V[(i + V.length - 1) % V.length], b = V[i], c = V[(i + 1) % V.length];
      if (cross(X(a), Y(a), X(b), Y(b), X(c), Y(c)) * s <= 1e-12) continue;   // 凹角不是耳朵
      let inside = false;
      for (const v of V) {
        if (v === a || v === b || v === c) continue;
        const px = X(v), py = Y(v);
        if (cross(X(a), Y(a), X(b), Y(b), px, py) * s >= 0 && cross(X(b), Y(b), X(c), Y(c), px, py) * s >= 0 && cross(X(c), Y(c), X(a), Y(a), px, py) * s >= 0) { inside = true; break; }
      }
      if (inside) continue;
      out.push(a, b, c);
      V.splice(i, 1);
      clipped = true;
      break;
    }
    if (!clipped) break;   // 自交等退化情况：剩下的按扇形补上，至少不丢面
  }
  for (let i = 1; i < V.length - 1; i++) out.push(V[0], V[i], V[i + 1]);
  return out;
}

// 圆弧细分：让弦到弧的最大偏差不超过 0.25 像素
export function arcSegments(r, sweep) {
  const step = r > 0.5 ? 2 * Math.acos(Math.max(-1, 1 - 0.25 / r)) : Math.PI / 2;
  return Math.min(1024, Math.max(1, Math.ceil(Math.abs(sweep) / step)));
}

// 只用来罩住着色器自己算覆盖率的圆 / 圆环时的细分：外包多边形不必贴合圆周，弦高放宽到 2 像素，顶点少得多，多出来的一点面积由片元丢弃
export function bandSegments(r, sweep) {
  const step = r > 2 ? 2 * Math.acos(1 - 2 / r) : Math.PI / 2;
  return Math.min(1024, Math.max(1, Math.ceil(Math.abs(sweep) / step)));
}

// Canvas 2D 的 arc 扫角规则：顺时针（ccw = false）时把终角归到 [a0, a0 + 2π)，满一圈及以上按一整圈
export function arcSweep(a0, a1, ccw) {
  const TAU = Math.PI * 2;
  let sw = ccw ? a0 - a1 : a1 - a0;
  if (sw >= TAU) sw = TAU;
  else { sw %= TAU; if (sw < 0) sw += TAU; }
  return ccw ? -sw : sw;
}

// 折线描边：每段一个四边形，拐角外侧补斜接（超过斜接上限 10 时退成斜切）。
// emit(x, y, along) 写一个顶点并返回它的编号；tri(a, b, c) 写一个三角形。along 是沿线累计长度，供虚线使用。
let cum = new Float64Array(256), dir = new Float64Array(512);   // 复用的临时缓冲，不够再扩
export function strokeMesh(P, closed, hw, square, emit, tri) {
  const n = P.length / 2;
  if (n < 2) return;
  const segs = closed ? n : n - 1;
  if (cum.length < n + 1) { cum = new Float64Array(2 * n + 2); dir = new Float64Array(4 * n + 4); }
  cum[0] = 0;
  for (let s = 0; s < segs; s++) {
    const i = s, j = (s + 1) % n;
    const ex = P[j * 2] - P[i * 2], ey = P[j * 2 + 1] - P[i * 2 + 1];
    cum[s + 1] = cum[s] + Math.sqrt(ex * ex + ey * ey);
  }
  for (let s = 0; s < segs; s++) {
    const i = s, j = (s + 1) % n;
    const dx = P[j * 2] - P[i * 2], dy = P[j * 2 + 1] - P[i * 2 + 1], len = Math.sqrt(dx * dx + dy * dy) || 1;
    const ux = dx / len, uy = dy / len, nx = -uy * hw, ny = ux * hw;
    dir[s * 2] = ux; dir[s * 2 + 1] = uy;
    const e0 = square && !closed && s === 0 ? hw : 0, e1 = square && !closed && s === segs - 1 ? hw : 0;
    const x0 = P[i * 2] - ux * e0, y0 = P[i * 2 + 1] - uy * e0, x1 = P[j * 2] + ux * e1, y1 = P[j * 2 + 1] + uy * e1;
    const l0 = cum[s] - e0, l1 = cum[s + 1] + e1;
    const a = emit(x0 + nx, y0 + ny, l0), b = emit(x0 - nx, y0 - ny, l0), c = emit(x1 - nx, y1 - ny, l1), d = emit(x1 + nx, y1 + ny, l1);
    tri(a, b, c); tri(a, c, d);
  }
  const first = closed ? 0 : 1, last = closed ? n - 1 : n - 2;
  for (let v = first; v <= last; v++) {
    const si = (v - 1 + segs) % segs, so = v % segs;
    const ax = dir[si * 2], ay = dir[si * 2 + 1], bx = dir[so * 2], by = dir[so * 2 + 1];
    const cr = ax * by - ay * bx, dt = ax * bx + ay * by;
    if (Math.abs(cr) < 1e-9 && dt > 0) continue;
    const side = cr > 0 ? -1 : 1;
    const px = P[v * 2], py = P[v * 2 + 1], L = cum[v];
    const o1x = px - ay * hw * side, o1y = py + ax * hw * side, o2x = px - by * hw * side, o2y = py + bx * hw * side;
    let mx = -ay - by, my = ax + bx;
    const ml = Math.sqrt(mx * mx + my * my);
    const c0 = emit(px, py, L), c1 = emit(o1x, o1y, L), c2 = emit(o2x, o2y, L);
    if (ml > 1e-9) {
      mx /= ml; my /= ml;
      const cosHalf = mx * -ay + my * ax;   // 斜接方向与入边法线的夹角余弦
      const miter = cosHalf > 1e-6 ? 1 / cosHalf : Infinity;
      if (miter <= 10) {
        const t = emit(px + mx * hw * miter * side, py + my * hw * miter * side, L);
        tri(c0, c1, t); tri(c0, t, c2);
        continue;
      }
    }
    tri(c0, c1, c2);
  }
}
