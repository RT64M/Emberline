// 本地指挥席。只替换这一席的大局决策；未派遣的舰船和舰载机仍由原有战术 AI 照看。
import { UNIT_DEFS, SUPERWEAPONS } from '../data/index.js';
import { buildFacility, createSquad, joinSquad } from './entities.js';
import { atan2, clamp, cos, hypot, sin } from './math.js';
import { foe } from './relations.js';
import { bestPlatform, deployPlatform, freePlatformSlot } from './systems/platforms.js';
import { buildSuperweapon, chargeSuperweapon } from './systems/superweapon.js';
import { hullCount, payForUnit, startHull } from './systems/production.js';
import { prepareResearch, fundResearch } from './systems/research.js';
import standard from './ai/brains/default/index.js';
import { cruiseFactor } from './ai/kit.js';

export function setupPlayer(world, idx) {
  if (!Number.isInteger(idx) || idx < 0 || idx >= world.sides) return;
  const F = world.player = world.factions[idx];
  F.autoBuild = true;
  // 仅托管的分队使用所选难度。经济辅助、手动下令、预备队仍用指挥席原有规则。
  const delegate = F.brain;
  F.brain = {
    id: 'player', level: delegate.id, economy: standard.economy,
    command: delegate.command, prepare: delegate.prepare, objective: delegate.objective,
    combat: {
      squad(w,sq) {
        const brain = sq.role === 'strike' && !F.exile ? delegate : standard;
        brain.combat.squad(w,sq);
      },
      ship(w,u,f) { steer(w,u,f,delegate); },
    },
  };
  // 暂停的第 0 帧也要正确显示各席位正在筹款的项目。
  for (const faction of world.factions) prepareResearch(faction);
}

export const inCommand = w => !!w.player?.alive && !w.over && !w.player.exile;
export const canSpend = w => inCommand(w) && !w.finale && w.player.home.alive;
export const selectable = (w, u) => inCommand(w) && u?.alive && u.f === w.player.idx &&
  u.mobile && !u.isStructure && u.value > 0; // 机库放出的子机跟随母舰

export function setBudget(w, share, auto = w.player?.autoBuild) {
  if (!canSpend(w) || !Number.isFinite(share) || typeof auto !== 'boolean') return false;
  const F = w.player;
  F.tech.share = clamp(share, 0, 1);
  F.autoBuild = auto;
  if (!auto) F.ai.want = null;
  return true;
}

// 预览与扣款共用同一组约束。实际点击时重新计算空槽、科技和余额，连点也不会重复占槽。
function catalog(w) {
  if (!canSpend(w)) return [];
  const F = w.player, list = [];
  const add = (id, cost, blocked, run) => {
    list.push({ id, cost, reason: blocked || (F.credits < cost ? 'funds' : null), run });
  };
  const c = F.tech.current;
  if (c && !c.started) add('research', c.cost - c.fund, null, () => fundResearch(w, F, c.cost - c.fund, true));
  const facs = F.facs.filter(f => f.alive);
  const ready = facs.filter(f => !f.building);
  const slot = ready.flatMap(f => f.prod.slots).find(s => !s.hull);
  for (const [id] of F.def.roster) {
    const d = UNIT_DEFS[id];
    if (!F.tech.known[d.tier]) continue;
    const full = d.limit && hullCount(w, F, id, ready) >= d.limit;
    add(id, d.cost, full ? 'limit' : !slot && 'busy', () => {
      startHull(w, F, slot, id);
      F.ai.want = null;
      F.ai.orderedTier = d.tier;
    });
  }
  const yards = facs.filter(f => !f.def.nodeStructure);
  let k = 0;
  while (k < w.mapDef.facilitySlots && F.facSlots[k]?.alive) k++;
  const yard = F.def.facility;
  add(yard, UNIT_DEFS[yard].cost, yards.length >= F.def.maxFacilities || k >= w.mapDef.facilitySlots
    ? 'limit' : yards.some(f => f.building) && 'busy', () => {
    buildFacility(w, F, k, false);
    payForUnit(w, F, UNIT_DEFS[yard]);
  });
  const platform = bestPlatform(w, F);
  if (platform) {
    const ps = F.platforms.filter(p => p.alive), fc = w.cfg.ai.fortify;
    const pos = freePlatformSlot(w, F, null);
    const busy = ps.some(p => !p.plat.anchored) || w.time - (F.ai.lastFort ?? -Infinity) < fc.interval;
    add(platform, UNIT_DEFS[platform].cost, pos < 0 || ps.filter(p => !p.plat.node).length >= fc.max
      ? 'limit' : busy && 'busy', () => {
      deployPlatform(w, F, platform, null, pos);
      F.ai.lastFort = w.time;
      payForUnit(w, F, UNIT_DEFS[platform]);
    });
  }
  if (F.tech.known.superweapon) {
    const id = SUPERWEAPONS[F.def.superweapon].structure;
    if (F.sw.phase === 'none') add(id, UNIT_DEFS[id].cost, null, () => buildSuperweapon(w, F));
    if (F.sw.phase === 'idle') add('charge', w.cfg.superweapon.chargeCost, null, () => chargeSuperweapon(w, F));
  }
  return list;
}

