// 低档。只有一支自动出击队，不读取阵营战术、舰种偏好、对手配置或射程差。
import { aiStrategy } from '../../control.js';
import { UNIT_DEFS } from '../../../data/index.js';
import { buildFacility, createSquad, joinSquad } from '../../entities.js';
import { atan2, hypot } from '../../math.js';
import { foe } from '../../relations.js';
import { hullCount, payForUnit, startHull } from '../../systems/production.js';
import { aimSuperweapon, baseTargetOk, buildSuperweapon, chargeSuperweapon } from '../../systems/superweapon.js';
import { cruiseFactor, orderPoint } from '../kit.js';

function nearest(list, x, y, valid, limit = Infinity) {
  let best = null;
  for (const t of list) {
    if (!valid(t)) continue;
    const d = hypot(t.x - x, t.y - y);
    if (d < limit) { best = t; limit = d; }
  }
  return best;
}

function economy(w, F) {
  const active = w.invasion?.phase === 'active';
  F.tech.share = active ? (F.tech.level < 3 ? 0.18 : 0.08) : w.cfg.ai.tech.even;
  if (F.sw.phase === 'ready') {
    const home = nearest(w.factions.filter(E => baseTargetOk(w,F,E)).map(E => E.home),
      F.home.x, F.home.y, () => true);
    if (home) aimSuperweapon(w, F, 'base', home.x, home.y, w.factions[home.f]);
  }
  if (w.finale || !F.home.alive) return;
  if (!F.facs.some(f => f.alive)) {
    const def = UNIT_DEFS[F.def.facility];
    if (F.credits >= def.cost && !F.facSlots[0]?.alive) {
      payForUnit(w, F, def);
      buildFacility(w, F, 0, false);
    }
    return;
  }
  if (!active && F.tech.known.superweapon) {
    if (F.sw.phase === 'none') buildSuperweapon(w, F);
    else if (F.sw.phase === 'idle') chargeSuperweapon(w, F);
  }
  const roster = F.def.roster;
  for (const f of F.facs) {
    if (!f.alive || f.building) continue;
    for (const slot of f.prod.slots) {
      if (slot.hull) continue;
      for (let i = 0; i < roster.length; i++) {
        const k = ((F.ai.nextHull || 0) + i) % roster.length;
        const id = roster[k][0], def = UNIT_DEFS[id];
        if (!F.tech.known[def.tier] || (def.limit && hullCount(w,F,id) >= def.limit)) continue;
        if (F.credits < def.cost) {
          if (w.sides > 2 && F.siege.active && def.cost > F.credits + F.income * 5) continue;
          return;
        }
        startHull(w,F,slot,id);
        F.ai.nextHull = (k + 1) % roster.length;
        break;
      }
    }
  }
}

function decide(w, F, sq) {
  const ai = F.ai;
  if (w.invasion?.phase === 'active') {
    const target = nearest(w.units, sq.cx, sq.cy, u => u.alive && u.f === w.invasion.f && (u.isStructure || u.value));
    if (target && ai.threat <= ai.homeStr) return {type:'attack', unit:target, x:target.x, y:target.y, tf:target.f};
  }
  if (!w.finale && ai.threat > 0) return {type:'defend', x:ai.threatX, y:ai.threatY, tf:ai.threatBy};
  if (w.core?.phase === 'open') return {type:'defend', x:w.core.x, y:w.core.y, tf:-1};
  if (w.invasion?.phase === 'vanguard' || w.invasion?.phase === 'rift') {
    const raider = nearest(w.units, sq.cx, sq.cy, u => u.alive && u.f === w.invasion.f, 2600);
    if (raider) return {type:'attack',unit:raider,x:raider.x,y:raider.y,tf:raider.f};
    return {type:'hold',x:F.rally.x,y:F.rally.y,tf:-1};
  }
  if (!w.finale && F.nodes < 2 && w.invasion?.phase !== 'active') {
    const node = (w.sides > 2 && nearest(w.nodes, sq.cx, sq.cy, n => !n.dead && n.owner < 0, 2600)) ||
      nearest(w.nodes, sq.cx, sq.cy, n => !n.dead && n.owner !== F.idx);
    if (node) return {type:'capture', node, x:node.x, y:node.y, tf:node.owner};
  }
  const hostile = u => u.alive && foe(w,F.idx,u.f);
  const unit = nearest(w.units, sq.cx, sq.cy, u => u.isHome && hostile(u)) ||
    nearest(w.units, sq.cx, sq.cy, hostile);
  if (unit) return {type:'attack', unit, x:unit.x, y:unit.y, tf:unit.f};
  return {type:'hold', x:F.rally.x, y:F.rally.y, tf:-1};
}

