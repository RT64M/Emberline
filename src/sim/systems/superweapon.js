// Lv6 终极武器（data/superweapons.js、balance.superweapon）：研发到 Lv6 后，母星背向战场中心一侧可以造一座本家的武器建筑。
// 第一次建成后免费充能一次（被毁重建的不再免费）；此后每次充能都要花钱，充满后由势力层 AI 选择打舰队还是打基地（ai/brains/default/superweapon.js），
// 选定后先瞄准 balance.superweapon.aim 秒（顶部横幅与镜头先到）再开火，开火后冷却。
// 武器建筑可以被打掉（充能作废、钱不退），之后可以重建。
//   打舰队：按本家武器的打击形状（data/superweapons.js 的 kind）结算；按舰级扣最大船体的比例，绕过护盾与装甲。
//   打基地：母星船体扣掉一大截但有保底、护盾清零；母星周围的轨道建筑（船坞、炮台、平台、武器建筑等）全部摧毁。
// 落点前的延迟、孢云的逐跳、弹幕的逐发都排进 world.swHits，按时间结算。preview 给 AI 估一个落点能打掉多少敌舰价值，和结算共用同一套形状。
// 事件：swBuild（开工）、swCharge（开始充能，free 表示首次免费）、swReady、swAim（选定目标、开始瞄准，secs 秒后开火）、
// swFire（开火，mode 为 fleet / base）、swLost（武器被毁）、
// swPulse / swShell（孢云一跳、弹幕一发：只给画面用）。
import { SUPERWEAPONS, UNIT_DEFS } from '../../data/index.js';
import { createUnit } from '../entities.js';
import { killUnit } from './damage.js';
import { foe } from '../relations.js';
import { atan2, cos, hypot, pow, sin } from '../math.js';

export function setupSuperweapons(world) {
  world.swHits = [];
  for (const F of world.factions) F.sw = { u: null, phase: 'none', at: 0, until: 0, readyAt: 0, shots: 0, freeUsed: false, aim: null };   // none → building → charging → ready → aiming → cooldown → idle → charging …
}

const swDef = (F) => SUPERWEAPONS[F.def.superweapon] || null;

// 武器建筑的位置：母星背向战场中心一侧 slotDist 处（建造与公转随动共用）
export function superweaponPos(world, F, out) {
  const h = F.home, dx = h.x - world.cx, dy = h.y - world.cy, d = hypot(dx, dy) || 1, k = world.cfg.superweapon.slotDist;
  out.x = h.x + (dx / d) * k;
  out.y = h.y + (dy / d) * k;
  out.a = atan2(-dy, -dx);   // 炮口朝向战场中心
  return out;
}

// 已研发、母星还在、眼下没有武器建筑
export function canBuildSuperweapon(world, F) {
  return !!swDef(F) && F.alive && !F.invader && F.tech.known.superweapon && F.home.alive && F.sw.phase === 'none' &&
    F.credits >= UNIT_DEFS[swDef(F).structure].cost;
}

export function buildSuperweapon(world, F) {
  if (!canBuildSuperweapon(world, F)) return false;
  const p = superweaponPos(world, F, {});
  const u = createUnit(world, swDef(F).structure, F.idx, p.x, p.y, p.a);
  u.building = { t: 0, total: u.def.build };
  u.hp = u.maxHp * 0.2;
  u.shield = 0;
  F.credits -= u.def.cost;
  F.sw.u = u;
  F.sw.phase = 'building';
  world.events.push({ t: 'spend', f: F.idx, amount: u.def.cost, what: u.def.name });
  world.events.push({ t: 'swBuild', f: F.idx, x: u.x, y: u.y, u });
  return true;
}

export function canChargeSuperweapon(world, F) {
  return F.sw.phase === 'idle' && F.sw.u?.alive && F.credits >= world.cfg.superweapon.chargeCost;
}

function charge(world, F, free) {
  const c = world.cfg.superweapon, S = F.sw;
  S.phase = 'charging';
  S.at = world.time;
  const secs = free ? c.charge : c.recharge;
  S.until = world.time + secs;
  world.events.push({ t: 'swCharge', f: F.idx, x: S.u.x, y: S.u.y, u: S.u, secs, free });
}

