// 模拟层门面：createWorld 建局，step 推进一步。不依赖 DOM，可在 Node 里无画面运行。
import { BALANCE, TIERS, FACTIONS, SPARE_COLORS, DUPLICATE_MARKS, MAPS, NODE_TYPES, REINFORCEMENTS } from '../data/index.js';
import { createRng } from './rng.js';
import { Grid } from './spatial.js';
import { GENERATORS } from './mapgen.js';
import { createUnit, createSquad, joinSquad, buildFacility } from './entities.js';
import { economy } from './systems/economy.js';
import { movement } from './systems/movement.js';
import { weapons } from './systems/weapons.js';
import { projectiles } from './systems/projectiles.js';
import { production } from './systems/production.js';
import { nodes } from './systems/nodes.js';
import { orbits } from './systems/orbits.js';
import { research } from './systems/research.js';
import { reinforce } from './systems/reinforce.js';
import { platforms } from './systems/platforms.js';
import { exile } from './systems/exile.js';
import { upkeep } from './systems/damage.js';
import { victory } from './systems/victory.js';
import { strategic, squads, ships, resolveBrains } from './ai/index.js';

// 给参战各方定名字和颜色，保证一局之内都不重复：同一势力出现多次时，每家名字后面加编号（I、II…），
// 颜色第一家用本色，其余依次取还没人用的备用色。名字是 { zh, en } 这样的多语言文字，这里只加后缀、不读内容。
function identities(ids) {
  const total = {}, seen = {}, used = new Set();
  for (const id of ids) total[id] = (total[id] || 0) + 1;
  return ids.map((id) => {
    const def = FACTIONS[id];
    if (!def) throw new Error(`未知势力：${id}`);
    const k = seen[id] = (seen[id] || 0) + 1;
    const mark = total[id] > 1 ? ` ${DUPLICATE_MARKS[k - 1] ?? k}` : '';
    const marked = (text) => (mark ? Object.fromEntries(Object.entries(text).map(([lang, s]) => [lang, s + mark])) : text);
    const color = [def.color, ...SPARE_COLORS].find((c) => !used.has(c));
    if (!color) throw new Error(`备用色不够：${ids.length} 方参战`);
    used.add(color);
    return { name: marked(def.name), short: marked(def.short), color };
  });
}

// ai：与 factions 同序的 AI 名字（见 ai/brains/index.js），缺省全用 default。
export function createWorld({ seed = 1, factions = ['helios', 'veil'], map = 'ring', ai = null } = {}) {
  if (factions.length < 2) throw new Error('至少需要两个势力');
  const mapDef = MAPS[map];
  if (!mapDef) throw new Error(`未知地图：${map}`);
  const rng = createRng(seed);
  const m = GENERATORS[mapDef.gen](mapDef, factions.length, rng, BALANCE.nodes.radius);
  const cfg = BALANCE;

  const world = {
    seed, rng, cfg, mapDef, dt: 1 / cfg.tickRate, tick: 0, time: 0,
    size: m.size, cx: m.cx, cy: m.cy,
    factions: [], units: [], projectiles: [], beams: [], squads: [], events: [],
    nodes: m.nodes.map((n, i) => {
      if (!NODE_TYPES[n.type]) throw new Error(`未知节点类型：${n.type}`);
      return { ...n, id: i, typeId: n.type, type: NODE_TYPES[n.type], owner: -1, capturer: -1, progress: 0, contested: false, struct: null, structAt: 0 };
    }),
    asteroids: m.asteroids, pivots: m.pivots, bodies: null,
    grid: new Grid(m.size, 300), pgrid: new Grid(m.size, 300), agrid: new Grid(m.size, 300),
    scratch: [], scratch2: [],
    nextId: 1, over: false, winner: -1, endTime: 0, finale: false, burning: false,
    timeline: [],
  };
  for (const a of m.asteroids) world.agrid.insert(a);
  // 父体在前：质心、母星 → 节点（可能挂在质心或母星上）→ 小行星
  world.bodies = [...m.pivots, ...m.homes, ...world.nodes, ...m.asteroids];

  const who = identities(factions);
  const brains = resolveBrains(ai, factions.length);
  factions.forEach((id, idx) => {
    const def = FACTIONS[id];
    const h = m.homes[idx];
    const F = {
      idx, id, def, ...who[idx], brain: brains[idx], alive: true, diedAt: 0, killedBy: -1,
      credits: cfg.economy.startCredits, income: 0, nodes: 0, buildMul: 1,
      home: null, body: h, homeAng: h.ang, rally: h.rally,
      facs: [], facSlots: [], platforms: [], reserve: null,
      tech: { known: { [TIERS[0].id]: true }, level: 1, current: null },   // 已解锁的档位、科技等级、正在筹款 / 研发的那一档
      reinforce: null,
      exile: null, revivals: 0,   // 母星被毁后的流亡状态、已复国次数
      strength: 0, ships: 0,
      ai: { threat: 0, threatX: 0, threatY: 0, threatBy: -1, homeStr: 0, enemyShare: { S: 0.34, M: 0.33, L: 0.33 }, want: null, lastLaunch: -999, focus: -1, stance: 'muster', techShare: world.cfg.ai.tech.even, techMode: 'even', hurtBy: -1, hurtAt: -99 },
      stats: { built: 0, valueBuilt: 0, lost: 0, valueLost: 0, kills: 0, valueKilled: 0, dmg: 0, facLost: 0, intercepts: 0, capLost: 0, nodesLost: 0 },
    };
    world.factions.push(F);
    F.home = createUnit(world, def.home, idx, h.x, h.y, h.ang + Math.PI);
    F.reserve = createSquad(world, idx, 'reserve', h.rally.x, h.rally.y);
    for (let k = 0; k < def.facilities; k++) buildFacility(world, F, Math.round((k * mapDef.facilitySlots) / def.facilities), true);
    // 各局型首波保持相近的相邻间距；大图不再让初始舰队先横穿整片无人区。
    const dc = cfg.deployment, radius = Math.hypot(h.x - m.cx, h.y - m.cy);
    const forward = Math.max(0, radius - dc.frontGap / (2 * Math.sin(Math.PI / factions.length)));
    const angle = h.ang + Math.PI, fx = h.x + Math.cos(angle) * forward, fy = h.y + Math.sin(angle) * forward;
    const countAll = def.starter.reduce((n, [, count]) => n + count, 0);
    let i = 0;
    for (const [hull, count] of def.starter) {
      for (let c = 0; c < count; c++, i++) {
        const side = (i - (countAll - 1) / 2) * dc.spread;
        const u = createUnit(world, hull, idx, fx - Math.sin(angle) * side, fy + Math.cos(angle) * side, angle);
        joinSquad(u, F.reserve);
      }
    }
  });
  // 全场抽一条增援条件（放在建局的最后，不打乱前面的随机序列）；各势力只记自己是否已经用掉
  const conds = Object.keys(REINFORCEMENTS);
  const rid = conds[rng.int(conds.length)];
  world.reinforce = { id: rid, cond: REINFORCEMENTS[rid] };
  for (const F of world.factions) F.reinforce = { done: false, since: -1, at: 0 };
  census(world);
  rebuildGrids(world);
  return world;
}