function command(w, F) {
  const reserve = F.reserve;
  Object.assign(reserve.order, {type:'hold', x:F.rally.x, y:F.rally.y});
  F.reinforce.units = null;
  const teams = w.squads.filter(s => !s.dead && s.f === F.idx && s.role === 'strike' && s.members.some(u => u.alive));
  if (aiStrategy(F)) {
    const ready = reserve.members.filter(u => u.alive && u.value > 0);
    if (ready.length) {
      if (!teams.length) teams.push(createSquad(w,F.idx,'strike',F.rally.x,F.rally.y));
      for (const u of ready) joinSquad(u,teams[0]);
    }
  }
  F.ai.focus = -1;
  F.ai.stance = 'muster';
  for (const sq of teams) {
    sq.order = {unit:null, node:null, sq:null, ...decide(w,F,sq)};
    F.ai.focus = sq.order.tf;
    F.ai.stance = F.ai.threat > 0 ? 'defend' : F.ai.focus >= 0 ? 'attack' : 'muster';
  }
}

function squad(w, sq) {
  let x = 0, y = 0, speed = Infinity;
  for (const u of sq.members) {
    x += u.x; y += u.y;
    speed = Math.min(speed, u.def.speed);
  }
  sq.cx = sq.ax = x / sq.members.length;
  sq.cy = sq.ay = y / sq.members.length;
  sq.speed = speed;
}

// 守点和回防时继续开火，但不让远离目标的敌人把整个舰队引开。
function stayOnTask(w, u, F, target) {
  const o = u.squad?.order;
  if (!o || !target || F.brain.id !== 'basic' && F.brain.level !== 'basic') return false;
  if (o.type === 'defend' && o.tf === -1 && w.core)
    return hypot(target.x-o.x, target.y-o.y) > w.core.r + 700 && hypot(u.x-o.x, u.y-o.y) > w.core.r;
  if (w.sides < 3) return false;
  if (o.type === 'defend')
    return hypot(target.x-o.x, target.y-o.y) > 1400 && hypot(u.x-o.x, u.y-o.y) > 1200;
  if (o.type === 'capture' && o.node && o.node.owner !== F.idx &&
      hypot(target.x-u.x, target.y-u.y) > u.radius + target.radius + u.def.prefRange)
    return hypot(target.x-o.node.x, target.y-o.node.y) > 1100;
  return w.invasion?.phase === 'active' && target.f === w.invasion.f &&
    !target.value && !target.isStructure && o.unit?.alive;
}

// 直追最近的敌人，进入自身常用射程后停车，不绕侧、不拉扯、不按舰种切换机动。
function ship(w, u, F) {
  if (u.hangarParent && !u.hangarParent.alive) u.hangarParent = null;
  const ai = u.ai, c = u.ctl, r = w.cfg.sensors.ship;
  ai.state = 'idle';
  if ((w.tick + u.id) % 15 === 0 || (ai.focus && (!ai.focus.alive || !foe(w,u.f,ai.focus.f)))) {
    ai.focus = nearest(w.grid.query(u.x,u.y,r,w.scratch), u.x,u.y,
      t => t.alive && foe(w,u.f,t.f), r);
  }
  const target = ai.focus;
  u.fire.focusId = target?.id ?? null;
  c.speed = u.def.speed * cruiseFactor(w,u);
  c.face = NaN;
  if (stayOnTask(w, u, F, target)) {
    orderPoint(u.squad,c);
  } else if (target) {
    const dx = target.x-u.x, dy = target.y-u.y;
    if (hypot(dx,dy) < u.radius + target.radius + u.def.prefRange * 0.88) {
      c.x = u.x; c.y = u.y; c.face = atan2(dy,dx); c.speed = 0;
    } else { c.x = target.x; c.y = target.y; }
  } else if (u.squad) orderPoint(u.squad,c);
  else { c.x = F.rally.x; c.y = F.rally.y; }
}

export default { economy:{think:economy}, command:{think:command}, combat:{squad,ship} };