export function chargeSuperweapon(world, F) {
  if (!canChargeSuperweapon(world, F)) return false;
  const cost = world.cfg.superweapon.chargeCost;
  F.credits -= cost;
  world.events.push({ t: 'spend', f: F.idx, amount: cost, what: swDef(F).name });
  charge(world, F, false);
  return true;
}

// ── 打击形状 ──
// 敌舰（不含建筑）里会被这一击打到的：对 F 敌对、活着
const enemyShip = (world, F, u) => u.alive && !u.isStructure && foe(world, F.idx, u.f);
const frac = (world, u, power) => Math.min(1, (world.cfg.superweapon.hit[u.def.tier] ?? 0.5) * power);

// 长条光矛：落点为中心、沿 ang 方向的条带
function inLance(u, x, y, ang, L, half) {
  const dx = u.x - x, dy = u.y - y, c = cos(ang), s = sin(ang);
  return Math.abs(dx * c + dy * s) <= L / 2 && Math.abs(-dx * s + dy * c) <= half + u.radius;
}
function lanceAng(world, F, x, y) {
  const o = F.sw.u?.alive ? F.sw.u : F.home;
  return atan2(y - o.y, x - o.x);
}
// 棱光：半径内价值最高的若干艘
function prismTargets(world, F, def, x, y) {
  const r2 = def.radius * def.radius, list = [];
  for (const u of world.units) if (enemyShip(world, F, u) && pow(u.x - x, 2) + pow(u.y - y, 2) <= r2) list.push(u);
  list.sort((a, b) => b.value - a.value || a.id - b.id);
  return list.slice(0, def.beams);
}

// 估一个落点能打掉多少敌舰价值（造价 × 预计扣掉的船体比例，封顶为整艘）
export function previewFleet(world, F, x, y) {
  const def = swDef(F);
  if (!def) return 0;
  let v = 0;
  if (def.kind === 'prism') {
    for (const u of prismTargets(world, F, def, x, y)) v += u.value * Math.min(1, frac(world, u, def.power) / (u.hp / u.maxHp));
    return v;
  }
  const ang = def.kind === 'lance' ? lanceAng(world, F, x, y) : 0;
  const R = def.kind === 'lance' ? def.length / 2 + def.half : def.radius;
  for (const u of world.units) {
    if (!enemyShip(world, F, u) || Math.abs(u.x - x) > R || Math.abs(u.y - y) > R) continue;
    let k = 0;
    if (def.kind === 'lance') k = inLance(u, x, y, ang, def.length, def.half) ? frac(world, u, def.power) : 0;
    else if (pow(u.x - x, 2) + pow(u.y - y, 2) <= def.radius * def.radius) {
      // 孢云：舰船会往外跑，按挨到七成的跳数估；弹幕：按落点均匀分布估每艘挨几发
      k = def.kind === 'bloom' ? frac(world, u, def.power) * 0.7 : frac(world, u, def.power) * def.shells * pow(def.blast / def.radius, 2);
    }
    if (k > 0) v += u.value * Math.min(1, k / (u.hp / u.maxHp));
  }
  return v;
}

// 能打基地的对手：母星还在
export const baseTargetOk = (world, F, E) => E !== F && E.alive && !E.invader && E.home.alive && foe(world, F.idx, E.idx);

// 估打基地的分量：母星能扣掉的那截按 base.worth 折算，加上半径内所有轨道建筑的造价（整座摧毁）
export function previewBase(world, F, E) {
  const c = world.cfg.superweapon.base, h = E.home;
  let v = c.worth * Math.max(0, Math.min(c.hull, h.hp / h.maxHp - c.floor)) / c.hull;
  const r2 = c.radius * c.radius;
  for (const u of world.units) {
    if (!u.alive || u.f !== E.idx || !u.isStructure || u.isHome || pow(u.x - h.x, 2) + pow(u.y - h.y, 2) > r2) continue;
    v += u.def.cost || 0;
  }
  return v;
}

