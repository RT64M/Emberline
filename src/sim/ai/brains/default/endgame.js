// 默认 AI · 终局机制下的指挥（data/endgames.js）。command.think 每次思考先调 plan 定下哪些打击编队听机制调遣，
// chooseTarget 开头调 pick：返回 true 表示已替这支编队下了令，不再走常规目标打分。
//   星核争夺：按圈内敌情与双方进度分兵去占 / 去拦；对手快占满时全军压上。
//   第三方入侵：停火后全部编队去打入侵者：入侵编队、入侵建筑（前哨 > 船坞 > 巢门）与正在被侵蚀的节点里挑，离得越近、离自家母星越近越优先。
import { foe } from '../../../relations.js';
import { hypot } from '../../../math.js';

const defend = (x, y, tf) => ({ type: 'defend', x, y, unit: null, node: null, sq: null, tf });

export function plan(world, F, strikes) {
  const id = world.endgame.id;
  F.ai.eg = id === 'core' ? planCore(world, F, strikes)
    : id === 'invasion' && world.invasion.phase === 'active' ? { all: true, kind: 'invasion' }
    : null;
}

export function pick(world, F, sq) {
  const eg = F.ai.eg;
  if (!eg || !(eg.all || eg.set.has(sq))) return false;
  if (eg.kind === 'core') { sq.order = defend(world.core.x, world.core.y, eg.tf); return true; }
  // 入侵：入侵编队、入侵建筑、正在被侵蚀的节点里挑一个，离得越近、离自家母星越近越优先
  const I = world.invasion, ic = world.cfg.ai.invasion;
  let best = null, bs = Infinity, kind = null;
  const hx = F.home.alive ? F.home.x : sq.cx, hy = F.home.alive ? F.home.y : sq.cy;
  const cost = (x, y) => hypot(x - sq.cx, y - sq.cy) + 0.6 * hypot(x - hx, y - hy);
  for (const es of world.squads) {
    if (es.dead || !es.members.length || !foe(world, es.f, F.idx)) continue;
    const s = cost(es.cx, es.cy);
    if (s < bs) { bs = s; best = es; kind = 'sq'; }
  }
  for (const u of I.structs) {
    if (!u.alive) continue;
    const s = cost(u.x, u.y) * (ic.structPref[u.defId] ?? 1);
    if (s < bs) { bs = s; best = u; kind = 'struct'; }
  }
  for (const nd of world.nodes) {
    if (!(nd.corrupt > ic.saveNodeAt)) continue;
    const s = cost(nd.x, nd.y) * ic.saveNodePref;
    if (s < bs) { bs = s; best = nd; kind = 'node'; }
  }
  if (!best) return false;
  sq.order = kind === 'sq' ? { type: 'intercept', x: best.cx, y: best.cy, unit: null, node: null, sq: best, tf: best.f }
    : kind === 'struct' ? { type: 'attack', x: best.x, y: best.y, unit: best, node: null, sq: null, tf: best.f }
    : { type: 'defend', x: best.x, y: best.y, unit: null, node: best, sq: null, tf: -1 };
  sq.retargetAt = world.tick + world.cfg.ai.retargetEvery;
  return true;
}

// 按离目标点的远近从近到远挑编队，直到兵力够 need
function nearest(strikes, x, y, need) {
  const set = new Set();
  let got = 0;
  for (const sq of strikes.filter((s) => !s.recalled && s.members.length).sort((a, b) => hypot(a.cx - x, a.cy - y) - hypot(b.cx - x, b.cy - y) || a.id - b.id)) {
    if (got >= need) break;
    set.add(sq);
    got += sq.str;
  }
  return set;
}

function planCore(world, F, strikes) {
  const C = world.core;
  if (C.phase !== 'open') return null;
  let enemyProg = 0, enemyZone = 0, total = 0;
  for (const E of world.factions) {
    if (!E.alive || E.invader || !foe(world, E.idx, F.idx)) continue;
    enemyProg = Math.max(enemyProg, C.prog[E.idx]);
    enemyZone += C.zone[E.idx];
  }
  for (const sq of strikes) if (!sq.recalled) total += sq.str;
  // 对手快占满了、或自己快占满了：全军压上；否则派出足以压过圈内敌军的兵力，至少一半
  const urgent = enemyProg > 0.45 || C.prog[F.idx] > 0.55 || world.finale;
  const need = urgent ? Infinity : Math.max(enemyZone * 1.4, total * 0.5);
  return { kind: 'core', set: nearest(strikes, C.x, C.y, need), tf: C.holder >= 0 && C.holder !== F.idx ? C.holder : -1 };
}