export function offers(w) {
  return catalog(w).map(({ id, cost, reason }) => ({ id, cost, reason }));
}

export function purchase(w, id) {
  const item = catalog(w).find(o => o.id === id);
  if (!item || item.reason) return false;
  item.run();
  return true;
}

function selectedShips(w, ids) {
  const chosen = ids instanceof Set ? ids : new Set(ids);
  return w.units.filter(u => chosen.has(u.id) && selectable(w, u));
}

// 选整队时交错分出一半，选部分时按选区分出。只动新分队，保留原队命令和阵位。
export function splitSize(w, ships) {
  const group = ships[0]?.squad;
  if (!group || !ships.every(u => u.squad === group)) return 0;
  let total = 0;
  for (const u of group.members) if (selectable(w, u)) total++;
  return total > ships.length ? ships.length : Math.floor(ships.length / 2);
}

export function splitFleet(w, ids) {
  const list = selectedShips(w, ids);
  const size = splitSize(w, list);
  if (!size) return [];
  const ships = size === list.length ? list : list.filter((_, i) => i % 2);
  const group = ships[0].squad;
  if (group.role === 'player') {
    const sq = createSquad(w, w.player.idx, 'player', group.cx, group.cy);
    sq.order = { ...group.order };
    for (const u of ships) joinSquad(u, sq);
  } else {
    // 集结队或 AI 队分出的舰船在原位等待玩家指令。
    assignShips(w, ships, 'stop');
  }
  return ships;
}

// 整队移交保留编号，多选时各队独立。混选只交出尚未托管的舰船。
export function toggleControl(w, ids) {
  const ships = selectedShips(w, ids);
  if (!ships.length) return false;
  const take = ships.every(u => u.squad?.role === 'strike');
  const groups = new Map();
  for (const u of ships) {
    if (!take && u.squad?.role === 'strike') continue;
    if (!groups.has(u.squad)) groups.set(u.squad, []);
    groups.get(u.squad).push(u);
  }
  for (const group of groups.values()) assignShips(w, group, take ? 'stop' : 'hold');
  return take ? 'take' : 'delegate';
}

// UI 只传单位 ID。分队的命令不随当前选区改变；重新下令只抽出这次选中的船。
export function issue(w, ids, type, target) {
  if (!inCommand(w)) return false;
  const ships = selectedShips(w, ids);
  if (!ships.length) return false;
  const F = w.player;
  const unit = type === 'attack' ? w.units.find(u => u.id === target && u.alive && foe(w, F.idx, u.f)) : null;
  const node = type === 'capture' ? w.nodes.find(n => n.id === target && !n.dead) : null;
  const point = unit || node || (type === 'move' && target);
  if (!['stop', 'return'].includes(type) && !(Number.isFinite(point?.x) && Number.isFinite(point?.y))) return false;
  assignShips(w, ships, type, point, unit, node);
  return true;
}