// ── 瞄准与开火 ──
// AI 选定目标后调 aimSuperweapon：先瞄准 aim 秒（swAim 事件让顶部横幅与镜头先到），到点由 superweapons() 调 fire 真正开火。
// 打舰队时记下离落点最近的敌方编队（anchor）：舰队这几秒会移动，开火时在原落点与它此刻的重心里取估值高的那个。
export function aimSuperweapon(world, F, mode, x, y, E = null) {
  const S = F.sw, def = swDef(F), c = world.cfg.superweapon;
  if (S.phase !== 'ready' || !S.u?.alive) return false;
  if (mode === 'base' && !(E && baseTargetOk(world, F, E))) return false;
  let anchor = null;
  if (mode === 'fleet') {
    let bd = Infinity;
    for (const sq of world.squads) {
      if (sq.dead || !sq.members.length || !foe(world, F.idx, sq.f)) continue;
      const d = hypot(sq.cx - x, sq.cy - y);
      if (d < bd) { bd = d; anchor = sq; }
    }
  }
  const tx = mode === 'base' ? E.home.x : x, ty = mode === 'base' ? E.home.y : y;
  S.phase = 'aiming';
  S.aim = { mode, x: tx, y: ty, E: E ? E.idx : -1, anchor, fireAt: world.time + c.aim };
  world.events.push({ t: 'swAim', f: F.idx, mode, kind: def.kind, x: S.u.x, y: S.u.y, tx, ty, to: E ? E.idx : anchor ? anchor.f : -1, secs: c.aim, sq: anchor, u: S.u });
  return true;
}

function fire(world, F) {
  const S = F.sw, def = swDef(F), c = world.cfg.superweapon, A = S.aim;
  S.aim = null;
  const mode = A.mode, E = A.E >= 0 ? world.factions[A.E] : null;
  // 目标母星在瞄准期间没了：这一发不算，回到待命让 AI 重选
  if (mode === 'base' && !baseTargetOk(world, F, E)) { S.phase = 'ready'; return; }
  let x = A.x, y = A.y;
  if (mode === 'fleet' && A.anchor && !A.anchor.dead && A.anchor.members.length && previewFleet(world, F, A.anchor.cx, A.anchor.cy) > previewFleet(world, F, x, y)) {
    x = A.anchor.cx; y = A.anchor.cy;
  }
  const src = S.u, t = world.time;
  const ev = { t: 'swFire', f: F.idx, mode, kind: def.kind, x: src.x, y: src.y, tx: x, ty: y, to: E ? E.idx : -1, hitIn: mode === 'base' ? c.base.delay : c.delay };
  if (mode === 'base') {
    ev.tx = E.home.x; ev.ty = E.home.y;
    world.swHits.push({ at: t + c.base.delay, f: F.idx, src, type: 'base', E: E.idx });
  } else if (def.kind === 'lance') {
    ev.ang = lanceAng(world, F, x, y);
    ev.length = def.length; ev.half = def.half;
    world.swHits.push({ at: t + c.delay, f: F.idx, src, type: 'lance', x, y, ang: ev.ang, power: def.power });
  } else if (def.kind === 'prism') {
    const units = prismTargets(world, F, def, x, y);
    ev.units = units;
    ev.radius = def.radius;
    world.swHits.push({ at: t + c.delay, f: F.idx, src, type: 'units', units, power: def.power });
  } else if (def.kind === 'bloom') {
    ev.radius = def.radius; ev.dur = def.ticks * def.every;
    for (let i = 0; i < def.ticks; i++) world.swHits.push({ at: t + c.delay + i * def.every, f: F.idx, src, type: 'area', x, y, r: def.radius, power: def.power / def.ticks, pulse: i });
  } else if (def.kind === 'barrage') {
    ev.radius = def.radius; ev.dur = def.dur;
    const rng = world.rng;
    ev.shells = [];   // 每一发的落点与开火后几秒落地：只给画面用，让导弹正好飞到这一发的落点
    for (let i = 0; i < def.shells; i++) {
      const a = rng.range(0, Math.PI * 2), r = Math.sqrt(rng.next()) * def.radius;
      const h = { at: t + c.delay + rng.range(0, def.dur), f: F.idx, src, type: 'area', x: x + cos(a) * r, y: y + sin(a) * r, r: def.blast, power: def.power, shell: true };
      world.swHits.push(h);
      ev.shells.push({ x: h.x, y: h.y, dt: h.at - t });
    }
  }
  S.phase = 'cooldown';
  S.at = t;
  S.until = t + c.cooldown;
  S.shots++;
  F.stats.swShots = (F.stats.swShots || 0) + 1;
  world.events.push(ev);
}

