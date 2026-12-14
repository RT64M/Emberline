// 用 WebGL 实现的 Canvas 2D 子集：renderer.js 与 shapes.js 的旗舰涂装照常按 2D 接口调用，这里把每次 fill / stroke / drawImage / fillText
// 翻译成 GPU 图元，按调用顺序攒批，一帧结束（commit）时交给 GPU。
//
// 覆盖的接口正好是画面用到的那些：变换（setTransform / getTransform / translate / rotate / scale / save / restore）、
// 路径（beginPath / moveTo / lineTo / arc / rect / quadraticCurveTo / closePath，以及 render/path.js 记录下来的可复用路径）、
// fill / stroke / fillRect / strokeRect / drawImage / fillText / createRadialGradient / setLineDash，
// 以及原生 2D 没有的 triangles（逐面着色的三角网，给 3D 舰体用；原生 2D 后端没有它，渲染器退回平面画法），
// 状态 fillStyle / strokeStyle / lineWidth / lineCap / lineDashOffset / globalAlpha / globalCompositeOperation（source-over / lighter）/ font / textAlign。
// 画面里新用到这之外的接口时，开发版控制台会提示一次，提醒在这里补上。
//
// 与原生 2D 的已知差别（都在亚像素级）：任意多边形边缘靠多重采样抗锯齿；同一次调用里交叠的各段取并集时，交叠边缘的半透明像素以先画的为准；
// 文字横向按 1/4 像素对齐、纵向落在整像素上。
import { createDevice, MODE } from './device.js';
import { dedupe, triangulate, arcSegments, bandSegments, arcSweep, strokeMesh } from './geometry.js';
import { createTextAtlas } from './text.js';

const TAU = Math.PI * 2;
const warned = new Set();
const warn = (what) => { if (!warned.has(what)) { warned.add(what); console.warn(`[gl] 未支持：${what}（画面可能与 Canvas 2D 不同）`); } };

// ── 颜色 ──
// 调色板里的固定颜色查缓存；星点、护盾这类每帧拼出来的 rgba 字符串缓存了也命中不了，直接逐字符解析，不切分、不进缓存
const colorCache = new Map();
// rgb(…) / rgba(…)：逐字符读十进制数，不切子串；遇到负号、科学计数法等少见写法退回 Number() 解析那一段
function parseRgba(s) {
  const c = [0, 0, 0, 1];
  let i = s.indexOf('(') + 1, k = 0;
  if (i <= 0) return null;
  const n = s.length;
  while (k < 4 && i < n) {
    while (s.charCodeAt(i) === 32) i++;
    const start = i;
    let v = 0, scale = 0, digits = 0, odd = false;
    for (; i < n; i++) {
      const ch = s.charCodeAt(i);
      if (ch >= 48 && ch <= 57) { v = v * 10 + (ch - 48); if (scale) scale *= 10; digits++; }
      else if (ch === 46 && !scale) scale = 1;
      else if (ch === 44 || ch === 41 || ch === 32) break;
      else odd = true;
    }
    if (odd || digits > 21) v = Number(s.slice(start, i));   // 超过 15 位有效数字时末位可能差一个 ulp，乘 255 取整后不影响
    else if (scale) v /= scale;
    if (!digits && !odd) return null;
    c[k++] = v;
    while (i < n && s.charCodeAt(i) === 32) i++;
    if (s.charCodeAt(i) === 41) break;
    i++;   // 逗号
  }
  return k >= 3 && c[0] === c[0] && c[1] === c[1] && c[2] === c[2] && c[3] === c[3] ? c : null;
}
function parseColor(s) {
  let c = colorCache.get(s);
  if (c) return c;
  if (s[0] === '#') {
    const h = s.length === 4 ? s[1] + s[1] + s[2] + s[2] + s[3] + s[3] : s.slice(1, 7);
    const n = parseInt(h, 16);
    c = [(n >> 16) & 255, (n >> 8) & 255, n & 255, 1];
  } else {
    c = parseRgba(s);
    if (!c) { warn(`颜色 ${s}`); c = [0, 0, 0, 1]; }
  }
  if (colorCache.size < 1024) colorCache.set(s, c);   // 先见到的（调色板）留下；之后的一次性字符串不再挤进来
  return c;
}
// 打包成 RGBA8（小端）：alpha 已乘上 globalAlpha
function pack(c, alpha) {
  const a = Math.round(Math.max(0, Math.min(1, c[3] * alpha)) * 255);
  return (c[0] | (c[1] << 8) | (c[2] << 16) | (a << 24)) >>> 0;
}

