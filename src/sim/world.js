// 模拟层门面：createWorld 建局，step 推进一步。不依赖 DOM，可在 Node 里无画面运行。
import { lockWorldConfig } from './lock-config.js';
import { basicEndgame } from './basic-endgames.js';
import { BALANCE, TIERS, FACTIONS, SPARE_COLORS, DUPLICATE_MARKS, MAPS, NODE_TYPES, REINFORCEMENTS, ENDLESS_REINFORCEMENTS, ENDGAMES } from '../data/index.js';
import { createRng } from './rng.js';
import { Grid } from './spatial.js';
import { GENERATORS } from './mapgen.js';
import { createUnit, createSquad, joinSquad, buildFacility } from './entities.js';
import { economy } from './systems/economy.js';
import { movement } from './systems/movement.js';
import { gravity } from './systems/gravity.js';
import { fields } from './systems/fields.js';
import { weapons } from './systems/weapons.js';
import { projectiles } from './systems/projectiles.js';
import { production } from './systems/production.js';
import { nodes } from './systems/nodes.js';
import { orbits } from './systems/orbits.js';
import { prepareResearch, research } from './systems/research.js';
import { reinforce } from './systems/reinforce.js';
import { platforms } from './systems/platforms.js';
import { exile } from './systems/exile.js';
import { upkeep } from './systems/damage.js';
import { victory } from './systems/victory.js';
import { comets, initComets } from './systems/comets.js';
import { meteors } from './systems/meteors.js';
import { initAsteroids } from './systems/asteroids.js';
import { ENDGAME_SYSTEMS } from './systems/endgames.js';
import { setupSuperweapons, superweapons } from './systems/superweapon.js';
import { setupPlayer, syncControl } from './player.js';
import { updateSieges } from './systems/threat.js';
import { initBrainState, strategic, squads, ships, resolveBrains } from './ai/index.js';
import { cos, sin } from './math.js';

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

// 按种子抽本局的终局机制（data/endgames.js）。用种子派生的独立随机流，不消耗主随机序列：
// 抽到经典时整局与加入终局机制之前逐位一致。
// 这一版可用的终局机制：没有标 off（data/endgames.js）
const endgameOn = (id) => Object.hasOwn(ENDGAMES, id) && !ENDGAMES[id].off;
// sides：参战方数。机制的 minSides 大于它时不能用：先照常抽一次，抽中不能用的再从能用的里补抽，
// 所以没抽中受限机制的种子，结果与加入方数限制之前完全一样。
export const endgameFits = (id, sides) => endgameOn(id) && sides >= (ENDGAMES[id].minSides || 0);
export function drawEndgame(seed, sides = Infinity) {
  const rng = createRng(Math.imul((seed >>> 0) ^ 0x51ed2700, 0x9e3779b1) >>> 0);
  const pick = (ids) => {
    let r = rng.next() * ids.reduce((s, id) => s + ENDGAMES[id].weight, 0);
    for (const id of ids) { r -= ENDGAMES[id].weight; if (r < 0) return id; }
    return ids[ids.length - 1];
  };
  const ids = Object.keys(ENDGAMES).filter((id) => endgameOn(id) && ENDGAMES[id].weight > 0);
  const id = pick(ids);
  return endgameFits(id, sides) ? id : pick(ids.filter((k) => endgameFits(k, sides)));
}

