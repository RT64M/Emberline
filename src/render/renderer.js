// 画面绘制。只读世界状态；远景用图标、近景画舰体与炮塔。
// 画法只写这一份，按 Canvas 2D 的接口调用；底下的绘图上下文可以是浏览器原生的 2D，也可以是 gl/ 里用 WebGL 实现的同一套接口（见 createRenderer）。
import { UNIT_DEFS } from '../data/index.js';
import { hullPath, SHIP_VIS, LIVERY } from './shapes.js';
import { recordPath } from './path.js';
import { createGLContext2D } from './gl/context2d.js';
import { T } from '../ui/i18n.js';
import { tr } from '../i18n/lang.js';

const TAU = Math.PI * 2;
const BG = '#04060c';

function rgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function mix(hex, k, base = [8, 11, 20]) {
  const [r, g, b] = rgb(hex);
  return `rgb(${Math.round(base[0] + (r - base[0]) * k)},${Math.round(base[1] + (g - base[1]) * k)},${Math.round(base[2] + (b - base[2]) * k)})`;
}
const rgba = (hex, a) => { const [r, g, b] = rgb(hex); return `rgba(${r},${g},${b},${a})`; };

const glowCache = new Map();
function glow(color) {
  let c = glowCache.get(color);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, rgba(color, 1));
  grad.addColorStop(0.25, rgba(color, 0.55));
  grad.addColorStop(1, rgba(color, 0));
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  c.glow = color;   // WebGL 后端认这个标记，直接按同一条渐变在着色器里算，不用贴图
  glowCache.set(color, c);
  return c;
}

function rockPath(a) {
  if (a.path) return a.path;
  let s = a.seed || 1;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const n = 9 + Math.floor(rnd() * 5);
  return (a.path = recordPath((p) => {
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * TAU, r = a.r * (0.72 + rnd() * 0.3);
      const x = Math.cos(ang) * r, y = Math.sin(ang) * r;   // 以石头中心为原点，画的时候再平移
      i ? p.lineTo(x, y) : p.moveTo(x, y);
    }
    p.closePath();
  }));
}

// 远景档位图标（键名同 data/tiers.js）：pts 是半径为 1 的多边形（x 轴朝前），px 是最小屏幕半径，fit 是相对舰体半径的缩放。新档位在这里加一项。
const regular = (n) => Array.from({ length: n }, (_, i) => [Math.cos((i / n) * TAU), Math.sin((i / n) * TAU)]);
const FAR_MARK = {
  small: { pts: [[1, 0], [-0.7, 0.75], [-0.7, -0.75]], px: 3.6, fit: 1.2 },
  medium: { pts: [[1, 0.62], [-1, 0.62], [-1, -0.62], [1, -0.62]], px: 5.4, fit: 1.2 },
  large: { pts: regular(5), px: 7.5, fit: 1.15 },
  capital: { pts: regular(6), px: 9, fit: 1.15 },
  flagship: { pts: regular(24), px: 11, fit: 1.15 },
};

// 节点图标注册表：以 d 为半径在 (x, y) 处描出路径。新增节点类型的图标在这里加一项。
const GLYPHS = {
  diamond(c, x, y, d) { c.moveTo(x, y - d); c.lineTo(x + d * 0.7, y); c.lineTo(x, y + d); c.lineTo(x - d * 0.7, y); c.closePath(); },
  hex(c, x, y, d) { for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; i ? c.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d) : c.moveTo(x + d, y); } c.closePath(); },
  cross(c, x, y, d) { const t = d * 0.34; c.rect(x - t, y - d, t * 2, d * 2); c.rect(x - d, y - t, d * 2, t * 2); },
  tri(c, x, y, d) { c.moveTo(x, y - d); c.lineTo(x + d * 0.9, y + d * 0.7); c.lineTo(x - d * 0.9, y + d * 0.7); c.closePath(); },
  bracket(c, x, y, d) { const t = d * 0.32; c.rect(x - d, y - d, d * 2, t); c.rect(x - d, y + d - t, d * 2, t); c.rect(x - d, y - d, t, d * 2); },
};

// 绘图后端：'webgl'（默认，WebGL2 → WebGL1，GPU 是软件模拟或拿不到时退回 Canvas 2D）或 'canvas'（强制原生 2D）。
// 同一块画布只能取一种上下文；WebGL 取不到时画布仍是空白的，可以再取 2D。
function pickContext(canvas, backend) {
  if (backend !== 'canvas') {
    const gl = createGLContext2D(canvas);
    if (gl) return gl;
  }
  const c = canvas.getContext('2d', { alpha: false });
  c.backend = 'canvas';
  return c;
}

