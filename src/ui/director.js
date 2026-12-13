// 自动取景只读战局。选景、镜内跟踪、相机运动分别按决策时钟、渲染帧、真实时间更新。
import { UNIT_DEFS } from '../data/index.js';
import { orderPoint } from '../sim/ai/kit.js';
import { foe } from '../sim/relations.js';
import { T } from './i18n.js';
import { tr } from '../i18n/lang.js';

import { actionLines, aperture, clamp, composeFight, fit, unitWeight } from './framing.js';

const CELL = 600;
export const SHOT = {
  max: 1.04, cruise: 0.81, hero: 1.54, mobileHero: 1.08, debut: 1.44,
  heroEvery: 17, heroFor: 5.2, heroDelay: 6, clashVal: 44,
};
export const OPENING = { overviewHold: 3, vanguardHold: 5.2, window: 16, launchZoom: 0.76 };
export const FRAME = {
  zoomDead: 0.26, zoomConfirm: 1.2, zoomUrgent: 0.42, zoomRest: 3.2,
  zoomGlide: 1.65, deadzonePos: 0.055,
};
export const MOTION = { pullMax: 0.29, leadMax: 285, heroBias: 0.15 };
export const PICK = {
  every: 0.25, stronger: 1.48, hold: 5.4, tour: 15, revisit: 11,
  engagePreDist: 1450, fleetHold: 8,
};
export const HOLD = { min: 3, stable: 0.3, near: 0.085, zoomTol: 0.1, trackNear: 0.12, trackZoomTol: 0.16 };
export const WIDE = { hold: 4.2, detail: 31, gap: 1750, minVal: 14, max: 3, pad: 165 };
// 高潮时刻（母星、旗舰、复国、增援、超武、终局）分级参数
export const CLIMAX = {
  overPriority: 165,
  finalePriority: 152, finaleHold: 4.0,
  homeFallPriority: 146, homeAftermath: 4.0,
  homeSiegePriority: 136, homeHp: 0.32, homeHold: 4.2, homeCd: 14,
  flagFallPriority: 132, flagAftermath: 3.1,
  flagDangerPriority: 126, flagHp: 0.30, flagHold: 3.8, flagCd: 14,
  debutPriority: 120, debutProgress: 0.94, debutHold: 3.6, debutCd: 30, debutMemory: 6.5,
  exilePriority: 115, exileProgress: 0.74, exileUrgent: 5.0, exileHold: 3.8, exileCd: 14,
  superPriority: 108, superCd: 2.5, superHold: 3.3, superCdLock: 12,
  projPriority: 102, projEta: 2.6, projHold: 3.0,
  reinfPriority: 104, reinfLead: 3.2, reinfHold: 3.5, reinfCd: 18,
  // 彗星：闯进战场时跟拍一段；快撞上舰队时把彗核和舰队框进同一个画面（zoom 是桌面 / 手机的景别，彗发很大，比交战拉得远）
  cometPriority: 110, cometHold: 5.0, cometHitPriority: 124, cometHitHold: 4.4, cometHitEta: 3.0, cometHitValue: 8,
  cometZoom: 0.22, cometMobileZoom: 0.12, cometLead: 0.17,
  aftermathMemory: 3.4,  // 离屏大事件在队列里的保鲜秒数（待当前镜头停稳即接过去）
};


// 这一家的增援还有几秒跃迁进来（Infinity = 眼下不会来）。计时规则见 sim/systems/reinforce.js：
// 标准模式只有一条条件、每家一次；无间断模式几条条件各自计时，还要等冷却、且不能是场上最强
function reinfLeft(world, F, cond) {
  const R = F.reinforce;
  if (!world.endless) return cond && !R.done && R.since >= 0 ? (cond.hold || 0) - (world.time - R.since) : Infinity;
  if (!world.factions.some((E) => E.alive && E !== F && E.strength >= F.strength)) return Infinity;   // 场上最强的一方不来增援
  let soon = Infinity;
  for (const [id, c] of Object.entries(world.reinforce.conds)) if (R.since[id] >= 0) soon = Math.min(soon, (c.hold || 0) - (world.time - R.since[id]));
  return Math.max(soon, R.at + world.cfg.endless.cooldown - world.time);
}

