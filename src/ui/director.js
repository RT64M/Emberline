// 导演镜头：结合「战场价值热度 + 实时交火 + 高潮预判与余韵 + 电影运镜语言」自动取景；玩家一动手即让出控制权。
// mode：auto 导演 / manual 自由 / follow 跟随单舰
// 节奏铁律：每次换场（cut）后，转场完成且位置与缩放连续停稳才计停留时间；没到位、没停够绝不切走。
// 运镜语言：弧线跨场转场（先轻抬再落入）、开场建置慢推、特写与旗舰登场慢推、击毁与母星陷落后撤余韵、行军航向提前量。
import { UNIT_DEFS } from '../data/index.js';
import { orderPoint } from '../sim/ai/kit.js';
import { foe } from '../sim/relations.js';
import { T } from './i18n.js';
import { tr } from '../i18n/lang.js';

const CELL = 600;

// ── 可调参数表（集中管理，全部确定性，不消耗 world.rng） ──────────────────

// 取景与选点核心参数
export const SHOT = {
  minFight: 3,           // 至少多少艘近 3 秒交火单位才算成规模交战
  liveWeight: 3.4,       // 实时交火单位数权重
  valueWeight: 1.5,      // 交火单位价值权重（旗舰 / 主力会战远高于小艇擦枪走火）
  flagBonus: 32,         // 格内有正在交战的旗舰时的额外热度权重
  multiFactionMul: 1.35, // 三方及以上同场混战时的精彩度加成
  clashVal: 44,          // 交火团价值分达到此值标为「主力会战」
  cluster: 520,          // 同一交火团的连通聚类半径
  search: 1350,          // 搜索主战团与邻近射击目标的半径
  min: 0.42,             // 多线全景的最高缩放上限
  max: 1.08,             // 普通交战的最高缩放上限
  cruise: 0.72,          // 舰队行军的最高缩放上限
  hero: 1.04,            // 桌面特写最高倍率
  heroMin: 0.66,         // 桌面特写最低倍率（保证看得清炮塔与旗舰涂装）
  mobileHero: 0.90,      // 手机短边（<=420px）特写最高倍率
  mobileHeroMin: 0.60,   // 手机短边特写最低倍率（确保炮塔与旗舰涂装清晰）
  debut: 0.92,           // 旗舰登场特写倍率上限
  debutMin: 0.60,        // 旗舰登场最低倍率（确保专属涂装清晰展示）
  heroDuel: 0.44,        // 特写把主射击目标 / 主攻击者一并纳入画面时允许降到的最低倍率
  readable: 0.27,        // 桌面单场交战 / 行军的可读缩放底线（高于 0.20 舰体阈值）
  mobileReadable: 0.29,  // 手机单场交战 / 行军的可读缩放底线（防退化成远景图标，保住舰体与血条）
  heroEvery: 13,         // 两次常规英雄特写的冷却秒数
  heroFor: 4.5,          // 常规特写到位后停留秒数
  heroDelay: 7.5,        // 换场后隔多久才允许切入特写
};

// 开场头 10+ 秒建置序列（星域全景亮相 → 弧线推入先锋出征 → 顺势接住首波交火）
export const OPENING = {
  overviewHold: 2.5,     // 开场全景停留秒数（让观众先看清星域、母星与出击意图线）
  vanguardHold: 5.5,     // 先锋出征镜头至少停留秒数（除非已爆发实战）
  window: 18,            // 开场编排窗口最长现实秒数
  launchZoom: 0.54,      // 推入先锋出征编队时的景别上限
  homeIncludeDist: 1050, // 先锋离自家母星在此距离内时，将母星与船坞一并构图入画
};

// 安全区与包围框计算（精准匹配 desktop / mobile portrait / mobile landscape 的 HUD 尺寸）
export const FRAME = {
  pad: 130, mobilePad: 76, body: 1.6, minSpan: 320, zoomChange: 0.35,
  pullBack: 0.82,        // 所有取景的景别上限统一乘以此系数：默认视角整体拉远，留出战场环境
  desktopWidth: 1100, desktopHeight: 620, desktopTop: 156, desktopBottom: 58, desktopW: 0.90, desktopH: 0.94,
  landscapeMaxH: 560, landscapeTop: 58, landscapeBottom: 46, landscapeW: 0.92, landscapeH: 0.94,
  portraitMaxW: 600, portraitTop: 72, portraitTopMany: 116, portraitBottom: 84, portraitW: 0.92, portraitH: 0.94,
  compactTop: 88, compactBottom: 56, compactW: 0.90, compactH: 0.94,
  deadzonePos: 0.06,     // 稳态跟拍位置软死区（占屏幕短边比例）：死区内的包围框抖动完全不传给镜头
  // 稳态跟拍的缩放走「滞回 + 确认 + 整段滑行」，绝不做小幅推拉（用户 2026-12-09：小幅度缩放绝对要避免）
  zoomDead: 0.2,         // 目标景别与当前差不到这么多（对数空间，约 ±22%）就完全不动
  zoomConfirm: 0.7,      // 超出死区还得持续这么久（秒）才动，包围框一时的进出不算
  zoomUrgent: 0.45,      // 需要拉远超过这么多（战斗要出画）时跳过确认与静止期，立即拉远
  zoomGlide: 1.4,        // 决定缩放后滑向新景别的平滑速率；滑行途中只许同向延伸，不许反向
  zoomRest: 3.0,         // 一段缩放完成后至少静止这么久（秒）才接受下一段
  smoothRate: 1.8,       // 超出死区部分的低通平滑速率（越低越稳，镜头只做缓慢连续的漂移）
  drift: 0.12,           // 同一战区内关注点每次决策向最热格靠拢的比例（防相邻格热度互换引起关注点跳动）
};

// 镜头到位后的电影级呼吸运镜（后撤拉远、航向提前量、特写构图偏移）
export const MOTION = {
  pullRate: 0.072,       // 旗舰击毁 / 母星陷落 / 终局定格：每秒后撤拉远（对数空间）
  pullMax: 0.24,         // 单镜头最大后撤幅度
  leadFrac: 0.15,        // 行军编队沿航向的画面前瞻偏移比例
  leadMax: 340,          // 行军提前量世界距离上限
  heroBias: 0.18,        // 特写镜头向主目标方向的构图偏移（留出火力线空间）
  heroVicinity: 360,     // 特写中顺带纳入贴身交火敌舰的半径
  simScale: 3,           // 无主体全局镜头的模拟流速折算
};

// 热点切换、回访冷却与防乒乓
export const PICK = {
  every: 0.25, stronger: 1.65, extra: 10, hold: 4.8,
  tour: 17, finaleTour: 11, revisit: 13,
  fleetRatio: 1.35, fleetHold: 7.5,
  engagePreDist: 1450,   // 两支敌对编队间距小于此值才算「即将正面交锋」
};

// 换场停稳锁（绝对铁律：转场完毕 + 位置缩放连续稳定 stable 秒才算到位；未停够 min 秒绝不换场）
export const HOLD = {
  min: 3.0, stable: 0.30,
  near: 0.085, zoomTol: 0.10,         // 判定进入「已到位」的严格容差（严于体检 0.12 / 0.22）
  trackNear: 0.11, trackZoomTol: 0.16, // 连续追踪期间维持「已到位」的滞回容差
  far: 0.54,                          // 视为换场的屏幕跳动阈值（严于体检 0.60）
};

// 多线全景节奏
export const WIDE = {
  enter: 0.58, leave: 0.34, gap: 3, live: 3, minVal: 12, max: 3, hold: 4.0, pad: 220,
  march: 2800, readable: 0.22,
  glance: 6.0, mobileGlance: 4.5,    // 手机上全景交代更短促，尽快切回清晰局部
  detail: 14, mobileDetail: 18,      // 退出全景后至少细看局部的冷却秒数
};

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
  cometZoom: 0.22, cometMobileZoom: 0.12, cometLead: 0.22,
  aftermathMemory: 3.4,  // 离屏大事件在队列里的保鲜秒数（待当前镜头停稳即接过去）
};