function rebuildGrids(world) {
  world.grid.clear();
  for (const u of world.units) if (u.alive) world.grid.insert(u);
  world.pgrid.clear();
  for (const p of world.projectiles) if (p.alive && p.missile) world.pgrid.insert(p);
}

function census(world) {
  for (const F of world.factions) { F.strength = 0; F.ships = 0; F.facs = F.facs.filter((f) => f.alive); }
  for (const u of world.units) {
    if (!u.alive || u.isStructure) continue;
    const F = world.factions[u.f];
    F.strength += u.value * (u.hp / u.maxHp);
    F.ships++;
  }
}

function compact(arr) {
  let k = 0;
  for (let i = 0; i < arr.length; i++) if (arr[i].alive) arr[k++] = arr[i];
  arr.length = k;
}

export function step(world) {
  world.events.length = 0;
  world.tick++;
  world.time = world.tick * world.dt;

  if (world.tick % 15 === 0) census(world);
  economy(world);
  research(world);
  reinforce(world);
  strategic(world);
  squads(world);
  ships(world);
  movement(world);
  orbits(world);
  platforms(world);
  rebuildGrids(world);
  weapons(world);
  projectiles(world);
  production(world);
  nodes(world);
  upkeep(world);
  compact(world.units);
  compact(world.projectiles);
  exile(world);
  victory(world);

  if (world.tick % world.cfg.stats.sampleEvery === 0 && !world.over) {
    world.timeline.push({ t: world.time, s: world.factions.map((F) => (F.alive ? Math.round(F.strength) : 0)) });
  }
}

// 状态哈希：用于校验「同种子同结果」。
export function hashWorld(world) {
  let h = 2166136261 >>> 0;
  const mix = (v) => { h ^= v | 0; h = Math.imul(h, 16777619) >>> 0; };
  mix(world.tick);
  mix(world.rng.state());
  for (const u of world.units) { mix(u.id); mix(Math.round(u.x * 100)); mix(Math.round(u.y * 100)); mix(Math.round(u.hp * 100)); mix(Math.round(u.rot * 1000)); }
  for (const p of world.projectiles) { mix(p.id); mix(Math.round(p.x * 100)); mix(Math.round(p.y * 100)); }
  for (const F of world.factions) { mix(Math.round(F.credits * 100)); mix(F.alive ? 1 : 0); }
  return h.toString(16).padStart(8, '0');
}