export function createDirector(cam) {
  let world = null, n = 0;
  let heat = null, live = null, val = null, fmask = null, flagGrid = null, pre = null;
  const cueCd = new Map(), visited = new Map();
  let stableFor = 0, nextWide = 0, marchSq = null, composition = null;
  let opening = true, speed = 1, lines = [], hud = null, clean = false;
  let lastContact = -Infinity;
  let lastDeath = null, nextHero = 0, heldPartner = null, nextPartner = 0;
  let nextTour = 0, nextCue = 0, heroLast = null, shotType = 'overview';
  const zs = { goal: 0, dir: 0, pend: 0, rest: 0 };
  const pendingEvents = [];
  const st = {
    mode: 'auto', follow: null, hero: null, cue: null, wide: false, line: null,
    clock: 0, dwell: 0, arrived: true, cutAt: 0, pick: 0, label: '',
    fx: 0, fy: 0, tx: 0, ty: 0, tz: 0.2,
  };
  const compact = () => Math.min(cam.vw, cam.vh) <= 460;
  const readableFloor = () => compact() ? 0.29 : 0.31;
  const pad = () => compact() ? 52 : 100;
  const view = (detail = !!(st.hero || st.cue?.u)) => aperture(cam, world.sides, hud, clean, detail);
  const clampZ = z => cam.clampZoom ? cam.clampZoom(z) : z;
  const scale = () => 1 / Math.sqrt(1 + Math.max(0, speed - 1) * 0.34);
  const overview = () => Math.min(cam.vw, cam.vh) / (world.size * 1.02);
  const settled = (secs = HOLD.min) => st.arrived && st.dwell + 1e-6 >= secs;
  const distance = (f, z = cam.zoom) => Math.hypot((f.x - cam.x) / cam.vw, (f.y - cam.y) / cam.vh) * z;
  const screenDist = (a,b) => Math.hypot((a.x - b.x) / cam.vw, (a.y - b.y) / cam.vh) * cam.zoom;
  const here = () => ({ x: st.fx, y: st.fy });
  const resetZoom = () => { zs.goal = zs.dir = zs.pend = zs.rest = 0; };

  function clearScene() {
    st.hero = st.cue = st.line = composition = marchSq = heldPartner = null;
    st.wide = false;
    nextPartner = 0;
    resetZoom();
  }

  function setWorld(w) {
    world = w;
    n = Math.ceil(w.size / CELL);
    const len = n * n;
    heat = new Float32Array(len);
    live = new Float32Array(len);
    val = new Float32Array(len);
    fmask = new Uint16Array(len);
    flagGrid = new Uint8Array(len);
    pre = new Float32Array(len);
    cueCd.clear(); visited.clear(); pendingEvents.length = 0;
    clearScene();
    nextWide = 24; stableFor = nextCue = 0; nextTour = PICK.tour;
    opening = true; shotType = 'overview'; speed = 1; lines = []; lastContact = -Infinity;
    nextHero = SHOT.heroDelay; lastDeath = heroLast = null;
    st.mode = 'auto'; st.follow = null; st.clock = st.dwell = st.pick = st.cutAt = 0;
    st.arrived = true; st.label = T.shot.overview; st.fx = w.cx; st.fy = w.cy;
    cam.fit(w.size);
    st.tx = cam.x; st.ty = cam.y; st.tz = cam.zoom;
  }

  const cellIdx = (x, y) => {
    const cx = Math.min(n - 1, Math.max(0, Math.floor(x / CELL)));
    const cy = Math.min(n - 1, Math.max(0, Math.floor(y / CELL)));
    return cy * n + cx;
  };
  const addTo = (grid, x, y, v) => { grid[cellIdx(x, y)] += v; };
  const add = (x, y, v) => addTo(heat, x, y, v);
  const addPre = (x, y, v) => addTo(pre, x, y, v);


  // 每个剪接点只提交一次。主体、界面标题和跟踪状态在同一帧切换。
  function beginShot(f, label, type, opts = {}) {
    st.cutAt = st.clock; st.dwell = 0; st.arrived = false; stableFor = 0;
    shotType = type;
    resetZoom();
    st.tx = f.x; st.ty = f.y; st.tz = clampZ(f.z); st.label = label;
    st.fx = f.x; st.fy = f.y;
    cam.startTransition?.(f.x, f.y, st.tz, opts);
  }

  // 镜内只接受持续、同向的显著景别变化。不为一个擦边而过的小艇来回推拉。
  function blendZoom(z, dt) {
    const err = Math.log(z / st.tz);
    if (!zs.goal) {
      const urgent = err < -FRAME.zoomUrgent;
      if (Math.abs(err) < FRAME.zoomDead || (!urgent && st.clock < zs.rest)) {
        zs.pend = 0; return;
      }
      if (zs.dir !== Math.sign(err)) { zs.pend = 0; zs.dir = Math.sign(err); }
      zs.pend += dt;
      if (!urgent && zs.pend < FRAME.zoomConfirm) return;
      zs.goal = z;
    }
    const rem = Math.log(zs.goal / st.tz);
    st.tz *= Math.exp(clamp(rem * (1 - Math.exp(-dt * FRAME.zoomGlide)), -0.54 * dt, 0.42 * dt));
    if (Math.abs(rem) < 0.008) {
      st.tz = zs.goal; resetZoom(); zs.rest = st.clock + FRAME.zoomRest;
    }
  }

  // 屏幕空间软死区 + 平滑限速。即使在转场最后一帧阵型突然解散，也不会瞬移。
  function track(f, dt, subject = false) {
    const dx = f.x - st.tx, dy = f.y - st.ty;
    const z = Math.max(cam.zoom, st.tz);
    const d = Math.hypot(dx / cam.vw, dy / cam.vh) * z;
    const dead = subject ? 0.013 : FRAME.deadzonePos;
    const response = subject ? 5.4 : 1.55;
    const limit = cam.reducedMotion ? 0.30 : subject ? 0.59 : 0.34;
    if (d > dead) {
      const k = Math.min((d - dead) * (1 - Math.exp(-dt * response)), limit * dt) / d;
      st.tx += dx * k; st.ty += dy * k;
    }
    if (cam.inTransition) return;
    if (st.cue?.motion === 'pull') {
      // 只以入镜时的景别为基准，起落平坦，余韵不受通用缩放死区阻挡。
      const t = Math.min(1, st.dwell / 2.85);
      if (!cam.reducedMotion) st.tz = clampZ(st.cue.startZ * Math.exp(-MOTION.pullMax * t*t*(3-2*t)));
    } else blendZoom(clampZ(f.z), dt);
  }

  function trackFrame(dt) {
    if (!composition) return;
    const c = composition, pts = c.points.filter(p => p.alive !== false);
    if (!pts.length) return;
    const lead = c.sq ? travelLead(c.sq, c.cap) : null;
    if (c.sq && c.landmark && c.landmark.alive !== false) {
      // 远离出发点后，逐步把取景权交给船队。目的地靠近时再一起入画。
      const {x,y} = c.landmark;
      const dx = x - c.sq.cx, dy = y - c.sq.cy;
      if (c.departing && Math.hypot(dx,dy) > 1250) c.landmark = null;
      else pts.push({ x, y, radius: c.landmark.radius || 50 });
    }
    const screen = view(false);
    const f = fit(pts, screen, c.cap, c.pad, c.floor, lead);
    // 边缘舰船离队时，由镜头主角约束重心，防止包围框把画面带到两支舰队之间。
    if (c.line?.a.alive && c.line.b.alive) {
      const pair = fit([c.line.a,c.line.b],screen,c.cap,c.pad,c.floor);
      const z = Math.max(cam.zoom, f.z);
      const rx = screen.w * 0.14 / z, ry = screen.h * 0.14 / z;
      f.x = clamp(f.x,pair.x-rx,pair.x+rx);
      f.y = clamp(f.y,pair.y-ry,pair.y+ry);
    }
    track(f, dt, !!c.sq && speed < 4);
    if (st.line) {
      st.fx = (st.line.a.x + st.line.b.x) / 2;
      st.fy = (st.line.a.y + st.line.b.y) / 2;
    }
  }

  function pushPending(evt) {
    evt.at = world.time;
    const i = pendingEvents.findIndex(p => p.key === evt.key);
    if (i >= 0) pendingEvents[i] = evt;
    else pendingEvents.push(evt);
  }

  function upgradeInPlaceAftermath(x, y, hold, label, key) {
    if (st.mode !== 'auto' || cam.inTransition || shotType === 'over' ||
        distance({x,y}) > 0.42 || cam.zoom < 0.18) return false;
    clearScene();
    shotType = 'aftermath';
    st.cue = { key, kind: shotType, x, y, label, hold, motion: 'pull',
      startZ: cam.zoom, priority: CLIMAX.homeFallPriority };
    st.label = label; st.dwell = 0;
    st.fx = x; st.fy = y; st.tz = cam.zoom;
    cueCd.set(key, st.clock + 12);
    return true;
  }
  function onEvents(events) {
    if (!world || st.mode !== 'auto') return;
    for (const e of events) {
      switch (e.t) {
        case 'hit':
          add(e.x, e.y, e.d * (e.u.isHome ? 0.07 : e.u.def.flagship ? 0.05 : e.u.isStructure ? 0.04 : 0.02));
          break;
        case 'death':
          if ((!world.over || world.time <= world.endTime) && !e.u.doom && (!lastDeath || lastDeath.at !== world.time || unitWeight(e.u) > lastDeath.weight)) {
            lastDeath = { x: e.u.x, y: e.u.y, at: world.time, weight: unitWeight(e.u) };
          }
          add(e.u.x, e.u.y, e.u.isHome ? 450 : e.u.def.flagship ? 260 : e.u.prod ? 65 : 2 + e.u.value * 0.14);
          if (e.u.isHome) {
            const key = `homefall:${e.u.f}:${Math.floor(st.clock / 20)}`;
            if (!upgradeInPlaceAftermath(e.u.x, e.u.y, CLIMAX.homeAftermath, T.shot.fall, key)) {
              pushPending({
                key, priority: CLIMAX.homeFallPriority, hold: CLIMAX.homeAftermath,
                expires: st.clock + CLIMAX.aftermathMemory,
                x: e.u.x, y: e.u.y, zoom: Math.max(readableFloor() * 1.4, 0.52),
                u: null, t: null, label: T.shot.fall, motion: 'pull', kind: 'aftermath', curve: 'brisk',
              });
            }
          } else if (e.u.def.flagship) {
            const key = `flagfall:${e.u.id}`;
            const lbl = T.shot.hero(tr(e.u.def.name));
            if (!upgradeInPlaceAftermath(e.u.x, e.u.y, CLIMAX.flagAftermath, lbl, key)) {
              pushPending({
                key, priority: CLIMAX.flagFallPriority, hold: CLIMAX.flagAftermath,
                expires: st.clock + CLIMAX.aftermathMemory,
                x: e.u.x, y: e.u.y, zoom: Math.max(readableFloor() * 1.6, 0.62),
                u: null, t: null, label: lbl, motion: 'pull', kind: 'aftermath', curve: 'brisk',
              });
            }
          }
          break;
        case 'impact':
          add(e.x, e.y, e.sup ? 18 : 0.35);
          break;
        case 'fire':
          add(e.x, e.y, e.sup ? 16 : 0.45);
          break;
        case 'built':
          if (e.u.def.flagship) {
            add(e.u.x, e.u.y, 120);
            const debutKey = `debut:${e.u.f}:${e.u.defId}`;
            // 若镜头此刻正好在守候船台下线，无缝原地移交主角给新旗舰，一镜到底跟它出坞
            if (st.cue && st.cue.kind === 'debutPre' && st.cue.key === debutKey) {
              st.cue.u = e.u;
              st.cue.kind = 'debut';
              st.cue.x = e.u.x; st.cue.y = e.u.y;
              st.cue.hold = Math.max(st.cue.hold, st.dwell + 2.8);
            } else {
              pushPending({
                key: debutKey,
                priority: CLIMAX.debutPriority,
                hold: CLIMAX.debutHold,
                expires: st.clock + CLIMAX.debutMemory,
                x: e.u.x, y: e.u.y,
                zoom: compact() ? SHOT.mobileHero : SHOT.debut,
                u: e.u, t: null,
                label: T.shot.debut(tr(e.u.def.name)),
                motion: 'push', kind: 'debut', curve: 'cinema',
              });
            }
          }
          break;
        case 'node':
          add(e.n.x, e.n.y, 3);
          break;
        case 'reinforce':
          if (st.cue?.key === `reinf:${e.f}`) {
            Object.assign(st.cue, { x: e.x, y: e.y, units: e.units, hold: Math.max(st.cue.hold, st.dwell + 2.5) });
          }
          add(e.x, e.y, 140);
          pushPending({
            key: `reinf:${e.f}`, units: e.units,
            priority: CLIMAX.reinfPriority + 2,
            hold: CLIMAX.reinfHold,
            expires: st.clock + 4.5,
            x: e.x, y: e.y, zoom: 0.56,
            u: null, t: null, label: T.shot.reinforce,
            motion: 'push', kind: 'reinforce', curve: 'cinema',
          });
          break;
        case 'exile':
          add(e.x, e.y, 320);
          break;
        case 'swAim':
        case 'swFire': {
          const key = `sw:${e.f}`;
          const fired = e.t === 'swFire';
          const point = { x: e.tx, y: e.ty };
          const cue = {
            ...point, key, priority: 147, kind: 'impact', label: T.shot.superweapon,
            zoom: 0.53, motion: 'battle', curve: 'brisk', u: null,
            home: e.mode === 'base' ? world.factions[e.to]?.home : null,
            sq: fired ? null : e.sq, hold: 3.8, until: world.time + (e.secs || e.hitIn || 0) + 1.65,
            expires: st.clock + (fired ? 1.25 : e.secs),
          };
          add(point.x, point.y, 500);
          if (st.cue?.key === key) Object.assign(st.cue, cue);
          else pushPending(cue);
          break;
        }
        // 终局机制：入侵部队跃迁登场、星核升起与被夺取
        case 'invWave':
        case 'invRift':
        case 'invReveal':
        case 'coreRise':
        case 'coreSeized': {
          const x = e.tx ?? e.x, y = e.ty ?? e.y, big = e.t === 'coreSeized' || (e.t === 'invRift' && e.main);
          add(x, y, big ? 500 : 200);
          pushPending({
            key: `eg:${e.t}:${Math.round(x)}:${Math.floor(st.clock / 10)}`,
            priority: e.main ? 148 : big ? 137 : 114, units: e.units,
            hold: CLIMAX.reinfHold + (big ? 2 : 0),
            expires: st.clock + 4.5,
            x, y, zoom: e.t === 'invRift' ? (e.main ? 0.22 : 0.32) : e.t === 'invReveal' ? (e.main ? 0.3 : 0.42) : e.t === 'coreRise' ? 0.4 : big ? 0.42 : 0.5,
            u: null, t: null, label: e.t === 'invRift' || e.t === 'invReveal' ? T.shot.rift : e.t === 'invWave' ? T.shot.invasion : T.shot.core,
            motion: 'push', kind: 'reinforce', curve: 'cinema',
          });
          break;
        }
        case 'cometEnter':
          add(e.c.ex, e.c.ey, 120);
          pushPending({
            key: `comet:${e.c.id}`,
            priority: CLIMAX.cometPriority,
            hold: CLIMAX.cometHold,
            expires: st.clock + 3,
            x: e.c.ex, y: e.c.ey, zoom: compact() ? CLIMAX.cometMobileZoom : CLIMAX.cometZoom,
            u: null, t: null, label: T.shot.comet, comet: e.c,
            motion: 'push', kind: 'comet', curve: 'cinema',
          });
          break;
        // 流星雨进场：镜头拉远，对着雨带中段（陨石最密、穿过舰船最多的一段）跟拍一会儿
        case 'showerEnter': {
          const s = e.s, x = s.ex + s.dx * s.len * 0.5, y = s.ey + s.dy * s.len * 0.5;
          add(x, y, 120);
          pushPending({
            key: `shower:${s.id}`, shower: s,
            priority: CLIMAX.cometPriority,
            hold: CLIMAX.cometHold,
            expires: st.clock + 3,
            x, y, zoom: compact() ? CLIMAX.cometMobileZoom : CLIMAX.cometZoom,
            u: null, t: null, label: T.shot.shower,
            motion: 'push', kind: 'shower', curve: 'cinema',
          });
          break;
        }
        case 'meteorHit':
          if (e.u) add(e.x, e.y, e.u.alive ? 8 : 40 + unitWeight(e.u) * 10);
          break;
        case 'cometHit':
          add(e.x, e.y, e.killed ? 60 + unitWeight(e.u) * 12 : 30);
          break;
        case 'cometRock':
          add(e.x, e.y, 25);
          break;
        case 'rockBreak':
          add(e.x, e.y, 8 + e.r / 8);
          break;
        case 'restored':
          add(e.x, e.y, 240);
          pushPending({
            key: `restored:${e.f}:${Math.floor(st.clock / 20)}`,
            priority: CLIMAX.exilePriority + 6,
            hold: CLIMAX.exileHold,
            expires: st.clock + 4.0,
            x: e.x, y: e.y, zoom: 0.58,
            u: null, t: null, label: T.shot.exile,
            motion: 'pull', kind: 'aftermath', curve: 'cinema',
          });
          break;
      }
    }
  }

  function decay(simDt) {
    const k = Math.exp(-simDt / 5);
    for (let i = 0; i < heat.length; i++) heat[i] *= k;
  }

  // ── 战场热度与价值评估 ──────────────────────────────────────

  function countLive() {
    live.fill(0);
    val.fill(0);
    fmask.fill(0);
    flagGrid.fill(0);
    for (const u of world.units) {
      if (!u.alive) continue;
      const hitRecent = world.time - u.lastHit < 3;
      let firingNow = false;
      if (!hitRecent && u.mounts) {
        for (let i = 0; i < u.mounts.length; i++) {
          const m = u.mounts[i];
          if (m.tgt?.alive && m.w.kind !== 'pd' && m.cd > m.w.cd * 0.45) { firingNow = true; break; }
        }
      }
      if (!hitRecent && !firingNow) continue;
      const idx = cellIdx(u.x, u.y);
      const act = hitRecent ? 1 : 0.45;
      live[idx] += (u.isStructure ? 0.5 : 1) * act;
      val[idx] += unitWeight(u) * act;
      fmask[idx] |= 1 << (u.f & 15);
      if (u.def.flagship) flagGrid[idx] = 1;
    }
  }

  function around(cx, cy) {
    let s = 0, mask = 0, hasFlag = 0;
    for (let y = Math.max(0, cy - 1); y <= Math.min(n - 1, cy + 1); y++) {
      for (let x = Math.max(0, cx - 1); x <= Math.min(n - 1, cx + 1); x++) {
        const i = y * n + x;
        const w = x === cx && y === cy ? 1 : 0.5;
        s += (Math.min(65, Math.sqrt(heat[i]) * 3) + live[i] * 3.4 + val[i] * 1.5 + pre[i] * 0.42) * w;
        mask |= fmask[i];
        hasFlag |= flagGrid[i];
      }
    }
    if (hasFlag) s += 32;
    if (mask & (mask - 1)) s *= 1.18;
    return s;
  }

  function localValue(cx, cy) {
    let v = 0;
    for (let y = Math.max(0, cy - 1); y <= Math.min(n - 1, cy + 1); y++) {
      for (let x = Math.max(0, cx - 1); x <= Math.min(n - 1, cx + 1); x++) v += val[y * n + x];
    }
    return v;
  }

  // ── 高潮预判与待切事件评估 ──────────────────────────────────

  function anticipate() {
    pre.fill(0);
    let bestCue = null;
    const wantCue = (cue) => {
      if ((cueCd.get(cue.key) || 0) > st.clock || st.cue?.key === cue.key) return;
      if (cue.priority < 125 && st.clock < nextCue) return;
      if (cue.kind === 'comet' && (cue.comet.len-cue.comet.s)/cue.comet.speed < 2.5*speed) return;
      if (speed >= 4 && cue.priority < 125 && !cue.units && cue.kind !== 'super') return;
      if (!bestCue || cue.priority > bestCue.priority) bestCue = cue;
    };

    // 0. 尚未过期的离屏高潮记忆（旗舰刚下线、旗舰刚击毁、母星刚陷落、援军刚抵达）
    let keep = 0;
    for (let i = 0; i < pendingEvents.length; i++) {
      const p = pendingEvents[i];
      if (p.expires <= st.clock || world.time - p.at > (p.kind === 'debut' ? 7 : 4.5)) continue;
      if (p.until && world.time > p.until) continue;
      if (p.comet && (world.comet !== p.comet || p.comet.phase !== 'pass')) continue;
      if (p.shower && world.shower !== p.shower) continue;
      if (p.kind === 'aftermath' && world.time - p.at > 1.5) continue;
      if (p.kind === 'debut' && p.u && !p.u.alive) continue;
      pendingEvents[keep++] = p;
      wantCue(p);
    }
    pendingEvents.length = keep;

    // 1. 旗舰濒危、主炮蓄能、旗舰即将下线
    for (const u of world.units) {
      if (!u.alive || u.building) continue;
      if (u.def.flagship) {
        if (u.hp < u.maxHp * CLIMAX.flagHp && world.time - u.lastHit < 4.5) {
          addPre(u.x, u.y, 180);
          wantCue({
            key: `flagdanger:${u.id}`,
            priority: CLIMAX.flagDangerPriority,
            hold: CLIMAX.flagHold,
            x: u.x, y: u.y, zoom: 0.72,
            u, t: null, label: T.shot.hero(tr(u.def.name)),
            motion: 'push', kind: 'siege', curve: 'brisk',
          });
        }
      }
      if (u.mounts) {
        for (let i = 0; i < u.mounts.length; i++) {
          const m = u.mounts[i];
          if (!m.w.super || !m.tgt || !m.tgt.alive || m.cd > CLIMAX.superCd) continue;
          const d = Math.hypot(m.tgt.x - u.x, m.tgt.y - u.y) - (m.tgt.radius || 0);
          if (d > m.w.range * 1.05) continue;
          const urg = 1 - Math.max(0, m.cd) / CLIMAX.superCd;
          addPre(u.x, u.y, 50 + 85 * urg);
          addPre(m.tgt.x, m.tgt.y, 40 + 65 * urg);
          wantCue({
            key: `sup:${u.id}`,
            priority: CLIMAX.superPriority + urg * 14,
            hold: CLIMAX.superHold,
            x: u.x, y: u.y, zoom: compact() ? SHOT.mobileHero : 0.88,
            u, t: m.tgt, label: T.shot.hero(tr(u.def.name)),
            motion: 'push', kind: 'super', curve: 'cinema',
          });
        }
      }
      if (u.prod && !world.finale) {
        for (const s of u.prod.slots) {
          if (s.hull && s.progress >= CLIMAX.debutProgress && UNIT_DEFS[s.hull]?.limit === 1) {
            addPre(u.x, u.y, 90);
            wantCue({
              key: `debut:${u.f}:${s.hull}`,
              priority: CLIMAX.debutPriority - 4,
              hold: CLIMAX.debutHold,
              x: u.x, y: u.y, zoom: compact() ? SHOT.mobileHero : SHOT.debut,
              u, t: null, label: T.shot.debut(tr(UNIT_DEFS[s.hull].name)),
              motion: 'push', kind: 'debutPre', curve: 'cinema',
            });
          }
        }
      }
    }

    // 2. 旗舰超级弹体（灭世鱼雷 / 新星主炮弹）即将命中
    for (const p of world.projectiles) {
      if (!p.alive || !p.w.super || !p.tgt || !p.tgt.alive) continue;
      const d = Math.hypot(p.tgt.x - p.x, p.tgt.y - p.y);
      const spd = Math.max(120, Math.hypot(p.vx, p.vy));
      const eta = d / spd;
      if (eta <= CLIMAX.projEta) {
        addPre(p.tgt.x, p.tgt.y, 95 + (1 - eta / CLIMAX.projEta) * 75);
        wantCue({
          key: `proj:${p.id}`,
          priority: CLIMAX.projPriority,
          hold: CLIMAX.projHold,
          x: p.tgt.x, y: p.tgt.y, zoom: 0.78,
          u: p.tgt, t: null, label: T.shot.clash,
          motion: 'pull', kind: 'impact', curve: 'brisk',
        });
      }
    }

    // 3. 母星濒危、流亡复国关键节点、增援即将跃迁
    const rc = world.cfg.reinforce, cond = world.reinforce?.cond;
    for (const F of world.factions) {
      if (!F.alive) continue;
      if (F.home && F.home.alive && F.home.hp < F.home.maxHp * CLIMAX.homeHp && world.time - F.home.lastHit < 5.5) {
        addPre(F.home.x, F.home.y, 240);
        wantCue({
          key: `home:${F.idx}`,
          priority: CLIMAX.homeSiegePriority + (1 - F.home.hp / F.home.maxHp) * 10,
          hold: CLIMAX.homeHold,
          x: F.home.x, y: F.home.y, zoom: 0.62,
          u: F.home, t: null, label: T.shot.siege,
          motion: 'battle', kind: 'siege', curve: 'brisk',
        });
      }
      if (F.exile && !F.exile.failed) {
        const X = F.exile, h = F.body;
        const nearRestore = X.progress >= CLIMAX.exileProgress;
        const nearFall = X.until - world.time <= CLIMAX.exileUrgent && X.progress <= 0.15;
        if (nearRestore || nearFall || X.contested) {
          addPre(h.x, h.y, nearRestore || nearFall ? 170 : 85);
          if (nearRestore || nearFall) {
            wantCue({
              key: `exile:${F.idx}`,
              priority: CLIMAX.exilePriority,
              hold: CLIMAX.exileHold,
              x: h.x, y: h.y, home: h, zoom: 0.62,
              u: null, t: null, label: T.shot.exile,
              motion: 'battle', kind: 'exile', curve: 'cinema',
            });
          }
        }
      }
      const left = rc && !F.invader && F.reinforce ? reinfLeft(world, F, cond) : Infinity;
      if (left <= CLIMAX.reinfLead) {
        const dx = F.home.x - world.cx, dy = F.home.y - world.cy, d = Math.hypot(dx, dy) || 1;
        const wx = F.home.x + (dx / d) * rc.spawnDist, wy = F.home.y + (dy / d) * rc.spawnDist;
        addPre(wx, wy, 130);
        wantCue({
          key: `reinf:${F.idx}`,
          priority: CLIMAX.reinfPriority,
          hold: CLIMAX.reinfHold,
          x: wx, y: wy, zoom: 0.58,
          u: null, t: null, label: T.shot.reinforce,
          motion: 'push', kind: 'reinforce', curve: 'cinema',
        });
      }
    }

    // 3.5 彗星快撞上舰队：彗核与前方航道上的单位同框
    const k = world.comet;
    if (k && k.phase === 'pass') {
      addPre(k.x, k.y, 50);
      let val = 0, sx = 0, sy = 0;
      for (const u of world.units) {
        if (!u.alive || u.isHome) continue;
        const rx = u.x - k.x, ry = u.y - k.y, ahead = rx * k.dx + ry * k.dy;
        if (ahead < 0 || ahead > k.speed * CLIMAX.cometHitEta || Math.abs(ry * k.dx - rx * k.dy) > k.radius + 250) continue;
        const w = unitWeight(u);
        val += w; sx += u.x * w; sy += u.y * w;
      }
      if (val >= CLIMAX.cometHitValue) {
        addPre(sx / val, sy / val, 60 + val * 4);
        wantCue({
          key: `cometHit:${k.id}`,
          priority: CLIMAX.cometHitPriority,
          hold: CLIMAX.cometHitHold,
          x: sx / val, y: sy / val, zoom: compact() ? CLIMAX.cometMobileZoom : CLIMAX.cometZoom,
          u: null, t: null, label: T.shot.comet, comet: k, aim: true,
          motion: 'push', kind: 'comet', curve: 'brisk',
        });
      }
    }

    // 星核即将被占满时，优先把控制圈和争夺者留在画面内。
    const core = world.core;
    if (core?.phase === 'open' && core.holder >= 0 && core.prog[core.holder] > 0.93) {
      wantCue({ key: 'coreFinish', priority: 149, hold: 5.2, x: core.x, y: core.y,
        zoom: 0.49, kind: 'core', motion: 'battle', label: T.shot.core });
    }

    // 4. 终局决战开幕：宏大拉远总览全军合围（每局一次）
    if (world.finale && !cueCd.has('finale') && world.time < world.cfg.finale.startAt + 9) {
      wantCue({
        key: 'finale',
        priority: CLIMAX.finalePriority,
        hold: CLIMAX.finaleHold,
        x: world.cx, y: world.cy, zoom: overview(),
        u: null, t: null, label: T.shot.finale,
        motion: 'overview', kind: 'finale', curve: 'gentle',
      });
    }

    // 5. 编队逼近敌方母星 / 设施，以及两支敌对编队即将正面接战
    const act = [];
    for (const sq of world.squads) {
      if (sq.dead || !sq.members.length || sq.str < 60) continue;
      act.push(sq);
      const u = sq.order?.unit;
      if (u && u.alive && foe(world, u.f, sq.f)) {
        const d = Math.hypot(u.x - sq.cx, u.y - sq.cy);
        if (d < 1650) {
          const mult = u.isHome ? 2.4 : u.prod ? 1.5 : 1.15;
          addPre(sq.cx * 0.4 + u.x * 0.6, sq.cy * 0.4 + u.y * 0.6, Math.min(90, sq.str * 0.04) * mult * (1 - d / 1650));
        }
      }
    }
    for (let i = 0; i < act.length; i++) {
      const a = act[i];
      for (let j = i + 1; j < act.length; j++) {
        const b = act[j];
        if (!foe(world, a.f, b.f)) continue;
        const d = Math.hypot(b.cx - a.cx, b.cy - a.cy);
        if (d < PICK.engagePreDist) {
          const tot = a.str + b.str || 1;
          addPre(
            (a.cx * a.str + b.cx * b.str) / tot,
            (a.cy * a.str + b.cy * b.str) / tot,
            Math.min(100, Math.min(a.str, b.str) * 0.065) * (1 - d / PICK.engagePreDist),
          );
        }
      }
    }

    // 6. 仅真正激烈争夺中的战略节点（contested）才计入交战预告，和平占点绝不误报为交战
    for (const nd of world.nodes) {
      if (!nd.contested) continue;
      const hi = nd.type.structure || (nd.type.income || 0) > 1.1 ? 1.8 : 1;
      addPre(nd.x, nd.y, 40 * hi);
    }

    return bestCue;
  }


  // 特写锁定一条关系。优先把对手放在同一镜头，实在放不下才沿视线留白。
  function portrait(u, partner = null, debut = false) {
    if (!debut && !partner && !heldPartner?.alive && st.clock >= nextPartner) {
      let best = -1;
      heldPartner = null;
      for (const l of lines) {
        const p = l.a === u ? l.b : l.b === u ? l.a : null;
        if (!p?.alive) continue;
        const score = l.score * (l.a === u ? 1.25 : 1) / (1 + Math.hypot(u.x-p.x, u.y-p.y) / 750);
        if (score > best) { best = score; heldPartner = p; }
      }
      nextPartner = st.clock + (heldPartner ? 2.8 : 0.4);
    }
    const p = debut ? null : partner || heldPartner;
    const screen = view(true);
    const cap = (compact() ? SHOT.mobileHero : debut ? SHOT.debut : SHOT.hero) * scale() * (clean ? 1.32 : 1);
    const drift = { x: (u.vx || 0) * 0.52, y: (u.vy || 0) * 0.52 };
    if (p?.alive) {
      const pair = fit([u, p], screen, cap, compact() ? 32 : 68, 0, drift);
      if (pair.z >= (compact() ? 0.29 : clean ? 0.82 : 0.57) * scale()) {
        // 镜头实际倍率尚未跟上时也要把主角留在安全框内。
        const z = st.hero === u || st.cue?.u === u ? Math.max(cam.zoom, pair.z) : pair.z;
        const x = u.x-screen.dx/z, y = u.y-screen.dy/z;
        const rx = screen.w*0.31/z, ry = screen.h*0.31/z;
        pair.x = clamp(pair.x,x-rx,x+rx); pair.y = clamp(pair.y,y-ry,y+ry);
        return pair;
      }
      const dx = p.x-u.x, dy = p.y-u.y;
      const k = MOTION.heroBias / Math.max(0.001, cap * Math.hypot(dx / screen.w, dy / screen.h));
      drift.x += dx * k; drift.y += dy * k;
    }
    return fit([u], screen, cap, compact() ? 55 : 118, 0, drift);
  }

  function cueFrame(c) {
    if (c.kind === 'finale') return { x: world.cx, y: world.cy, z: overview() };
    if (c.kind === 'comet') {
      const k = c.comet;
      const s = Math.min(k.len, (world.time - k.t0) * k.speed);
      const head = { x: k.ex + k.dx * s, y: k.ey + k.dy * s, radius: k.radius * 1.6 };
      const screen = view(false);
      const z = Math.min(c.zoom * 1.23, Math.min(screen.w, screen.h) / (k.radius * 6.8));
      const lead = Math.min(1100, CLIMAX.cometLead / Math.hypot(k.dx / screen.w, k.dy / screen.h) / z);
      const pts = [head];
      if (c.aim && (c.x-head.x)*k.dx + (c.y-head.y)*k.dy > -350) pts.push(c);
      return fit(pts, screen, z, 90, 0, { x: k.dx * lead, y: k.dy * lead });
    }
    if (c.kind === 'shower') {
      const s = c.shower;
      const velocities = world.cfg.meteor.speed;
      const v = (velocities[0]+velocities[1])*0.5;
      const d = clamp((world.time - s.t0 - s.dur * 0.28 + 0.65) * v, s.len * 0.14, s.len * 0.83);
      return fit([{ x: s.ex + s.dx*d, y: s.ey + s.dy*d }], view(false), compact() ? 0.15 : 0.28, 180);
    }
    if (c.u?.alive) {
      if (c.kind === 'debut' || c.kind === 'debutPre') return portrait(c.u, null, true);
      if (c.kind === 'super') return portrait(c.u, c.t?.alive ? c.t : null);
      if (c.kind === 'siege' && !c.u.isHome) return portrait(c.u);
    }
    const anchor = c.home || (c.u?.alive ? c.u : c);
    const pts = [anchor];
    const screen = view();
    const cap = c.zoom * Math.max(0.62, scale());
    if (c.sq && !c.sq.dead && c.sq.members.length) pts.push({ x: c.sq.cx, y: c.sq.cy, radius: 65 });
    if (c.kind === 'siege' || c.kind === 'core' || c.kind === 'impact' || c.kind === 'exile') {
      // 周围的舰船作为景深参照，爆心或母星始终占据中心区域。
      const nearby = c.nearby || [];
      if (world.time >= (c.refreshAt || 0)) {
        nearby.length = 0;
        for (const l of lines) {
          if (Math.hypot(l.x - anchor.x, l.y - anchor.y) > 540) continue;
          nearby.push(l.a,l.b);
          if (nearby.length >= 20) break;
        }
        c.nearby = nearby; c.refreshAt = world.time + 0.65;
      }
      for (const p of nearby) if (p.alive && Math.hypot(p.x-anchor.x,p.y-anchor.y)<850) pts.push(p);
    }
    if (c.units) {
      for (const u of c.units) if (u.alive && Math.hypot(u.x-c.x,u.y-c.y)<1000) pts.push(u);
    }
    const f = fit(pts, screen, cap, pad());
    const limit = c.kind === 'aftermath' || c.kind === 'over' ? 0.05 : 0.24;
    const base = fit([anchor], screen, cap, pad());
    f.z = Math.max(Math.min(cap, 0.21), f.z);
    const mx = screen.w * limit / f.z, my = screen.h * limit / f.z;
    f.x = clamp(f.x, base.x - mx, base.x + mx);
    f.y = clamp(f.y, base.y - my, base.y + my);
    return f;
  }

  function showCue(cue) {
    clearScene();
    opening = false;
    const c = st.cue = { ...cue };
    const f = cueFrame(c);
    c.startZ = clampZ(f.z);
    const same = distance(f) < 0.18 && Math.abs(Math.log(f.z / cam.zoom)) < 0.27;
    if (same) {
      // 已经守在现场就让动作自然接续，不重播一次转场。
      st.dwell = 0; shotType = c.kind; st.label = c.label;
      c.startZ = st.tz;
    } else beginShot(f, c.label, c.kind, { curve: c.curve, cut: c.kind === 'over' && distance(f) > 0.35 });
    const cd = c.kind.startsWith('debut') ? CLIMAX.debutCd : c.kind === 'reinforce' ? CLIMAX.reinfCd
      : c.kind === 'siege' ? (c.u?.isHome ? CLIMAX.homeCd : CLIMAX.flagCd)
      : c.kind === 'exile' ? CLIMAX.exileCd : c.kind === 'super' ? CLIMAX.superCdLock : 12;
    cueCd.set(c.key, st.clock + cd);
    nextCue = st.clock + 8.5;
    nextWide = Math.max(nextWide, st.clock + 10);
    nextHero = st.clock + 10;
  }

  function finish() {
    // 收在真正决定胜负的地点。死亡后仍在移动的遗址或旧败方母星并不总是终局。
    const winner = world.factions[world.winner];
    const end = world.endHow === 'core' ? world.core
      : lastDeath && world.endTime - lastDeath.at < 0.8 ? lastDeath
      : winner?.home?.alive ? winner.home : here();
    showCue({ key: 'over', priority: CLIMAX.overPriority, hold: Infinity, kind: 'over',
      x: end.x, y: end.y, zoom: world.endHow === 'core' ? 0.48 : 0.68,
      motion: 'pull', label: T.shot.finale, curve: 'brisk' });
  }

  // 行军按相对速度预测最近会合点；平行或已经交错远离的编队不当作迎面相遇。
  const dest = { x: 0, y: 0 };
  function course(sq) {
    let vx = 0, vy = 0, count = 0;
    for (const u of sq.members) if (u.alive) {
      vx += u.vx; vy += u.vy; count++;
    }
    return { x: vx / Math.max(1,count), y: vy / Math.max(1,count) };
  }

  function travelLead(sq, z) {
    const v = course(sq), screen = view(false);
    const k = Math.min(1.25, MOTION.leadMax / Math.max(1, Math.hypot(v.x,v.y)),
      0.135 / Math.max(0.001, Math.hypot(v.x/screen.w,v.y/screen.h) * z));
    return { x: v.x * k, y: v.y * k };
  }

  function march(launch) {
    const squads = world.squads.filter(sq => !sq.dead && sq.members.length && sq.role === 'strike');
    let best = null, score = -Infinity, pair = null;
    const velocity = squads.map(course);
    for (let i=0; i<squads.length; i++) {
      const a = squads[i], v = velocity[i];
      let points = a.str + 0.55 * Math.hypot(v.x, v.y);
      if (a.members.some(u => u.def.flagship)) points *= 1.6;
      if (a.order) {
        orderPoint(a, dest);
        const d = Math.hypot(dest.x-a.cx,dest.y-a.cy);
        points *= a.order.unit?.isHome ? 1.5 : 1 + 0.35 * clamp(1-d/2400,0,1);
      }
      if (!launch && a === marchSq && !settled(PICK.fleetHold)) points *= 2.5;
      if (points > score) { best = a; score = points; }
      if (launch) continue;
      for (let j=i+1; j<squads.length; j++) {
        const b = squads[j];
        if (!foe(world,a.f,b.f)) continue;
        const dx = b.cx-a.cx, dy = b.cy-a.cy, vx = v.x-velocity[j].x, vy = v.y-velocity[j].y;
        const t = (dx*vx+dy*vy) / Math.max(1,vx*vx+vy*vy);
        if (t <= 0 || t > 8 || Math.hypot(dx-vx*t,dy-vy*t)>800) continue;
        const rank = (a.str+b.str+150)/(1+t*0.18);
        if (!pair || rank > pair.rank) pair = {a,b,rank};
      }
    }
    if (!best) {
      if (shotType !== 'overview') {
        clearScene();
        beginShot({ x: world.cx, y: world.cy, z: overview() }, T.shot.overview, 'overview');
      }
      return;
    }
    const screen = view(false), floor = speed >= 4 ? 0.205 : readableFloor() * 0.92;
    const cap = speed >= 4 ? 0.26 : Math.max(floor, scale() * (launch ? OPENING.launchZoom : SHOT.cruise * (clean ? 1.46 : 1)));
    let points = best.members.filter(u => u.alive), lead = best;
    if (pair) {
      const group = [...pair.a.members, ...pair.b.members].filter(u => u.alive);
      if (group.length && fit(group, screen, cap, pad()).z >= floor) {
        points = group; lead = null; best = pair.a;
      }
    }
    if (!points.length) return;
    let landmark = null;
    if (lead && speed <= 2) {
      const home = world.factions[best.f]?.home;
      const goal = launch ? home : best.order?.node || best.order?.unit;
      if (goal && goal.alive !== false && fit([...points, goal], screen, cap, pad()).z >= floor * 1.1) {
        landmark = goal;
      }
    }
    if (fit(points, screen, cap, pad()).z < floor) {
      const center = { x:best.cx, y:best.cy };
      points.sort((a,b) => screenDist(a,center)-screenDist(b,center));
      points = points.filter((p,i) => !i || (Math.abs(p.x-center.x)*floor < screen.w*0.44 &&
        Math.abs(p.y-center.y)*floor < screen.h*0.44));
    }
    const f = fit(landmark ? [...points, landmark] : points, screen, cap, pad(), floor, lead && travelLead(lead, cap));
    const same = marchSq === best && shotType === 'fleet' && distance(f)<0.48;
    if (!same) clearScene();
    composition = { points, sq: lead, cap, floor, pad: pad(), landmark, departing: launch };
    marchSq = best;
    if (!same) beginShot(f, T.shot.fleet, 'fleet', { establish: launch, duration: launch ? 2.7 : undefined });
  }

  function fronts() {
    // 格子只汇总相邻战线，最后的焦点永远落在真实动作上。
    const zones = new Map();
    for (const l of lines) {
      const i = cellIdx(l.x,l.y);
      let z = zones.get(i);
      if (!z) {
        const cx = i % n, cy = Math.floor(i/n);
        z = { i, line: l, score: around(cx,cy), value: localValue(cx,cy) };
        zones.set(i,z);
      }
      // 倍速很高时，固定目标附近的冲突更可能在数秒后仍留在场内。
      z.score += l.score * (speed >= 4 && (l.a.isStructure || l.b.isStructure) ? 4 : 2);
      if (l.score > z.line.score) z.line = l;
    }
    const list = [];
    for (const z of [...zones.values()].sort((a,b) => b.score - a.score)) {
      if (list.every(o => Math.hypot(z.line.x-o.line.x,z.line.y-o.line.y)>720)) list.push(z);
      if (list.length === 8) break;
    }
    return list;
  }

  function establishFronts(list) {
    if (st.clock < nextWide || compact() || speed > 2 || list.length < 2) return false;
    const a = list[0];
    if (a.value < WIDE.minVal) return false;
    const cover = [a];
    for (const b of list.slice(1)) {
      if (b.score < a.score*0.68 || cover.length >= WIDE.max) break;
      if (b.value >= WIDE.minVal && cover.every(p => Math.hypot(p.line.x-b.line.x,p.line.y-b.line.y)>WIDE.gap)) cover.push(b);
    }
    if (cover.length < 2) return false;
    const points = cover.flatMap(o => [o.line.a,o.line.b]);
    const f = fit(points, view(false), 0.39, WIDE.pad);
    if (f.z < 0.202 || (cam.zoom < 0.44 && distance(f)<0.3)) return false;
    clearScene();
    st.wide = true;
    composition = { points, cap: 0.39, pad: WIDE.pad, floor: 0.2 };
    beginShot(f, T.shot.fronts, 'wide');
    nextWide = st.clock + WIDE.detail;
    return true;
  }

  function battle(list) {
    let pick = list[0];
    const current = list.find(z => distance(z.line) < 0.47);
    if (current && !st.wide) {
      const tour = st.clock > nextTour && settled(PICK.hold);
      const alternative = list.find(z => z !== current && (visited.get(z.i) || 0) <= st.clock &&
        Math.hypot(z.line.x-current.line.x,z.line.y-current.line.y) > 1250);
      pick = alternative && ((tour && alternative.score > current.score * 0.78) ||
        (settled(PICK.hold) && alternative.score > current.score * PICK.stronger + 15)) ? alternative : current;
      if (pick !== current) {
        const i = current.i;
        for (let k=-1;k<=1;k++) for (let j=-1;j<=1;j++) visited.set(i+k*n+j,st.clock+PICK.revisit);
      }
    }
    const local = distance(pick.line) < 0.48 && !st.wide;
    const same = local && shotType === 'battle';
    const locked = same && st.line?.a.alive && st.line?.b.alive && distance(st.line.a)<0.48 &&
      distance(st.line.b)<0.48 && lines.some(l=>l.a===st.line.a && l.b===st.line.b);
    if (locked && st.clock < composition.until) return;
    const f = composeFight(lines, view(false), pick.line, {
      cap: speed >= 4 ? 0.35 : SHOT.max * scale() * (clean ? 1.25 : 1),
      floor: speed >= 4 ? 0.212 : readableFloor(),
      pad: pad() + (compact() ? 24 : 54) * Math.min(speed,3), speed, previous: same ? st.line : null,
    });
    const label = pick.value >= SHOT.clashVal ? T.shot.clash : T.shot.battle;
    if (same && !world.finale && speed < 4 && st.clock >= nextHero && settled(SHOT.heroDelay)) {
      const heroes = f.points.filter(u => !u.isStructure && (u.cls === 'L' || (clean && u.cls === 'M' && st.dwell > 9)) && u.hp > u.maxHp*0.25);
      const rank = u => unitWeight(u) * (u === heroLast ? 0.6 : 1) + Math.min(u.kills,8)*0.25;
      heroes.sort((a,b) => rank(b)-rank(a));
      const hero = heroes[0];
      if (hero) {
        const partner = lines.find(l => l.a === hero || l.b === hero);
        heldPartner = partner ? (partner.a === hero ? partner.b : partner.a) : null;
        const hf = portrait(hero);
        // 已经处在相似景别就继续当前镜头，不做没有叙事作用的小跳。
        if (hf.z > cam.zoom*1.35 && distance(hf)<0.82) {
          const chosen = heldPartner;
          clearScene();
          heldPartner = chosen; nextPartner = st.clock + 2.8;
          st.hero = heroLast = hero;
          beginShot(hf,T.shot.hero(tr(hero.def.name)),'hero');
          nextHero = st.clock + SHOT.heroEvery;
          return;
        }
      }
    }
    const go = distance(f,Math.min(f.z,cam.zoom));
    const delta = Math.abs(Math.log(f.z / cam.zoom));
    const newScene = !same || go > 0.54;
    const edit = newScene && (go > 0.27 || delta > 0.38 || shotType === 'overview');
    if (newScene) {
      clearScene();
      nextHero = Math.max(nextHero,st.clock + SHOT.heroDelay);
      nextTour = st.clock + PICK.tour;
    }
    if (edit) beginShot(f,label,'battle');
    else {
      shotType = 'battle';
      if (newScene || st.dwell > 4) st.label = label;
    }
    composition = f;
    composition.until = st.clock + 1.6;
    st.line = f.line; st.fx = f.line.x; st.fy = f.line.y;
  }

  function think(dt) {
    if (world.over) {
      if (shotType !== 'over' && (settled() || shotType === 'overview')) finish();
      return;
    }
    st.pick -= dt;
    if (st.pick > 1e-6) return;
    st.pick = Math.max(0, st.pick + PICK.every);
    for (const [k,v] of cueCd) if (v <= st.clock) cueCd.delete(k);
    if (opening && st.clock + 1e-6 < OPENING.overviewHold) return;
    lines = actionLines(world);
    if (lines.length) lastContact = world.time;
    if (opening) {
      opening = false;
      if (!lines.length && speed <= 2 && world.time < OPENING.window) { march(true); return; }
    }

    // 停稳锁只约束剪接。镜内主体阵亡、掉队时允许就地接手，不能一直拍空地。
    if (!settled()) {
      if (shotType === 'battle' && (!st.line?.a.alive || !st.line?.b.alive ||
          (speed >= 2 && settled(0.35)))) {
        const nearby = lines.filter(l => distance(l)<0.36).sort((a,b)=>b.score-a.score);
        if (nearby.length) {
          const f = composeFight(nearby,view(false),nearby[0],{cap:st.tz, floor:Math.min(st.tz,0.22),
            pad:pad(), speed, previous:st.line});
          composition = f; st.line = f.line;
        }
      }
      return;
    }
    countLive();
    const best = anticipate();
    if (st.cue && (!settled(st.cue.hold) || st.cue.until > world.time) &&
        !(best && best.priority > st.cue.priority + 14)) return;
    if (best) { showCue(best); return; }
    if (st.cue) clearScene();
    if (st.hero?.alive && !settled(SHOT.heroFor)) return;
    if (st.hero) clearScene();
    if (st.wide && !settled(WIDE.hold)) return;

    if (!lines.length) {
      // 射击短暂停顿时保留同场动作，等候下一轮交火。
      if (shotType === 'battle' && world.time - lastContact < 1.6 &&
          (st.line?.a.alive || st.line?.b.alive)) return;
      if (shotType === 'fleet' && speed < 4 && marchSq && !marchSq.dead && !settled(OPENING.vanguardHold)) return;
      march(false);
      return;
    }
    const list = fronts();
    if (!establishFronts(list)) battle(list);
  }

  function update(realDt, simDt, alpha = 1, options = {}) {
    if (!world) return;
    const dt = clamp(realDt,0,0.1);
    if (options.paused && st.mode === 'auto') return;
    if (cam.decayShake) cam.decayShake(dt);
    if (st.mode === 'follow') {
      const u = st.follow;
      if (!u?.alive) { st.follow = null; st.mode = 'manual'; cam.stopMotion?.(); return; }
      const x = u.px + (u.x - u.px) * alpha, y = u.py + (u.y - u.py) * alpha;
      if (cam.inTransition) cam.stepMotion(x, y, st.tz, dt, simDt, { feed: 0.8 });
      else cam.stepFollow(x, y, dt);
      return;
    }
    if (st.mode !== 'auto' || dt === 0) return;
    st.clock += dt;
    speed = options.speed ?? 1;
    if (simDt > 0) decay(simDt);

    think(dt);
    if (shotType === 'overview') {
      st.tx = world.cx; st.ty = world.cy; st.tz = overview();
    } else if (st.cue) {
      const f = cueFrame(st.cue);
      track(f,dt,true);
      st.fx = f.x; st.fy = f.y;
    } else if (st.hero?.alive) {
      track(portrait(st.hero),dt,true);
      st.fx = st.hero.x; st.fy = st.hero.y;
    } else trackFrame(dt);
    st.tz = clampZ(st.tz);
    const focus = st.hero || st.cue || (speed < 4 && composition?.sq);
    cam.stepMotion(st.tx,st.ty,st.tz,dt,simDt, focus ? { feed: 0.52, posFreq: 6.4 } : { posFreq: 4.1 });

    const near = !cam.inTransition && distance({x:st.tx,y:st.ty}) < (st.arrived ? HOLD.trackNear : HOLD.near) &&
      Math.abs(Math.log(st.tz / cam.zoom)) < (st.arrived ? HOLD.trackZoomTol : HOLD.zoomTol);
    if (!near) { stableFor = 0; st.arrived = false; }
    else if (!st.arrived) {
      stableFor += dt;
      if (stableFor >= HOLD.stable - 1e-6) st.arrived = true;
    } else st.dwell += dt;
  }

  function release(mode) {
    cam.stopMotion?.();
    clearScene();
    pendingEvents.length = 0;
    st.mode = mode; st.follow = null;
  }

  return {
    state: st, setWorld, onEvents, update,
    setInsets(insets) { hud = insets; },
    setClean(on) { clean = on; },
    setAuto() {
      if (st.mode === 'auto') return;
      release('auto');
      opening = false; shotType = 'resume';
      st.tx = st.fx = cam.x; st.ty = st.fy = cam.y; st.tz = cam.zoom;
      st.dwell = HOLD.min; st.arrived = true; stableFor = st.pick = 0;
      heat.fill(0); visited.clear(); cueCd.clear();
    },
    setManual() { release('manual'); },
    followUnit(u) {
      release('follow'); st.follow = u;
      if (!u?.alive) return;
      // 跟随切换也遵守远切近推。滚轮会中断转场，保留用户手选的倍率。
      st.tz = clampZ(cam.zoom < 0.7 ? 0.9 : cam.zoom);
      cam.startTransition(u.x, u.y, st.tz, { duration: 0.76 });
    },
    get followed() {
      return st.mode === 'follow' ? st.follow : st.mode === 'auto' ? (st.cue?.u?.alive ? st.cue.u : st.hero) : null;
    },
  };
}