// 扣船体：绕过护盾与装甲；入侵计分照样按实际扣掉的记
function strike(world, F, src, u, k) {
  if (!u.alive || k <= 0) return;
  const before = u.hp + u.shield;
  u.hp -= u.maxHp * k;
  u.lastHit = world.time;
  const dealt = before - (Math.max(0, u.hp) + u.shield);
  F.stats.dmg += dealt;
  if (u.taken && F.idx < u.taken.length) u.taken[F.idx] += dealt;
  if ((u.isHome || u.prod) && foe(world, F.idx, u.f)) { const E = world.factions[u.f]; E.hurtBy = F.idx; E.hurtAt = world.time; }
  world.events.push({ t: 'hit', x: u.x, y: u.y, d: u.maxHp * k, f: u.f, sh: false, u });
  if (u.hp <= 0) killUnit(world, u, src);
}

function resolve(world, h) {
  const F = world.factions[h.f], c = world.cfg.superweapon;
  if (h.type === 'base') {
    const E = world.factions[h.E], home = E.home;
    if (!home.alive) return;
    // 母星重创不摧毁：扣到保底为止，护盾清零
    const floor = home.maxHp * c.base.floor;
    if (home.hp > floor) strike(world, F, h.src, home, Math.min(c.base.hull, (home.hp - floor) / home.maxHp));
    home.shield = 0;
    const r2 = c.base.radius * c.base.radius;
    for (const u of world.units) {
      if (!u.alive || u.f !== E.idx || !u.isStructure || u.isHome || pow(u.x - home.x, 2) + pow(u.y - home.y, 2) > r2) continue;
      u.shield = 0;
      strike(world, F, h.src, u, 1);   // 轨道建筑整座摧毁
    }
    world.events.push({ t: 'swBase', f: F.idx, to: E.idx, x: home.x, y: home.y });
    return;
  }
  if (h.type === 'units') { for (const u of h.units) if (enemyShip(world, F, u)) strike(world, F, h.src, u, frac(world, u, h.power)); return; }
  if (h.type === 'lance') {
    const def = swDef(F);
    for (const u of world.units) if (enemyShip(world, F, u) && inLance(u, h.x, h.y, h.ang, def.length, def.half)) strike(world, F, h.src, u, frac(world, u, h.power));
    return;
  }
  // 圆形范围：孢云一跳、弹幕一发
  world.events.push(h.shell ? { t: 'swShell', f: h.f, x: h.x, y: h.y, r: h.r } : { t: 'swPulse', f: h.f, x: h.x, y: h.y, r: h.r, i: h.pulse });
  // 拷一份：击毁舰船时的连锁结算可能再用 world.scratch 查网格
  const hits = world.grid.query(h.x, h.y, h.r + 40, world.scratch).slice();
  for (const u of hits) {
    if (!enemyShip(world, F, u)) continue;
    const dx = u.x - h.x, dy = u.y - h.y, rr = h.r + u.radius;
    if (dx * dx + dy * dy <= rr * rr) strike(world, F, h.src, u, frac(world, u, h.power));
  }
}

export function superweapons(world) {
  const t = world.time;
  // 到点的打击：按排进去的顺序结算
  if (world.swHits.length) {
    const due = world.swHits.filter((h) => h.at <= t);
    if (due.length) {
      world.swHits = world.swHits.filter((h) => h.at > t);
      for (const h of due) resolve(world, h);
    }
  }
  for (const F of world.factions) {
    const S = F.sw;
    if (!S || S.phase === 'none') continue;
    if (!S.u.alive || !F.alive) {
      world.events.push({ t: 'swLost', f: F.idx, x: S.u.x, y: S.u.y, phase: S.phase });
      S.u = null;
      S.aim = null;
      S.phase = 'none';
      continue;
    }
    if (S.phase === 'building') {
      if (S.u.building) continue;
      if (S.freeUsed) S.phase = 'idle';   // 重建的：等 AI 花钱充能
      else { S.freeUsed = true; charge(world, F, true); }   // 首次建成免费充能一次
      continue;
    }
    if (S.phase === 'charging' && t >= S.until) { S.phase = 'ready'; S.readyAt = t; world.events.push({ t: 'swReady', f: F.idx, x: S.u.x, y: S.u.y }); continue; }
    if (S.phase === 'aiming' && t >= S.aim.fireAt) { fire(world, F); continue; }
    if (S.phase === 'cooldown' && t >= S.until) S.phase = 'idle';
  }
}