function gradient(x0, y0, r0, x1, y1, r1) {
  return { radial: [x0, y0, r0, x1, y1, r1], stops: [], addColorStop(o, c) { this.stops.push([o, c]); } };
}

export function createGLContext2D(canvas) {
  const dev = createDevice(canvas);
  if (!dev) return null;
  const text = createTextAtlas(dev);
  const images = new WeakMap();   // 画布 / 图片 → { tex, gen }
  const gradTex = new Map();      // 径向渐变 → 渐变图集里的一格

  const fresh = () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0, alpha: 1, op: 'source-over', fillRaw: '#000', fill: [0, 0, 0, 1], strokeRaw: '#000', stroke: [0, 0, 0, 1], lw: 1, cap: 'butt', dash: null, dashOff: 0, font: '10px sans-serif', align: 'start' });
  let st = fresh();
  const stack = [], spare = [];

  // ── 路径：子路径的点在加入时就变换到设备像素 ──
  // 子路径 { pts, closed, arc（整条只由一段 arc 构成时的圆弧描述）, arcs（其中出现过的圆弧）, lines（有没有直线段）, rect（轴对齐矩形） }
  let path = [], cur = null;
  const scaleOf = () => Math.sqrt(Math.abs(st.a * st.d - st.b * st.c));
  const tx = (x, y) => st.a * x + st.c * y + st.e;
  const ty = (x, y) => st.b * x + st.d * y + st.f;
  // lazy：整条子路径只有一段圆弧时先只记起点、终点，多数情况下直接画成圆 / 圆环图元；真要当折线用（接着连线、非整圆填充、描边折线）时才细分成点
  const newSub = () => { cur = { pts: [], closed: false, arc: null, arcs: [], lines: false, rect: null, lazy: null }; path.push(cur); return cur; };
  function arcPoints(out, A) {
    const n = arcSegments(A.R, A.sw);
    for (let i = 0; i <= n; i++) { const t = A.a0 + (A.sw * i) / n; out.push(A.cx + Math.cos(t) * A.R, A.cy + Math.sin(t) * A.R); }
  }
  const ptsOf = (sub) => { if (sub.lazy) { const A = sub.lazy; sub.lazy = null; sub.pts = []; arcPoints(sub.pts, A); } return sub.pts; };

  function moveTo(x, y) { newSub().pts.push(tx(x, y), ty(x, y)); }
  function lineTo(x, y) {
    if (!cur) { moveTo(x, y); return; }
    ptsOf(cur).push(tx(x, y), ty(x, y));
    cur.arc = null; cur.lines = true;
  }
  function arc(x, y, r, a0, a1, ccw = false) {
    const s = scaleOf(), rot = st.b === 0 && st.c === 0 && st.a > 0 ? 0 : Math.atan2(st.b, st.a);
    const A = { cx: tx(x, y), cy: ty(x, y), R: r * s, a0: a0 + rot, sw: arcSweep(a0, a1, ccw) };
    const isNew = !cur || !cur.pts.length;
    const sub = isNew ? newSub() : cur;
    if (isNew) {
      const t1 = A.a0 + A.sw;
      sub.pts.push(A.cx + Math.cos(A.a0) * A.R, A.cy + Math.sin(A.a0) * A.R, A.cx + Math.cos(t1) * A.R, A.cy + Math.sin(t1) * A.R);
      sub.lazy = A;
    } else arcPoints(ptsOf(sub), A);
    sub.arcs.push(A);
    sub.arc = isNew ? A : null;
    if (!isNew) sub.lines = true;
  }
  function closePath() { if (cur) { cur.closed = true; const x = cur.pts[0], y = cur.pts[1]; cur = null; newSub().pts.push(x, y); } }
  function rect(x, y, w, h) {
    const sub = newSub();
    sub.pts.push(tx(x, y), ty(x, y), tx(x + w, y), ty(x + w, y), tx(x + w, y + h), ty(x + w, y + h), tx(x, y + h), ty(x, y + h));
    sub.closed = true; sub.lines = true;
    if (st.b === 0 && st.c === 0) sub.rect = [tx(x, y), ty(x, y), w * st.a, h * st.d];
    cur = null;
  }
  function quadraticCurveTo(cx, cy, x, y) {
    if (!cur) moveTo(cx, cy);
    const p = ptsOf(cur), x0 = p[p.length - 2], y0 = p[p.length - 1], X1 = tx(cx, cy), Y1 = ty(cx, cy), X2 = tx(x, y), Y2 = ty(x, y);
    const n = Math.min(64, Math.max(4, Math.ceil((Math.hypot(X1 - x0, Y1 - y0) + Math.hypot(X2 - X1, Y2 - Y1)) / 6)));
    for (let i = 1; i <= n; i++) { const t = i / n, u = 1 - t; p.push(u * u * x0 + 2 * u * t * X1 + t * t * X2, u * u * y0 + 2 * u * t * Y1 + t * t * Y2); }
    cur.arc = null; cur.lines = true;
  }
  // 可复用路径（render/path.js）：按记下的指令在当前变换下重放成临时子路径
  function replay(p) {
    const saved = path, savedCur = cur;
    path = []; cur = null;
    for (const k of p.cmds) {
      if (k[0] === 'M') moveTo(k[1], k[2]);
      else if (k[0] === 'L') lineTo(k[1], k[2]);
      else if (k[0] === 'A') arc(k[1], k[2], k[3], k[4], k[5], k[6]);
      else closePath();
    }
    const out = path;
    path = saved; cur = savedCur;
    return out;
  }

  // ── 图元 ──
  const off = (x0, y0, x1, y1) => x1 < 0 || y1 < 0 || x0 > dev.W || y0 > dev.H;

  // 圆环（或整圆盘：Rc = 0、hw = 半径）。大圆只沿圆周铺一圈窄带，免得一个外接方块盖满全屏。
  function ring(cx, cy, Rc, hw, a0, sw, col, dash) {
    const ro = Rc + hw + 1, ri = Math.max(0, Rc - hw - 1);
    if (dev.lost || off(cx - ro, cy - ro, cx + ro, cy + ro)) return;
    const full = Math.abs(sw) >= TAU - 1e-9;
    dev.prim(MODE.RING, col, Rc, hw, a0, sw < 0 ? -1 : 1, dash ? dash[0] : 0, dash ? dash[1] : 0, dash ? dash[2] : 0);
    if (full && ro < 48) {
      const b = dev.reserve(4, 6);
      if (b < 0) return;
      dev.vert(cx-ro, cy-ro, -ro, -ro); dev.vert(cx+ro, cy-ro, ro, -ro);
      dev.vert(cx+ro, cy+ro, ro, ro); dev.vert(cx-ro, cy+ro, -ro, ro);
      dev.quad(b);
      return;
    }
    if (full && ri < ro * 0.5) {
      const n = Math.max(8, bandSegments(ro, TAU)), R = ro / Math.cos(Math.PI / n);
      const b = dev.reserve(n + 1, n * 3);
      if (b < 0) return;
      dev.vert(cx, cy, 0, 0);
      const st = TAU / n, cs = Math.cos(st), sn = Math.sin(st);
      let x = Math.cos(st / 2) * R, y = Math.sin(st / 2) * R;
      for (let i = 0; i < n; i++) { dev.vert(cx + x, cy + y, x, y); const nx = x * cs - y * sn; y = x * sn + y * cs; x = nx; }
      for (let i = 0; i < n; i++) dev.tri(b, b + 1 + i, b + 1 + ((i + 1) % n));
      return;
    }
    // 沿圆周的窄带：相邻两段共用径向边上的两个点，逐段旋转推进（不逐点求三角函数），整段在屏外的跳过
    const n = bandSegments(ro, sw), step = sw / n, Ro = ro / Math.cos(Math.abs(step) / 2), k = ri / Ro;
    const cs = Math.cos(step), sn = Math.sin(step);
    let ux = Math.cos(a0), uy = Math.sin(a0);
    for (let i = 0; i < n; i++) {
      const vx = ux * cs - uy * sn, vy = ux * sn + uy * cs;
      const xb = ux * Ro, yb = uy * Ro, xc = vx * Ro, yc = vy * Ro, xa = xb * k, ya = yb * k, xd = xc * k, yd = yc * k;
      ux = vx; uy = vy;
      if (off(cx + Math.min(xa, xb, xc, xd), cy + Math.min(ya, yb, yc, yd), cx + Math.max(xa, xb, xc, xd), cy + Math.max(ya, yb, yc, yd))) continue;
      const b = dev.reserve(4, 6);
      if (b < 0) return;
      dev.vert(cx + xa, cy + ya, xa, ya); dev.vert(cx + xb, cy + yb, xb, yb); dev.vert(cx + xc, cy + yc, xc, yc); dev.vert(cx + xd, cy + yd, xd, yd);
      dev.quad(b);
    }
  }

  // exact：同一次调用里有多段、要取并集时，按精确外形出几何、不做着色器抗锯齿，交给多重采样逐样本地取并集（见 device.js 文件头）
  function segment(x0, y0, x1, y1, hw, cap, col, dash, exact) {
    const dx = x1 - x0, dy = y1 - y0, len = Math.sqrt(dx * dx + dy * dy);
    const capId = cap === 'round' ? 1 : cap === 'square' ? 2 : 0;
    if (len < 1e-6 && capId === 0) return;
    if (exact && capId !== 1) {
      const ux = dx / len, uy = dy / len, e = capId ? hw : 0, nx = -uy * hw, ny = ux * hw;
      const sx = x0 - ux * e, sy = y0 - uy * e, ex = x1 + ux * e, ey = y1 + uy * e;
      if (off(Math.min(sx, ex) - hw, Math.min(sy, ey) - hw, Math.max(sx, ex) + hw, Math.max(sy, ey) + hw)) return;
      const b = dev.reserve(4, 6);
      if (b < 0) return;
      dev.prim(MODE.SOLID, col, 0, 0, 0, 0, dash ? dash[0] : 0, dash ? dash[1] : 0, dash ? dash[2] : 0);
      dev.vert(sx + nx, sy + ny, -e, 0); dev.vert(sx - nx, sy - ny, -e, 0); dev.vert(ex - nx, ey - ny, len + e, 0); dev.vert(ex + nx, ey + ny, len + e, 0);
      dev.quad(b);
      return;
    }
    const ux = len > 1e-6 ? dx / len : 1, uy = len > 1e-6 ? dy / len : 0, ext = capId ? hw + 1 : 1, side = hw + 1;
    const nx = -uy * side, ny = ux * side;
    if (off(Math.min(x0, x1) - ext - side, Math.min(y0, y1) - ext - side, Math.max(x0, x1) + ext + side, Math.max(y0, y1) + ext + side)) return;
    const b = dev.reserve(4, 6);
    if (b < 0) return;
    dev.prim(MODE.SEG, col, len, hw, capId, 0, dash ? dash[0] : 0, dash ? dash[1] : 0, dash ? dash[2] : 0);
    const sx = x0 - ux * ext, sy = y0 - uy * ext, ex = x1 + ux * ext, ey = y1 + uy * ext;
    dev.vert(sx + nx, sy + ny, -ext, side); dev.vert(sx - nx, sy - ny, -ext, -side);
    dev.vert(ex - nx, ey - ny, len + ext, -side); dev.vert(ex + nx, ey + ny, len + ext, side);
    dev.quad(b);
  }

  function box(x, y, w, h, col, exact) {
    if (w < 0) { x += w; w = -w; }
    if (h < 0) { y += h; h = -h; }
    if (off(x - 1, y - 1, x + w + 1, y + h + 1)) return;
    if (exact) { mesh([x, y, x + w, y, x + w, y + h, x, y + h], [0, 1, 2, 0, 2, 3], col, null); return; }
    const b = dev.reserve(4, 6);
    if (b < 0) return;
    dev.prim(MODE.BOX, col, w, h);
    dev.vert(x - 1, y - 1, -1, -1); dev.vert(x + w + 1, y - 1, w + 1, -1); dev.vert(x + w + 1, y + h + 1, w + 1, h + 1); dev.vert(x - 1, y + h + 1, -1, h + 1);
    dev.quad(b);
  }

  // 光晕和背景的四角直接写入顶点流，避免临时坐标数组。
  function quadUser(x, y, w, h, mode, col, lo) {
    const x0 = tx(x,y), x1 = tx(x+w,y), x2 = tx(x+w,y+h), x3 = tx(x,y+h);
    const y0 = ty(x,y), y1 = ty(x+w,y), y2 = ty(x+w,y+h), y3 = ty(x,y+h);
    if (off(Math.min(x0,x1,x2,x3), Math.min(y0,y1,y2,y3), Math.max(x0,x1,x2,x3), Math.max(y0,y1,y2,y3))) return;
    const b = dev.reserve(4, 6);
    if (b < 0) return;
    dev.prim(mode, col);
    dev.vert(x0,y0,lo,lo); dev.vert(x1,y1,1,lo);
    dev.vert(x2,y2,1,1); dev.vert(x3,y3,lo,1);
    dev.quad(b);
  }

  function mesh(pts, tris, col, dash) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < pts.length; i += 2) { x0 = Math.min(x0, pts[i]); x1 = Math.max(x1, pts[i]); y0 = Math.min(y0, pts[i + 1]); y1 = Math.max(y1, pts[i + 1]); }
    if (off(x0, y0, x1, y1)) return;
    const b = dev.reserve(pts.length / 2, tris.length);
    if (b < 0) return;
    dev.prim(MODE.SOLID, col, 0, 0, 0, 0, dash ? dash[0] : 0, dash ? dash[1] : 0, dash ? dash[2] : 0);
    for (let i = 0; i < pts.length; i += 2) dev.vert(pts[i], pts[i + 1], 0, 0);
    for (let i = 0; i < tris.length; i += 3) dev.tri(b + tris[i], b + tris[i + 1], b + tris[i + 2]);
  }

  function strokeSub(P, closed, hw, square, col, dash) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < P.length; i += 2) { x0 = Math.min(x0, P[i]); x1 = Math.max(x1, P[i]); y0 = Math.min(y0, P[i + 1]); y1 = Math.max(y1, P[i + 1]); }
    const m = hw * 10 + 2;
    if (dev.lost || off(x0 - m, y0 - m, x1 + m, y1 + m)) return;
    dev.prim(MODE.SOLID, col, 0, 0, 0, 0, dash ? dash[0] : 0, dash ? dash[1] : 0, dash ? dash[2] : 0);
    // 顶点逐个写；为了让一条描边落在同一批里，先按最大可能的数量预留
    const n = P.length / 2, segs = closed ? n : n - 1;
    strokeBase = dev.reserve(segs * 4 + n * 4, segs * 6 + n * 6);
    if (strokeBase < 0) return;
    strokeK = 0;
    strokeMesh(P, closed, hw, square, strokeEmit, dev.tri);
  }
  let strokeBase = 0, strokeK = 0;
  const strokeEmit = (x, y, along) => { dev.vert(x, y, along, 0); return strokeBase + strokeK++; };

  // 径向渐变填整圆：按渐变相对圆的位置画一格小贴图（用原生 2D 画，结果与原生一致），收进一张渐变图集，再贴到抗锯齿的圆盘上。
  // 各格共用一张纹理，几颗星球交替出现也不打断批次；每格四周多画 PAD 像素的渐变，线性采样到格子边上也不会串到邻格。
  const G_CELL = 256, G_PAD = 2, G_STRIDE = G_CELL + G_PAD * 2, G_SIZE = 1024, G_PER = Math.floor(G_SIZE / G_STRIDE);
  let gAtlas = null, gGen = -1, gNext = 0;
  const gCanvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  function gradCell(n, stops) {
    if (gGen !== dev.gen) { gAtlas = dev.emptyTexture(G_SIZE, G_SIZE); gGen = dev.gen; gradTex.clear(); gNext = 0; }
    if (gNext >= G_PER * G_PER) { dev.flush(); gradTex.clear(); gNext = 0; }   // 满了：已排进这一批的先画掉，再整张重来
    const i = gNext++, x = (i % G_PER) * G_STRIDE, y = Math.floor(i / G_PER) * G_STRIDE;
    gCanvas.width = gCanvas.height = G_STRIDE;
    const c2 = gCanvas.getContext('2d'), h = G_CELL / 2, o = G_PAD + h;
    const gr = c2.createRadialGradient(o + n[0] * h, o + n[1] * h, n[2] * h, o + n[3] * h, o + n[4] * h, n[5] * h);
    for (const [off, c] of stops) gr.addColorStop(off, c);
    c2.fillStyle = gr;
    c2.fillRect(0, 0, G_STRIDE, G_STRIDE);
    dev.uploadSub(gAtlas, x, y, gCanvas);
    return { u: (x + G_PAD) / G_SIZE, v: (y + G_PAD) / G_SIZE, s: G_CELL / G_SIZE };
  }
  function gradientDisc(A, g, alpha) {
    const s = scaleOf(), [x0, y0, r0, x1, y1, r1] = g.radial, R = A.R;
    const ro = R + 1;
    if (off(A.cx - ro, A.cy - ro, A.cx + ro, A.cy + ro)) return;
    const n = [(tx(x0, y0) - A.cx) / R, (ty(x0, y0) - A.cy) / R, (r0 * s) / R, (tx(x1, y1) - A.cx) / R, (ty(x1, y1) - A.cy) / R, (r1 * s) / R];
    const key = n.map((v) => v.toFixed(4)).join(',') + '|' + g.stops.map(([o, c]) => o + c).join(',');
    let e = gGen === dev.gen ? gradTex.get(key) : null;
    if (!e) { e = gradCell(n, g.stops); gradTex.set(key, e); }
    dev.setTexture(gAtlas);
    const b = dev.reserve(4, 6);
    if (b < 0) return;
    const k = ro / R;
    dev.prim(MODE.DISC_TEX, pack([255, 255, 255, 1], alpha), R, e.u, e.v, e.s);
    dev.vert(A.cx - ro, A.cy - ro, -k, -k); dev.vert(A.cx + ro, A.cy - ro, k, -k); dev.vert(A.cx + ro, A.cy + ro, k, k); dev.vert(A.cx - ro, A.cy + ro, -k, k);
    dev.quad(b);
  }

  const dashNow = () => {
    if (!st.dash) return null;
    const s = scaleOf();
    return [st.dash[0] * s, st.dash[1] * s, st.dashOff * s];
  };
  // 每次绘制调用开头：开帧、混合方式、分一个深度值。纹理只在贴图类图元前设；纯色图元不采样纹理，沿用当前绑定，不为它打断批次
  const blendNow = () => { dev.open(); dev.setBlend(st.op === 'lighter' ? 'add' : 'over'); dev.group(); };
  const isFull = (A) => Math.abs(A.sw) >= TAU - 1e-9;
  // 一次调用里不止一段有形状的子路径，交叠处才需要取并集
  const unionNeeded = (subs) => { let n = 0; for (const s of subs) if (s.pts.length >= 4 && ++n > 1) return true; return false; };

  function fill(a, b) {
    const p = a && typeof a === 'object' ? a : null;
    if (p && !p.cmds) { warn('fill(原生 Path2D)'); return; }
    if (dev.lost) return;
    const subs = p ? replay(p) : path;
    blendNow();
    const style = st.fill;
    if (style.radial) {
      const A = subs.length && subs[0].arc;
      if (A && isFull(A)) gradientDisc(A, style, st.alpha);
      else warn('渐变填充非整圆');
      return;
    }
    const col = pack(style, st.alpha);
    // 两个同心整圆（外顺内逆）组成的环：直接画圆环
    if (subs.length && subs[0].arcs.length === 2 && subs.every((s, i) => i === 0 || s.pts.length <= 2)) {
      const [o, i] = subs[0].arcs;
      if (isFull(o) && isFull(i) && Math.abs(o.cx - i.cx) < 1e-6 && Math.abs(o.cy - i.cy) < 1e-6) {
        ring(o.cx, o.cy, (o.R + i.R) / 2, Math.abs(o.R - i.R) / 2, 0, TAU, col, null);
        return;
      }
    }
    const exact = unionNeeded(subs);
    for (let si = 0; si < subs.length; si++) {
      const s = subs[si];
      if (s.arc && isFull(s.arc)) { ring(s.arc.cx, s.arc.cy, 0, s.arc.R, 0, TAU, col, null); continue; }
      if (s.rect) { box(s.rect[0], s.rect[1], s.rect[2], s.rect[3], col, exact); continue; }
      if (s.pts.length < 6 && !s.lazy) continue;
      const P = dedupe(ptsOf(s), true);
      if (P.length < 6) continue;
      // 可复用路径的三角化只取决于顶点顺序，算一次挂在路径上
      let tris;
      if (p) { const cache = p.glTris || (p.glTris = []); tris = cache[si] && cache[si].n === P.length ? cache[si].t : (cache[si] = { n: P.length, t: triangulate(P) }).t; }
      else tris = triangulate(P);
      mesh(P, tris, col, null);
    }
  }

  function stroke(a) {
    if (a && !a.cmds) { warn('stroke(原生 Path2D)'); return; }
    if (dev.lost) return;
    const subs = a ? replay(a) : path;
    blendNow();
    if (st.stroke.radial) warn('渐变描边');
    const col = pack(st.stroke.radial ? [0, 0, 0, 1] : st.stroke, st.alpha), hw = (st.lw * scaleOf()) / 2, dash = dashNow();
    const exact = unionNeeded(subs);
    for (const s of subs) {
      if (s.arc) { ring(s.arc.cx, s.arc.cy, s.arc.R, hw, s.arc.a0, s.arc.sw, col, dash); continue; }
      // 单线段直接提交，避免为每条曳光与火花分配去重数组。
      const points = ptsOf(s);
      if (!s.closed && points.length === 4) {
        if (Math.abs(points[0]-points[2]) >= 1e-6 || Math.abs(points[1]-points[3]) >= 1e-6)
          segment(points[0], points[1], points[2], points[3], hw, st.cap, col, dash, exact);
        continue;
      }
      const P = dedupe(points, s.closed);
      if (P.length < 4) continue;
      if (P.length === 4 && !s.closed) { segment(P[0], P[1], P[2], P[3], hw, st.cap, col, dash, exact); continue; }
      if (st.cap === 'round') warn('多段折线的圆头端点');
      strokeSub(P, s.closed, hw, st.cap === 'square', col, dash);
    }
  }

  function drawImage(img, x, y, w, h) {
    if (dev.lost) return;
    if (w === undefined) { w = img.width; h = img.height; }
    blendNow();
    if (img.glow) {
      quadUser(x, y, w, h, MODE.GLOW, pack(parseColor(img.glow), st.alpha), -1);
      return;
    }
    let e = images.get(img);
    if (!e || e.gen !== dev.gen) { e = { tex: dev.textureFrom(img), gen: dev.gen }; images.set(img, e); }
    dev.setTexture(e.tex);
    quadUser(x, y, w, h, MODE.IMAGE, pack([255, 255, 255, 1], st.alpha), 0);
  }

  function fillText(str, x, y) {
    if (dev.lost || !str) return;
    blendNow();
    if (st.b !== 0 || st.c !== 0) warn('旋转的文字');
    const k = st.a, s = String(str);
    let X = tx(x, y), Y = ty(x, y);
    const adv = text.advance(s, st.font, k);
    if (st.align === 'center') X -= adv / 2;
    else if (st.align === 'right' || st.align === 'end') X -= adv;
    const fx = Math.round((X - Math.floor(X)) * 4) / 4;   // 落笔点的小数部分按 1/4 像素取档，字形在图集里就按这个偏移画
    X = Math.floor(X) + (fx >= 1 ? 1 : 0);
    const E = text.get(s, st.font, k, fx % 1, typeof st.fillRaw === 'string' ? st.fillRaw : '#000');
    X = Math.floor(X + E.ox); Y = Math.round(Y + E.oy);
    if (off(X, Y, X + E.w, Y + E.h)) return;
    dev.setAtlas(text.texture);
    const b = dev.reserve(4, 6);
    if (b < 0) return;
    dev.prim(MODE.TEXT, pack([255, 255, 255, 1], st.alpha));
    dev.vert(X, Y, E.u0, E.v0); dev.vert(X + E.w, Y, E.u1, E.v0); dev.vert(X + E.w, Y + E.h, E.u1, E.v1); dev.vert(X, Y + E.h, E.u0, E.v1);
    dev.quad(b);
  }

  // 逐面着色的三角网（render/models 的 3D 舰体）。pts 是用户坐标下每个三角形的三个顶点（平铺 x, y），cols 是每个三角形一个 RGBA8 颜色（打包同 pack，alpha 位忽略，取 globalAlpha）。
  // 三角形按「上层在前」给出：同一次调用里先画的片元挡住后画的（见 device.js 文件头），上层零件就自然盖住下层，不必排序。
  function triangles(pts, cols, n) {
    if (dev.lost || !n) return;
    blendNow();
    const A = Math.round(Math.max(0, Math.min(1, st.alpha)) * 255) << 24;
    dev.meshTris(pts, cols, n, st.a, st.b, st.c, st.d, st.e, st.f, A);
  }

  const styleOf = (v) => (typeof v === 'string' ? parseColor(v) : v && v.radial ? v : (warn('非颜色、非径向渐变的样式'), [0, 0, 0, 1]));

  return {
    backend: dev.kind,
    materials: dev.materials,
    // 在当前坐标系绘制一块可旋转的材质。中心及半长轴均用世界单位。
    material(id, x, y, rx, ry, angle, color, opacity, time=0, variant=0, arg=0) {
      if (dev.lost || opacity <= 0 || !(rx>0 && ry>0)) return;
      const c=Math.cos(angle), s=Math.sin(angle);
      const X=tx(x,y), Y=ty(x,y);
      const ax=(st.a*c+st.c*s)*rx, ay=(st.b*c+st.d*s)*rx;
      const bx=(st.c*c-st.a*s)*ry, by=(st.d*c-st.b*s)*ry;
      const w=Math.abs(ax)+Math.abs(bx), h=Math.abs(ay)+Math.abs(by);
      if (off(X-w,Y-h,X+w,Y+h)) return;
      blendNow();
      const base=dev.reserve(4,6);
      if(base<0)return;
      dev.prim(MODE.MATERIAL,pack(parseColor(color),opacity),id,time,variant,scaleOf()*ry,arg);
      dev.vert(X-ax-bx,Y-ay-by,-1,-1); dev.vert(X+ax-bx,Y+ay-by,1,-1);
      dev.vert(X+ax+bx,Y+ay+by,1,1); dev.vert(X-ax+bx,Y-ay+by,-1,1);
      dev.quad(base);
    },
    canvas,
    get fillStyle() { return st.fillRaw; }, set fillStyle(v) { st.fillRaw = v; st.fill = styleOf(v); },
    get strokeStyle() { return st.strokeRaw; }, set strokeStyle(v) { st.strokeRaw = v; st.stroke = styleOf(v); },
    get lineWidth() { return st.lw; }, set lineWidth(v) { if (v > 0 && v < Infinity) st.lw = v; },
    get lineCap() { return st.cap; }, set lineCap(v) { st.cap = v; },
    get lineDashOffset() { return st.dashOff; }, set lineDashOffset(v) { st.dashOff = v; },
    get globalAlpha() { return st.alpha; }, set globalAlpha(v) { if (v >= 0 && v <= 1) st.alpha = v; },
    get globalCompositeOperation() { return st.op; },
    set globalCompositeOperation(v) { if (v === 'source-over' || v === 'lighter') st.op = v; else warn(`混合方式 ${v}`); },
    get font() { return st.font; }, set font(v) { st.font = v; },
    get textAlign() { return st.align; }, set textAlign(v) { st.align = v; },

    // dash 和颜色只整项替换，不原地修改。常用的嵌套层级只分配一次。
    save() {
      const v = spare.pop() || fresh();
      v.a=st.a; v.b=st.b; v.c=st.c; v.d=st.d; v.e=st.e; v.f=st.f;
      v.alpha=st.alpha; v.op=st.op; v.fillRaw=st.fillRaw; v.fill=st.fill;
      v.strokeRaw=st.strokeRaw; v.stroke=st.stroke; v.lw=st.lw; v.cap=st.cap;
      v.dash=st.dash; v.dashOff=st.dashOff; v.font=st.font; v.align=st.align;
      stack.push(st);
      st = v;
    },
    restore() { if (stack.length) { spare.push(st); st = stack.pop(); } },
    setTransform(a, b, c, d, e, f) {
      if (typeof a === 'object') ({ a, b, c, d, e, f } = a);
      st.a = a; st.b = b; st.c = c; st.d = d; st.e = e; st.f = f;
    },
    getTransform() { return { a: st.a, b: st.b, c: st.c, d: st.d, e: st.e, f: st.f }; },
    translate(x, y) { st.e += st.a * x + st.c * y; st.f += st.b * x + st.d * y; },
    rotate(t) {
      const c = Math.cos(t), s = Math.sin(t), { a, b, c: C, d } = st;
      st.a = a * c + C * s; st.b = b * c + d * s; st.c = C * c - a * s; st.d = d * c - b * s;
    },
    scale(x, y) { st.a *= x; st.b *= x; st.c *= y; st.d *= y; },
    setLineDash(arr) {
      if (!arr || !arr.length) { st.dash = null; return; }
      if (arr.length > 2 && !(arr.length === 4 && arr[0] === arr[2] && arr[1] === arr[3])) warn('多于两段的虚线');
      st.dash = arr.length === 1 ? [arr[0], arr[0]] : [arr[0], arr[1]];
    },
    getLineDash() { return st.dash ? st.dash.slice() : []; },
    createRadialGradient: gradient,

    beginPath() { path.length = 0; cur = null; },
    moveTo, lineTo, arc, rect, closePath, quadraticCurveTo,
    fill, stroke, drawImage, fillText, triangles,
    spark(x0, y0, x1, y1, width, color, alpha) {
      if (dev.lost) return;
      blendNow();
      segment(tx(x0,y0), ty(x0,y0), tx(x1,y1), ty(x1,y1), width*scaleOf()/2, st.cap, pack(parseColor(color), alpha), null, false);
    },
    fillRect(x, y, w, h) {
      if (dev.lost) return;
      blendNow();
      const col = pack(st.fill.radial ? [0, 0, 0, 1] : st.fill, st.alpha);
      if (st.b === 0 && st.c === 0) { box(tx(x, y), ty(x, y), w * st.a, h * st.d, col); return; }
      mesh([tx(x, y), ty(x, y), tx(x + w, y), ty(x + w, y), tx(x + w, y + h), ty(x + w, y + h), tx(x, y + h), ty(x, y + h)], [0, 1, 2, 0, 2, 3], col, null);
    },
    strokeRect(x, y, w, h) {
      const savedPath = path, savedCur = cur;
      path = []; cur = null;
      rect(x, y, w, h);
      stroke();
      path = savedPath; cur = savedCur;
    },

    // 一帧画完：交给 GPU
    commit() { dev.commit(); },
  };
}