// 单位档位价值权重（用于区分旗舰主力会战与小艇摩擦）
function unitWeight(u) {
  if (u.isHome) return 22;
  if (u.def.flagship) return 18;
  if (u.prod) return 8;
  if (u.isStructure) return 3.5;
  switch (u.def.tier) {
    case 'capital': return 9.5;
    case 'large': return 5.0;
    case 'medium': return 2.4;
    default: return 1.0;
  }
}

function popcount(mask) {
  let c = 0, m = mask;
  while (m) { m &= m - 1; c++; }
  return c;
}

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
  let openingPhase = 'overview'; // 'overview' | 'vanguard' | 'done'
  let openingSq = null;
  let shotMotion = 'overview';   // 'overview' | 'battle' | 'push' | 'pull' | 'lead' | 'sweep'
  let zoomDrift = 0;
  let pendingEvents = [];        // 离屏高潮事件记忆（待停稳后择优切入）
  let goal = null;               // 无构图主体时（全局 / 定点）的平滑追踪目标
  const zs = { goal: 0, dir: 0, pend: 0, rest: 0 };  // 稳态缩放状态：滑行目标与方向、超出死区已持续秒数、静止期结束时刻
  const resetZoom = () => { zs.goal = 0; zs.dir = 0; zs.pend = 0; };
  let heroTgt = null, heroOf = null; // 特写锁定的主射击目标（整段特写内不随意换，防构图偏移方向来回翻）

  const st = {
    mode: 'auto', follow: null,
    fx: 0, fy: 0,            // 当前关注点
    dwell: 0,                // 镜头到位后已停留的现实秒数（运镜途中不计）
    arrived: true, cutAt: 0, // 上次换场后镜头是否已到位、换场时刻
    cutting: false,          // 这一轮决策里已经决定换场
    wide: false,             // 正在用全景同时看几处战线
    tx: 0, ty: 0, tz: 0.2,   // 镜头目标
    hero: null, nextHero: SHOT.heroDelay,
    cue: null,               // 高优先级高潮/预判镜头
    pick: 0, clock: 0, label: '',
  };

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
    stableFor = 0; nextWide = 0; marchSq = null; composition = null;
    openingPhase = 'overview'; openingSq = null;
    shotMotion = 'overview'; zoomDrift = 0; goal = null; heroTgt = null; heroOf = null;
    resetZoom(); zs.rest = 0;

    st.mode = 'auto'; st.follow = null; st.hero = null; st.cue = null;
    st.dwell = 0; st.arrived = true; st.wide = false; st.clock = 0; st.nextHero = SHOT.heroDelay;
    st.cutAt = 0; st.cutting = false; st.pick = 0; st.label = T.shot.overview;
    st.fx = w.cx; st.fy = w.cy;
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

  // ── 视口与景别几何 ──────────────────────────────────────────

  const isCompactView = () => Math.min(cam.vw, cam.vh) <= 420;
  const readableFloor = () => (isCompactView() ? SHOT.mobileReadable : SHOT.readable);
  const defaultPad = () => (isCompactView() ? FRAME.mobilePad : FRAME.pad);
  const overview = () => Math.min(cam.vw, cam.vh) / (world.size * 1.02);

  // 按当前视口形态精准计算 HUD 留白，确保桌面、手机竖屏、手机横屏构图都居中舒展
  function safeArea() {
    const vw = cam.vw, vh = cam.vh;
    if (vw >= FRAME.desktopWidth && vh >= FRAME.desktopHeight) {
      return { top: FRAME.desktopTop, bottom: FRAME.desktopBottom, wf: FRAME.desktopW, hf: FRAME.desktopH };
    }
    if (vh <= FRAME.landscapeMaxH && vw > vh) {
      return { top: Math.min(vh * 0.22, FRAME.landscapeTop), bottom: Math.min(vh * 0.18, FRAME.landscapeBottom), wf: FRAME.landscapeW, hf: FRAME.landscapeH };
    }
    if (vw <= FRAME.portraitMaxW && vh >= vw) {
      const topRaw = world && world.factions.length > 4 ? FRAME.portraitTopMany : FRAME.portraitTop;
      return { top: Math.min(vh * 0.22, topRaw), bottom: Math.min(vh * 0.20, FRAME.portraitBottom), wf: FRAME.portraitW, hf: FRAME.portraitH };
    }
    return { top: Math.min(vh * 0.24, FRAME.compactTop), bottom: Math.min(vh * 0.20, FRAME.compactBottom), wf: FRAME.compactW, hf: FRAME.compactH };
  }

  // 横纵各算一次能容纳的倍率，取较小值；并按可用区中心微调垂直重心
  function bounds(points, cap = SHOT.max, pad = defaultPad()) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of points) {
      const r = (p.radius || 0) * FRAME.body;
      x0 = Math.min(x0, p.x - r); x1 = Math.max(x1, p.x + r);
      y0 = Math.min(y0, p.y - r); y1 = Math.max(y1, p.y + r);
    }
    const sa = safeArea();
    const uw = Math.max(80, cam.vw * sa.wf);
    const uh = Math.max(80, (cam.vh - sa.top - sa.bottom) * sa.hf);
    const z = Math.min(
      cap * FRAME.pullBack,
      uw / Math.max(FRAME.minSpan, x1 - x0 + pad * 2),
      uh / Math.max(FRAME.minSpan, y1 - y0 + pad * 2),
    );
    const clampedZ = cam.clampZoom ? cam.clampZoom(z) : z;
    return {
      x: (x0 + x1) / 2,
      y: (y0 + y1) / 2 - (sa.top - sa.bottom) / (2 * clampedZ),
      z: clampedZ,
    };
  }

  // 判断某目标点相对当前镜头目标是否构成「换场」
  const isFar = (x, y, z = st.tz) =>
    Math.hypot(x - st.tx, y - st.ty) * Math.min(z, st.tz) > Math.max(cam.vw, cam.vh) * HOLD.far;
  const settled = (secs = HOLD.min) => st.arrived && st.dwell >= secs;

  function beginShot(x, y, z, label, motion = 'battle', opts = {}) {
    st.cutAt = st.clock;
    st.arrived = false;
    st.dwell = 0;
    stableFor = 0;
    st.cutting = true;
    composition = null;
    shotMotion = motion;
    zoomDrift = 0;
    goal = null;
    resetZoom(); zs.rest = 0;
    st.tx = x; st.ty = y; st.tz = z;
    st.label = label;
    if (cam.startTransition) cam.startTransition(x, y, z, opts);
  }

  // 位置跳动或明显变焦都受停稳锁保护；已停稳则触发带弧线缓动的电影转场
  function aim(x, y, z, label, motion = 'battle', opts = {}) {
    const cz = cam.clampZoom ? cam.clampZoom(z) : z;
    const zoomJump = Math.abs(Math.log(cz / Math.max(1e-4, st.tz))) > FRAME.zoomChange;
    if ((isFar(x, y, cz) || zoomJump) && !st.cutting) {
      if (!settled()) return false;
      beginShot(x, y, cz, label, motion, opts);
      return true;
    }
    if (st.cutting) {
      beginShot(x, y, cz, label, motion, opts);
      return true;
    }
    // 同一场景内的小幅变化：不硬改镜头目标（硬改会每 0.25s 产生一次阶跃，引起左右抖），交给逐帧平滑去追
    composition = null;
    goal = { x, y, z: cz };
    st.label = label;
    shotMotion = motion;
    return true;
  }

  function aimFrame(f, label, cap = SHOT.max, pad = defaultPad(), motion = 'battle', opts = {}) {
    if (!aim(f.x, f.y, f.z, label, motion, opts)) return false;
    composition = {
      points: f.points,
      cap,
      pad,
      lead: f.lead || null,
      floor: f.floor || 0,
    };
    return true;
  }

  // 稳态平滑更新目标：对包围框抖动加死区和低通滤波，避免单舰进出边缘引起镜头抽搐
  function blendTarget(x, y, z, realDt, immediate = false) {
    const cz = cam.clampZoom ? cam.clampZoom(z) : z;
    if (immediate || cam.inTransition) {
      // 转场途中只让落点跟着主体走；景别保持这一镜定下的值，不把包围框的逐帧起伏带进来
      st.tx = x; st.ty = y;
      resetZoom();
      return;
    }
    // 软死区：只追超出死区的那一段，镜头连续缓动，不会「到边就冲、进区就停」地走走停停
    const minDim = Math.max(1, Math.min(cam.vw, cam.vh));
    const k = 1 - Math.exp(-Math.min(0.1, realDt) * FRAME.smoothRate);
    const dx = x - st.tx, dy = y - st.ty, d = Math.hypot(dx, dy);
    const dz = FRAME.deadzonePos * minDim / Math.max(1e-4, cam.zoom);
    if (d > dz) {
      const ex = (d - dz) / d * k;
      st.tx += dx * ex;
      st.ty += dy * ex;
    }
    blendZoom(cz, Math.min(0.1, realDt));
  }

  // 稳态缩放：小差异一律不动；够大且持续够久才决定缩放，然后一口气平滑滑到位，中途不反向，到位后静止一段
  function blendZoom(cz, dt) {
    if (zs.goal) {
      const ext = Math.log(cz / zs.goal);
      if (Math.sign(ext) === zs.dir && Math.abs(ext) > 0.02) zs.goal = cz;   // 同向还要更多：顺势延伸
      const rem = Math.log(zs.goal / Math.max(1e-4, st.tz));
      if (Math.abs(rem) < 0.004) { st.tz = zs.goal; resetZoom(); zs.rest = st.clock + FRAME.zoomRest; }
      else st.tz *= Math.exp(rem * (1 - Math.exp(-dt * FRAME.zoomGlide)));
      return;
    }
    const err = Math.log(cz / Math.max(1e-4, st.tz));
    const urgent = err < -FRAME.zoomUrgent;
    if (Math.abs(err) < FRAME.zoomDead || (!urgent && st.clock < zs.rest)) { zs.pend = 0; return; }
    zs.pend += dt;
    if (urgent || zs.pend >= FRAME.zoomConfirm) { zs.goal = cz; zs.dir = Math.sign(err); zs.pend = 0; }
  }

  // 镜头到位后的呼吸运镜：只保留幅度够大的后撤拉远（余韵、终局）；慢推幅度太小，属于要避免的小幅缩放，已去掉
  function applyBreath(baseZ, cap, realDt) {
    if (!st.arrived || cam.inTransition) return baseZ;
    if (shotMotion === 'pull') {
      zoomDrift = Math.min(MOTION.pullMax, zoomDrift + realDt * MOTION.pullRate);
      return Math.max(overview() * 1.1, baseZ * Math.exp(-zoomDrift));
    }
    return baseZ;
  }

  function trackFrame(realDt) {
    if (!composition) {
      if (goal) blendTarget(goal.x, goal.y, applyBreath(goal.z, goal.z * 1.15, realDt), realDt);
      return;
    }
    const pts = composition.points.filter((p) => p.alive !== false);
    if (!pts.length) return;
    const f = bounds(pts, composition.cap, composition.pad);
    let tx = f.x, ty = f.y;
    let tz = composition.floor ? Math.max(composition.floor, f.z) : f.z;
    // 行军航向提前量：让舰队落在画面后三分之一，前方留出进军方向与空间张力
    if (composition.lead) {
      const sq = composition.lead;
      if (!sq.dead && sq.members.length) {
        const viewSpan = Math.min(cam.vw, cam.vh) / Math.max(0.05, tz);
        const shift = Math.min(MOTION.leadMax, viewSpan * MOTION.leadFrac);
        tx += Math.cos(sq.heading || 0) * shift;
        ty += Math.sin(sq.heading || 0) * shift;
      }
    }
    tz = applyBreath(tz, composition.cap, realDt);
    blendTarget(tx, ty, tz, realDt);
  }

  // ── 实时事件接入（热度 + 高潮记忆 + 现场余韵升级） ────────────

  function pushPending(evt) {
    // 同一 key 刷新最新状态，避免重复排队
    const idx = pendingEvents.findIndex((p) => p.key === evt.key);
    if (idx >= 0) pendingEvents[idx] = evt;
    else pendingEvents.push(evt);
  }

  // 若母星陷落或旗舰殉爆恰好发生在当前镜头视野内，原地升级为余韵后撤镜头，让爆炸与冲击波完整播完
  function upgradeInPlaceAftermath(x, y, hold, label, key) {
    if (st.mode !== 'auto' || !world) return false;
    const distPx = Math.hypot(x - cam.x, y - cam.y) * cam.zoom;
    const onScreen = distPx < Math.min(cam.vw, cam.vh) * 0.48 && !isFar(x, y, st.tz);
    if (!onScreen) return false;
    const zBase = Math.max(readableFloor(), Math.min(SHOT.max, cam.zoom));
    st.cue = {
      key,
      priority: CLIMAX.homeFallPriority,
      hold,
      x,
      y,
      zoom: zBase,
      u: null,
      t: null,
      label,
      motion: 'pull',
      kind: 'aftermath',
      fixedAnchor: true,
    };
    cueCd.set(key, st.clock + 12);
    st.hero = null;
    st.wide = false;
    composition = null;
    shotMotion = 'pull';
    zoomDrift = 0;
    st.dwell = 0; // 从爆破瞬间开始完整计余韵时长
    st.label = label;
    // 仅轻柔靠拢爆心，绝不产生越界跳帧
    st.tx = cam.x + (x - cam.x) * 0.55;
    st.ty = cam.y + (y - cam.y) * 0.55;
    st.tz = zBase;
    return true;
  }

  function onEvents(events) {
    if (!world) return;
    for (const e of events) {
      switch (e.t) {
        case 'hit':
          add(e.x, e.y, e.d * (e.u.isHome ? 0.07 : e.u.def.flagship ? 0.05 : e.u.isStructure ? 0.04 : 0.02));
          break;
        case 'death':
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
                zoom: isCompactView() ? SHOT.mobileHero : SHOT.debut,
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
          add(e.x, e.y, 140);
          pushPending({
            key: `reinfEv:${e.f}`,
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
        // 终局机制：入侵部队跃迁登场、星核升起与被夺取；Lv6 终极武器开火（镜头落在落点或被重创的母星上）
        case 'invWave':
        case 'coreRise':
        case 'coreSeized':
        case 'swFire': {
          const x = e.tx ?? e.x, y = e.ty ?? e.y, big = e.t === 'swFire' || e.t === 'coreSeized';
          add(x, y, big ? 500 : 200);
          pushPending({
            key: `eg:${e.t}:${Math.round(x)}:${Math.floor(st.clock / 10)}`,
            priority: CLIMAX.reinfPriority + (big ? 6 : 3),
            hold: CLIMAX.reinfHold + (big ? 2 : 0),
            expires: st.clock + 4.5,
            x, y, zoom: e.t === 'coreRise' ? 0.4 : big ? 0.42 : 0.5,
            u: null, t: null, label: e.t === 'invWave' ? T.shot.invasion : e.t === 'swFire' ? T.shot.superweapon : T.shot.core,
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
            x: e.c.ex, y: e.c.ey, zoom: isCompactView() ? CLIMAX.cometMobileZoom : CLIMAX.cometZoom,
            u: null, t: null, label: T.shot.comet, comet: e.c,
            motion: 'push', kind: 'comet', curve: 'cinema',
          });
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
        s += (heat[i] + live[i] * SHOT.liveWeight + val[i] * SHOT.valueWeight + pre[i]) * w;
        mask |= fmask[i];
        hasFlag |= flagGrid[i];
      }
    }
    if (hasFlag) s += SHOT.flagBonus;
    if (popcount(mask) >= 3) s *= SHOT.multiFactionMul;
    return s;
  }

  function liveAround(cx, cy) {
    let s = 0;
    for (let y = Math.max(0, cy - 1); y <= Math.min(n - 1, cy + 1); y++) {
      for (let x = Math.max(0, cx - 1); x <= Math.min(n - 1, cx + 1); x++) s += live[y * n + x];
    }
    return s;
  }

  function valAround(cx, cy) {
    let s = 0;
    for (let y = Math.max(0, cy - 1); y <= Math.min(n - 1, cy + 1); y++) {
      for (let x = Math.max(0, cx - 1); x <= Math.min(n - 1, cx + 1); x++) s += val[y * n + x];
    }
    return s;
  }

  function preAround(cx, cy) {
    let s = 0;
    for (let y = Math.max(0, cy - 1); y <= Math.min(n - 1, cy + 1); y++) {
      for (let x = Math.max(0, cx - 1); x <= Math.min(n - 1, cx + 1); x++) {
        s += pre[y * n + x] * (x === cx && y === cy ? 1 : 0.5);
      }
    }
    return s;
  }

  // ── 高潮预判与待切事件评估 ──────────────────────────────────

  function anticipate() {
    pre.fill(0);
    let bestCue = null;
    const wantCue = (cue) => {
      if ((cueCd.get(cue.key) || 0) > st.clock) return;
      if (!bestCue || cue.priority > bestCue.priority) bestCue = cue;
    };

    // 0. 尚未过期的离屏高潮记忆（旗舰刚下线、旗舰刚击毁、母星刚陷落、援军刚抵达）
    let keep = 0;
    for (let i = 0; i < pendingEvents.length; i++) {
      const p = pendingEvents[i];
      if (p.expires <= st.clock) continue;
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
            x: u.x, y: u.y, zoom: isCompactView() ? SHOT.mobileHero : 0.88,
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
              x: u.x, y: u.y, zoom: isCompactView() ? SHOT.mobileHero : SHOT.debut,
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
              x: h.x, y: h.y, zoom: 0.62,
              u: null, t: null, label: T.shot.exile,
              motion: 'battle', kind: 'exile', curve: 'cinema',
            });
          }
        }
      }
      const left = rc ? reinfLeft(world, F, cond) : Infinity;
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
          x: sx / val, y: sy / val, zoom: isCompactView() ? CLIMAX.cometMobileZoom : CLIMAX.cometZoom,
          u: null, t: null, label: T.shot.comet, comet: k, aim: true,
          motion: 'push', kind: 'comet', curve: 'brisk',
        });
      }
    }

    // 4. 终局决战开幕：宏大拉远总览全军合围（每局一次）
    if (world.finale && !cueCd.has('finale')) {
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

  // 计算高潮镜头目标位置与景别（兼顾三端清晰可读）
  function computeCueFrame(c) {
    if (c.key === 'finale') return { x: world.cx, y: world.cy, z: overview() };
    const compact = isCompactView();
    const floor = readableFloor();

    // 旗舰登场 / 即将下线：突出旗舰与专属涂装，近景慢推
    if (c.kind === 'debut' || c.kind === 'debutPre') {
      const u = c.u?.alive ? c.u : null;
      const px = u ? u.x : c.x, py = u ? u.y : c.y;
      const minZ = compact ? SHOT.mobileHeroMin : SHOT.debutMin;
      const maxZ = compact ? SHOT.mobileHero : SHOT.debut;
      const pts = u ? [u] : [{ x: px, y: py, radius: 75 }];
      const f = bounds(pts, maxZ, FRAME.pad * 1.2);
      return { x: f.x, y: f.y, z: Math.max(minZ, Math.min(maxZ, f.z)) };
    }

    // 彗星：镜头领先彗核一段，让彗尾拖在身后、前方航道留在画面里；要撞舰队时把双方框在一起
    if (c.kind === 'comet') {
      const k = c.comet, s = world.comet === k ? k.s : (world.time - k.t0) * k.speed;
      const hx = k.ex + k.dx * s, hy = k.ey + k.dy * s;
      if (c.aim && s < k.len) {
        const f = bounds([{ x: hx, y: hy, radius: k.radius * 2.2 }, { x: c.x, y: c.y, radius: 260 }], c.zoom * 1.8);
        return { x: f.x, y: f.y, z: Math.max(c.zoom * 0.75, f.z) };
      }
      const lead = (Math.min(cam.vw, cam.vh) / c.zoom) * CLIMAX.cometLead;
      return { x: hx + k.dx * lead, y: hy + k.dy * lead, z: c.zoom };
    }

    // 爆破余韵：稳稳锁住爆心区域，让冲击波与残骸完整铺开
    if (c.kind === 'aftermath') {
      const f = bounds([{ x: c.x, y: c.y, radius: 130 }], Math.max(floor * 1.4, c.zoom));
      return { x: c.fixedAnchor ? st.tx : f.x, y: c.fixedAnchor ? st.ty : f.y, z: Math.max(floor, f.z) };
    }

    // 主炮蓄能与发射：若双方能以清晰景别同框则共框，否则特写发射舰并朝目标方向留出射界空间
    if (c.kind === 'super' && c.u?.alive) {
      const u = c.u, t = c.t?.alive ? c.t : null;
      if (t) {
        const both = bounds([u, t], c.zoom);
        if (both.z >= floor * 1.15) return both;
      }
      const minZ = compact ? SHOT.mobileHeroMin : SHOT.heroMin;
      const maxZ = compact ? SHOT.mobileHero : SHOT.hero;
      const f = bounds([u], maxZ, FRAME.pad * 1.1);
      let x = f.x, y = f.y;
      const z = Math.max(minZ, Math.min(maxZ, f.z));
      if (t) {
        const dx = t.x - u.x, dy = t.y - u.y, d = Math.hypot(dx, dy) || 1;
        const shift = (Math.min(cam.vw, cam.vh) / z) * MOTION.heroBias;
        x += (dx / d) * shift;
        y += (dy / d) * shift;
      }
      return { x, y, z };
    }

    // 母星濒危 / 旗舰濒危 / 复国 / 增援 / 超武弹着点：只选一次主体并在可读底线内构图
    if (!c.points) {
      const anchor = c.u?.alive ? c.u : { x: c.x, y: c.y, radius: 90 };
      const local = frame(anchor.x, anchor.y, SHOT.cluster * 1.15, c.zoom);
      c.points = local ? [anchor, ...local.points] : [anchor];
    }
    const alivePts = c.points.filter((p) => p.alive !== false);
    const usePts = alivePts.length ? alivePts : [{ x: c.x, y: c.y, radius: 90 }];
    const f = bounds(usePts, c.zoom);
    return { x: f.x, y: f.y, z: Math.max(floor, f.z) };
  }

  function trackCue(realDt) {
    const c = st.cue;
    if (!c) return false;
    const f = computeCueFrame(c);
    const z = applyBreath(f.z, c.zoom || SHOT.max, realDt);
    blendTarget(f.x, f.y, z, realDt, cam.inTransition);
    st.fx = f.x; st.fy = f.y;
    st.label = c.label;
    return true;
  }

  // ── 可读性感知的战团取景（核心不裁战、窄屏不缩成图标） ────────

  function trimToReadable(core, extras, cap, pad) {
    const floor = readableFloor();
    const allPts = extras.length ? [...core, ...extras] : core;
    const full = bounds(allPts, cap, pad);
    if (full.z >= floor) return { ...full, points: allPts };

    // 先检查核心交火团本身是否在可读底线之上
    const coreB = bounds(core, cap, pad);
    if (coreB.z >= floor) {
      // 保留核心团，再由近到远尽量纳入敌方射击目标直到触及可读底线
      const chosen = core.slice();
      const sortedEx = extras.slice().sort(
        (a, b) => Math.hypot(a.x - coreB.x, a.y - coreB.y) - Math.hypot(b.x - coreB.x, b.y - coreB.y),
      );
      let cur = coreB;
      for (const e of sortedEx) {
        const cand = bounds([...chosen, e], cap, pad);
        if (cand.z >= floor) { chosen.push(e); cur = cand; }
        else break;
      }
      return { ...cur, points: chosen };
    }

    // 若连核心团本身都超大（如手机横/竖屏遇 2000 宽大会战）：
    // 找到不同势力最近接触的前线交锋点，确保至少两个交战阵营的先锋同时入画，再向外扩展至可读底线
    const byFac = new Map();
    for (const u of core) {
      let arr = byFac.get(u.f);
      if (!arr) { arr = []; byFac.set(u.f, arr); }
      arr.push(u);
    }
    const facs = [...byFac.values()].sort((a, b) => b.length - a.length);
    let cx = coreB.x, cy = coreB.y;
    const seeded = [];
    if (facs.length >= 2) {
      // 找出前两大参战方距离最近的前锋对，作为交火锋面中心
      let bestA = facs[0][0], bestB = facs[1][0], bestD = Infinity;
      for (const a of facs[0]) {
        for (const b of facs[1]) {
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (d < bestD) { bestD = d; bestA = a; bestB = b; }
        }
      }
      cx = (bestA.x + bestB.x) * 0.5;
      cy = (bestA.y + bestB.y) * 0.5;
      seeded.push(bestA, bestB);
    }
    const seedSet = new Set(seeded);
    const rest = core.filter((u) => !seedSet.has(u)).sort(
      (a, b) => Math.hypot(a.x - cx, a.y - cy) - Math.hypot(b.x - cx, b.y - cy),
    );
    const chosen = seeded.length ? seeded : [rest.shift()];
    let cur = bounds(chosen, cap, pad);
    for (const u of rest) {
      const cand = bounds([...chosen, u], cap, pad);
      if (cand.z >= floor) { chosen.push(u); cur = cand; }
      else if (chosen.length < 4 && cand.z >= 0.21) { chosen.push(u); cur = cand; }
    }
    // 兜底保证不退化成图标，同时保持双方交火前线居中
    if (cur.z < 0.21) cur = { ...cur, z: Math.min(cap, 0.22) };
    return { ...cur, points: chosen };
  }

  // 正在用非点防武器瞄准活目标的单位视为交战中（远程开火方即使没挨打也算）
  function engaged(u) {
    if (!u.mounts) return false;
    for (const m of u.mounts) if (m.w.kind !== 'pd' && m.tgt?.alive && foe(world, m.tgt.f, u.f)) return true;
    return false;
  }

  // 取景：按邻域价值挑出关注点附近的主交火团，返回含可读包围框、英雄候选与会战判定
  function frame(x, y, r, cap = SHOT.max) {
    const pts = [];
    for (const u of world.units) {
      if (!u.alive) continue;
      const dx = u.x - x, dy = u.y - y;
      if (dx * dx + dy * dy > r * r) continue;
      const hot = world.time - u.lastHit < 3 || engaged(u);
      const wgt = unitWeight(u);
      pts.push({ u, hot, w: (hot ? 3 : 1) * wgt, val: wgt });
    }
    if (!pts.length) return null;
    const hot = pts.filter((p) => p.hot);
    const firing = hot.length >= SHOT.minFight;
    const use = firing ? hot : pts;

    // 加权邻居最多的单位作为核心种子，避免重心落在两团之间的空地
    const R2 = SHOT.cluster * SHOT.cluster;
    let seed = use[0], best = -1;
    for (const a of use) {
      let s = 0;
      for (const b of use) {
        const dx = a.u.x - b.u.x, dy = a.u.y - b.u.y;
        if (dx * dx + dy * dy < R2) s += b.w;
      }
      if (s > best) { best = s; seed = a; }
    }

    // 连通扩展框住完整战团
    const group = [seed], seen = new Set([seed]);
    for (let i = 0; i < group.length; i++) {
      for (const p of use) {
        if (!seen.has(p) && Math.hypot(p.u.x - group[i].u.x, p.u.y - group[i].u.y) <= SHOT.cluster) {
          seen.add(p); group.push(p);
        }
      }
    }

    const core = group.map((p) => p.u), ids = new Set(core), extras = [];
    let hero = null, hs = 0, totalVal = 0, mask = 0;
    for (const p of group) {
      const u = p.u;
      totalVal += p.val;
      mask |= 1 << (u.f & 15);
      // 英雄特写选角：优先旗舰 > 主力舰 > 高击杀大型舰，且要求血量尚可（濒危交给专门高潮镜头）
      if ((u.cls === 'L' || u.def.flagship) && !u.isStructure && p.hot && u.hp > u.maxHp * 0.25) {
        const tierMul = u.def.flagship ? 3.2 : u.def.tier === 'capital' ? 1.8 : 1.0;
        const s = (u.value + u.kills * 25) * tierMul;
        if (s > hs) { hs = s; hero = u; }
      }
      for (const m of u.mounts || []) {
        if (m.tgt?.alive && !ids.has(m.tgt) && Math.hypot(m.tgt.x - u.x, m.tgt.y - u.y) <= SHOT.search) {
          ids.add(m.tgt);
          extras.push(m.tgt);
        }
      }
    }
    // 被攻击方入画了，攻击方也要入画：远程炮击核心团的单位同样作为候选纳入
    const coreSet = new Set(core);
    for (const u of world.units) {
      if (!u.alive || ids.has(u) || !u.mounts) continue;
      for (const m of u.mounts) {
        if (m.w.kind === 'pd' || !coreSet.has(m.tgt)) continue;
        if (Math.hypot(m.tgt.x - u.x, m.tgt.y - u.y) <= SHOT.search) { ids.add(u); extras.push(u); }
        break;
      }
    }
    const fitted = trimToReadable(core, extras, cap, defaultPad());
    const multi = popcount(mask) >= 2;
    const isClash = firing && multi && totalVal >= SHOT.clashVal;
    return { ...fitted, hero, firing: firing && group.length >= SHOT.minFight, isClash, totalVal };
  }

  // ── 英雄特写：名副其实的近景构图 + 慢推呼吸 ──────────────────

  function computeHeroFrame(u) {
    const compact = isCompactView();
    const minZ = compact ? SHOT.mobileHeroMin : SHOT.heroMin;
    const maxZ = compact ? SHOT.mobileHero : SHOT.hero;
    // 只纳入主角舰与贴身交火敌舰（不把 1500 外的狙击目标拉进来毁掉特写！）
    const pts = [u];
    let bestTgt = null, bestVal = -1, keep = false;
    for (const m of u.mounts || []) {
      const t = m.tgt;
      if (!t?.alive) continue;
      const d = Math.hypot(t.x - u.x, t.y - u.y);
      if (d <= MOTION.heroVicinity && !pts.includes(t)) pts.push(t);
      if (m.w.kind === 'pd') continue;
      if (t === heroTgt) keep = true;
      if ((t.value || 10) > bestVal) { bestVal = t.value || 10; bestTgt = t; }
    }
    // 主目标整段特写内锁定，只有死亡或不再被瞄准才换，避免构图偏移方向左右翻
    if (heroOf !== u || !heroTgt?.alive || !keep) { heroTgt = bestTgt; heroOf = u; }
    const mainTgt = heroTgt;
    // 打得最狠的攻击者：主角正被谁打
    let attacker = null, atkVal = -1;
    if (world.time - u.lastHit < 3) {
      for (const a of world.units) {
        if (!a.alive || !foe(world, a.f, u.f) || !a.mounts || pts.includes(a)) continue;
        if (Math.hypot(a.x - u.x, a.y - u.y) > SHOT.search) continue;
        if (a.mounts.some((m) => m.tgt === u && m.w.kind !== 'pd') && unitWeight(a) > atkVal) { atkVal = unitWeight(a); attacker = a; }
      }
    }
    // 攻击方与被攻击方能以可读景别同框时一并框进来（不再偏移构图）
    const duelMin = Math.max(readableFloor() * 1.4, SHOT.heroDuel);
    let duel = false;
    for (const extra of [mainTgt, attacker]) {
      if (!extra || pts.includes(extra)) continue;
      if (bounds([...pts, extra], maxZ, defaultPad()).z >= duelMin) { pts.push(extra); duel = true; }
    }
    const f = bounds(pts, maxZ, defaultPad());
    const z = Math.max(duel ? duelMin : minZ, Math.min(maxZ, f.z));
    let x = f.x, y = f.y;
    // 框不下时退而朝主射击目标方向轻微偏移构图，让炮火与弹道斜穿画面更具电影张力
    if (mainTgt && !pts.includes(mainTgt)) {
      const dx = mainTgt.x - u.x, dy = mainTgt.y - u.y, d = Math.hypot(dx, dy) || 1;
      const shift = (Math.min(cam.vw, cam.vh) / z) * MOTION.heroBias;
      x += (dx / d) * shift;
      y += (dy / d) * shift;
    }
    return { x, y, z };
  }

  function trackHero(realDt) {
    const u = st.hero;
    if (!u?.alive) return;
    const f = computeHeroFrame(u);
    const maxZ = isCompactView() ? SHOT.mobileHero : SHOT.hero;
    const z = applyBreath(f.z, maxZ, realDt);
    blendTarget(f.x, f.y, z, realDt, cam.inTransition);
    st.fx = u.x; st.fy = u.y;
  }

  // ── 开场头 10 秒建置导演与间歇期行军选取 ─────────────────────

  const dest = { x: 0, y: 0 };

  // 挑选最值得看的行军编队：优先最快即将接敌的对冲先锋，其次冲向高价值中心/内圈节点的强编队
  function pickBestSquad(preferVanguard = false) {
    const strikes = [];
    for (const s of world.squads) {
      if (s.role === 'strike' && !s.dead && s.members.length) strikes.push(s);
    }
    if (!strikes.length) return null;

    // 1. 若两支敌对打击编队正快速相向逼近，优先抢先卡位它们即将相遇的先锋
    let clashPair = null, bestEta = Infinity;
    for (let i = 0; i < strikes.length; i++) {
      const a = strikes[i];
      for (let j = i + 1; j < strikes.length; j++) {
        const b = strikes[j];
        if (!foe(world, a.f, b.f)) continue;
        const d = Math.hypot(b.cx - a.cx, b.cy - a.cy);
        const spd = Math.max(80, (a.speed || 100) + (b.speed || 100));
        const eta = d / spd;
        if (d < 2200 && eta < bestEta) { bestEta = eta; clashPair = [a, b, d]; }
      }
    }
    if (clashPair && !preferVanguard) {
      return { pair: clashPair, sq: clashPair[0].str >= clashPair[1].str ? clashPair[0] : clashPair[1] };
    }

    // 2. 按综合观赏度打分：战力 + 临近高价值节点/敌方母星 + 含旗舰加分
    let best = null, bestScore = -1;
    for (const s of strikes) {
      let score = s.str;
      if (s.members.some((u) => u.alive && u.def.flagship)) score *= 1.8;
      if (s.order) {
        orderPoint(s, dest);
        const d = Math.hypot(dest.x - s.cx, dest.y - s.cy);
        if (s.order.node) {
          const distCenter = Math.hypot(s.order.node.x - world.cx, s.order.node.y - world.cy);
          const centerBonus = distCenter < world.size * 0.25 ? 1.55 : 1.15;
          score *= centerBonus * (1 + Math.max(0, 1 - d / 2600) * 0.45);
        } else if (s.order.unit?.isHome) {
          score *= 1.65;
        }
      }
      if (preferVanguard) {
        // 开场期偏爱离母星不远但已经列阵起航、能同框母星/船坞/首节点的编队
        const home = world.factions[s.f]?.home;
        if (home?.alive) {
          const dh = Math.hypot(s.cx - home.x, s.cy - home.y);
          if (dh > 260 && dh < 1300) score *= 1.4;
        }
      }
      if (score > bestScore) { bestScore = score; best = s; }
    }
    return best ? { sq: best, pair: null } : null;
  }

  function frameSquad(sq, cap = SHOT.cruise, includeHome = false) {
    const floor = readableFloor();
    const points = sq.members.filter((u) => u.alive);
    if (!points.length) points.push({ x: sq.cx, y: sq.cy, radius: 40 });
    if (includeHome) {
      const home = world.factions[sq.f]?.home;
      if (home?.alive && Math.hypot(home.x - sq.cx, home.y - sq.cy) <= OPENING.homeIncludeDist) {
        const withHome = [...points, home];
        if (bounds(withHome, cap).z >= floor * 1.08) points.push(home);
      }
    }
    // 只有纳入目的地后景别仍高于可读底线时才把目的地一起框进来，防止窄屏/横屏被远目标拉成全局小点
    if (sq.order) {
      orderPoint(sq, dest);
      const d = Math.hypot(dest.x - sq.cx, dest.y - sq.cy);
      if (d < WIDE.march) {
        const cand = [...points, { x: dest.x, y: dest.y, radius: 55 }];
        if (bounds(cand, cap).z >= floor * 1.12) points.push({ x: dest.x, y: dest.y, radius: 55 });
      }
    }
    const f = bounds(points, cap);
    const z = Math.max(floor, f.z);
    return { ...f, z, points, lead: sq, floor };
  }

  function lull() {
    const pick = pickBestSquad(false);
    // 若两支敌对编队即将迎面相撞且可清晰同框，提前框住双军对冲！
    if (pick?.pair) {
      const [a, b] = pick.pair;
      const pts = [...a.members.filter((u) => u.alive), ...b.members.filter((u) => u.alive)];
      if (pts.length >= 2) {
        const f = bounds(pts, SHOT.cruise);
        if (f.z >= readableFloor()) {
          if (!aimFrame({ ...f, points: pts, floor: readableFloor() }, T.shot.fleet, SHOT.cruise, defaultPad(), 'battle', { curve: 'cinema' })) return false;
          marchSq = pick.sq;
          st.fx = f.x; st.fy = f.y; st.hero = null;
          return true;
        }
      }
    }

    let sq = pick?.sq || null;
    if (marchSq && marchSq.role === 'strike' && !marchSq.dead && marchSq.members.length &&
      (!sq || sq.str < marchSq.str * PICK.fleetRatio || !settled(PICK.fleetHold))) {
      sq = marchSq;
    }
    if (sq) {
      const f = frameSquad(sq, SHOT.cruise, false);
      if (!aimFrame(f, T.shot.fleet, SHOT.cruise, defaultPad(), 'lead', { curve: 'cinema' })) return false;
      marchSq = sq; st.fx = sq.cx; st.fy = sq.cy;
    } else if (!aim(world.cx, world.cy, overview(), T.shot.overview, 'overview', { curve: 'gentle' })) {
      return false;
    }
    st.hero = null;
    return true;
  }

  // 开场编排：第 0–2.5s 星域建置慢推 → 第 2.5–8+s 俯冲推入先锋出征（同框母星与首节点）→ 实战打响无缝切交火
  function handleOpening(realDt, hasLiveFight) {
    if (openingPhase === 'done') return false;
    if (st.clock > OPENING.window) { openingPhase = 'done'; return false; }

    if (openingPhase === 'overview') {
      st.label = T.shot.overview;
      shotMotion = 'overview';
      // 等开场全局停足 overviewHold 秒，或战场上意外提前爆发实战才推入
      if (st.clock >= OPENING.overviewHold || (hasLiveFight && settled(1.8))) {
        if (hasLiveFight) { openingPhase = 'done'; return false; }
        const pick = pickBestSquad(true);
        if (pick?.sq && settled(OPENING.overviewHold - 0.1)) {
          const f = frameSquad(pick.sq, OPENING.launchZoom, true);
          openingSq = pick.sq;
          openingPhase = 'vanguard';
          marchSq = pick.sq;
          st.fx = f.x; st.fy = f.y;
          beginShot(f.x, f.y, f.z, T.shot.fleet, 'lead', { curve: 'gentle', duration: 1.55, arc: 0 });
          composition = { points: f.points, cap: OPENING.launchZoom, pad: defaultPad(), lead: pick.sq, floor: f.floor };
          return true;
        }
      }
      return true;
    }

    if (openingPhase === 'vanguard') {
      // 一旦出现实战且当前先锋镜已停够基本时长，立刻交还给常规导演接住首战！
      if (hasLiveFight && settled(HOLD.min)) {
        openingPhase = 'done';
        return false;
      }
      if (settled(OPENING.vanguardHold) || !openingSq || openingSq.dead || !openingSq.members.length) {
        openingPhase = 'done';
        return false;
      }
      return true;
    }
    return false;
  }

  // ── 多线全景判定 ────────────────────────────────────────────

  function fronts(best, bs, cand) {
    const n0 = best % n, m0 = Math.floor(best / n);
    if (liveAround(n0, m0) < WIDE.live || valAround(n0, m0) < WIDE.minVal) return null;
    const k = st.wide ? WIDE.leave : WIDE.enter;
    const list = [{ cx: n0, cy: m0, s: bs }];
    cand.sort((a, b) => b.s - a.s);
    for (const c of cand) {
      if (list.length >= WIDE.max || c.s < bs * k) break;
      const cx = c.i % n, cy = Math.floor(c.i / n);
      if (list.some((f) => Math.max(Math.abs(f.cx - cx), Math.abs(f.cy - cy)) < WIDE.gap)) continue;
      if (liveAround(cx, cy) < WIDE.live || valAround(cx, cy) < WIDE.minVal) continue;
      list.push({ cx, cy, s: c.s });
    }
    return list.length >= 2 ? list.map((f) => ({ x: (f.cx + 0.5) * CELL, y: (f.cy + 0.5) * CELL, s: f.s })) : null;
  }

  function wideFrame(fs) {
    const points = [];
    for (const f of fs) {
      const local = frame(f.x, f.y, SHOT.search);
      if (local) points.push(...local.points);
      else points.push({ x: f.x, y: f.y, radius: 120 });
    }
    return { ...bounds(points, SHOT.min, WIDE.pad), points };
  }

  function aimWide(fs) {
    const f = wideFrame(fs);
    aimFrame(f, T.shot.fronts, SHOT.min, WIDE.pad, 'sweep', { curve: 'gentle' });
  }

  // ── 主决策循环 ──────────────────────────────────────────────

  function think(realDt) {
    st.pick -= realDt;
    if (st.pick > 0) return;
    st.pick = PICK.every;
    st.cutting = false;

    // 绝对停稳锁：转场中或未停足最短停留时长，任何选场路径都不抢镜
    if (openingPhase === 'overview') {
      countLive();
      let liveCount = 0;
      for (let i = 0; i < live.length; i++) liveCount += live[i];
      if (handleOpening(realDt, liveCount >= SHOT.minFight)) return;
    }

    if (!settled()) return;

    // 终局胜负已分：落在最后倒下的母星并优雅慢拉定格
    if (world.over) {
      if (st.cue?.kind === 'over') return;
      st.cue = null; st.hero = null; st.wide = false;
      const loser = world.factions.filter((F) => !F.alive && !F.invader).sort((a, b) => b.diedAt - a.diedAt)[0];
      const anchor = loser?.home || { x: world.cx, y: world.cy, radius: 120 };
      const f = bounds([anchor], SHOT.cruise);
      st.cue = {
        key: 'over', priority: CLIMAX.overPriority, hold: 99,
        x: anchor.x, y: anchor.y, zoom: Math.max(readableFloor(), f.z),
        u: null, t: null, label: T.shot.finale, motion: 'pull', kind: 'over',
      };
      beginShot(f.x, f.y, Math.max(readableFloor(), f.z), T.shot.finale, 'pull', { curve: 'gentle' });
      return;
    }

    countLive();
    const bestCue = anticipate();

    // 若尚在开场先锋出征阶段，检查是否已爆发实战或应继续完成开场
    if (openingPhase === 'vanguard') {
      let liveCount = 0;
      for (let i = 0; i < live.length; i++) liveCount += live[i];
      if (handleOpening(realDt, liveCount >= SHOT.minFight)) return;
    }

    // 高潮预判 / 余韵镜头：到位后必须停够 hold 秒；除非出现明显更紧急的顶级高潮
    if (st.cue && settled(st.cue.hold)) st.cue = null;
    if (st.wide && !settled(WIDE.hold)) return;
    if (bestCue && (!st.cue || bestCue.priority > st.cue.priority + 14) && settled()) {
      const cd = bestCue.kind === 'debut' || bestCue.kind === 'debutPre' ? CLIMAX.debutCd
        : bestCue.kind === 'reinforce' ? CLIMAX.reinfCd
          : bestCue.kind === 'finale' ? 9999 : 12;
      cueCd.set(bestCue.key, st.clock + cd);
      st.cue = { ...bestCue };
      st.hero = null;
      st.wide = false;
      const cf = computeCueFrame(st.cue);
      beginShot(cf.x, cf.y, cf.z, st.cue.label, st.cue.motion || 'battle', { curve: st.cue.curve || 'cinema' });
      st.fx = cf.x; st.fy = cf.y;
      return;
    }
    if (st.cue) { trackCue(realDt); return; }

    // 扫描网格找出最值得看的战区
    let best = -1, bs = 0;
    const cand = [];
    for (let cy = 0; cy < n; cy++) {
      for (let cx = 0; cx < n; cx++) {
        const i = cy * n + cx;
        if (heat[i] < 0.5 && !live[i] && pre[i] < 1) continue;
        const s = around(cx, cy);
        cand.push({ i, s });
        if (s > bs) { bs = s; best = i; }
      }
    }
    if (best < 0 || bs < 4) { if (lull()) st.wide = false; return; }

    const bx = ((best % n) + 0.5) * CELL, by = (Math.floor(best / n) + 0.5) * CELL;
    const glanceLimit = isCompactView() ? WIDE.mobileGlance : WIDE.glance;
    const detailCd = isCompactView() ? WIDE.mobileDetail : WIDE.detail;

    // 多线开战：短时拉全景交代战略态势；手机上更克制，避免长时间停在远景图标
    const fs = fronts(best, bs, cand);
    if (st.wide) {
      const wf = fs ? wideFrame(fs) : null;
      if (fs && !(wf.z < WIDE.readable && settled(glanceLimit))) {
        aimWide(fs);
        return;
      }
      nextWide = st.clock + detailCd;
      if (!settled(WIDE.hold)) return;
      st.wide = false;
      st.fx = bx; st.fy = by; st.hero = null; st.nextHero = st.clock + SHOT.heroDelay;
      st.cutting = true;
    } else if (fs && st.clock >= nextWide && settled()) {
      const wf = wideFrame(fs);
      // 手机端如果多线拉得极远且只是小摩擦，不强切远景，除非确实两条大战线同时爆发
      if (!isCompactView() || wf.z >= overview() * 1.4 || bs >= 55) {
        st.wide = true; st.hero = null;
        st.cutting = true;
        aimWide(fs);
        return;
      }
    }

    const curCx = Math.floor(st.fx / CELL), curCy = Math.floor(st.fy / CELL);
    const inBounds = curCx >= 0 && curCy >= 0 && curCx < n && curCy < n;
    const cur = inBounds ? around(curCx, curCy) : 0;
    const moved = Math.hypot(bx - st.fx, by - st.fy) > CELL * 1.6;
    const bestPre = preAround(best % n, Math.floor(best / n));
    const tourSec = world.finale ? PICK.finaleTour : PICK.tour;

    // 换场判定（已由上方 settled() 守门）：别处明显更精彩 / 此处已冷 / 巡场超时
    const cold = inBounds && liveAround(curCx, curCy) < 1 && preAround(curCx, curCy) < 15 &&
      (liveAround(best % n, Math.floor(best / n)) >= 2 || bestPre >= 24);
    if (moved && settled() && (visited.get(best) || 0) <= st.clock &&
      ((bs > cur * PICK.stronger + PICK.extra && st.dwell > PICK.hold) ||
        cur < 3 || cold || (st.dwell > tourSec && bs > cur * 0.9))) {
      if (inBounds) visited.set(curCy * n + curCx, st.clock + PICK.revisit);
      st.fx = bx; st.fy = by; st.hero = null; st.nextHero = st.clock + SHOT.heroDelay;
      st.cutting = true;
    } else if (!moved) {
      st.fx += (bx - st.fx) * FRAME.drift;
      st.fy += (by - st.fy) * FRAME.drift;
    }

    const f = frame(st.fx, st.fy, SHOT.search);
    if (!f) { lull(); return; }
    const fCx = Math.floor(st.fx / CELL), fCy = Math.floor(st.fy / CELL);
    const preHot = fCx >= 0 && fCy >= 0 && fCx < n && fCy < n && preAround(fCx, fCy) >= 22;
    if (!f.firing && !preHot && !st.hero) { lull(); return; }

    // 英雄特写：每隔一阵拉近主力舰 / 旗舰，到位后以慢推欣赏 heroFor 秒
    if (st.hero && (!st.hero.alive || settled(SHOT.heroFor))) {
      st.hero = null;
      st.nextHero = st.clock + SHOT.heroEvery;
      st.cutting = true;
    }
    if (!st.hero && f.hero && st.clock > st.nextHero && settled() && !world.finale) {
      st.hero = f.hero;
      const hf = computeHeroFrame(st.hero);
      beginShot(hf.x, hf.y, hf.z, T.shot.hero(tr(st.hero.def.name)), 'push', { curve: 'cinema' });
      return;
    }
    if (st.hero) {
      trackHero(realDt);
      st.label = T.shot.hero(tr(st.hero.def.name));
      return;
    }

    const battleLabel = f.isClash ? T.shot.clash : T.shot.battle;
    aimFrame(f, battleLabel, SHOT.max, defaultPad(), 'battle', { curve: 'cinema' });
  }

  // alpha：渲染插值系数（与 renderer 画舰船用的同一个），跟随镜头据此追画面上的平滑位置而不是按模拟步跳变的坐标
  function update(realDt, simDt, alpha = 1) {
    if (!world) return;
    st.clock += realDt;
    if (simDt > 0) decay(simDt);
    if (cam.decayShake) cam.decayShake(realDt);
    else {
      cam.shake *= Math.exp(-realDt * 6);
      if (cam.shake < 0.2) cam.shake = 0;
    }

    if (st.mode === 'follow') {
      // 跟随的舰船没了：留在原地转自由镜头，绝不擅自夺回观众控制权
      if (!st.follow || !st.follow.alive) { st.follow = null; st.mode = 'manual'; return; }
      const u = st.follow;
      const fx = u.px + (u.x - u.px) * alpha, fy = u.py + (u.y - u.py) * alpha;
      if (cam.stepFollow) cam.stepFollow(fx, fy, realDt);
      else {
        const k = 1 - Math.exp(-realDt * 8);
        cam.x += (fx - cam.x) * k;
        cam.y += (fy - cam.y) * k;
      }
      return;
    }
    if (st.mode !== 'auto') return;

    think(realDt);

    // 每帧连续追踪目标主体（不重新选场，只跟随当前主体运动与呼吸微推拉）
    if (openingPhase === 'overview') {
      const z = applyBreath(overview(), overview() * 1.15, realDt);
      st.tx = world.cx; st.ty = world.cy; st.tz = z;
    } else if (st.cue) {
      trackCue(realDt);
    } else if (st.hero && st.hero.alive) {
      trackHero(realDt);
    } else {
      trackFrame(realDt);
    }

    // 推进相机运动学（弧线转场 / 临界阻尼平滑跟踪）
    const tracking = !!(st.cue || st.hero || composition);
    if (cam.stepMotion) {
      cam.stepMotion(st.tx, st.ty, st.tz, realDt, simDt, { tracking });
    } else {
      const dt = Math.max(realDt, simDt / (tracking ? 1 : MOTION.simScale));
      const k = 1 - Math.exp(-dt * 4.5);
      cam.x += (st.tx - cam.x) * k;
      cam.y += (st.ty - cam.y) * k;
      cam.zoom *= Math.pow(st.tz / cam.zoom, 1 - Math.exp(-dt * 2.5));
    }

    // 到位与停留判定：带滞回容差，确保转场完全落稳后才开始计 dwell
    const posTol = st.arrived ? HOLD.trackNear : HOLD.near;
    const zTol = st.arrived ? HOLD.trackZoomTol : HOLD.zoomTol;
    const near = !cam.inTransition &&
      Math.hypot(st.tx - cam.x, st.ty - cam.y) * cam.zoom < Math.min(cam.vw, cam.vh) * posTol &&
      Math.abs(Math.log(st.tz / Math.max(1e-4, cam.zoom))) < zTol;

    if (!near) {
      // 同一镜头内跟拍短暂偏离只暂停计时；换场由 beginShot 清零 dwell
      stableFor = 0; st.arrived = false;
    } else if (!st.arrived) {
      stableFor += realDt;
      if (stableFor >= HOLD.stable) st.arrived = true;
    } else {
      st.dwell += realDt;
    }
  }

  return {
    state: st, setWorld, onEvents, update,
    setAuto() {
      if (st.mode === 'auto') return;
      if (cam.stopMotion) cam.stopMotion();
      st.mode = 'auto'; st.follow = null; st.hero = null; st.cue = null; st.wide = false; st.pick = 0;
      openingPhase = 'done';
      st.tx = cam.x; st.ty = cam.y; st.tz = cam.zoom; st.fx = cam.x; st.fy = cam.y;
      st.dwell = HOLD.min; st.arrived = true; stableFor = 0; composition = null; goal = null;
      resetZoom(); zs.rest = 0;
    },
    setManual() {
      if (cam.stopMotion) cam.stopMotion();
      st.mode = 'manual'; st.follow = null; st.hero = null; st.cue = null; composition = null;
    },
    followUnit(u) {
      if (cam.stopMotion) cam.stopMotion();
      st.mode = 'follow'; st.follow = u; st.hero = null; st.cue = null; composition = null;
      if (cam.zoom < 0.7) cam.zoom = 0.9;
    },
    get followed() {
      return st.mode === 'follow' ? st.follow : st.mode === 'auto' ? (st.cue?.u?.alive ? st.cue.u : st.hero) : null;
    },
  };
}
