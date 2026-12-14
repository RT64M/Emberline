import { MAT } from './gl/materials.js';
import { createModelLight } from './model-light.js';
// 画面绘制。只读世界状态；远景用图标、近景画舰体与炮塔。
// 画法只写这一份，按 Canvas 2D 的接口调用；底下的绘图上下文可以是浏览器原生的 2D，也可以是 gl/ 里用 WebGL 实现的同一套接口（见 createRenderer）。
import { UNIT_DEFS, SUPERWEAPONS } from '../data/index.js';
import { hullPath, SHIP_VIS, LIVERY } from './shapes.js';
import { recordPath } from './path.js';
import { MODELS, FX, ENGINES, nodeModel, turretOf, structureOf, asteroidModel, cometModel, shadeModel } from './models/index.js';
import { createVfx, BUILD } from './vfx.js';
import { drawRiftBase, drawRiftGlow, jagged } from './rifts.js';
import { COMET, cometS, drawCometLane, drawCometGlow, drawCometFront, drawCometFlat } from './comet.js';
import { METEOR, drawShowerLane, drawMeteorTrails } from './meteors.js';
import { EMBER, drawRockScars } from './rocks.js';
import { loadMeshPref, saveMeshPref } from './look.js';
import { createGLContext2D } from './gl/context2d.js';
import { orderColor, destination } from '../app/orders.js';
import { aperture, breakApart, breakStation, breakShield, etch, stationLights } from './spectacle.js';
import { pixelRatio } from '../app/frame-budget.js';
import { createSky } from './sky.js';
import { ARC } from './effects.js';
import { T } from '../ui/i18n.js';
import { tr } from '../i18n/lang.js';

const TAU = Math.PI * 2;
const frac = (x) => x - Math.floor(x);
const hash1 = (n) => frac(Math.sin(n * 12.9898) * 43758.5453);
const BG = '#04060c';
// 3D 舰体：轮廓线的不透明度、舰体在屏幕上至少多大（像素半径）才画炮塔；画 3D 还是几何图形见 look.js
const MESH_OUTLINE = 0.29;
const TURRET_MIN_PX = 11;
const NODE_STATION_R = 46;   // 节点站的世界半径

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
  for(let i=0;i<=16;i++) {
    const q=1-i/16;
    grad.addColorStop(i/16,rgba(color,q*q*(.25+.75*q*q)));
  }
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  c.glow = color;   // WebGL 后端认这个标记，直接按同一条渐变在着色器里算，不用贴图
  glowCache.set(color, c);
  return c;
}