function assignShips(w, ships, type, point, unit = null, node = null) {
  const mean = key => ships.reduce((v, u) => v + u[key], 0) / ships.length;
  const x = mean('x'), y = mean('y');
  const group = ships[0].squad;
  const role = type === 'hold' ? 'strike' : 'player';
  // 预备队始终保留。其他整队改令时复用原对象，暂停切换也不会产生空队。
  const reuse = group && group !== w.player.reserve && ships.every(u => u.squad === group) &&
    group.members.filter(u => selectable(w,u)).length === ships.length;
  const sq = reuse ? group : createSquad(w, w.player.idx, role, x, y);
  // 切换到手动时清掉新档位留下的自动集火偏好。
  if (role === 'player' && ['basic','expert','ultra'].includes(w.player.brain.level)) {
    for (const u of ships) if (u.squad?.role === 'strike') u.fire.focusId = null;
  }
  sq.role = role;
  sq.recalled = false;
  sq.retargetAt = 0;
  sq.cx = sq.ax = x;
  sq.cy = sq.ay = y;
  sq.order = { type, x: clamp(point?.x ?? x, 20, w.size - 20), y: clamp(point?.y ?? y, 20, w.size - 20),
    node, unit, sq: null, tf: unit?.f ?? -1 };
  if (role === 'strike') {
    sq.str = 0;
    for (const u of ships) {
      joinSquad(u, sq);
      u.station = null;
      u.ai.focus = null;
      if (u.ai.state !== 'retreat') {
        u.ai.state = 'idle';
        sq.str += u.value * u.hp / u.maxHp;
      }
    }
    sq.launchStr = sq.str;
    return;
  }
  ships.forEach((u, i) => {
    joinSquad(u, sq);
    u.ai.state = 'idle';
    u.ai.focus = unit;
    // 中心船先到，外圈按螺旋散开。停舰时各自留在原地。
    const radius = Math.sqrt(i) * 42, angle = i * 2.399963;
    u.station = type === 'stop' ? { x: u.x - x, y: u.y - y } : { x: radius * cos(angle), y: radius * sin(angle) };
  });
}

function steer(w, u, F, delegate) {
  const sq = u.squad;
  if (sq?.role !== 'player' || !u.value || F.exile) {
    const brain = sq?.role === 'strike' && !F.exile ? delegate : standard;
    brain.combat.ship(w, u, F);
    // 默认 AI 将维修舰转入预备队。受托舰仍按原逻辑去维修，修好后归原队。
    if (!F.exile && sq?.role === 'strike' && u.ai.state === 'retreat' && u.squad === F.reserve) joinSquad(u, sq);
    return;
  }
  let o = sq.order;
  const t = o.unit;
  if ((t && (!t.alive || !foe(w, u.f, t.f))) || o.node?.dead || o.type === 'hold' || o.type === 'defend') {
    // 目标消失或已停火：原地驻守，不再追逐旧目标。复国后也清掉旧的回防令。
    o = sq.order = { type: 'stop', x: sq.cx, y: sq.cy, unit: null, node: null, sq: null, tf: -1 };
    for (const m of sq.members) if (m.station) m.station = { x: m.x - o.x, y: m.y - o.y };
  }
  u.ai.focus = o.unit;
  const c = u.ctl;
  c.face = NaN;
  c.speed = u.def.speed * cruiseFactor(w, u);
  if (o.unit) {
    const dx = t.x - u.x, dy = t.y - u.y;
    const d = hypot(dx, dy) - t.radius;
    let reach = 0;
    for (const m of u.mounts) if (m.w.targets.includes(t.cls)) reach = Math.max(reach, m.w.range);
    const range = Math.min(u.def.prefRange, reach || u.def.prefRange);
    if (d > range * 0.9) { c.x = t.x; c.y = t.y; }
    else { c.x = u.x; c.y = u.y; c.face = atan2(dy, dx); c.speed = 0; }
    return;
  }
  const goal = o.node || (o.type === 'return' ? F.rally : o);
  c.x = clamp(goal.x + u.station.x, 20, w.size - 20);
  c.y = clamp(goal.y + u.station.y, 20, w.size - 20);
}
