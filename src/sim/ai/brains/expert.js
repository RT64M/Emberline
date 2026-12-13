// 高档。继承中档的出征、终局、维修和各舰机动。记忆只放在本局本席，
// 新增预测只用当前和过去的位置及本席感知，不试跑未来世界。
import { assignRoutes, steerScout } from './expansion.js';
import standard from './default/index.js';
import { WEAPONS } from '../../../data/index.js';
import { clamp, hypot } from '../../math.js';
import { foe } from '../../relations.js';
import { orbitAt } from '../kit.js';

function prepare(w, F, limit=w.sides===2 ? 2 : 3, priority=1) {
  const ai = F.ai;
  const m = ai.forecast ??= { tracks:new Map(), missile:ai.enemyMissileShare, light:ai.enemyShare.S,
    heavy:ai.enemyShare.L, attacks:new Map() };
  // 短期趋势与即时观测分开，避免一个编队损失后造舰方向立即反转。
  m.missile += (ai.enemyMissileShare - m.missile) * 0.18;
  m.light += (ai.enemyShare.S - m.light) * 0.18;
  m.heavy += (ai.enemyShare.L - m.heavy) * 0.18;
  for (const [id, pressure] of m.attacks) m.attacks.set(id, pressure * 0.94);
  if (ai.threatBy >= 0) m.attacks.set(ai.threatBy, (m.attacks.get(ai.threatBy) || 0) + 0.06);
  const tracks = new Map();
  m.inbound = 0;
  for (const sq of w.squads) {
    if (sq.dead || !sq.members.length || !foe(w,F.idx,sq.f)) continue;
    const prev = m.tracks.get(sq.id);
    const dt = prev ? w.time - prev.time : 0;
    let vx = dt > 0 ? (sq.cx - prev.x) / dt : 0;
    let vy = dt > 0 ? (sq.cy - prev.y) / dt : 0;
    // 合队、阵亡都会改变重心，限制外推速度。
    const scale = Math.min(1, (sq.speed || 1) * 1.5 / (hypot(vx,vy) || 1));
    vx *= scale; vy *= scale;
    const t = {x:sq.cx,y:sq.cy,vx,vy,time:w.time,str:sq.str};
    tracks.set(sq.id,t);
    const now = hypot(t.x-F.home.x,t.y-F.home.y);
    const soon = hypot(t.x+vx*9-F.home.x,t.y+vy*9-F.home.y);
    if (soon < 1800 && soon < now) m.inbound += sq.str;
  }
  m.tracks = tracks;
  m.guard = clamp((m.inbound - ai.homeStr) / (F.strength + w.cfg.ai.homeGuardValue),0,1);
  assignRoutes(w,F,limit,priority);
}

function hullWeight(F, h) {
  const m = F.ai.forecast;
  if (!m) return 1;
  const screen = h.mounts.some(a => WEAPONS[a.w]?.kind === 'pd');
  const cover = screen ? m.missile * 0.85 + m.light * 0.35 : 0;
  const counter = m.light * h.counters.S + m.heavy * h.counters.L;
  let fit = 0;
  if (F.id === 'helios') fit = screen ? 0.35 : h.cls === 'L' ? 0.2 : 0;
  if (F.id === 'veil') fit = h.speed >= 180 ? 0.3 : h.hangar ? 0.25 : 0;
  if (F.id === 'lumen') fit = h.shield ? 0.25 * (1 + m.heavy) : 0;
  if (F.id === 'ash') fit = h.prefRange >= 1000 ? 0.35 : 0;
  return 1 + cover + 0.4*counter + fit + m.guard * (h.cls === 'L' ? -0.5 : 0.65);
}

// 取当前目标再接一个后续节点的最优折扣价值。第二段也按飞行时间推进轨道。
function continuation(w, F, node, p, eta, speed) {
  let best = 0;
  const future = {};
  for (const n of w.nodes) {
    if (n === node || n.dead || n.owner === F.idx) continue;
    const leg = hypot(n.x-p.x,n.y-p.y)/speed;
    if (leg > 32) continue;
    orbitAt(n,eta+leg,future);
    const cost = hypot(future.x-p.x,future.y-p.y)/speed;
    best = Math.max(best, n.value*n.type.weight / (1 + cost/7));
  }
  return Math.min(1,best);
}