// 陨石的石块造型：几种单位半径的形状，画的时候按陨石大小缩放（平面用 rockPath，3D 用 asteroidModel）
const METEOR_ROCKS = Array.from({ length: METEOR.variants }, (_, i) => ({ seed: 4099 + i * 977, r: 1 }));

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
  let dpr = 1, pressure = 0;
  const stars = Array.from({ length: 650 }, () => ({ x: Math.random(), y: Math.random(), z: 0.15 + Math.random() * 0.85, s: Math.random() }));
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
  const vis = [], trails = [];
  const starCounts = [650, 485, 330, 210];
  const lodPixels = [11, 14, 19, 26];
  const turretPixels = [TURRET_MIN_PX, 14, 18, 22];
  let palette = [];
  let rich = false;
  const light = createModelLight(ctx);
  const vfx = createVfx(ctx, glow, () => rich);
  const building = [];   // 本帧船台上在建的 3D 舰体：结构层登记，发光层画工艺特效
  let cometSeen = null;  // 最近一颗彗星：模拟在彗核飞出地图时就清掉它，画面还要把彗尾拖完

  function resize(cam, level = 0) {
    pressure = level;
    cam.vw = window.innerWidth;
    cam.vh = window.innerHeight;
    dpr = pixelRatio(level, window.devicePixelRatio, cam.vw, cam.vh);
    const width = Math.max(1, Math.round(cam.vw * dpr));
    const height = Math.max(1, Math.round(cam.vh * dpr));
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
  }

  function setWorld(world) {
    light.clear();
    cometSeen = null;
    trails.length = 0;
    for (let i = 0; i < world.factions.length * 3; i++) trails.push([]);
    palette = world.factions.map((F) => ({ style: F.def.style || F.def.facility.split('_')[0], color: F.color, fill: mix(F.color, 0.2), dim: mix(F.color, 0.5), soft: rgba(F.color, 0.35), faint: rgba(F.color, 0.12), haze: rgba(F.color, 0.055), glow: glow(F.color) }));
  }

  let sky = null;
  function background(cam, time, clean, world) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    // 星云随镜头缓慢视差移动
    const ox = -100 - 92 * Math.tanh((cam.x - cam.fitSize / 2) / 7000);
    const oy = -100 - 92 * Math.tanh((cam.y - cam.fitSize / 2) / 7000);
    if (clean || meshOn) {
      sky ??= createSky();
      const depth = cam.reducedMotion ? 1 : 1 + 0.038 * Math.log1p(5 * cam.zoom);
      const w = (cam.vw + 320)*depth, h = (cam.vh + 320)*depth;
      ctx.drawImage(sky, (cam.vw-w)/2 + ox + 100, (cam.vh-h)/2 + oy + 100, w, h);
    } else ctx.drawImage(nebula, ox - 200, oy - 200, cam.vw + 600, cam.vh + 600);
    // 正在入画的黑洞只对背景星点产生位移；单位坐标和鼠标拾取保持不变。
    const lenses = meshOn && world?.invasion ? (world.wells || []).filter(g=>g.kind==='hole').map(g=>{
      const life=Math.min(1,g.grow>0?(world.time-g.born)/g.grow:1,(g.until-world.time)/1.5);
      return {x:cam.toScreenX(g.x)+(cam.sx||0),y:cam.toScreenY(g.y)+(cam.sy||0),r:g.horizon*cam.zoom*1.35*Math.max(0,life)};
    }) : null;
    ctx.fillStyle = '#c8d7ff';
    for (let i = 0; i < starCounts[pressure]; i++) {
      const s = stars[i];
      const par = s.z * 0.06;
      let x = (s.x * cam.vw - cam.x * par) % cam.vw, y = (s.y * cam.vh - cam.y * par) % cam.vh;
      if (x < 0) x += cam.vw;
      if (y < 0) y += cam.vh;
      if(lenses) for(const h of lenses){
        const dx=x-h.x,dy=y-h.y,d2=dx*dx+dy*dy;
        if(d2>=h.r*h.r*36 || d2<.001)continue;
        const d=Math.sqrt(d2),k=(Math.sqrt(1+4*h.r*h.r/d2)-1)*.5*(1-d/(h.r*6))**2;
        x+=dx*k;y+=dy*k;
      }
      const tw = 0.55 + 0.45 * Math.sin(time * (0.6 + s.s) + s.s * 40);
      ctx.globalAlpha = (0.25 + s.z * 0.6) * tw;
      const sz = s.z > 0.8 ? 1.6 : 1;
      ctx.fillRect(x, y, sz, sz);
      if ((clean || meshOn) && s.z > 0.955) {
        if(rich && s.z>.979){
          ctx.globalCompositeOperation='lighter';
          light.flare(x,y,7+7*s.s,s.s>.72?'#ffc793':'#95caff',.22+.33*tw);
          ctx.globalCompositeOperation='source-over';
        }
        ctx.globalAlpha = 0.08 + 0.10 * tw;
        ctx.drawImage(glow(s.s > 0.72 ? '#ffd59c' : '#9acaef'), x-6, y-6, 14, 14);
        ctx.globalAlpha = 1;
      }
    }
    ctx.globalAlpha = 1;
  }

  // 3D 舰体只在 WebGL 后端画（原生 Canvas 2D 没有逐面三角网接口，照旧画平面多边形）；玩家可在菜单里切回几何图形
  const canMesh = !!ctx.triangles;
  let meshOn = canMesh && loadMeshPref();
  // 建筑的外形：节点上的船台用占领方自己生产设施的造型（平面与 3D 画法共用这条规则）
  const structShape = (u, world) => (u.def.nodeStructure && u.prod ? UNIT_DEFS[world.factions[u.f].def.facility].shape : u.def.shape);
  // 单位的 3D 模型：舰船按外形名，建筑按势力风格（同一种平台各家不同）；结果挂在单位上，不必每帧查
  function meshOf(u) {
    if (!meshOn) return null;
    const lvl = u.isHome ? curWorld.factions[u.f].tech.level : 0;   // 母星基地随科技等级换造型
    if (u.mesh !== undefined && u.meshOwner === u.f && u.meshLvl === lvl) return u.mesh;
    u.meshOwner = u.f; u.meshLvl = lvl;
    return (u.mesh = (u.isStructure ? structureOf(palette[u.f].style, u.def, u.defId, structShape(u, curWorld), lvl) : MODELS[u.def.shape]) || null);
  }
  let curWorld = null;
  const posK = (u) => (u.isStructure ? 1 : SHIP_VIS);   // 挂点坐标的放大倍数：舰船按 SHIP_VIS 放大画，建筑不放大

  // 3D 炮塔：每门炮按挂点放在舰体上、按自己的瞄准角转
  function drawTurrets3D(u, P, ix, iy) {
    const c = Math.cos(u.rot), s = Math.sin(u.rot), K = posK(u);
    for (const m of u.mounts) {
      const T = turretOf(P.style, m.wid);
      if (!T || !T.model) continue;
      const a = u.rot + m.ang, k = T.scale * SHIP_VIS;
      ctx.save();
      ctx.translate(ix + (m.ox * c - m.oy * s) * K, iy + (m.ox * s + m.oy * c) * K);
      ctx.rotate(a);
      ctx.scale(k, k);
      ctx.triangles(T.model.pts, shadeModel(T.model, P.color, a), T.model.n);
      ctx.restore();
    }
  }
  // 在当前（模型坐标系的）变换下再摆一个小模型：用于旗舰的环行碎晶这类动画部件。baseRot 是外层的朝向，决定打光
  function drawPart(baseRot, color) {
    return (model, x, y, sc, rot) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.scale(sc, sc);
      ctx.triangles(model.pts, shadeModel(model, color, baseRot + rot), model.n);
      ctx.restore();
    };
  }

  function drawStructure(u, P, cam, world, ix, iy, time, clean) {
    const def = u.def, r = u.radius, z = cam.zoom;
    if (u.isHome) {
      const collapsing = world.burning;   // 决战拖久了母星开始自燃：边框闪红
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.5;
      ctx.drawImage(P.glow, ix - r * 2.4, iy - r * 2.4, r * 4.8, r * 4.8);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      const baseModel = meshOf(u);
      if (baseModel) {
        // 3D 母星基地：各家自己的造型（要塞、巢穴、圣所、锚地），炮位对着挂点
        ctx.save();
        ctx.translate(ix, iy); ctx.rotate(u.rot); ctx.scale(r, r);
        ctx.triangles(baseModel.pts, shadeModel(baseModel, P.color, u.rot), baseModel.n);
        ctx.restore();
        if (r * z > turretPixels[pressure]) drawTurrets3D(u, P, ix, iy);
        ctx.globalAlpha = 0.45;
        ctx.beginPath(); ctx.arc(ix, iy, r * 1.06, 0, TAU);
      } else {
        const g = ctx.createRadialGradient(ix - r * 0.35, iy - r * 0.35, r * 0.1, ix, iy, r);
        g.addColorStop(0, mix(P.color, 0.75));
        g.addColorStop(0.6, mix(P.color, 0.32));
        g.addColorStop(1, mix(P.color, 0.1));
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(ix, iy, r, 0, TAU); ctx.fill();
      }
      ctx.strokeStyle = collapsing ? `rgba(255,90,60,${0.6 + 0.4 * Math.sin(time * 6)})` : P.color;
      ctx.lineWidth = Math.max(2, 1.5 / z);
      ctx.stroke();
      ctx.globalAlpha = 1;
      stationLights(ctx,ix,iy,r,1/z,P.color,time,'home',meshOn,world.factions[u.f].tech.level);
      if (clean) return;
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
      const model = meshOf(u), built = u.building ? 0.35 + 0.5 * (u.building.t / u.building.total) : 1;
      ctx.globalAlpha = built;
      // 自由造型的模型（model.free）不照 shapes.js 的几何轮廓：建成后不描那条轮廓，建造中改描一圈虚线圆
      const path = hullPath(model && model.free ? 'circle' : structShape(u, world));
      if (model) ctx.triangles(model.pts, shadeModel(model, P.color, u.rot), model.n);
      else { ctx.fillStyle = P.fill; ctx.fill(path, 'evenodd'); }
      ctx.lineWidth = Math.max(1.4 / z, 1.6) / r;
      ctx.strokeStyle = P.color;
      if (model) ctx.globalAlpha = built * (u.building ? 1 : model.free ? 0 : MESH_OUTLINE);
      if (u.building) ctx.setLineDash([0.12, 0.1]);
      if (ctx.globalAlpha > 0) ctx.stroke(path);
      ctx.restore();
      ctx.globalAlpha = 1;
      if (!u.building && (u.prod || def.nodeStructure || def.platform)) stationLights(ctx,ix,iy,r,1/z,P.color,time,u.prod?'yard':'platform',meshOn);
      if (model && !u.building && r * z > turretPixels[pressure]) drawTurrets3D(u, P, ix, iy);
    }
    // 几何图形画风：护盾是最初的一圈细线，随护盾值变亮（3D 画风的护盾泡在发光层）
    if (!meshOn && u.maxShield > 0 && u.shield > 1) {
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
        const hp = hullPath(hd.shape), hm = meshOn && MODELS[hd.shape], B = BUILD[P.style] || BUILD.helios;
        if (hm) {
          // 3D 舰体：按各家工艺显形（逐层装配 / 胚胎长大），发光的那部分工艺特效在发光层画
          const pr = sl.progress, cols = shadeModel(hm, P.color, u.rot);
          if (B.grow) {
            const k = B.grow + (1 - B.grow) * pr, beat = 1 + 0.04 * Math.sin(time * 5 + sl.ox) * (1 - pr);
            ctx.scale(k * beat, k * beat);
            ctx.globalAlpha = 0.35 + 0.65 * pr;
            ctx.triangles(hm.pts, cols, hm.n);
            ctx.scale(1 / (k * beat), 1 / (k * beat));
          } else {
            // 模型三角形按建造顺序倒存：尾段是龙骨、首段是上层建筑，取尾段画就是逐层装配
            const m = Math.max(1, Math.round(hm.n * Math.min(1, B.floor + (1 - B.floor) * pr))), o = hm.n - m;
            ctx.globalAlpha = B.alpha;
            ctx.triangles(hm.pts.subarray(o * 6), cols.subarray(o), m);
          }
          ctx.globalAlpha = 1;
          building.push({ B, x: sx, y: sy, rot: u.rot, r: hr, pr, color: P.color, seed: sl.ox * 7.1 + sl.oy * 3.3 + u.id });
        } else { ctx.globalAlpha = 0.15 + 0.85 * sl.progress; ctx.fillStyle = P.dim; ctx.fill(hp); ctx.globalAlpha = 1; }
        ctx.lineWidth = Math.max(1 / z, 1) / hr;
        ctx.strokeStyle = hm ? B.line || P.color : '#ffffff';
        if (hm) ctx.globalAlpha = 0.6 * (1 - sl.progress * 0.7);
        ctx.setLineDash([0.25, 0.18]);
        ctx.lineDashOffset = -time * 0.6;
        ctx.stroke(hp);
        ctx.restore();
        ctx.globalAlpha = 1;
        // 焊花（平面画法时）
        if (!hm && z > 0.35 && Math.random() < 0.25) {
          ctx.fillStyle = '#fff3c0';
          ctx.fillRect(sx + (Math.random() - 0.5) * hr * 1.6, sy + (Math.random() - 0.5) * hr * 1.2, 2 / z, 2 / z);
        }
      }
    }
  }

  // 终局机制的场上标记（data/endgames.js）：星核的占领圈与各家进度弧；另有常驻的 Lv6 武器充能标记（drawSuperweapons）
  // 净屏下用光晕的颜色表示星核归属，交战时外圈转暖。主光压在舰体下方。
  function drawCoreLight(C, color, px, time) {
    const open = C.phase === 'open';
    const hue = C.holder >= 0 ? palette[C.holder].color : C.holder === -2 ? '#f99578' : color;
    const pulse = 1 + 0.075 * Math.sin(time * 2.4);
    const r = Math.max(54 * pulse, 4 * px);
    ctx.save();
    ctx.translate(C.x, C.y);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = open ? 0.22 : 0.08;
    ctx.drawImage(glow(hue), -C.r, -C.r, C.r * 2, C.r * 2);
    ctx.globalAlpha = open ? 0.74 : 0.15;
    ctx.drawImage(glow(color), -3*r, -3*r, 6*r, 6*r);
    ctx.drawImage(glow('#e8fbff'), -r, -r, 2*r, 2*r);
    ctx.globalAlpha = open ? 0.40 : 0.08;
    ctx.drawImage(glow(color), -7*r, -0.15*r, 14*r, 0.30*r);
    ctx.strokeStyle = hue;
    ctx.lineWidth = Math.max(1.5 * px, 2);
    for (let k = 0; k < 3; k++) {
      const a = time * 0.38 + k * TAU / 3;
      ctx.beginPath(); ctx.arc(0, 0, 120, a, a + 1.4); ctx.stroke();
    }
    ctx.restore();
  }

  function drawEndgame(world, ctx, px, time, clean) {
    const C = world.core;
    if (clean && C && (C.phase === 'open' || C.warned)) {
      drawCoreLight(C, world.endgame.def.color, px, time);
    } else if (C && (C.phase === 'open' || C.warned)) {
      const CORE = world.endgame.def.color;
      const open = C.phase === 'open', r = C.r;
      ctx.strokeStyle = open ? (C.holder === -2 ? '#ff5a4a' : CORE) : CORE;
      ctx.globalAlpha = open ? 0.85 : 0.35 + 0.3 * Math.sin(time * 5);
      ctx.lineWidth = Math.max(2.5 * px, 2);
      ctx.setLineDash([22, 12]);
      ctx.lineDashOffset = -time * 14;
      ctx.beginPath(); ctx.arc(C.x, C.y, r, 0, TAU); ctx.stroke();
      ctx.setLineDash([]);
      if (open) {
        // 星核本体：一团缓慢呼吸的冷光，外面套一圈转动的晶环
        const pulse = 1 + 0.12 * Math.sin(time * 2.4);
        ctx.fillStyle = rgba(CORE, 0.08);
        ctx.beginPath(); ctx.arc(C.x, C.y, r * 0.98, 0, TAU); ctx.fill();
        ctx.fillStyle = rgba(CORE, 0.35);
        ctx.beginPath(); ctx.arc(C.x, C.y, 70 * pulse, 0, TAU); ctx.fill();
        ctx.fillStyle = '#e8fbff';
        ctx.beginPath(); ctx.arc(C.x, C.y, 30 * pulse, 0, TAU); ctx.fill();
        ctx.strokeStyle = CORE;
        ctx.lineWidth = Math.max(3 * px, 3);
        for (let k = 0; k < 3; k++) {
          const a = time * 0.6 + (k * TAU) / 3;
          ctx.beginPath(); ctx.arc(C.x, C.y, 120, a, a + 1.4); ctx.stroke();
        }
        // 各家的进度弧：按势力下标一圈一圈往外排
        let ring = 0;
        for (let f = 0; f < world.sides; f++) {
          if (C.prog[f] <= 0) continue;
          ctx.strokeStyle = palette[f].color;
          ctx.globalAlpha = C.holder === f ? 1 : 0.6;
          ctx.lineWidth = Math.max(5 * px, 6);
          ctx.beginPath(); ctx.arc(C.x, C.y, r + 22 + ring * 16 * Math.max(px, 1), -Math.PI / 2, -Math.PI / 2 + TAU * C.prog[f]); ctx.stroke();
          ring++;
        }
      }
      ctx.globalAlpha = 1;
    }
    drawSuperweapons(world, px, time, clean);
  }

  // Lv6 终极武器（sim/systems/superweapon.js）的常驻标志，两种视图都画，和任何舰船、设施都不一样：
  //   一圈绕着武器缓缓转动的分段轨道环（8 段，三根支架连到本体）。模型视图是暗金属环 + 段端灯，几何视图是势力色双线；在建时只有虚线脚手架。
  //   环就是充能表：充能时逐段点亮，充满后整圈呼吸；瞄准时环加速旋转、往里吸能量（粒子见 render/swfx.js），
  //   从武器拉一条虚线瞄准线到落点，落点画出真实打击范围的准星（长矛是条带，其余是圆，打基地是轨道建筑会被摧毁的那一圈），随倒计时收紧。
  const SW_RING = { segs: 8, gap: 0.12, r: 1.6, spin: 0.12 };
  function drawSuperweapons(world, px, time, clean) {
    const c = world.cfg.superweapon;
    for (const F of world.factions) {
      const S = F.sw, u = S?.u;
      if (!u?.alive) continue;
      const P = palette[F.idx], R = u.radius * SW_RING.r, x = u.x, y = u.y;
      const building = S.phase === 'building' || !!u.building;
      const k = S.phase === 'ready' || S.phase === 'aiming' ? 1 : S.phase === 'charging' ? Math.min(1, (world.time - S.at) / Math.max(1, S.until - S.at)) : 0;
      const aiming = S.phase === 'aiming', ready = S.phase === 'ready';
      const rot = time * SW_RING.spin * (aiming ? 12 : ready ? 3 : 1);
      const lit = k * SW_RING.segs, step = TAU / SW_RING.segs, half = step * (1 - SW_RING.gap) / 2;
      const breathe = ready || aiming ? 0.75 + 0.25 * Math.sin(time * (aiming ? 14 : 4)) : 1;
      // 支架：从本体边缘伸到环上
      ctx.strokeStyle = meshOn ? '#3a404c' : P.color;
      ctx.lineWidth = meshOn ? Math.max(u.radius * 0.1, 2 * px) : Math.max(1.5 * px, 1.5);
      ctx.globalAlpha = building ? 0.35 : meshOn ? 1 : 0.55;
      ctx.beginPath();
      for (let i = 0; i < 3; i++) {
        const a = rot + (i / 3) * TAU + step / 2;
        ctx.moveTo(x + Math.cos(a) * u.radius * 0.95, y + Math.sin(a) * u.radius * 0.95);
        ctx.lineTo(x + Math.cos(a) * R, y + Math.sin(a) * R);
      }
      ctx.stroke();
      for (let i = 0; i < SW_RING.segs; i++) {
        const a = rot + i * step, a0 = a - half, a1 = a + half;
        const on = Math.min(1, Math.max(0, lit - i));   // 这一段点亮了多少
        if (building) {
          ctx.globalAlpha = 0.45; ctx.strokeStyle = P.color; ctx.lineWidth = Math.max(1.5 * px, 1.5);
          ctx.setLineDash([12, 10]);
          ctx.beginPath(); ctx.arc(x, y, R, a0, a1); ctx.stroke();
          ctx.setLineDash([]);
          continue;
        }
        if (meshOn) {
          // 暗金属环身，亮起来的部分叠势力色
          ctx.globalAlpha = 1; ctx.strokeStyle = '#2b303a'; ctx.lineWidth = Math.max(u.radius * 0.26, 4 * px);
          ctx.beginPath(); ctx.arc(x, y, R, a0, a1); ctx.stroke();
          ctx.strokeStyle = '#5c6472'; ctx.lineWidth = Math.max(u.radius * 0.05, px);
          ctx.beginPath(); ctx.arc(x, y, R + u.radius * 0.1, a0, a1); ctx.stroke();
          if (on > 0) {
            ctx.globalAlpha = 0.9 * breathe; ctx.strokeStyle = P.color; ctx.lineWidth = Math.max(u.radius * 0.1, 2 * px);
            ctx.beginPath(); ctx.arc(x, y, R - u.radius * 0.04, a0, a0 + (a1 - a0) * on); ctx.stroke();
          }
          // 段端灯
          ctx.globalAlpha = on >= 1 ? breathe : 0.35;
          const g = Math.max(u.radius * 0.16, 3 * px);
          for (const b of [a0, a1]) ctx.drawImage(glow(on >= 1 ? P.color : '#9aa3b2'), x + Math.cos(b) * R - g, y + Math.sin(b) * R - g, g * 2, g * 2);
        } else {
          ctx.strokeStyle = P.color; ctx.lineWidth = Math.max(1.5 * px, 1.5);
          ctx.globalAlpha = 0.5;
          for (const rr of [R - u.radius * 0.1, R + u.radius * 0.1]) { ctx.beginPath(); ctx.arc(x, y, rr, a0, a1); ctx.stroke(); }
          if (on > 0) {
            ctx.globalAlpha = 0.9 * breathe; ctx.lineWidth = Math.max(u.radius * 0.12, 3 * px);
            ctx.beginPath(); ctx.arc(x, y, R, a0, a0 + (a1 - a0) * on); ctx.stroke();
          }
          // 段端短刻
          ctx.globalAlpha = 0.8; ctx.lineWidth = Math.max(2 * px, 2);
          ctx.beginPath();
          for (const b of [a0, a1]) { ctx.moveTo(x + Math.cos(b) * (R - u.radius * 0.18), y + Math.sin(b) * (R - u.radius * 0.18)); ctx.lineTo(x + Math.cos(b) * (R + u.radius * 0.18), y + Math.sin(b) * (R + u.radius * 0.18)); }
          ctx.stroke();
        }
      }
      // 充满 / 瞄准：本体中心的光
      if ((ready || aiming) && meshOn) {
        const g = R * (aiming ? 1.1 : 0.8) * breathe;
        ctx.globalAlpha = aiming ? 0.55 : 0.35;
        ctx.drawImage(glow(P.color), x - g, y - g, g * 2, g * 2);
      }
      ctx.globalAlpha = 1;
      if (!clean && aiming && S.aim) drawAim(world, F, S, P, px, time, c);
    }
    // 外敌入侵：黑洞的黑芯与卷进来的碎石（发光部分在发光层，见 rifts.js）
    if (world.wells) drawRiftBase(ctx, world, px, time, meshOn, world.invasion && drawPart(0, palette[world.invasion.f].color), rich);
  }

  // 瞄准：武器到落点的虚线瞄准线，落点按真实打击范围画准星，随倒计时收紧；外圈 5 个刻度一秒灭一个
  function drawAim(world, F, S, P, px, time, c) {
    const A = S.aim, def = SUPERWEAPONS[F.def.superweapon], u = S.u;
    const left = Math.max(0, A.fireAt - world.time), q = 1 - left / c.aim;   // 0 → 1
    const tx = A.x, ty = A.y, flick = left < 1 ? 0.6 + 0.4 * Math.sin(time * 30) : 1;
    ctx.strokeStyle = P.color;
    ctx.lineWidth = Math.max(2 * px, 2);
    ctx.globalAlpha = 0.55 * flick;
    ctx.setLineDash([26, 18]);
    ctx.lineDashOffset = -time * 160;
    ctx.beginPath(); ctx.moveTo(u.x, u.y); ctx.lineTo(tx, ty); ctx.stroke();
    ctx.setLineDash([]);
    const base = A.mode === 'base';
    const R = base ? c.base.radius : def.kind === 'lance' ? def.length / 2 : def.radius;
    ctx.globalAlpha = (0.35 + 0.5 * q) * flick;
    ctx.lineWidth = Math.max(3 * px, 3);
    if (!base && def.kind === 'lance') {
      // 条带：沿「武器 → 落点」方向
      const ang = Math.atan2(ty - u.y, tx - u.x), L = def.length * (1.3 - 0.3 * q), W = def.half * 2 * (1.6 - 0.6 * q);
      ctx.save(); ctx.translate(tx, ty); ctx.rotate(ang);
      ctx.strokeRect(-L / 2, -W / 2, L, W);
      ctx.globalAlpha *= 0.12; ctx.fillStyle = P.color; ctx.fillRect(-L / 2, -W / 2, L, W);
      ctx.restore();
    } else {
      const r = R * (1.35 - 0.35 * q);
      ctx.beginPath(); ctx.arc(tx, ty, r, 0, TAU); ctx.stroke();
      ctx.globalAlpha *= 0.1; ctx.fillStyle = P.color; ctx.beginPath(); ctx.arc(tx, ty, r, 0, TAU); ctx.fill();
    }
    // 准星：十字缺口 + 倒计时刻度
    const rr = Math.min(R, 900) * 0.32, n = Math.ceil(left);
    ctx.globalAlpha = 0.9 * flick; ctx.lineWidth = Math.max(3 * px, 3);
    ctx.beginPath();
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + time * 0.6, ca = Math.cos(a), sa = Math.sin(a); ctx.moveTo(tx + ca * rr * 0.35, ty + sa * rr * 0.35); ctx.lineTo(tx + ca * rr, ty + sa * rr); }
    ctx.stroke();
    ctx.lineWidth = Math.max(6 * px, 7);
    for (let i = 0; i < 5; i++) {
      const a0 = -Math.PI / 2 + i * (TAU / 5) + 0.12, a1 = a0 + TAU / 5 - 0.24;
      ctx.globalAlpha = (i < n ? 0.9 : 0.15) * flick;
      ctx.beginPath(); ctx.arc(tx, ty, rr * 1.25, a0, a1); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function draw(world, cam, alpha, ui) {
    rich = !!ctx.materials?.(meshOn && pressure === 0);
    drawScene(world, cam, alpha, ui);
    if (ctx.commit) ctx.commit();   // WebGL 后端：把这一帧攒下的几何一次交给 GPU
  }

  function drawScene(world, cam, alpha, ui) {
    const z = cam.zoom, time = ui.time;
    const clean = ui.clean && !ui.orders;
    background(cam, time, clean, world);
    if (!world) return;
    curWorld = world;
    building.length = 0;
    const sx = cam.sx || 0, sy = cam.sy || 0;
    ctx.setTransform(dpr * z, 0, 0, dpr * z, dpr * (cam.vw / 2 - cam.x * z + sx), dpr * (cam.vh / 2 - cam.y * z + sy));
    // 屏幕坐标的文字标签也要带上同一份镜头震动，否则震动时文字和它标注的物体错开
    const scrX = (wx) => cam.toScreenX(wx) + sx, scrY = (wy) => cam.toScreenY(wy) + sy;
    const hw = cam.vw / 2 / z, hh = cam.vh / 2 / z;
    const x0 = cam.x - hw, x1 = cam.x + hw, y0 = cam.y - hh, y1 = cam.y + hh;
    const px = 1 / z;   // 一个屏幕像素对应的世界长度
    const far = !rich && !ui.exhibit && z < (pressure === 3 ? .28 : pressure === 2 ? .23 : .2);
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
      if (meshOn) {
        // 3D 小行星：同一套随机数生成的石块，轮廓与平面版一致
        const rock = a.mesh || (a.mesh = asteroidModel(a.seed));
        ctx.scale(a.r, a.r);
        ctx.triangles(rock.pts, shadeModel(rock, '#8090b0', 0), rock.n);
        if(rich && a.r>8*px)ctx.material(MAT.ROCK,0,0,.81,.81,0,'#918987',1,a.seed%83);
        ctx.setTransform(base);
        continue;
      }
      ctx.fill(p);
      ctx.stroke(p);
      if(a.r>13*px){
        ctx.save();ctx.globalAlpha=.65;ctx.strokeStyle='#4b5970';ctx.lineWidth=px;
        ctx.beginPath();ctx.moveTo(-a.r*.52,-a.r*.25);ctx.lineTo(-a.r*.18,-a.r*.47);ctx.lineTo(a.r*.14,-a.r*.39);
        ctx.lineTo(a.r*.37,-a.r*.12);ctx.stroke();ctx.restore();
      }
      ctx.setTransform(base);
    }

    // 流星雨：预告的雨带，和陨石本体（与小行星同一套造型的小石块，翻滚着飞）
    if (!clean && world.shower) drawShowerLane(ctx, world.shower, world.time - (1 - alpha) * world.dt, px, time);
    for (const m of world.meteors) {
      const x = lerp(m.px, m.x), y = lerp(m.py, m.y);
      if (x + m.r < x0 || x - m.r > x1 || y + m.r < y0 || y - m.r > y1 || m.r < 1.2 * px) continue;
      const v = METEOR_ROCKS[m.seed % METEOR.variants], spin = time * 3 + m.seed;
      ctx.translate(x, y); ctx.rotate(spin);
      if (meshOn) {
        const rock = v.mesh || (v.mesh = asteroidModel(v.seed));
        ctx.scale(m.r, m.r);
        ctx.triangles(rock.pts, shadeModel(rock, METEOR.rock, spin), rock.n);
        if(rich && m.r>6*px)ctx.material(MAT.ROCK,0,0,.78,.78,0,'#ae7757',.88,m.seed%83);
      } else {
        ctx.scale(m.r, m.r);
        ctx.fillStyle = METEOR.rockFlat; ctx.strokeStyle = METEOR.edge; ctx.lineWidth = Math.max(px, 1.2) / m.r;
        ctx.fill(rockPath(v)); ctx.stroke(rockPath(v));
      }
      ctx.setTransform(base);
    }

    // 彗星：彗核此刻的位置按模拟时间插值推出（直线匀速），离场后继续推到彗尾拖出画面为止
    if (world.comet) cometSeen = world.comet;
    let comet = cometSeen, cs = 0, chx = 0, chy = 0;
    if (comet) {
      cs = cometS(comet, world.time - (1 - alpha) * world.dt);
      if (!world.comet && cs - COMET.tailLen > comet.len + 1200) comet = cometSeen = null;
      else { chx = comet.ex + comet.dx * cs; chy = comet.ey + comet.dy * cs; }
    }
    if (!clean && comet && cs < comet.len) drawCometLane(ctx, comet, cs, px, time);

    // 轨道线：绕中心的画一次同心圆，绕质心 / 母星的跟着父体走
    ctx.strokeStyle = 'rgba(130,155,215,0.085)';
    ctx.lineWidth = Math.max(px, 1);
    const seen = new Set();
    if (!clean) for (const b of orbiters) {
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
      if (!clean && er > nr && nd.owner >= 0) {
        ctx.strokeStyle = P.soft;
        ctx.globalAlpha = 0.45;
        ctx.lineWidth = Math.max(px, 1);
        ctx.beginPath(); ctx.arc(nx, ny, er, 0, TAU); ctx.stroke();
        ctx.globalAlpha = 1;
      }
      if (!clean) {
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
      }
      // 没有建筑的节点（中继站、锻炉、维修坞）在中心画一座 3D 节点站，缓缓自转
      const station = meshOn && !far && !nd.struct?.alive && nodeModel(P && P.style, nd.typeId);
      if (station) {
        const sr = NODE_STATION_R * (nd.value > 1 ? 1.4 : 1), spin = time * 0.08 + nd.id;
        ctx.save();
        ctx.translate(nx, ny); ctx.rotate(spin); ctx.scale(sr, sr);
        ctx.triangles(station.pts, shadeModel(station, P ? P.color : '#8c98b4', spin), station.n);
        ctx.restore();
      }
      if(!far && !nd.struct?.alive) {
        const size=(station?NODE_STATION_R:Math.max(28,14*px))*(nd.value>1?1.4:1);
        stationLights(ctx,nx,ny,size,px,P?.color||'#99b6d5',time,nd.typeId,meshOn);
      }
      // 节点上立着建筑时，图标让到圈的上沿，免得盖住建筑
      if (clean && (station || nd.struct?.alive)) continue;
      const built = (nd.struct && nd.struct.alive) || station;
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
      if (clean) {
        ctx.globalAlpha = 0.17;
        ctx.drawImage(P.glow, bx - er, by - er, er * 2, er * 2);
        ctx.globalAlpha = 1;
        continue;
      }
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

    drawEndgame(world, ctx, px, time, clean);
    if(world.core?.phase==='open'){
      const C=world.core;
      ctx.save();ctx.translate(C.x,C.y);ctx.globalCompositeOperation='lighter';
      ctx.rotate(time*.15);
      for(let i=0;i<3;i++){
        ctx.rotate(TAU/3);ctx.save();ctx.scale(1,.38+.1*Math.sin(time*.6+i));
        ctx.lineWidth=Math.max(px*2,2);ctx.strokeStyle=world.endgame.def.color;ctx.globalAlpha=.53;
        ctx.beginPath();ctx.arc(0,0,162,time*.36,time*.36+4.4);ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }

    // 编队意图线：远景下一眼看出谁在打谁
    if (!clean && z < 0.45) {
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
    const warp = ui.effects ? ui.effects.warp : () => 0;   // 跃迁进场：光迹到位之前不画这艘舰
    for (const u of world.units) {
      if (!u.alive) continue;
      if (!u.isStructure && warp(u) < 0) continue;
      const m = u.radius + 40;
      if (u.x + m < x0 || u.x - m > x1 || u.y + m < y0 || u.y - m > y1) continue;
      vis.push(u);
    }
    for (const u of vis) if (u.isStructure) drawStructure(u, palette[u.f], cam, world, u.px + (u.x - u.px) * alpha, u.py + (u.y - u.py) * alpha, time, clean);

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
        // 刚跃迁到位：舰首不动，舰体朝舰尾拉长、变扁，再缩回原形
        const st = warp(u);
        if (st > 0) { const f=cam.reducedMotion?0:st*st; ctx.translate(-r*f*.56,0);ctx.scale(1+f*1.1,1-f*.29); }
        ctx.scale(r, r);
        const path = hullPath(u.def.shape);
        const full = meshOf(u);
        const model = full?.lod && r < lodPixels[pressure]*px ? full.lod : full;
        if (model) {
          // 3D 舰体：逐面打光，外面再勾一道淡淡的势力色轮廓，远一点也认得出是谁家的
          ctx.triangles(model.pts, shadeModel(model, P.color, u.rot), model.n);
          const fx = r > 16 * px && FX[u.def.shape];
          if (fx) fx(ctx, world.time, drawPart(u.rot, P.color));
          if (!model.free) {   // 自由造型的舰体（model.free）不照 shapes.js 的轮廓，不描那条线
            ctx.lineWidth = lw / r;
            ctx.strokeStyle = P.color;
            ctx.globalAlpha = MESH_OUTLINE;
            ctx.stroke(path);
            ctx.globalAlpha = 1;
          }
          ctx.restore();
          // 小型机（cls S）的武器是嵌在机身里的固定炮，不另挂炮塔：舰船尺度的炮塔装到战机上会从机头前伸出一截
          if (u.cls !== 'S' && r > turretPixels[pressure] * px && !st) drawTurrets3D(u, P, ix, iy);
          continue;
        }
        ctx.fillStyle = P.fill;
        ctx.fill(path);
        // 星港中小型机也会被放大，线宽不能随镜头一直增粗。
        ctx.lineWidth = Math.max(1.2*px/r, Math.min(.044, lw/r));
        ctx.strokeStyle = P.color;
        ctx.stroke(path);
        if(!u.def.flagship && r>12*px)etch(ctx,P.style,P.color,Math.max(.018,px/r),world.time+u.id);
        // 旗舰的专属涂装：画得够大才画，缩远了只剩轮廓
        const livery = u.def.flagship && r > 16 * px && LIVERY[u.def.shape];
        if (livery) { livery(ctx, world.time, P.color, lw / r); ctx.globalAlpha = 1; }
        ctx.restore();
      }
      // 炮塔：拉近后能看到每门炮各自指向不同目标
      if (z > 0.5) {
        ctx.lineCap = 'round';
        for (const u of vis) {
          if (u.cls === 'S' || u.isHome || meshOf(u) || warp(u)) continue;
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

    // 暗烟（深渊的尾迹与残骸，3D 画风）：不发光，把底下的画面压暗一团，所以赶在发光层之前画
    if (meshOn && !far) {
      const dark = glow('#04060a');
      for (const p of ui.effects.parts) {
        if (p.k !== 'murk' || p.t < 0) continue;
        if (p.x < x0 - 300 || p.x > x1 + 300 || p.y < y0 - 300 || p.y > y1 + 300) continue;
        const k = 1 - p.t / p.life, s = Math.max(p.size * (0.7 + 1.3 * (1 - k)), 3 * px);
        ctx.globalAlpha = 0.6 * k * Math.min(1, (1 - k) * 8);
        ctx.drawImage(dark, p.x - s, p.y - s, s * 2, s * 2);
      }
      ctx.globalAlpha = 1;
    }

    // ── 发光层 ──
    ctx.globalCompositeOperation = 'lighter';
    // 彗星：彗尾与彗发 → 彗核石块（在彗发里打着转，3D 模式用小行星的石块模型）→ 亮边、激波与光斑
    const cometOn = comet && (() => {
      const R = comet.radius * 4, L = COMET.tailLen;
      const tx = chx - comet.dx * L, ty = chy - comet.dy * L;
      return Math.max(chx, tx) + R > x0 && Math.min(chx, tx) - R < x1 && Math.max(chy, ty) + R > y0 && Math.min(chy, ty) - R < y1;
    })();
    if (cometOn && !meshOn) {
      // 几何图形画风：和其他物体一样画在普通层
      const fade = world.comet ? 1 : Math.max(0, 1 - (cs - comet.len) / (COMET.tailLen + 1200));
      ctx.globalCompositeOperation = 'source-over';
      drawCometFlat(ctx, comet, chx, chy, px, time, fade, time * 0.7 + comet.id);
      ctx.globalCompositeOperation = 'lighter';
    } else if (cometOn) {
      const fade = world.comet ? 1 : Math.max(0, 1 - (cs - comet.len) / (COMET.tailLen + 1200));
      drawCometGlow(ctx, glow, comet, chx, chy, px, time, fade);
      if (!far && chx > x0 - 400 && chx < x1 + 400 && chy > y0 - 400 && chy < y1 + 400) {
        const rr = comet.radius * 0.42, spin = time * 0.7 + comet.id;
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
        ctx.translate(chx, chy);
        // 冰晶彗核（3D 模型，不复用小行星石块）
        const ice = comet.mesh || (comet.mesh = cometModel(comet.id * 7919 + 17));
        ctx.rotate(spin); ctx.scale(rr, rr);
        ctx.triangles(ice.pts, shadeModel(ice, COMET.coma, spin), ice.n);
        ctx.setTransform(base);
        ctx.globalCompositeOperation = 'lighter';
      }
      drawCometFront(ctx, glow, comet, chx, chy, px, time, fade);
      if(rich) {
        const r=comet.radius;
        light.ray(chx-comet.dx*r*8,chy-comet.dy*r*8,chx,chy,r*1.6,COMET.coma,fade*.56,world.time*8,MAT.FLOW,2);
        light.flare(chx,chy,r*2.7,'#acf2ff',fade*.54);
      }
    }
    // 小行星：受损石头的烬色裂纹、新碎块的余热（太小看不清的跳过）
    const rockT = world.time - (1 - alpha) * world.dt;
    for (const a of world.asteroids) {
      if (a.hp >= a.maxHp && !(rockT - (a.born ?? -99) < EMBER.hotFor)) continue;
      if (a.r < 5 * px || a.x + a.r < x0 || a.x - a.r > x1 || a.y + a.r < y0 || a.y - a.r > y1) continue;
      drawRockScars(ctx, glow, a, lerp(a.px, a.x), lerp(a.py, a.y), px, rockT, rockPath(a));
    }

    if (!far) {
      for (const u of vis) {
        if (u.isStructure) continue;
        const P = palette[u.f];
        const ix = u.px + (u.x - u.px) * alpha, iy = u.py + (u.y - u.py) * alpha;
        const sp = Math.hypot(u.vx, u.vy) / u.def.speed, R = u.radius * SHIP_VIS;
        const engines = meshOn && (pressure < 2 || R > 10 * px) && ENGINES[u.def.shape];
        if (engines) vfx.engines(u, P.color, P.style, ix, iy, Math.max(R, 4.5 * px), engines, world.time);
        else if (sp > 0.08) {
          const r = R * (0.5 + sp * 0.7), c = Math.cos(u.rot), s = Math.sin(u.rot);
          ctx.globalAlpha = 0.85;
          ctx.drawImage(P.glow, ix - c * R * 0.9 - r, iy - s * R * 0.9 - r, r * 2, r * 2);
        }
        if (meshOn && R > 10 * px) vfx.damage(u, ix, iy, R, world.time);
        if (meshOf(u) && u.cls !== 'S' && Math.max(u.radius * SHIP_VIS, 4.5 * px) > turretPixels[pressure] * px) {
          // 3D 炮塔开火：炮口一团闪光（平面画法里是炮管变白）
          const c = Math.cos(u.rot), s = Math.sin(u.rot);
          for (const m of u.mounts) {
            const T = turretOf(P.style, m.wid);
            if(rich && m.wid==='grav_well' && m.tgt?.alive && m.cd<.64){
              const q=Math.min(1,1-m.cd/.64);
              const x=ix+(m.ox*c-m.oy*s)*SHIP_VIS,y=iy+(m.ox*s+m.oy*c)*SHIP_VIS;
              light.gravityOrb(x,y,7+14*q,u.rot+m.ang,P.color,world.time*14%TAU,q);
            }
            if (!(m.flash > 0) || !T || !T.model) continue;
            const a = u.rot + m.ang, len = T.tip * T.scale * SHIP_VIS;
            const fx = ix + (m.ox * c - m.oy * s) * SHIP_VIS + Math.cos(a) * len, fy = iy + (m.ox * s + m.oy * c) * SHIP_VIS + Math.sin(a) * len;
            const g = T.scale * SHIP_VIS * 0.9;
            ctx.globalAlpha = 0.9;
            ctx.drawImage(P.glow, fx - g, fy - g, g * 2, g * 2);
            ctx.drawImage(glow('#ffffff'), fx - g * 0.35, fy - g * 0.35, g * 0.7, g * 0.7);
          }
        }
        if (u.maxShield > 0 && u.shield > 1) {
          if (meshOn) vfx.shield(u, ix, iy, R * 1.22, px, world.time);
          else if (world.time - u.lastHit < 1.2) {
            // 几何图形画风：挨打后亮起一圈渐隐的细线
            ctx.globalAlpha = 0.5 * (1 - (world.time - u.lastHit) / 1.2);
            ctx.strokeStyle = '#9fe8ff';
            ctx.lineWidth = Math.max(1.5 * px, 1.5);
            ctx.beginPath(); ctx.arc(ix, iy, R * 1.2, 0, TAU); ctx.stroke();
          }
        }
      }
      ctx.globalAlpha = 1;
    }
    // 船台上的建造工艺（焊接扫描、孵化囊、汇聚光束、机械臂）
    if (z > 0.12) for (const b of building) vfx.build(b, px, world.time);
    // 建筑：护盾泡、受损起火、会动的工厂舰的尾焰
    for (const u of vis) {
      if (!u.isStructure || !meshOn) continue;
      const ix = u.px + (u.x - u.px) * alpha, iy = u.py + (u.y - u.py) * alpha, P = palette[u.f];
      if (u.maxShield > 0 && u.shield > 1) vfx.shield(u, ix, iy, u.radius * 1.18, px, world.time);
      if (u.building) continue;
      if (!u.isHome && u.radius > 10 * px) vfx.damage(u, ix, iy, u.radius, world.time);
      const engines = meshOn && !far && u.mobile && ENGINES[u.def.shape];
      if (engines) vfx.engines(u, P.color, P.style, ix, iy, u.radius, engines, world.time);
    }
    ctx.globalAlpha = 1;

    if (rich) {
      light.projectiles(world,palette,alpha,px,x0,y0,x1,y1);
    } else {
      // 弹药：炮弹是短划线，导弹带尾迹
      const showSmall = z > 0.13;
      // 只做一次可见性筛选和插值。保持原先的势力、线型及同组内顺序。
      for (const points of trails) points.length = 0;
      for (const p of world.projectiles) {
        if (!p.alive) continue;
        const kind = p.missile ? 2 : p.w.size >= 2.5 ? 1 : 0;
        if (!kind && !showSmall) continue;
        const x = lerp(p.px, p.x), y = lerp(p.py, p.y);
        if (x < x0 || x > x1 || y < y0 || y > y1) continue;
        const k = kind === 2 ? 0.16 : 0.03 + p.w.size * 0.006;
        trails[p.f * 3 + kind].push(x - p.vx * k, y - p.vy * k, x, y);
      }
      for (let f = 0; f < palette.length; f++) {
        const P = palette[f];
        for (let pass = 0; pass < 3; pass++) {
          // 0 小口径 / 1 大口径 / 2 导弹尾迹
          const lwPass = Math.max(pass === 0 ? 1.4 : pass === 1 ? 3 : 2, (pass === 1 ? 2.2 : 1.2) * px);
          const points = trails[f * 3 + pass];
          if (!points.length) continue;
          ctx.beginPath();
          for (let i = 0; i < points.length; i += 4) {
            ctx.moveTo(points[i], points[i+1]);
            ctx.lineTo(points[i+2], points[i+3]);
          }
          // 曳光：一层宽而淡的光晕、一层势力色、大口径再加一道炽白的芯；导弹只留一道淡淡的尾迹（导弹有尾焰）
          // 几何图形画风回到最初：一道势力色短线，导弹拖一道半透明的尾迹
          if (meshOn && pass < 2) { ctx.strokeStyle = P.color; ctx.globalAlpha = 0.22; ctx.lineWidth = lwPass * 3.4; ctx.stroke(); ctx.globalAlpha = 1; }
          ctx.strokeStyle = pass === 2 ? (meshOn ? P.faint : P.soft) : P.color;
          ctx.lineWidth = lwPass;
          ctx.stroke();
          if (meshOn && pass === 1) { ctx.strokeStyle = '#fff6e0'; ctx.lineWidth = lwPass * 0.4; ctx.stroke(); }
        }
      }
      // 导弹尾焰（3D 画风）
      if (meshOn && showSmall) {
        for (const p of world.projectiles) {
          if (!p.alive || !p.missile || p.w.super) continue;
          const x = p.px + (p.x - p.px) * alpha, y = p.py + (p.y - p.py) * alpha;
          if (x < x0 || x > x1 || y < y0 || y > y1) continue;
          vfx.missile(p, x, y, palette[p.f].color, px, world.time);
        }
      }
      // 引力弹（3D 画风）：一团裹着邪能的光核，两点碎光绕着它转
      if (meshOn && showSmall) {
        for (const p of world.projectiles) {
          if (!p.alive || !p.w.well || p.w.super) continue;
          const x = p.px + (p.x - p.px) * alpha, y = p.py + (p.y - p.py) * alpha;
          if (x < x0 || x > x1 || y < y0 || y > y1) continue;
          const cg = glow(palette[p.f].color), s = Math.max(p.w.size * 4.5, 5 * px), a = world.time * 14 + (p.id || 0);
          ctx.globalAlpha = 0.55; ctx.drawImage(cg, x - s * 1.8, y - s * 1.8, s * 3.6, s * 3.6);
          ctx.globalAlpha = 0.9; ctx.drawImage(glow('#eaffd8'), x - s * 0.6, y - s * 0.6, s * 1.2, s * 1.2);
          ctx.globalAlpha = 0.8;
          for (const o of [0, Math.PI]) ctx.drawImage(cg, x + Math.cos(a + o) * s * 0.9 - s * 0.3, y + Math.sin(a + o) * s * 0.9 - s * 0.3, s * 0.6, s * 0.6);
        }
        ctx.globalAlpha = 1;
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

    }
    // 陨石的灼热尾迹
    if (world.meteors.length) drawMeteorTrails(ctx, glow, world.meteors, alpha, [x0, y0, x1, y1], px, meshOn, rich);
    // 旗舰：舰体常驻一圈光晕；主炮冷却将满时炮口蓄能发亮，让观众预感到这一炮
    for (const u of vis) {
      if (!u.def.flagship || u.building) continue;
      const P = palette[u.f];
      const ix = u.px + (u.x - u.px) * alpha, iy = u.py + (u.y - u.py) * alpha;
      const a = Math.max(u.radius * SHIP_VIS * 2.4, 14 * px);
      ctx.globalAlpha = 0.15 + 0.06 * Math.sin(world.time * 2.4 + u.id);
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
        if(rich){
          light.charge(mx,my,s,P,q,world.time);
          continue;
        }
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
      let bx, by;
      if (!u) { bx = b.from.alive ? b.from.x : b.fx; by = b.from.alive ? b.from.y : b.fy; }   // 连锁电弧的一跳：从上一个目标出发
      else {
        const c = Math.cos(u.rot), s = Math.sin(u.rot), k0 = u.isStructure ? 1 : SHIP_VIS;
        bx = u.x + (b.m.ox * c - b.m.oy * s) * k0; by = u.y + (b.m.ox * s + b.m.oy * c) * k0;
      }
      let tx = t.alive ? lerp(t.px,t.x) : b.tx, ty = t.alive ? lerp(t.py,t.y) : b.ty;
      if(t.alive && t.shield>1 && !far){
        const dx=bx-tx,dy=by-ty,len=Math.hypot(dx,dy);
        const radius=t.radius*(t.isStructure?1.18:SHIP_VIS*(meshOn?1.22:1.2));
        if(len>radius){tx+=radius*dx/len;ty+=radius*dy/len}
      }
      const k = b.ttl / b.life;
      const col = palette[b.f].color, fl = meshOn ? 1 + 0.18 * Math.sin(world.time * 53 + b.ttl * 40) : 1;
      if (b.arc) {
        // 电弧：一道折线闪电，每帧重新抖动；外层势力色、内芯白
        // 3D 画风：连锁的每一跳依次亮起（b.hop 由 effects 编号），主干旁再劈出一两道短分叉，炮口一团光
        let ka = k;
        if (meshOn && b.hop) {
          const d = Math.min(b.hop * ARC.hop, 0.15), el = b.life - b.ttl;
          if (el < d) continue;
          ka = 1 - (el - d) / (b.life - d);
        }
        const seed = Math.floor(world.time * 30) + (u ? u.id : b.t.id);
        ctx.lineJoin = 'round';
        ctx.strokeStyle = col;
        ctx.globalAlpha = ka * 0.35; ctx.lineWidth = Math.max(b.width * 4, 4 * px);
        jagged(ctx, bx, by, tx, ty, 26, 14 + b.width * 3, seed); ctx.stroke();
        ctx.globalAlpha = ka; ctx.lineWidth = Math.max(b.width * 1.1, 1.6 * px); ctx.stroke();
        ctx.strokeStyle = '#f2ffe6'; ctx.lineWidth = Math.max(b.width * 0.4, 0.8 * px); ctx.stroke();
        ctx.globalAlpha = ka * 0.5; ctx.strokeStyle = col; ctx.lineWidth = Math.max(b.width * 0.6, px);
        jagged(ctx, bx, by, tx, ty, 18, 22 + b.width * 4, seed + 7); ctx.stroke();
        const dx = tx - bx, dy = ty - by, L = Math.hypot(dx, dy);
        if (meshOn && !far && L > 60) {
          const dir = Math.atan2(dy, dx);
          for (let i = 0; i < 2; i++) {
            const h = hash1(seed + i * 17);
            if (h < 0.3) continue;
            const t0 = 0.25 + 0.5 * frac(h * 5.1), a = dir + (h > 0.65 ? 1 : -1) * (0.5 + 0.6 * frac(h * 9.7)), len = L * (0.14 + 0.16 * frac(h * 3.3));
            const sx = bx + dx * t0, sy = by + dy * t0;
            jagged(ctx, sx, sy, sx + Math.cos(a) * len, sy + Math.sin(a) * len, 10, 6 + b.width * 2, seed + i * 5 + 3);
            ctx.globalAlpha = ka * 0.3; ctx.lineWidth = Math.max(b.width * 2.4, 3 * px); ctx.stroke();
            ctx.globalAlpha = ka * 0.85; ctx.lineWidth = Math.max(b.width * 0.7, 1.1 * px); ctx.stroke();
          }
        }
        ctx.lineJoin = 'miter';
        if(rich){
          const a=Math.max(9*px,b.width*10);
          light.flare(tx,ty,a,col,k);
          ctx.material(MAT.VORTEX,tx,ty,a*.62,a*.62,0,col,k*.55,world.time*17);
        }
        const g1 = Math.max(b.width * 5 * fl, 6 * px);
        ctx.globalAlpha = ka;
        ctx.drawImage(glow(col), tx - g1, ty - g1, g1 * 2, g1 * 2);
        if (meshOn) { ctx.globalAlpha = ka * 0.8; ctx.drawImage(glow(col), bx - g1 * 0.7, by - g1 * 0.7, g1 * 1.4, g1 * 1.4); }
        continue;
      }
      if (!meshOn) {
        // 几何图形画风：最初的一道势力色光束加白芯
        ctx.globalAlpha = k;
        ctx.strokeStyle = col;
        ctx.lineWidth = Math.max(b.width * 1.6, 2.2 * px);
        ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(tx, ty); ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(b.width * 0.5, 0.9 * px);
        ctx.stroke();
        continue;
      }
      if(rich){
        light.beam(bx,by,tx,ty,Math.max(b.width*fl,1.8*px),col,k,world.time);
        continue;
      }
      ctx.globalAlpha = k * 0.28;   // 外层辉光
      ctx.strokeStyle = col;
      ctx.lineWidth = Math.max(b.width * 5 * fl, 6 * px);
      ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(tx, ty); ctx.stroke();
      ctx.globalAlpha = k;
      ctx.lineWidth = Math.max(b.width * 1.6 * fl, 2.2 * px);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(b.width * 0.5, 0.9 * px);
      ctx.stroke();
      // 两端：发射口一团光，命中点一团更大的光
      const g0 = Math.max(b.width * 3, 4 * px), g1 = Math.max(b.width * 5 * fl, 6 * px);
      ctx.drawImage(glow(col), bx - g0, by - g0, g0 * 2, g0 * 2);
      ctx.drawImage(glow(col), tx - g1, ty - g1, g1 * 2, g1 * 2);
      ctx.drawImage(glow('#ffffff'), tx - g1 * 0.35, ty - g1 * 0.35, g1 * 0.7, g1 * 0.7);
    }
    ctx.globalAlpha = 1;
    // 外敌入侵：吸积环、视界、引力井漩涡、力场边缘、节点侵蚀（rifts.js）
    if (world.invasion) drawRiftGlow(ctx, glow, world, px, time, meshOn && pressure < 2, palette, { x0, x1, y0, y1 }, rich);

    if(rich && world.invasion) {
      for(const u of world.fieldGens||[]) if(u.alive && u.field.up && !u.building) {
        const r=u.def.field.radius;
        ctx.material(MAT.SHELL,u.x,u.y,r,r,0,palette[u.f].color,.55);
      }
    }
    // 选取少量强光源，在邻近舰体受光侧补反射。
    if(meshOn && !far && !cam.reducedMotion && pressure < 2){
      let count=0;
      for(const p of ui.effects.parts){
        if(p.k!=='wreck' || p.t<0 || p.t>.42 || p.x<x0-500 || p.x>x1+500 || p.y<y0-500 || p.y>y1+500) continue;
        if(++count>4)break;
        const falloff=1-p.t/.42;
        for(const u of vis){
          const dx=p.x-u.x,dy=p.y-u.y,d=Math.hypot(dx,dy);
          if(!d || d>p.size*8)continue;
          const r=u.radius*posK(u);
          if(r<6*px)continue;
          const gx=u.x+r*.49*dx/d,gy=u.y+r*.49*dy/d;
          ctx.globalAlpha=.72*falloff*(1-d/(8*p.size));
          ctx.drawImage(glow('#ffb15e'),gx-r,gy-r,2*r,2*r);
        }
      }
      ctx.globalAlpha=1;
    }
    // 特效
    const white = glow('#ffffff');
    for (const p of ui.effects.parts) {
      if (p.t < 0) continue;
      const pm = p.k === 'warp' ? p.len : p.reach || Math.max(p.size || 0,300);   // 跃迁光迹从到位点后方很远处冲进来；长光束、线框按自身跨度放宽
      if (p.x < x0 - pm || p.x > x1 + pm || p.y < y0 - pm || p.y > y1 + pm) continue;
      const k = 1 - p.t / p.life;
      if(rich && light.particle(p,k,px,palette)) continue;
      switch (p.k) {
        case 'ruin': breakStation(ctx,p,px,palette[p.f].style,glow,meshOn); break;
        case 'wreck': breakApart(ctx,p,px,meshOn,glow); break;
        case 'gateFx': aperture(ctx,p,px,meshOn,glow); break;
        case 'crystalBreak': breakShield(ctx,p,px,meshOn); break;
        case 'spark': {
          // 火花拖着一小段运动残影；慢下来的就画成一个点
          const s = Math.max(p.size, 1.2 * px), sp2 = p.vx * p.vx + p.vy * p.vy;
          if (meshOn && sp2 > 400) {
            ctx.spark(p.x - p.vx * 0.035, p.y - p.vy * 0.035, p.x, p.y, s, p.color, k);
          } else { ctx.globalAlpha = k; ctx.fillStyle = p.color; ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s); }
          break;
        }
        case 'fireball': {
          // 白热 → 橙 → 暗红，边胀边暗
          const age = 1 - k, s = Math.max(p.size * (0.45 + 0.75 * Math.sqrt(age)), 3 * px);
          ctx.globalAlpha = k * .65;
          ctx.drawImage(glow(p.c ? p.c[age < 0.25 ? 0 : age < 0.55 ? 1 : 2] : age < 0.25 ? '#ffe9c0' : age < 0.55 ? '#ff9a40' : '#c2401c'), p.x - s, p.y - s, s * 2, s * 2);
          if (age < 0.4) { ctx.globalAlpha = (0.4 - age) * 2.2; ctx.drawImage(white, p.x - s * 0.45, p.y - s * 0.45, s * 0.9, s * 0.9); }
          break;
        }
        case 'flare': {
          // 横向的镜头光斑
          const L = p.size * (0.6 + 0.4 * k), h = Math.max(p.size * 0.035, 1.5 * px);
          ctx.globalAlpha = k * 0.8;
          ctx.drawImage(glow(p.color), p.x - L, p.y - h * 2.5, L * 2, h * 5);
          ctx.drawImage(white, p.x - L * 0.5, p.y - h, L, h * 2);
          break;
        }
        case 'chunk': {
          // 翻滚的碎块：烧红的三角，越飞越暗
          const s = Math.max(p.size, 1.5 * px), c = Math.cos(p.rot) * s, sn = Math.sin(p.rot) * s;
          ctx.globalAlpha = Math.min(1, k * 1.4);
          ctx.fillStyle = k > 0.6 ? '#ffd090' : k > 0.3 ? '#ff8a40' : '#a8401c';
          ctx.beginPath(); ctx.moveTo(p.x + c, p.y + sn); ctx.lineTo(p.x - c * 0.6 - sn * 0.7, p.y - sn * 0.6 + c * 0.7); ctx.lineTo(p.x - c * 0.4 + sn * 0.8, p.y - sn * 0.4 - c * 0.8); ctx.closePath(); ctx.fill();
          break;
        }
        case 'puff': {
          if (z < 0.16) break;
          const s = Math.max(p.size * (0.6 + 1.6 * (1 - k)), 2 * px);
          ctx.globalAlpha = k * 0.16;
          ctx.drawImage(glow(p.color), p.x - s, p.y - s, s * 2, s * 2);
          break;
        }
        case 'shieldhit':
          if (p.u.alive) vfx.shieldHit(p,px,meshOn);
          break;
        case 'shard': {
          // 冰屑与碎石：本色的翻滚三角，不像舰壳碎块那样由热变冷
          const s = Math.max(p.size, 1.5 * px), c = Math.cos(p.rot) * s, sn = Math.sin(p.rot) * s;
          ctx.globalAlpha = Math.min(1, k * 1.6);
          ctx.fillStyle = p.color;
          ctx.beginPath(); ctx.moveTo(p.x + c, p.y + sn); ctx.lineTo(p.x - c * 0.6 - sn * 0.7, p.y - sn * 0.6 + c * 0.7); ctx.lineTo(p.x - c * 0.4 + sn * 0.8, p.y - sn * 0.4 - c * 0.8); ctx.closePath(); ctx.fill();
          break;
        }
        case 'flash': case 'pop': {
          const s = Math.max(p.size * (0.6 + 0.4 * k), 3 * px);
          ctx.globalAlpha = k*(p.size>150?.68:1);
          ctx.drawImage(glow(p.color), p.x - s, p.y - s, s * 2, s * 2);
          if (p.size > 40) { ctx.globalAlpha = .67 * k * k; ctx.drawImage(white, p.x - s * 0.45, p.y - s * 0.45, s * 0.9, s * 0.9); }
          break;
        }
        case 'ring':
          if(meshOn && p.size>80 && k>.1){
            ctx.globalAlpha=k*k*.14;
            ctx.strokeStyle=p.color;ctx.lineWidth=Math.max(px*2,p.w*3.8*k);
            ctx.beginPath();ctx.arc(p.x,p.y,p.size*(1-k*k),0,TAU);ctx.stroke();
          }
          ctx.globalAlpha = k * .78;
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
        // Lv6 终极武器的飞行体（render/swfx.js）：沿二次弧线飞向终点，拖一段尾迹
        case 'swbolt': {
          const r = p.t / p.life, q = r ** p.ease, q0 = Math.max(0, q - p.tail);
          const dx = p.x2 - p.x, dy = p.y2 - p.y, cx = (p.x + p.x2) / 2 - dy * p.bend, cy = (p.y + p.y2) / 2 + dx * p.bend;
          const at = (v) => { const u = 1 - v; return [u * u * p.x + 2 * u * v * cx + v * v * p.x2, u * u * p.y + 2 * u * v * cy + v * v * p.y2]; };
          const [hx, hy] = at(q), N = 8;
          ctx.globalAlpha = 1;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = meshOn ? Math.max(p.size * 0.5, 1.5 * px) : Math.max(1.6 * px, 1);
          ctx.beginPath();
          for (let i = 0; i <= N; i++) { const [x, y] = at(q0 + (q - q0) * (i / N)); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
          if (meshOn) { ctx.globalAlpha = 0.45; ctx.stroke(); ctx.globalAlpha = 1; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(p.size * 0.15, px); ctx.stroke(); }
          else ctx.stroke();
          const [px0, py0] = at(Math.max(0, q - 0.02)), ang = Math.atan2(hy - py0, hx - px0);
          if (meshOn) {
            const g = Math.max(p.size * (p.style === 'pod' ? 2.6 : 2), 5 * px);
            ctx.drawImage(glow(p.color), hx - g, hy - g, g * 2, g * 2);
            ctx.drawImage(white, hx - g * 0.35, hy - g * 0.35, g * 0.7, g * 0.7);
            if(rich){
              if(p.style==='missile')light.missile(hx,hy,g*.32,ang,p.color,p.t*19,0);
              else ctx.material(MAT.VORTEX,hx,hy,g*1.35,g,ang,p.color,.94,p.t*12);
            }
            if (p.style === 'pod') {
              // 孢子囊：外面一层势力色的胞膜，身后甩出一串忽大忽小的孢子
              ctx.globalAlpha = 0.55; ctx.drawImage(glow(p.color), hx - g * 1.7, hy - g * 1.7, g * 3.4, g * 3.4);
              for (let i = 1; i <= 7; i++) {
                const [x, y] = at(Math.max(0, q - p.tail * i / 7)), sg = Math.max(p.size * (1.7 - i * 0.18) * (0.8 + 0.4 * Math.sin(p.t * 12 + i * 2)), 4 * px);
                ctx.globalAlpha = 0.85 - i * 0.1; ctx.drawImage(glow(i % 2 ? '#7dff9a' : p.color), x - sg, y - sg, sg * 2, sg * 2);
              }
            }
          } else {
            // 几何视图的头部：导弹三角 / 孢子囊六边形 / 光球菱形，至少画到屏幕上 6 像素
            const n = p.style === 'missile' ? 3 : p.style === 'pod' ? 6 : 4, sz = Math.max(p.size * (p.style === 'missile' ? 0.6 : 0.5), 6 * px);
            ctx.lineWidth = Math.max(2 * px, 1);
            ctx.beginPath();
            for (let i = 0; i <= n; i++) { const a = ang + (i / n) * TAU; i ? ctx.lineTo(hx + Math.cos(a) * sz, hy + Math.sin(a) * sz) : ctx.moveTo(hx + Math.cos(a) * sz, hy + Math.sin(a) * sz); }
            ctx.stroke();
          }
          break;
        }
        // Lv6 终极武器的蓄能光丝：越来越亮、越来越粗，到点时正好命中
        case 'swthread': {
          const g = 1 - k, fl = 0.75 + 0.25 * Math.sin(p.t * 40);
          ctx.strokeStyle = p.color;
          if (meshOn) {
            ctx.globalAlpha = (0.12 + 0.5 * g) * fl;
            ctx.lineWidth = Math.max(p.size * (0.15 + g), (1.5 + 3 * g) * px);
            ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x2, p.y2); ctx.stroke();
            ctx.globalAlpha = Math.min(1, 0.3 + g) * fl; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(p.size * 0.2 * g, (0.6 + g) * px); ctx.stroke();
          } else {
            ctx.globalAlpha = 0.3 + 0.7 * g;
            ctx.lineWidth = Math.max(p.size * (0.5 + g) * px * 1.6, px);
            if (p.dash) ctx.setLineDash([p.dash, p.dash * 0.8]);
            ctx.lineDashOffset = -p.t * 600;   // 虚线往目标方向流
            ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x2, p.y2); ctx.stroke();
            if (p.dash) { ctx.setLineDash([]); ctx.lineDashOffset = 0; }
          }
          break;
        }
        // Lv6 终极武器在几何视图里的线框特效（render/swfx.js）：多边形轮廓从 s0 胀 / 缩到 size，可转动、可虚线
        case 'gpoly': {
          const r = Math.max(p.s0 + (p.size - p.s0) * Math.sqrt(1 - k), px);
          ctx.globalAlpha = k;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = Math.max(p.w * px * (0.4 + 0.6 * k) * 1.6, px);
          if (p.dash) ctx.setLineDash([p.dash, p.dash * 0.7]);
          ctx.beginPath();
          for (let i = 0; i <= p.n; i++) { const a = p.rot + (i / p.n) * TAU; i ? ctx.lineTo(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r) : ctx.moveTo(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r); }
          ctx.stroke();
          if (p.dash) ctx.setLineDash([]);
          break;
        }
        case 'gline':
          ctx.globalAlpha = k;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = Math.max(p.w * px * (0.3 + 0.7 * k) * 1.6, px);
          if (p.dash) ctx.setLineDash([p.dash, p.dash * 0.8]);
          ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x2, p.y2); ctx.stroke();
          if (p.dash) ctx.setLineDash([]);
          break;
        case 'grect': {
          const c = Math.cos(p.ang), s = Math.sin(p.ang), L = p.L / 2, W = p.W / 2 * (0.6 + 0.4 * k);
          ctx.globalAlpha = k;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = Math.max(p.w * px * 1.6, px);
          if (p.dash) ctx.setLineDash([p.dash, p.dash * 0.7]);
          ctx.beginPath();
          ctx.moveTo(p.x + c * L - s * W, p.y + s * L + c * W); ctx.lineTo(p.x - c * L - s * W, p.y - s * L + c * W);
          ctx.lineTo(p.x - c * L + s * W, p.y - s * L - c * W); ctx.lineTo(p.x + c * L + s * W, p.y + s * L - c * W); ctx.closePath();
          ctx.stroke();
          if (p.dash) ctx.setLineDash([]);
          break;
        }
        case 'warp': {
          // 跃迁光迹：亮头从航线后方减速冲到到位点，身后拖一条渐隐的长尾；到位后尾巴往回收、淡出
          const u = Math.min(1, p.t / p.travel), ease = 1 - (1 - u) ** 3;
          const back = p.len * (1 - ease);
          const tail = p.t < p.travel ? Math.min(p.len*ease,p.len*(.35+.45*u)) : p.len*.8*(1-(p.t-p.travel)/(p.life-p.travel));
          const c = Math.cos(p.ang), s = Math.sin(p.ang);
          const hx = p.x - c * back, hy = p.y - s * back, w = Math.max(p.size * 0.32, 1.6 * px);
          const fade = p.t < p.travel ? 1 : k / (1 - p.travel / p.life);
          if(rich) {
            light.ray(hx-c*tail,hy-s*tail,hx,hy,w*3.1,p.color,.78*fade,p.t*18,MAT.FLOW,2);
            light.flare(hx,hy,w*7,p.color,fade*.53);
          }
          ctx.lineCap = 'round';
          ctx.strokeStyle = p.color;
          ctx.globalAlpha = 0.22 * fade; ctx.lineWidth = w * 1.5;
          ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx - c * tail, hy - s * tail); ctx.stroke();
          ctx.globalAlpha = (rich?.48:.9) * fade; ctx.lineWidth = w;
          ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx - c * tail * 0.4, hy - s * tail * 0.4); ctx.stroke();
          ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(w * 0.35, px);
          ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx - c * tail * 0.25, hy - s * tail * 0.25); ctx.stroke();
          ctx.lineCap = 'butt';
          if (p.t < p.travel) { const g = Math.max(p.size * 2, 8 * px); ctx.globalAlpha = 0.8; ctx.drawImage(glow(p.color), hx - g, hy - g, g * 2, g * 2); }
          break;
        }
        case 'mote': {
          // 彗星升华喷流的冰汽团：喷出时小而亮，被甩到身后慢慢胀开、变淡
          const s = Math.max(p.size * (0.5 + 1.3 * (1 - k)), 3 * px);
          ctx.globalAlpha = k * k * 0.22;
          ctx.drawImage(glow(p.color), p.x - s, p.y - s, s * 2, s * 2);
          break;
        }
        case 'glint': {
          // 航迹里的冰晶：一枚十字星，忽明忽暗地闪
          const tw = 0.5 + 0.5 * Math.sin(p.t * 9 + p.rot * 5), s = Math.max(p.size * (0.6 + 0.4 * tw), 3 * px);
          ctx.globalAlpha = k * (0.35 + 0.65 * tw);
          ctx.strokeStyle = p.color;
          ctx.lineWidth = Math.max(px, 1);
          ctx.beginPath(); ctx.moveTo(p.x - s, p.y); ctx.lineTo(p.x + s, p.y); ctx.moveTo(p.x, p.y - s); ctx.lineTo(p.x, p.y + s); ctx.stroke();
          const g = s * 0.6;
          ctx.drawImage(glow(p.color), p.x - g, p.y - g, g * 2, g * 2);
          break;
        }
        case 'smoke': {
          // 爆炸后残留的一团慢慢胀开、变暗的余烬
          const s = Math.max(p.size * (0.55 + (1 - k) * 0.9), 4 * px);
          ctx.globalAlpha = k * 0.4;
          ctx.drawImage(glow(p.color), p.x - s, p.y - s, s * 2, s * 2);
          break;
        }
        case 'zap':
          // 电弧近防：一道短促的小闪电
          if (z < 0.16) break;
          // 3D 画风：每帧重新抖动，外面裹一层光、里面一道白芯
          ctx.strokeStyle = p.color;
          jagged(ctx, p.x, p.y, p.x2, p.y2, 14, 7 * p.size, p.seed + (meshOn ? Math.floor(p.t * 30) : 0));
          if (meshOn) { ctx.globalAlpha = k * 0.3; ctx.lineWidth = Math.max(5 * p.size, 4 * px); ctx.stroke(); }
          ctx.globalAlpha = k;
          ctx.lineWidth = Math.max(1.4 * p.size, px);
          ctx.stroke();
          if (meshOn) { ctx.strokeStyle = '#f2ffe6'; ctx.lineWidth = Math.max(0.6, 0.6 * px); ctx.stroke(); }
          break;
        case 'murk': break;   // 暗烟在发光层之前单独画
        case 'crawl': {
          // 电弧命中后在舰体上爬的小电弧：跟着目标走，每帧换位置
          const t = p.u;
          if (!t.alive || z < 0.16) break;
          const ux = lerp(t.px, t.x), uy = lerp(t.py, t.y), R0 = p.size * 0.85, sd = Math.floor(p.t * 22) + p.seed;
          ctx.lineJoin = 'round';
          for (let i = 0; i < 2; i++) {
            const h = hash1(sd + i * 13), a = h * TAU, b2 = a + 1.4 + 2.2 * frac(h * 7.7);
            jagged(ctx, ux + Math.cos(a) * R0, uy + Math.sin(a) * R0 * 0.7, ux + Math.cos(b2) * R0, uy + Math.sin(b2) * R0 * 0.7, 7, R0 * 0.22, sd + i);
            ctx.strokeStyle = p.color;
            ctx.globalAlpha = k * 0.3; ctx.lineWidth = Math.max(4 * px, R0 * 0.12); ctx.stroke();
            ctx.globalAlpha = k * 0.9; ctx.lineWidth = Math.max(1.2 * px, R0 * 0.035); ctx.stroke();
            ctx.strokeStyle = '#f2ffe6'; ctx.lineWidth = Math.max(0.6 * px, R0 * 0.015); ctx.stroke();
          }
          ctx.lineJoin = 'miter';
          break;
        }
        case 'implode':
          // 往里收的圈：黑洞诞生、节点被吞噬
          ctx.globalAlpha = (1 - k) * 0.9;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = Math.max(p.w * (1 - k), px);
          ctx.beginPath(); ctx.arc(p.x, p.y, p.size * k * k, 0, TAU); ctx.stroke();
          break;
        case 'stream': {
          // 节点被抽干：一串光点从节点流向入侵建筑
          const n = 10;
          for (let i = 0; i < n; i++) {
            const q = ((i / n) + (1 - k) * 2) % 1, x = p.x + (p.x2 - p.x) * q, y = p.y + (p.y2 - p.y) * q, s = Math.max(p.size * (0.5 + 0.5 * Math.sin(q * Math.PI)), 3 * px);
            ctx.globalAlpha = k * Math.sin(q * Math.PI);
            ctx.drawImage(glow(p.color), x - s, y - s, s * 2, s * 2);
          }
          break;
        }
        case 'fieldhit': {
          // 力场受击：朝攻击方的那段边亮起，往两边散开
          if (!p.u.alive) break;
          const r = p.size, sp = 0.12 + 0.3 * (1 - k);
          ctx.globalAlpha = k * 0.9;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = Math.max(4 * k, px) * Math.max(1, r / 400);
          ctx.beginPath(); ctx.arc(p.u.x, p.u.y, r, p.ang - sp, p.ang + sp); ctx.stroke();
          const hx = p.u.x + Math.cos(p.ang) * r, hy = p.u.y + Math.sin(p.ang) * r, s = 30 * k + 8;
          ctx.drawImage(glow(p.color), hx - s, hy - s, s * 2, s * 2);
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
      ctx.globalAlpha = Math.min(cam.reducedMotion ? 0.12 : clean ? 0.42 : 1, sf.a);
      ctx.fillStyle = sf.color;
      ctx.fillRect(0, 0, cam.vw, cam.vh);
      ctx.restore();
    }

    // 净屏保留场景和特效，跳过血条、瞄准辅助与文字。
    if (clean) return;

    // 血条：和舰体一样用帧间插值后的位置，否则镜头跟随时血条会相对舰体来回跳，看着像两条
    if (z > 0.3) {
      for (const u of vis) {
        if (u.cls === 'S' || u.isHome) continue;
        if (u.hp >= u.maxHp && u.shield >= u.maxShield && u !== ui.follow) continue;
        const R = u.radius * SHIP_VIS, w = R * 1.7, h = Math.max(2.5 * px, 2), bx = lerp(u.px, u.x) - w / 2, by = lerp(u.py, u.y) - R - 9 * px - h;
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
      const P = palette[fu.f], ux = lerp(fu.px, fu.x), uy = lerp(fu.py, fu.y);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5 * px;
      ctx.setLineDash([6 * px, 5 * px]);
      ctx.lineDashOffset = -time * 20 * px;
      ctx.beginPath(); ctx.arc(ux, uy, fu.radius * (fu.isStructure ? 1 : SHIP_VIS) + 12 * px, 0, TAU); ctx.stroke();
      ctx.setLineDash([]);
      const c = Math.cos(fu.rot), s = Math.sin(fu.rot);
      for (const m of fu.mounts) {
        const t = m.tgtP || m.tgt;
        if (!t || !t.alive) continue;
        const mx = ux + m.ox * c - m.oy * s, my = uy + m.ox * s + m.oy * c;
        const tx = t.px === undefined ? t.x : lerp(t.px, t.x), ty = t.py === undefined ? t.y : lerp(t.py, t.y);
        const pd = m.w.kind === 'pd';
        ctx.strokeStyle = pd ? 'rgba(255,255,255,0.28)' : P.soft;
        ctx.lineWidth = px;
        ctx.setLineDash(pd ? [3 * px, 5 * px] : []);
        ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(tx, ty); ctx.stroke();
        ctx.setLineDash([]);
        const tr = (t.radius || 4) + 5 * px;
        ctx.strokeStyle = pd ? 'rgba(255,255,255,0.5)' : P.color;
        ctx.strokeRect(tx - tr, ty - tr, tr * 2, tr * 2);
      }
    }

    // 选区和命令直接用同一世界变换绘制，兼容两种渲染后端。
    if (ui.orders?.active) {
      const { selected, box, hover, ping } = ui.orders;
      const color = world.player.color, groups = new Set();
      ctx.lineWidth = 1.5 * px;
      for (const u of vis) {
        if (!selected.has(u.id)) continue;
        ctx.strokeStyle = color;
        ctx.beginPath();
        ctx.arc(lerp(u.px, u.x), lerp(u.py, u.y), u.radius * SHIP_VIS + 6 * px, 0, TAU);
        ctx.stroke();
        if (u.squad?.role === 'player') groups.add(u.squad);
      }
      for (const sq of groups) {
        const o = sq.order;
        if (o.type === 'stop') continue;
        const t = destination(o, world.player);
        ctx.strokeStyle = orderColor(o.type, world.player);
        ctx.setLineDash([6 * px, 5 * px]);
        ctx.beginPath(); ctx.moveTo(sq.cx, sq.cy); ctx.lineTo(t.x, t.y); ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath(); ctx.arc(t.x, t.y, (o.unit?.radius || 0) + 10 * px, 0, TAU); ctx.stroke();
      }
      if (hover?.object) {
        const t = hover.object;
        ctx.strokeStyle = orderColor(hover.type,world.player);
        ctx.beginPath(); ctx.arc(t.x,t.y,(t.radius || 0)+14*px,0,TAU); ctx.stroke();
      }
      if (ping) {
        const age = (performance.now()-ping.at)/850;
        if (age < 1) {
          const {x,y} = ping.target;
          ctx.strokeStyle = orderColor(ping.type,world.player);
          ctx.globalAlpha = 1-age;
          ctx.lineWidth = 2*px;
          ctx.beginPath(); ctx.arc(x,y,(12+28*age)*px,0,TAU); ctx.stroke();
          if (ping.type === 'stop') ctx.strokeRect(x-5*px,y-5*px,10*px,10*px);
          ctx.globalAlpha = 1;
        }
      }
      if (box) {
        const x = cam.toWorldX(Math.min(box.x1, box.x2)), y = cam.toWorldY(Math.min(box.y1, box.y2));
        const w = Math.abs(box.x1 - box.x2) * px, h = Math.abs(box.y1 - box.y2) * px;
        ctx.strokeStyle = ctx.fillStyle = color;
        ctx.globalAlpha = 0.12; ctx.fillRect(x, y, w, h);
        ctx.globalAlpha = 1; ctx.strokeRect(x, y, w, h);
      }
    }

    // 屏幕空间标注
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.textAlign = 'center';
    if (z > 0.07) {
      // 节点类型与效果：拉得够近才写效果，远景只写名字
      ctx.font = '500 11px system-ui, -apple-system, "PingFang SC", sans-serif';
      for (const nd of world.nodes) {
        const nx = scrX(nd.x), ny = scrY(nd.y) + Math.max((nd.type.captureRadius || world.cfg.nodes.radius) * z * 0.35, 20) + 12;
        if (nx < -80 || nx > cam.vw + 80 || ny < -20 || ny > cam.vh + 20) continue;
        ctx.fillStyle = nd.owner >= 0 ? palette[nd.owner].color : '#8c98b4';
        ctx.globalAlpha = nd.owner >= 0 ? 0.95 : 0.7;
        const name = tr(nd.type.name) + (nd.value > 1 ? ` ×${nd.value}` : '');
        ctx.fillText(z > 0.22 ? `${name} · ${tr(nd.type.effect)}` : name, nx, ny);
      }
      ctx.globalAlpha = 1;
    }
    // 彗星预告：入口处倒计时；入口在画面外时贴着画面边缘、指向它的方向
    if (comet && cs < 0) {
      const n = Math.ceil(-cs / comet.speed);
      let sx = scrX(comet.ex), sy = scrY(comet.ey);
      const m = 56, cx = cam.vw / 2, cy = cam.vh / 2;
      const out = sx < m || sx > cam.vw - m || sy < m || sy > cam.vh - m;
      if (out) {
        const dx = sx - cx, dy = sy - cy, f = Math.min((cx - m) / Math.max(Math.abs(dx), 1), (cy - m) / Math.max(Math.abs(dy), 1));
        sx = cx + dx * f; sy = cy + dy * f;
        const a = Math.atan2(dy, dx);
        ctx.fillStyle = COMET.lane;
        ctx.globalAlpha = 0.85;
        ctx.beginPath();
        ctx.moveTo(sx + Math.cos(a) * 30, sy + Math.sin(a) * 30);
        ctx.lineTo(sx + Math.cos(a + 2.6) * 12 + Math.cos(a) * 18, sy + Math.sin(a + 2.6) * 12 + Math.sin(a) * 18);
        ctx.lineTo(sx + Math.cos(a - 2.6) * 12 + Math.cos(a) * 18, sy + Math.sin(a - 2.6) * 12 + Math.sin(a) * 18);
        ctx.closePath(); ctx.fill();
      }
      ctx.font = '700 15px system-ui, -apple-system, "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = COMET.coma;
      ctx.globalAlpha = 0.75 + 0.25 * Math.sin(time * 6);
      ctx.fillText(T.comet.eta(n), sx, out ? sy + 5 : sy - Math.max(comet.radius * 2 * z, 30) - 8);
      ctx.globalAlpha = 1;
    }
    for (const F of world.factions) {
      if (F.invader) continue;
      // 母星被毁后单位不再随星球公转，名字和流亡状态要跟着还在公转的星球本体（遗址）走
      const h = F.home, at = h.alive ? h : F.body;
      const hx = scrX(lerp(at.px, at.x)), hy = scrY(lerp(at.py, at.y));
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

  return {
    resize, setWorld, draw, backend: ctx.backend, canMesh,
    get meshOn() { return meshOn; },
    // 切换完整 3D 模型 / 几何图形；单位上缓存的模型在关掉时不会被读，再打开直接复用。
    // 画不了 3D 的后端（原生 Canvas 2D）什么也不做，也不改存下的偏好——否则在这里按一下 G，换回 WebGL 后就成了几何图形
    setMesh(on, persist = true) { if (!canMesh) return false; meshOn = !!on; if(persist)saveMeshPref(meshOn); return meshOn; },
  };
}
