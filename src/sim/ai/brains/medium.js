// 中档专属。高级、Ultra、挑战模板和玩家辅助仍使用原生 default 回调。
import { autoTarget } from '../../control.js';
import standard from './default/index.js';
import { cruiseFactor, hostileStrength } from '../kit.js';
import { hypot } from '../../math.js';

function swarmDuel(w, F) {
  // 蜂群内战沿用集结防守，避免开局同时分散工蜂和抽走补员经费。只看公开阵营。
  return w.sides === 2 && F.id === 'veil' && w.factions[1 - F.idx].id !== 'veil' &&
    !F.exile && !w.finale;
}

function economy(w, F) {
  standard.economy.think(w, F);
  // 连续警报会让蜂群长期停在小型舰。只在前两次筹款时保底，立项后照常全额生产。
  if (!swarmDuel(w, F) || !F.ai.techMode || !F.tech.current || F.tech.current.started || F.tech.level > 2) return;
  const urgent = F.ai.threat > F.ai.homeStr;
  const floor = F.tech.level === 1 ? (urgent ? 0.12 : 0.42) : (urgent ? 0.06 : 0.24);
  F.tech.share = Math.max(F.tech.share, floor);
}

function prepare(w, F) {
  if (!swarmDuel(w, F)) return;
  const previous = F.ai.foragers;
  const routes = F.ai.foragers = new Map();
  if (w.nodesFrozen || w.core?.warned || (F.siege.active && F.home.hp < F.home.maxHp * 0.5)) return;

  // 工蜂按当前距离分头占点，受压时只留一只。舰载机和被召回的分队服从原命令。
  const limit = F.ai.threat > F.ai.homeStr ? 1 : 3;
  const drones = w.units.filter(u => u.alive && u.f === F.idx && u.defId === 'veil_drone' &&
    u.value && autoTarget(F,u.squad) && !u.hangarParent && !u.squad?.recalled && u.ai.state !== 'retreat' && u.ai.state !== 'recover');
  if (!drones.length) return;
  const sites = w.nodes.filter(n => !n.dead && n.owner !== F.idx && !n.contested &&
    hostileStrength(w, n.x, n.y, 800, F.idx) < 60);
  drones.sort((a, b) => Number(!!previous?.has(b)) - Number(!!previous?.has(a)) || a.id - b.id);
  for (const u of drones) {
    if (routes.size >= limit || !sites.length) break;
    let best = -1, value = 0;
    for (let i = 0; i < sites.length; i++) {
      const n = sites[i], d = hypot(u.x - n.x, u.y - n.y);
      const benefit = n.type.income ? n.value * 2 : n.type.weight;
      const score = benefit * (previous?.get(u) === n ? 2 : 1) / (450 + d);
      if (score > value) { best = i; value = score; }
    }
    if (best >= 0) routes.set(u, sites.splice(best, 1)[0]);
  }
}

function ship(w, u, F) {
  standard.combat.ship(w, u, F);
  const n = F.ai.foragers?.get(u);
  if (!n || !autoTarget(F,u.squad) || !swarmDuel(w, F) || n.dead || n.owner === F.idx || w.nodesFrozen ||
      w.core?.warned || u.squad?.recalled || u.ai.state === 'retreat' || u.ai.state === 'recover') return;
  const c = u.ctl;
  c.x = n.x;
  c.y = n.y;
  c.face = NaN;
  c.speed = Math.min(u.def.speed * cruiseFactor(w, u), hypot(u.x - n.x, u.y - n.y) * 1.6);
}

export default { ...standard, prepare, economy: { think: economy }, combat: { ...standard.combat, ship } };