function objective(w, F, sq, type, x, y, owner, unit, node, other) {
  const m = F.ai.forecast;
  if (!m) return 1;
  if (node?.dead || (unit && (!unit.alive || !foe(w,F.idx,unit.f)))) return 0;
  const speed = Math.max(1,sq.speed || F.reserve.speed || 100);
  const eta = Math.min(24,hypot(x-sq.cx,y-sq.cy)/speed);
  const p = {x,y};
  if (node) orbitAt(node,eta,p);
  else if (unit?.isHome && w.factions[owner]?.body) orbitAt(w.factions[owner].body,eta,p);
  else if (other) {
    const track = m.tracks.get(other.id);
    if (track) { p.x += track.vx*Math.min(eta,6); p.y += track.vy*Math.min(eta,6); }
  }
  let incoming = 0, help = 0, covered = 0;
  for (const t of m.tracks.values()) {
    const lead = Math.min(eta,9);
    const d = hypot(t.x+t.vx*lead-p.x,t.y+t.vy*lead-p.y);
    // 中档已计入当前位置的驻军，这里只补增援。
    if (d < 1500 && hypot(t.x-x,t.y-y) > w.cfg.ai.localRadius) incoming += t.str*(1-d/1500);
  }
  for (const ally of w.squads) {
    if (ally === sq || ally.f !== F.idx || ally.dead || ally.recalled || !ally.members.length || ally.role === 'reserve') continue;
    const o = ally.order;
    if (!(node && o.node === node || unit && o.unit === unit || other && o.sq === other)) continue;
    covered += ally.str;
    const arrival = hypot(ally.cx-p.x,ally.cy-p.y) / Math.max(1,ally.speed || speed);
    if (Math.abs(arrival-eta) <= 7) help += ally.str;
  }
  const own = sq.str + 40;
  const risk = incoming / (own + help);
  let score = (1 + 0.36*clamp(help/own,0,1)) / (1 + 0.7*risk);
  if (covered > own && incoming < covered*0.4 && !unit?.isHome) score *= 0.48;
  const homeDist = hypot(p.x-F.home.x,p.y-F.home.y);
  if (!w.finale) score *= 1 + m.guard * (homeDist < 1700 ? 0.95 : -0.65);
  if (owner >= 0) score *= 1 + (m.attacks.get(owner) || 0)*0.45;
  if (node) {
    const payoff = (node.type.income || 0)*node.value + 3*(node.type.buildRate || 0);
    score *= 1 + 0.28*continuation(w,F,node,p,eta,speed) + 0.22*payoff/(1+eta/12);
  }
  if (F.id === 'helios' && sq.tag !== 'vanguard' && (unit?.isHome || other)) score *= 1.25 + 0.3*Math.min(1,help/own);
  if (F.id === 'veil' && sq.tag === 'vanguard' && (unit?.prod || node?.type.income)) score *= 1.65;
  if (F.id === 'lumen' && (node?.type.ward || node?.type.repair || help > 0)) score *= 1.45;
  if (F.id === 'ash' && (node?.type.repair || unit?.prod || other && incoming < own*0.5)) score *= 1.4;
  return clamp(score,0.18,3);
}

// 半秒内共享一次预计伤害账本，限制重复集火。只提交软偏好，目标合法性、
// 射界和实际命中仍由游戏裁定。避开正在维修、回盾、护航和占点的舰船。
function coordinate(w,u,F) {
  const ai = F.ai, r = w.cfg.sensors.ship;
  const cycle = Math.floor(w.tick/15);
  if (ai.volley?.cycle !== cycle) ai.volley = {cycle, claims:new Map()};
  const claims = ai.volley.claims;
  let best = null, priority = -Infinity, damage = 0;
  for (const t of w.grid.query(u.x,u.y,r,w.scratch)) {
    if (!t.alive || !foe(w,F.idx,t.f)) continue;
    const d = hypot(t.x-u.x,t.y-u.y) - t.radius;
    if (d > r) continue;
    let burst = 0;
    for (const {w:gun,cd} of u.mounts) {
      if (gun.kind === 'pd' || cd > 0.5 || d > gun.range || !gun.targets.includes(t.cls)) continue;
      burst += gun.dmg || 0;
    }
    if (!burst) continue;
    const hp = t.hp + t.shield, assigned = claims.get(t) || 0;
    const finish = hp-assigned <= burst ? 2 : 0;
    const plan = u.squad?.order.unit === t ? 1.4 : 0;
    const flank = F.id === 'veil' && t.prod ? 1.5 : 0;
    const screen = F.id === 'helios' && t.cls === 'S' && d < 550 ? 1.25 : 0;
    const exposed = F.id === 'lumen' && t.maxShield && !t.shield ? 1 : 0;
    const salvo = F.id === 'ash' && t.cls === 'L' ? 0.9 : 0;
    const score = finish + plan + flank + screen + exposed + salvo +
      2*t.value/(hp+40) + (assigned > 0 ? 0.8 : 0) - d/r - (assigned >= hp ? 8 : 0);
    if (score > priority) { best = t; priority = score; damage = burst; }
  }
  if (best) {
    claims.set(best,(claims.get(best) || 0) + damage);
    u.ai.focus = best;
    u.fire.focusId = best.id;
  }
}

function ship(w,u,F) {
  standard.combat.ship(w,u,F);
  steerScout(w,u,F);
  if ((w.tick+u.id*7)%15 || F.exile || !u.value || u.hangarParent || u.squad?.captureScout === u ||
      u.ai.state === 'retreat' || u.ai.state === 'recover') return;
  coordinate(w,u,F);
}

export default { ...standard, prepare, objective, hullWeight, combat:{...standard.combat,ship} };
