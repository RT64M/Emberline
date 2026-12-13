// 单位、弹药、编队、设施的构造与编队成员管理。
import { UNIT_DEFS, WEAPONS } from '../data/index.js';
import { TAU, cos, sin } from './math.js';

export function createUnit(world, defId, f, x, y, rot = 0) {
  const def = UNIT_DEFS[defId];
  if (!def) throw new Error(`未知单位：${defId}`);
  const u = {
    id: world.nextId++, f, defId, def, cls: def.cls,
    x, y, px: x, py: y, vx: 0, vy: 0, rot, prot: rot,
    hp: def.hp, maxHp: def.hp, shield: def.shield || 0, maxShield: def.shield || 0, armor: def.armor || 0,
    radius: def.radius, value: def.cost || 0, mobile: (def.speed || 0) > 0,
    isHome: !!def.isHome, isStructure: def.cls === 'X',
    alive: true, lastHit: -99, born: world.time,
    squad: null, doom: 0, building: null, slot: -1, ward: 0, wardUntil: 0,
    ctl: { x, y, speed: 0, face: NaN, aim: NaN },
    fire: { focusId: null, order: null, wait: null },
    hangarParent: null,
    ai: { state: 'idle', t: 0, focus: null, ox: 0, oy: 0 },
    mounts: def.mounts.map((m) => ({
      w: WEAPONS[m.w], wid: m.w, ox: m.x * def.radius, oy: m.y * def.radius, base: m.base, arc: m.arc,
      ang: m.base, cd: 0, tgt: null, tgtP: null, burst: 0, flash: 0,
    })),
    prod: def.prod ? { rate: def.prod.rate, slots: def.prod.slots.map((s) => ({ ox: s.x * def.radius, oy: s.y * def.radius, hull: null, progress: 0 })) } : null,
    hangar: def.hangar ? { t: 0, kids: [] } : null,
    kills: 0,
  };
  world.units.push(u);
  // 力场发生器（systems/fields.js）：状态挂在单位上，并登记到 world.fieldGens
  if (def.field) {
    u.field = { hp: def.field.hp, max: def.field.hp, up: true, lastHit: -99 };
    (world.fieldGens || (world.fieldGens = [])).push(u);
  }
  return u;
}

export function createProjectile(world, w, f, x, y, ang, tgt, owner) {
  const missile = w.kind === 'missile';
  const sp = missile ? w.speed * 0.35 : w.speed;
  const p = {
    id: world.nextId++, w, f, x, y, px: x, py: y, rot: ang,
    vx: cos(ang) * sp, vy: sin(ang) * sp, sp,
    life: w.life || (w.range / w.speed) * 1.08, hp: w.hp || 0,
    missile, tgt: missile ? tgt : null, owner, alive: true, claim: 0,
  };
  world.projectiles.push(p);
  return p;
}

export function createSquad(world, f, role, x, y) {
  const sq = {
    id: world.nextId++, f, role, members: [],
    order: { type: 'hold', x, y, unit: null, node: null, sq: null, tf: -1, deviation: 'free', fire: null },
    ax: x, ay: y, cx: x, cy: y, heading: 0, speed: 0,
    str: 0, launchStr: 0, retargetAt: 0, recalled: false, commitUntil: 0,
  };
  world.squads.push(sq);
  return sq;
}

export function joinSquad(u, sq) {
  if (u.squad === sq) return;
  if (u.squad) {
    const i = u.squad.members.indexOf(u);
    if (i >= 0) u.squad.members.splice(i, 1);
  }
  u.squad = sq;
  if (sq) sq.members.push(u);
}

// 挂点或船台在世界坐标里的位置
export function localToWorld(u, ox, oy, out) {
  const c = cos(u.rot), s = sin(u.rot);
  out.x = u.x + ox * c - oy * s;
  out.y = u.y + ox * s + oy * c;
  return out;
}

// 母星轨道上第 k 个设施位的位置与朝向（建局、AI 扩建、公转随动共用）
export function facilitySlotPos(world, F, k, out) {
  const md = world.mapDef;
  const a = F.homeAng + Math.PI + ((k + 0.5) / md.facilitySlots) * TAU;
  out.x = F.home.x + cos(a) * md.facilityOrbit;
  out.y = F.home.y + sin(a) * md.facilityOrbit;
  out.a = a;
  return out;
}

export function buildFacility(world, F, k, instant) {
  const p = facilitySlotPos(world, F, k, {});
  const u = createUnit(world, F.def.facility, F.idx, p.x, p.y, p.a);
  u.slot = k;
  F.facSlots[k] = u;
  F.facs.push(u);
  if (!instant) {
    u.building = { t: 0, total: u.def.build };
    u.hp = u.maxHp * 0.2;
    u.shield = 0;
    world.events.push({ t: 'facility', u });
  }
  return u;
}