export function createRenderer(canvas, { backend = 'webgl' } = {}) {
  const ctx = pickContext(canvas, backend);
  let dpr = 1;
  const stars = Array.from({ length: 420 }, () => ({ x: Math.random(), y: Math.random(), z: 0.15 + Math.random() * 0.85, s: Math.random() }));
  const nebula = document.createElement('canvas');
  nebula.width = nebula.height = 512;
  {
    const g = nebula.getContext('2d');
    g.fillStyle = BG;
    g.fillRect(0, 0, 512, 512);
    const blobs = [['#1b2a55', 150, 170, 260], ['#3a1840', 380, 330, 240], ['#0f3a44', 120, 420, 200], ['#402414', 420, 90, 180]];
    g.globalCompositeOperation = 'lighter';
    for (const [c, x, y, r] of blobs) {
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, rgba(c, 0.55));
      gr.addColorStop(1, rgba(c, 0));
      g.fillStyle = gr;
      g.fillRect(0, 0, 512, 512);
    }
  }
  const vis = [];
  let palette = [];

  function resize(cam) {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    cam.vw = window.innerWidth;
    cam.vh = window.innerHeight;
    canvas.width = Math.round(cam.vw * dpr);
    canvas.height = Math.round(cam.vh * dpr);
  }

  function setWorld(world) {
    palette = world.factions.map((F) => ({ color: F.color, fill: mix(F.color, 0.2), dim: mix(F.color, 0.5), soft: rgba(F.color, 0.35), faint: rgba(F.color, 0.12), haze: rgba(F.color, 0.055), glow: glow(F.color) }));
  }

  function background(cam, time) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    // 星云随镜头缓慢视差移动
    const ox = -((cam.x * 0.012) % 200), oy = -((cam.y * 0.012) % 200);
    ctx.drawImage(nebula, ox - 200, oy - 200, cam.vw + 600, cam.vh + 600);
    for (const s of stars) {
      const par = s.z * 0.06;
      let x = (s.x * cam.vw - cam.x * par) % cam.vw, y = (s.y * cam.vh - cam.y * par) % cam.vh;
      if (x < 0) x += cam.vw;
      if (y < 0) y += cam.vh;
      const tw = 0.55 + 0.45 * Math.sin(time * (0.6 + s.s) + s.s * 40);
      ctx.fillStyle = `rgba(200,215,255,${(0.25 + s.z * 0.6) * tw})`;
      const sz = s.z > 0.8 ? 1.6 : 1;
      ctx.fillRect(x, y, sz, sz);
    }
  }

  function drawStructure(u, P, cam, world, ix, iy, time) {
    const def = u.def, r = u.radius, z = cam.zoom;
    if (u.isHome) {
      const collapsing = world.burning;   // 决战拖久了母星开始自燃：边框闪红
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.5;
      ctx.drawImage(P.glow, ix - r * 2.4, iy - r * 2.4, r * 4.8, r * 4.8);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      const g = ctx.createRadialGradient(ix - r * 0.35, iy - r * 0.35, r * 0.1, ix, iy, r);
      g.addColorStop(0, mix(P.color, 0.75));
      g.addColorStop(0.6, mix(P.color, 0.32));
      g.addColorStop(1, mix(P.color, 0.1));
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(ix, iy, r, 0, TAU); ctx.fill();
      ctx.strokeStyle = collapsing ? `rgba(255,90,60,${0.6 + 0.4 * Math.sin(time * 6)})` : P.color;
      ctx.lineWidth = Math.max(2, 1.5 / z);
      ctx.stroke();
      // 设施轨道
      ctx.strokeStyle = P.faint;
      ctx.lineWidth = Math.max(1, 1 / z);
      ctx.beginPath(); ctx.arc(ix, iy, world.mapDef.facilityOrbit, 0, TAU); ctx.stroke();
      // 防御平台的轨道：有平台时才画
      if (world.factions[u.f].platforms.some((p) => p.alive && !p.plat.node)) {
        ctx.setLineDash([6 / z, 10 / z]);
        ctx.beginPath(); ctx.arc(ix, iy, world.cfg.platforms.orbit, 0, TAU); ctx.stroke();
        ctx.setLineDash([]);
      }
    } else {
      ctx.save();
      ctx.translate(ix, iy);
      ctx.rotate(u.rot);
      ctx.scale(r, r);
      // 节点上的船台用占领方自己生产设施的造型
      const path = hullPath(def.nodeStructure && u.prod ? UNIT_DEFS[world.factions[u.f].def.facility].shape : def.shape);
      ctx.globalAlpha = u.building ? 0.35 + 0.5 * (u.building.t / u.building.total) : 1;
      ctx.fillStyle = P.fill;
      ctx.fill(path, 'evenodd');
      ctx.lineWidth = Math.max(1.4 / z, 1.6) / r;
      ctx.strokeStyle = P.color;
      if (u.building) ctx.setLineDash([0.12, 0.1]);
      ctx.stroke(path);
      ctx.restore();
      ctx.globalAlpha = 1;
    }
    if (u.maxShield > 0 && u.shield > 1) {
      ctx.strokeStyle = `rgba(150,225,255,${0.12 + 0.3 * (u.shield / u.maxShield)})`;
      ctx.lineWidth = Math.max(1.5, 1.2 / z);
      ctx.beginPath(); ctx.arc(ix, iy, r * 1.18, 0, TAU); ctx.stroke();
    }
    // 船台上的在建舰：轮廓先出现，随进度逐渐填实
    if (u.prod && !u.building && z > 0.12) {
      const c = Math.cos(u.rot), s = Math.sin(u.rot);
      for (const sl of u.prod.slots) {
        if (!sl.hull) continue;
        const hd = UNIT_DEFS[sl.hull];
        const sx = ix + sl.ox * c - sl.oy * s, sy = iy + sl.ox * s + sl.oy * c;
        const hr = Math.min(hd.radius, r * 0.42);
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(u.rot);
        ctx.scale(hr, hr);
        const hp = hullPath(hd.shape);
        ctx.globalAlpha = 0.15 + 0.85 * sl.progress;
        ctx.fillStyle = P.dim;
        ctx.fill(hp);
        ctx.globalAlpha = 1;
        ctx.lineWidth = Math.max(1 / z, 1) / hr;
        ctx.strokeStyle = '#ffffff';
        ctx.setLineDash([0.25, 0.18]);
        ctx.lineDashOffset = -time * 0.6;
        ctx.stroke(hp);
        ctx.restore();
        // 焊花
        if (z > 0.35 && Math.random() < 0.25) {
          ctx.fillStyle = '#fff3c0';
          ctx.fillRect(sx + (Math.random() - 0.5) * hr * 1.6, sy + (Math.random() - 0.5) * hr * 1.2, 2 / z, 2 / z);
        }
      }
    }
  }

  function draw(world, cam, alpha, ui) {
    drawScene(world, cam, alpha, ui);
    if (ctx.commit) ctx.commit();   // WebGL 后端：把这一帧攒下的几何一次交给 GPU
  }

  function drawScene(world, cam, alpha, ui) {
    const z = cam.zoom, time = ui.time;
    background(cam, time);
    if (!world) return;
    const sx = cam.shake ? (Math.random() - 0.5) * cam.shake : 0, sy = cam.shake ? (Math.random() - 0.5) * cam.shake : 0;
    ctx.setTransform(dpr * z, 0, 0, dpr * z, dpr * (cam.vw / 2 - cam.x * z + sx), dpr * (cam.vh / 2 - cam.y * z + sy));
    const hw = cam.vw / 2 / z, hh = cam.vh / 2 / z;
    const x0 = cam.x - hw, x1 = cam.x + hw, y0 = cam.y - hh, y1 = cam.y + hh;
    const px = 1 / z;   // 一个屏幕像素对应的世界长度
    const far = z < 0.2;
    const lerp = (p, c) => p + (c - p) * alpha;
    const base = ctx.getTransform();
    const orbiters = world.bodies.filter((b) => !b.seed);   // 小行星不画轨道线

    // 战场边界
    ctx.strokeStyle = 'rgba(120,150,210,0.10)';
    ctx.lineWidth = 2 * px;
    ctx.beginPath(); ctx.arc(world.cx, world.cy, world.size / 2 - 40, 0, TAU); ctx.stroke();

    // 小行星
    ctx.fillStyle = '#141925';
    ctx.strokeStyle = '#2b3447';
    ctx.lineWidth = Math.max(px, 1.5);
    for (const a of world.asteroids) {
      if (a.x + a.r < x0 || a.x - a.r > x1 || a.y + a.r < y0 || a.y - a.r > y1) continue;
      const p = rockPath(a);
      ctx.translate(lerp(a.px, a.x), lerp(a.py, a.y));
      ctx.fill(p);
      ctx.stroke(p);
      ctx.setTransform(base);
    }

    // 轨道线：绕中心的画一次同心圆，绕质心 / 母星的跟着父体走
    ctx.strokeStyle = 'rgba(130,155,215,0.085)';
    ctx.lineWidth = Math.max(px, 1);
    const seen = new Set();
    for (const b of orbiters) {
      const o = b.orbit, par = o.parent;
      if (o.r < 1) continue;
      const key = par.orbit ? b : Math.round(o.r);
      if (seen.has(key)) continue;
      seen.add(key);
      ctx.beginPath();
      ctx.arc(par.orbit ? lerp(par.px, par.x) : par.x, par.orbit ? lerp(par.py, par.y) : par.y, o.r, 0, TAU);
      ctx.stroke();
    }

    // 中继站
    const nrDefault = world.cfg.nodes.radius;
    for (const nd of world.nodes) {
      const nx = lerp(nd.px, nd.x), ny = lerp(nd.py, nd.y);
      const nr = nd.type.captureRadius || nrDefault;   // 虚线圈 = 占领范围
      // 生效范围：类型自带 range 的用它（维修、护卫场），否则看节点建筑的武器射程；比占领范围大时另画一圈细线
      let er = nd.type.range || 0;
      if (!er && nd.struct && nd.struct.alive && !nd.struct.building) for (const m of nd.struct.mounts) if (m.w.range > er) er = m.w.range;
      if (nd.type.ward && !(nd.struct && nd.struct.alive && !nd.struct.building)) er = 0;   // 护卫场要炮台建成才有
      const reach = Math.max(nr, er);
      if (nx + reach < x0 || nx - reach > x1 || ny + reach < y0 || ny - reach > y1) continue;
      const P = nd.owner >= 0 ? palette[nd.owner] : null;
      if (er > nr && nd.owner >= 0) {
        ctx.strokeStyle = P.soft;
        ctx.globalAlpha = 0.45;
        ctx.lineWidth = Math.max(px, 1);
        ctx.beginPath(); ctx.arc(nx, ny, er, 0, TAU); ctx.stroke();
        ctx.globalAlpha = 1;
      }
      ctx.fillStyle = P ? P.haze : 'rgba(150,170,210,0.025)';
      ctx.beginPath(); ctx.arc(nx, ny, nr, 0, TAU); ctx.fill();
      ctx.strokeStyle = P ? P.soft : 'rgba(150,170,210,0.22)';
      ctx.lineWidth = Math.max(1.5 * px, 2);
      ctx.setLineDash([18, 14]);
      ctx.lineDashOffset = time * 6;
      ctx.stroke();
      ctx.setLineDash([]);
      if (nd.progress > 0 && nd.capturer >= 0) {
        ctx.strokeStyle = palette[nd.capturer].color;
        ctx.lineWidth = Math.max(3 * px, 5);
        ctx.beginPath(); ctx.arc(nx, ny, nr, -Math.PI / 2, -Math.PI / 2 + TAU * nd.progress); ctx.stroke();
      }
      // 节点上立着建筑时，图标让到圈的上沿，免得盖住建筑
      const built = nd.struct && nd.struct.alive;
      const d = Math.max(22, 9 * px) * (nd.value > 1 ? 1.5 : 1) * (built ? 0.7 : 1);
      const gy = built ? ny - nr : ny;
      ctx.fillStyle = P ? P.color : '#8c98b4';
      ctx.beginPath(); GLYPHS[nd.type.glyph](ctx, nx, gy, d); ctx.fill();
    }

    // 流亡势力的母星遗址：占领圈、复国进度
    for (const F of world.factions) {
      const X = F.exile;
      if (!X || !F.alive) continue;
      const b = F.body, bx = lerp(b.px, b.x), by = lerp(b.py, b.y), er = world.cfg.exile.radius, P = palette[F.idx];
      ctx.strokeStyle = X.contested ? '#ff5a4a' : P.color;
      ctx.lineWidth = Math.max(2 * px, 2);
      ctx.setLineDash([14, 10]);
      ctx.lineDashOffset = -time * 10;
      ctx.beginPath(); ctx.arc(bx, by, er, 0, TAU); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = P.haze;
      ctx.beginPath(); ctx.arc(bx, by, er * 0.45, 0, TAU); ctx.fill();   // 残骸
      if (X.progress > 0) {
        ctx.strokeStyle = P.color;
        ctx.lineWidth = Math.max(4 * px, 6);
        ctx.beginPath(); ctx.arc(bx, by, er, -Math.PI / 2, -Math.PI / 2 + TAU * X.progress); ctx.stroke();
      }
    }

    // 编队意图线：远景下一眼看出谁在打谁
    if (z < 0.45) {
      ctx.lineWidth = 1.5 * px;
      ctx.setLineDash([10 * px, 8 * px]);
      for (const sq of world.squads) {
        if (sq.role !== 'strike' || sq.dead || !sq.members.length) continue;
        const o = sq.order;
        const tx = o.unit && o.unit.alive ? o.unit.x : o.sq && !o.sq.dead ? o.sq.cx : o.x;
        const ty = o.unit && o.unit.alive ? o.unit.y : o.sq && !o.sq.dead ? o.sq.cy : o.y;
        ctx.strokeStyle = palette[sq.f].soft;
        ctx.beginPath(); ctx.moveTo(sq.cx, sq.cy); ctx.lineTo(tx, ty); ctx.stroke();
      }
      ctx.setLineDash([]);
    }

    // 单位：先收集可见的，按建筑 → 舰船分层画
    vis.length = 0;
    for (const u of world.units) {
      if (!u.alive) continue;
      const m = u.radius + 40;
      if (u.x + m < x0 || u.x - m > x1 || u.y + m < y0 || u.y - m > y1) continue;
      vis.push(u);
    }
    for (const u of vis) if (u.isStructure) drawStructure(u, palette[u.f], cam, world, u.px + (u.x - u.px) * alpha, u.py + (u.y - u.py) * alpha, time);

    if (far) {
      // 远景图标：按势力批量画。小型三角形、中型矩形、大型五边形、主力六边形、旗舰圆形（与小地图一致），都朝向舰首。
      for (let f = 0; f < palette.length; f++) {
        ctx.fillStyle = palette[f].color;
        ctx.beginPath();
        for (const u of vis) {
          if (u.f !== f || u.isStructure) continue;
          const ix = u.px + (u.x - u.px) * alpha, iy = u.py + (u.y - u.py) * alpha;
          const mark = FAR_MARK[u.def.tier] || FAR_MARK.small;
          const r = Math.max(u.radius * mark.fit, mark.px * px);
          const c = Math.cos(u.rot) * r, sn = Math.sin(u.rot) * r;
          mark.pts.forEach(([x, y], i) => (i ? ctx.lineTo(ix + x * c - y * sn, iy + x * sn + y * c) : ctx.moveTo(ix + x * c - y * sn, iy + x * sn + y * c)));
          ctx.closePath();
        }
        ctx.fill();
      }
    } else {
      const lw = Math.max(1.2 * px, 1.1);
      for (const u of vis) {
        if (u.isStructure) continue;
        const P = palette[u.f];
        const ix = u.px + (u.x - u.px) * alpha, iy = u.py + (u.y - u.py) * alpha;
        const r = Math.max(u.radius * SHIP_VIS, 4.5 * px);
        ctx.save();
        ctx.translate(ix, iy);
        ctx.rotate(u.rot);
        ctx.scale(r, r);
        const path = hullPath(u.def.shape);
        ctx.fillStyle = P.fill;
        ctx.fill(path);
        ctx.lineWidth = lw / r;
        ctx.strokeStyle = P.color;
        ctx.stroke(path);
        // 旗舰的专属涂装：画得够大才画，缩远了只剩轮廓
        const livery = u.def.flagship && r > 16 * px && LIVERY[u.def.shape];
        if (livery) { livery(ctx, world.time, P.color, lw / r); ctx.globalAlpha = 1; }
        ctx.restore();
      }
      // 炮塔：拉近后能看到每门炮各自指向不同目标
      if (z > 0.5) {
        ctx.lineCap = 'round';
        for (const u of vis) {
          if (u.cls === 'S' || u.isHome) continue;
          const ix = u.px + (u.x - u.px) * alpha, iy = u.py + (u.y - u.py) * alpha;
          const c = Math.cos(u.rot), s = Math.sin(u.rot);
          for (const m of u.mounts) {
            const w = m.w;
            const ox = m.ox * SHIP_VIS, oy = m.oy * SHIP_VIS;
            const mx = ix + ox * c - oy * s, my = iy + ox * s + oy * c;
            const a = u.rot + m.ang;
            const len = SHIP_VIS * (w.kind === 'pd' ? 4 : w.kind === 'missile' ? 5 : w.kind === 'beam' ? 4 + w.width * 1.6 : 4 + w.size * 2.4);
            ctx.strokeStyle = m.flash > 0 ? '#ffffff' : w.kind === 'pd' ? '#9aa6bd' : '#dfe6f5';
            ctx.lineWidth = w.kind === 'pd' ? 1.2 : w.kind === 'missile' ? 3 : 1.4 + (w.size || w.width || 1) * 0.35;
            ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(mx + Math.cos(a) * len, my + Math.sin(a) * len); ctx.stroke();
            ctx.fillStyle = '#0a0d16';
            ctx.beginPath(); ctx.arc(mx, my, w.kind === 'pd' ? 1.4 : 2.2, 0, TAU); ctx.fill();
          }
        }
        ctx.lineCap = 'butt';
      }
    }

    // ── 发光层 ──
    ctx.globalCompositeOperation = 'lighter';

    if (!far) {
      for (const u of vis) {
        if (u.isStructure) continue;
        const P = palette[u.f];
        const ix = u.px + (u.x - u.px) * alpha, iy = u.py + (u.y - u.py) * alpha;
        const sp = Math.hypot(u.vx, u.vy) / u.def.speed;
        if (sp > 0.08) {
          const R = u.radius * SHIP_VIS, r = R * (0.5 + sp * 0.7), c = Math.cos(u.rot), s = Math.sin(u.rot);
          ctx.globalAlpha = 0.85;
          ctx.drawImage(P.glow, ix - c * R * 0.9 - r, iy - s * R * 0.9 - r, r * 2, r * 2);
        }
        if (u.maxShield > 0 && u.shield > 1 && world.time - u.lastHit < 1.2) {
          ctx.globalAlpha = 0.5 * (1 - (world.time - u.lastHit) / 1.2);
          ctx.strokeStyle = '#9fe8ff';
          ctx.lineWidth = Math.max(1.5 * px, 1.5);
          ctx.beginPath(); ctx.arc(ix, iy, u.radius * SHIP_VIS * 1.2, 0, TAU); ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
    }

    // 弹药：炮弹是短划线，导弹带尾迹
    const showSmall = z > 0.13;
    for (let f = 0; f < palette.length; f++) {
      const P = palette[f];
      for (let pass = 0; pass < 3; pass++) {
        // 0 小口径 / 1 大口径 / 2 导弹尾迹
        ctx.strokeStyle = pass === 2 ? P.soft : P.color;
        ctx.lineWidth = Math.max(pass === 0 ? 1.4 : pass === 1 ? 3 : 2, (pass === 1 ? 2.2 : 1.2) * px);
        ctx.beginPath();
        for (const p of world.projectiles) {
          if (p.f !== f || !p.alive) continue;
          const kind = p.missile ? 2 : p.w.size >= 2.5 ? 1 : 0;
          if (kind !== pass || (kind === 0 && !showSmall)) continue;
          const x = p.px + (p.x - p.px) * alpha, y = p.py + (p.y - p.py) * alpha;
          if (x < x0 || x > x1 || y < y0 || y > y1) continue;
          const k = kind === 2 ? 0.16 : 0.03 + p.w.size * 0.006;
          ctx.moveTo(x - p.vx * k, y - p.vy * k);
          ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    }
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    for (const p of world.projectiles) {
      if (!p.alive || !p.missile) continue;
      const x = p.px + (p.x - p.px) * alpha, y = p.py + (p.y - p.py) * alpha;
      if (x < x0 || x > x1 || y < y0 || y > y1) continue;
      const s = Math.max(p.w.size * 0.9, 1.3 * px);
      ctx.rect(x - s, y - s, s * 2, s * 2);
    }
    ctx.fill();

    // 旗舰主炮的弹体：拖一条长尾，弹头裹一团脉动的光，缩到很远也看得见
    for (const p of world.projectiles) {
      if (!p.alive || !p.w.super) continue;
      const x = p.px + (p.x - p.px) * alpha, y = p.py + (p.y - p.py) * alpha;
      if (x < x0 - 200 || x > x1 + 200 || y < y0 - 200 || y > y1 + 200) continue;
      const P = palette[p.f];
      const tail = p.missile ? 0.75 : 0.11;
      ctx.globalAlpha = 0.55;
      ctx.strokeStyle = P.color;
      ctx.lineWidth = Math.max(p.w.size * 1.5, 2.5 * px);
      ctx.beginPath(); ctx.moveTo(x - p.vx * tail, y - p.vy * tail); ctx.lineTo(x, y); ctx.stroke();
      ctx.globalAlpha = 0.9;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(p.w.size * 0.5, px);
      ctx.beginPath(); ctx.moveTo(x - p.vx * tail * 0.45, y - p.vy * tail * 0.45); ctx.lineTo(x, y); ctx.stroke();
      const s = Math.max(p.w.size * (5.5 + Math.sin(world.time * 22 + p.id) * 1.2), 7 * px);
      ctx.drawImage(P.glow, x - s, y - s, s * 2, s * 2);
      ctx.drawImage(glow('#ffffff'), x - s * 0.4, y - s * 0.4, s * 0.8, s * 0.8);
    }
    ctx.globalAlpha = 1;

    // 旗舰：舰体常驻一圈光晕；主炮冷却将满时炮口蓄能发亮，让观众预感到这一炮
    for (const u of vis) {
      if (!u.def.flagship || u.building) continue;
      const P = palette[u.f];
      const ix = u.px + (u.x - u.px) * alpha, iy = u.py + (u.y - u.py) * alpha;
      const a = Math.max(u.radius * SHIP_VIS * 2.4, 14 * px);
      ctx.globalAlpha = 0.22 + 0.08 * Math.sin(world.time * 2.4 + u.id);
      ctx.drawImage(P.glow, ix - a, iy - a, a * 2, a * 2);
      const c = Math.cos(u.rot), sn = Math.sin(u.rot);
      for (const m of u.mounts) {
        if (!m.w.super) continue;
        const charge = 1 - Math.max(0, m.cd) / m.w.cd;
        if (charge < 0.55 || !(m.tgt && m.tgt.alive)) continue;
        const q = (charge - 0.55) / 0.45;
        const ox = m.ox * SHIP_VIS, oy = m.oy * SHIP_VIS;
        const mx = ix + ox * c - oy * sn, my = iy + ox * sn + oy * c;
        const s = Math.max((10 + 34 * q) * (1 + 0.12 * Math.sin(world.time * 30)), 5 * px);
        ctx.globalAlpha = 0.35 + 0.65 * q;
        ctx.drawImage(P.glow, mx - s, my - s, s * 2, s * 2);
        if (q > 0.6) { ctx.globalAlpha = (q - 0.6) / 0.4; ctx.drawImage(glow('#ffffff'), mx - s * 0.5, my - s * 0.5, s, s); }
        // 蓄能时向炮口收拢的细环
        ctx.globalAlpha = 0.5 * q;
        ctx.strokeStyle = P.color;
        ctx.lineWidth = Math.max(1.5, px);
        ctx.beginPath(); ctx.arc(mx, my, s * (1.9 - 1.1 * ((world.time * 1.6) % 1)), 0, TAU); ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;

    // 光束
    for (const b of world.beams) {
      const u = b.u, t = b.t;
      const c = Math.cos(u.rot), s = Math.sin(u.rot);
      const k0 = u.isStructure ? 1 : SHIP_VIS, bx = u.x + (b.m.ox * c - b.m.oy * s) * k0, by = u.y + (b.m.ox * s + b.m.oy * c) * k0;
      const tx = t.alive ? t.x : b.tx, ty = t.alive ? t.y : b.ty;
      const k = b.ttl / b.life;
      ctx.globalAlpha = k;
      ctx.strokeStyle = palette[b.f].color;
      ctx.lineWidth = Math.max(b.width * 1.6, 2.2 * px);
      ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(tx, ty); ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(b.width * 0.5, 0.9 * px);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // 特效
    const white = glow('#ffffff');
    for (const p of ui.effects.parts) {
      if (p.t < 0) continue;
      if (p.x < x0 - 300 || p.x > x1 + 300 || p.y < y0 - 300 || p.y > y1 + 300) continue;
      const k = 1 - p.t / p.life;
      switch (p.k) {
        case 'spark': {
          ctx.globalAlpha = k;
          ctx.fillStyle = p.color;
          const s = Math.max(p.size, 1.2 * px);
          ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s);
          break;
        }
        case 'flash': case 'pop': {
          const s = Math.max(p.size * (0.6 + 0.4 * k), 3 * px);
          ctx.globalAlpha = k;
          ctx.drawImage(glow(p.color), p.x - s, p.y - s, s * 2, s * 2);
          if (p.size > 40) { ctx.globalAlpha = k * k; ctx.drawImage(white, p.x - s * 0.45, p.y - s * 0.45, s * 0.9, s * 0.9); }
          break;
        }
        case 'ring':
          ctx.globalAlpha = k * 0.8;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = Math.max(p.w * k, px);
          ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1 - k * k), 0, TAU); ctx.stroke();
          break;
        case 'sbeam': {
          // 旗舰主束：先粗后细地收束，外层势力色、内芯白，末端留一团余晖
          const wd = p.size * (0.6 + 2.6 * k * k);
          ctx.globalAlpha = Math.min(1, k * 1.6);
          ctx.strokeStyle = p.color;
          ctx.lineWidth = Math.max(wd * 2.2, 3 * px);
          ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x2, p.y2); ctx.stroke();
          ctx.globalAlpha = Math.min(1, k * 2.2);
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = Math.max(wd * 0.8, 1.2 * px);
          ctx.stroke();
          const s = Math.max(p.size * 9 * (0.4 + k), 8 * px);
          ctx.globalAlpha = k;
          ctx.drawImage(glow(p.color), p.x2 - s, p.y2 - s, s * 2, s * 2);
          break;
        }
        case 'smoke': {
          // 爆炸后残留的一团慢慢胀开、变暗的余烬
          const s = Math.max(p.size * (0.55 + (1 - k) * 0.9), 4 * px);
          ctx.globalAlpha = k * 0.4;
          ctx.drawImage(glow(p.color), p.x - s, p.y - s, s * 2, s * 2);
          break;
        }
        case 'tracer': case 'laser':
          if (z < 0.16) break;
          ctx.globalAlpha = p.k === 'laser' ? k : 0.75;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = Math.max(p.k === 'laser' ? 1.3 : 1, px);
          if (p.k === 'tracer') ctx.setLineDash([7, 9]);
          ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x2, p.y2); ctx.stroke();
          ctx.setLineDash([]);
          break;
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';

    // 全屏闪白：母星被毁这类大事件
    const sf = ui.effects.screen;
    if (sf && sf.a > 0.01) {
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.min(1, sf.a);
      ctx.fillStyle = sf.color;
      ctx.fillRect(0, 0, cam.vw, cam.vh);
      ctx.restore();
    }

    // 血条
    if (z > 0.3) {
      for (const u of vis) {
        if (u.cls === 'S' || u.isHome) continue;
        if (u.hp >= u.maxHp && u.shield >= u.maxShield && u !== ui.follow) continue;
        const R = u.radius * SHIP_VIS, w = R * 1.7, h = Math.max(2.5 * px, 2), bx = u.x - w / 2, by = u.y - R - 9 * px - h;
        ctx.fillStyle = 'rgba(0,0,0,0.55)';
        ctx.fillRect(bx, by, w, h);
        const k = u.hp / u.maxHp;
        ctx.fillStyle = k > 0.5 ? '#7be08b' : k > 0.25 ? '#ffc94a' : '#ff5a4a';
        ctx.fillRect(bx, by, w * k, h);
        if (u.maxShield > 0) { ctx.fillStyle = '#7fdcff'; ctx.fillRect(bx, by - h - px, w * (u.shield / u.maxShield), h); }
      }
    }

    // 跟随中的舰：圈出它，并画出每门武器当前瞄着谁
    const fu = ui.follow;
    if (fu && fu.alive) {
      const P = palette[fu.f];
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5 * px;
      ctx.setLineDash([6 * px, 5 * px]);
      ctx.lineDashOffset = -time * 20 * px;
      ctx.beginPath(); ctx.arc(fu.x, fu.y, fu.radius * (fu.isStructure ? 1 : SHIP_VIS) + 12 * px, 0, TAU); ctx.stroke();
      ctx.setLineDash([]);
      const c = Math.cos(fu.rot), s = Math.sin(fu.rot);
      for (const m of fu.mounts) {
        const t = m.tgtP || m.tgt;
        if (!t || !t.alive) continue;
        const mx = fu.x + m.ox * c - m.oy * s, my = fu.y + m.ox * s + m.oy * c;
        const pd = m.w.kind === 'pd';
        ctx.strokeStyle = pd ? 'rgba(255,255,255,0.28)' : P.soft;
        ctx.lineWidth = px;
        ctx.setLineDash(pd ? [3 * px, 5 * px] : []);
        ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(t.x, t.y); ctx.stroke();
        ctx.setLineDash([]);
        const tr = (t.radius || 4) + 5 * px;
        ctx.strokeStyle = pd ? 'rgba(255,255,255,0.5)' : P.color;
        ctx.strokeRect(t.x - tr, t.y - tr, tr * 2, tr * 2);
      }
    }

    // 屏幕空间标注
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.textAlign = 'center';
    if (z > 0.07) {
      // 节点类型与效果：拉得够近才写效果，远景只写名字
      ctx.font = '500 11px system-ui, -apple-system, "PingFang SC", sans-serif';
      for (const nd of world.nodes) {
        const nx = cam.toScreenX(nd.x), ny = cam.toScreenY(nd.y) + Math.max((nd.type.captureRadius || world.cfg.nodes.radius) * z * 0.35, 20) + 12;
        if (nx < -80 || nx > cam.vw + 80 || ny < -20 || ny > cam.vh + 20) continue;
        ctx.fillStyle = nd.owner >= 0 ? palette[nd.owner].color : '#8c98b4';
        ctx.globalAlpha = nd.owner >= 0 ? 0.95 : 0.7;
        const name = tr(nd.type.name) + (nd.value > 1 ? ` ×${nd.value}` : '');
        ctx.fillText(z > 0.22 ? `${name} · ${tr(nd.type.effect)}` : name, nx, ny);
      }
      ctx.globalAlpha = 1;
    }
    for (const F of world.factions) {
      const h = F.home;
      const hx = cam.toScreenX(h.x), hy = cam.toScreenY(h.y);
      if (hx < -100 || hx > cam.vw + 100 || hy < -100 || hy > cam.vh + 100) continue;
      const top = hy - h.radius * z - 14;
      ctx.font = '600 12px system-ui, -apple-system, "PingFang SC", sans-serif';
      ctx.fillStyle = F.alive ? F.color : '#566076';
      ctx.fillText(F.alive ? tr(F.name) : T.dead(tr(F.name)), hx, top);
      if (F.alive) {
        const w = 84, k = h.hp / h.maxHp;
        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        ctx.fillRect(hx - w / 2, top + 5, w, 4);
        ctx.fillStyle = k > 0.5 ? '#7be08b' : k > 0.25 ? '#ffc94a' : '#ff5a4a';
        ctx.fillRect(hx - w / 2, top + 5, w * k, 4);
        if (h.maxShield > 0) { ctx.fillStyle = '#7fdcff'; ctx.fillRect(hx - w / 2, top + 10, w * (h.shield / h.maxShield), 2); }
      }
      if (F.alive && F.exile) {
        ctx.fillStyle = '#ff8f7a';
        ctx.font = '600 12px system-ui, sans-serif';
        ctx.textAlign = 'center';
        const left = Math.max(0, Math.ceil(F.exile.until - world.time));
        ctx.fillText(T.exile(Math.floor(F.exile.progress * 100), left), hx, top + 24);
      }
    }
  }

  return { resize, setWorld, draw, backend: ctx.backend };
}
