// Lv6 终极武器（data/superweapons.js、balance.superweapon）：研发到 Lv6 后，母星背向战场中心一侧可以造一座本家的武器建筑。
// 第一次建成后免费充能一次（被毁重建的不再免费）；此后每次充能都要花钱，充满后由势力层 AI 选择打舰队还是打基地（ai/brains/default/superweapon.js），开火后冷却。
// 武器建筑可以被打掉（充能作废、钱不退），之后可以重建。
//   打舰队：按本家武器的打击形状（data/superweapons.js 的 kind）结算；按舰级扣最大船体的比例，绕过护盾与装甲。
//   打基地：重创而不摧毁——母星船体扣掉一大截但有保底、护盾清零，母星周围的设施与平台受重创（可能被打掉）。
// 落点前的延迟、孢云的逐跳、弹幕的逐发都排进 world.swHits，按时间结算。preview 给 AI 估一个落点能打掉多少敌舰价值，和结算共用同一套形状。
// 事件：swBuild（开工）、swCharge（开始充能，free 表示首次免费）、swReady、swFire（开火，mode 为 fleet / base）、swLost（武器被毁）、
// swPulse / swShell（孢云一跳、弹幕一发：只给画面用）。
import { SUPERWEAPONS, UNIT_DEFS } from '../../data/index.js';
import { createUnit } from '../entities.js';
import { killUnit } from './damage.js';
import { foe } from '../relations.js';

export function setupSuperweapons(world) {
  world.swHits = [];
  for (const F of world.factions) F.sw = { u: null, phase: 'none', at: 0, until: 0, readyAt: 0, shots: 0, freeUsed: false };   // none → building → charging → ready → cooldown → idle → charging …
}

const swDef = (F) => SUPERWEAPONS[F.def.superweapon] || null;

// 武器建筑的位置：母星背向战场中心一侧 slotDist 处（建造与公转随动共用）
export function superweaponPos(world, F, out) {
  const h = F.home, dx = h.x - world.cx, dy = h.y - world.cy, d = Math.hypot(dx, dy) || 1, k = world.cfg.superweapon.slotDist;
  out.x = h.x + (dx / d) * k;
  out.y = h.y + (dy / d) * k;
  out.a = Math.atan2(-dy, -dx);   // 炮口朝向战场中心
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
  S.until = world.time + c.charge;
  world.events.push({ t: 'swCharge', f: F.idx, x: S.u.x, y: S.u.y, u: S.u, secs: c.charge, free });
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
  const dx = u.x - x, dy = u.y - y, c = Math.cos(ang), s = Math.sin(ang);
  return Math.abs(dx * c + dy * s) <= L / 2 && Math.abs(-dx * s + dy * c) <= half + u.radius;
}
function lanceAng(world, F, x, y) {
  const o = F.sw.u?.alive ? F.sw.u : F.home;
  return Math.atan2(y - o.y, x - o.x);
}
// 棱光：半径内价值最高的若干艘
function prismTargets(world, F, def, x, y) {
  const r2 = def.radius * def.radius, list = [];
  for (const u of world.units) if (enemyShip(world, F, u) && (u.x - x) ** 2 + (u.y - y) ** 2 <= r2) list.push(u);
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
    else if ((u.x - x) ** 2 + (u.y - y) ** 2 <= def.radius * def.radius) {
      // 孢云：舰船会往外跑，按挨到七成的跳数估；弹幕：按落点均匀分布估每艘挨几发
      k = def.kind === 'bloom' ? frac(world, u, def.power) * 0.7 : frac(world, u, def.power) * def.shells * (def.blast / def.radius) ** 2;
    }
    if (k > 0) v += u.value * Math.min(1, k / (u.hp / u.maxHp));
  }
  return v;
}

// 能打基地的对手：母星还在
export const baseTargetOk = (world, F, E) => E !== F && E.alive && !E.invader && E.home.alive && foe(world, F.idx, E.idx);

// 估打基地的分量：母星能扣掉的那截按 base.worth 折算，加上半径内设施与平台预计扣掉的造价
export function previewBase(world, F, E) {
  const c = world.cfg.superweapon.base, h = E.home;
  let v = c.worth * Math.max(0, Math.min(c.hull, h.hp / h.maxHp - c.floor)) / c.hull;
  const r2 = c.radius * c.radius;
  for (const u of world.units) {
    if (!u.alive || u.f !== E.idx || !u.isStructure || u.isHome || (u.x - h.x) ** 2 + (u.y - h.y) ** 2 > r2) continue;
    v += (u.def.cost || 0) * Math.min(1, c.structures / Math.max(0.05, u.hp / u.maxHp));
  }
  return v;
}

// ── 开火 ──
export function fireSuperweapon(world, F, mode, x, y, E = null) {
  const S = F.sw, def = swDef(F), c = world.cfg.superweapon;
  if (S.phase !== 'ready' || !S.u?.alive) return false;
  if (mode === 'base' && !(E && baseTargetOk(world, F, E))) return false;
  const src = S.u, t = world.time;
  const ev = { t: 'swFire', f: F.idx, mode, kind: def.kind, x: src.x, y: src.y, tx: x, ty: y, to: E ? E.idx : -1 };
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
    for (let i = 0; i < def.shells; i++) {
      const a = rng.range(0, Math.PI * 2), r = Math.sqrt(rng.next()) * def.radius;
      world.swHits.push({ at: t + c.delay + rng.range(0, def.dur), f: F.idx, src, type: 'area', x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, r: def.blast, power: def.power, shell: true });
    }
  }
  S.phase = 'cooldown';
  S.at = t;
  S.until = t + c.cooldown;
  S.shots++;
  F.stats.swShots = (F.stats.swShots || 0) + 1;
  world.events.push(ev);
  return true;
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
  if ((u.isHome || u.prod) && foe(world, F.idx, u.f)) { const E = world.factions[u.f]; E.ai.hurtBy = F.idx; E.ai.hurtAt = world.time; }
  world.events.push({ t: 'hit', x: u.x, y: u.y, d: u.maxHp * k, f: u.f, sh: false, u });
  if (u.hp <= 0) killUnit(world, u, src);
}

function resolve(world, h) {
  const F = world.factions[h.f], c = world.cfg.superweapon;
  if (h.type === 'base') {
    const E = world.factions[h.E], home = E.home;
    if (!home.alive) return;
    // 重创不摧毁：扣到保底为止，护盾清零
    const floor = home.maxHp * c.base.floor;
    if (home.hp > floor) strike(world, F, h.src, home, Math.min(c.base.hull, (home.hp - floor) / home.maxHp));
    home.shield = 0;
    const r2 = c.base.radius * c.base.radius;
    for (const u of world.units) {
      if (!u.alive || u.f !== E.idx || !u.isStructure || u.isHome || (u.x - home.x) ** 2 + (u.y - home.y) ** 2 > r2) continue;
      u.shield = 0;
      strike(world, F, h.src, u, c.base.structures);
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
    if (S.phase === 'cooldown' && t >= S.until) S.phase = 'idle';
  }
}