// player：可选的本地指挥席位（从 0 开始），不参与挑战赛。
// ai：与 factions 同序的 AI 名字（见 ai/brains/index.js），缺省全用 default。
// endless：无间断模式（balance.endless）：没有终局决战、没有出局，增援改用 ENDLESS_REINFORCEMENTS 且可反复触发。
// endgame：终局机制 id（data/endgames.js），不写或不认识就按种子抽；无间断模式不抽，固定为经典（它本身没有终局）。
//   指定的机制参战方数不够（minSides）时也改为按种子抽，并在 world.endgameNote 里记下原因，界面与工具据此提示。
export function createWorld({ seed = 1, factions = ['helios', 'veil'], map = 'ring', ai = null, player = null, endless = false, endgame = null } = {}) {
  if (factions.length < 2) throw new Error('至少需要两个势力');
  const mapDef = MAPS[map];
  if (!mapDef) throw new Error(`未知地图：${map}`);
  const rng = createRng(seed);
  const m = GENERATORS[mapDef.gen](mapDef, factions.length, rng, BALANCE.nodes.radius);
  const cfg = BALANCE;

  const world = {
    seed, rng, cfg, mapDef, endless: !!endless, dt: 1 / cfg.tickRate, tick: 0, time: 0, orbitTime: 0,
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
    sides: factions.length,   // 真实参战方数；按方数取值的参数都读它，不读 factions.length
    team: factions.map((_, i) => i),   // 阵营号，敌我判定见 relations.js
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
      tech: { known: { [TIERS[0].id]: true }, level: 1, current: null, share: cfg.ai.tech.even },   // 已解锁的档位、科技等级、正在筹款 / 研发的那一档
      reinforce: null,
      exile: null, revivals: 0,   // 母星被毁后的流亡状态、已复国次数
      strength: 0, ships: 0,
      stats: { built: 0, valueBuilt: 0, lost: 0, valueLost: 0, kills: 0, valueKilled: 0, dmg: 0, facLost: 0, intercepts: 0, capLost: 0, nodesLost: 0 },
    };
    world.factions.push(F);
    F.home = createUnit(world, def.home, idx, h.x, h.y, h.ang + Math.PI);
    F.reserve = createSquad(world, idx, 'reserve', h.rally.x, h.rally.y);
    for (let k = 0; k < def.facilities; k++) buildFacility(world, F, Math.round((k * mapDef.facilitySlots) / def.facilities), true);
    // 首波舰队在母星朝向中心一侧的集结点上横排展开，开局就守在母星旁边。
    const dc = cfg.deployment;
    const angle = h.ang + Math.PI, fx = h.rally.x, fy = h.rally.y;
    const countAll = def.starter.reduce((n, [, count]) => n + count, 0);
    let i = 0;
    for (const [hull, count] of def.starter) {
      for (let c = 0; c < count; c++, i++) {
        const side = (i - (countAll - 1) / 2) * dc.spread;
        const u = createUnit(world, hull, idx, fx - sin(angle) * side, fy + cos(angle) * side, angle);
        joinSquad(u, F.reserve);
      }
    }
  });
  // 全场抽一条增援条件（放在建局的最后，不打乱前面的随机序列）；各势力只记自己是否已经用掉
  const conds = Object.keys(REINFORCEMENTS);
  const rid = conds[rng.int(conds.length)];
  // 无间断模式也照样抽一次，保证两种模式下随机序列一致；抽到的条件不用，改用常驻的三条
  world.reinforce = endless ? { id: 'endless', cond: null, conds: ENDLESS_REINFORCEMENTS } : { id: rid, cond: REINFORCEMENTS[rid] };
  // since：条件开始连续成立的时刻（无间断模式按条件各记一个）；at：上一次增援到达的时刻；count：已来过几次
  for (const F of world.factions) F.reinforce = { done: false, since: endless ? {} : -1, at: -Infinity, count: 0 };
  initAsteroids(world);
  initComets(world);   // 独立随机流，不动主随机序列
  const asked = !endless && endgameOn(endgame) ? endgame : null;
  if (asked && !endgameFits(asked, world.sides)) world.endgameNote = { wanted: asked, minSides: ENDGAMES[asked].minSides };
  const eid = endless ? 'classic' : asked && endgameFits(asked, world.sides) ? asked : drawEndgame(seed, world.sides);
  world.endgame = { id: eid, def: ENDGAMES[eid], sys: ENDGAME_SYSTEMS[eid] || null };
  if (!world.endless && brains.every(b => b.id === 'basic')) basicEndgame(world);
  setupSuperweapons(world);
  // 开局暂停也能看到同一批待筹款项目，首步前不扣款。
  for (const F of world.factions) prepareResearch(F);
  if (!ai?.includes('challenge')) setupPlayer(world, player);
  world.endgame.sys?.setup?.(world, { brain: resolveBrains(null, 1)[0] });
  lockWorldConfig(world);
  for (const F of world.factions) {
    F.siege = { active: false, since: null, by: -1 };
    F.hurtBy = -1;
    F.hurtAt = -99;
    initBrainState(F);
  }
  census(world);
  rebuildGrids(world);
  return world;
}

function rebuildGrids(world) {
  world.grid.clear();
  for (const u of world.units) if (u.alive) world.grid.insert(u);
  world.pgrid.clear();
  for (const p of world.projectiles) if (p.alive && p.missile) world.pgrid.insert(p);
  for (const m of world.meteors) if (m.alive) world.pgrid.insert(m);   // 陨石和导弹一样能被近防拦截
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
  if(world.factions.some(f=>f.brain.seat)) {
    world.previousEvents=world.events.map(e=>{
      const row={t:e.t,f:e.f,u:e.u?.id,node:e.n?.id,sq:e.sq?.id,
        by:e.by,killer:e.killer?.id,amount:e.amount,x:e.x,y:e.y};
      if(e.t==='swAim') Object.assign(row,{mode:e.mode,kind:e.kind,tx:e.tx,ty:e.ty,to:e.to,secs:e.secs});
      if(e.t==='swCharge') Object.assign(row,{secs:e.secs,free:e.free});
      if(e.t==='bounty' || e.t==='loot') row.from=e.from;
      for(const k in row) {
        const type=typeof row[k];
        if(type!=='number' && type!=='string' && type!=='boolean') delete row[k];
      }
      return row;
    });
  }
  world.events.length = 0;
  world.tick++;
  world.time = world.tick * world.dt;

  if (world.tick % 15 === 0) census(world);
  economy(world);
  research(world);
  reinforce(world);
  const sample = updateSieges(world);   // 增援读上次采样，生产读本步更新后的状态。
  strategic(world, sample);
  squads(world);
  ships(world);
  movement(world);
  gravity(world);
  orbits(world);
  world.orbitTime = world.time;   // 观测发生在公转之前，单独记录已完成积分的时刻。
  platforms(world);
  rebuildGrids(world);
  fields(world);
  comets(world);
  meteors(world);
  weapons(world);
  projectiles(world);
  production(world);
  nodes(world);
  upkeep(world);
  compact(world.units);
  compact(world.projectiles);
  exile(world);
  superweapons(world);
  world.endgame.sys?.step(world);
  victory(world);
  // 最后一支手动分队阵亡时，也交还其余权限。
  if (world.player?.assist.strategy && world.player.assist.economy &&
      world.player.brain === world.commandBrain) syncControl(world);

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
  for (const m of world.meteors) { mix(m.id); mix(Math.round(m.x * 100)); mix(Math.round(m.y * 100)); }
  for (const F of world.factions) { mix(Math.round(F.credits * 100)); mix(F.alive ? 1 : 0); }
  return h.toString(16).padStart(8, '0');
}
