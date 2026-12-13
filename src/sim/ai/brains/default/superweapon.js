// 默认 AI · Lv6 终极武器（sim/systems/superweapon.js）。势力层每次思考调 think：
//   研发：和其他档位一样由 research.js 照常推进，这里不管；
//   建造与充能：攒够钱、家门口没有敌情就开工 / 充能，攒钱期间排产给它留款（F.ai.swHold，economy.js 读取）；
//   开火：充满后比较打舰队与打基地的分量，够门槛就选定目标（先瞄准几秒再开火）；打基地门槛更高，且要明显胜过打舰队才选；家门口有敌军时只打舰队、门槛放低；
//   入侵期间只打入侵者。
import { UNIT_DEFS, SUPERWEAPONS } from '../../../../data/index.js';
import { foe } from '../../../relations.js';
import { canBuildSuperweapon, buildSuperweapon, canChargeSuperweapon, chargeSuperweapon, previewFleet, previewBase, aimSuperweapon, baseTargetOk } from '../../../systems/superweapon.js';

// 僵持：母星安稳、和最强对手的战力比在 [minRatio, maxRatio] 之间
function stable(world, F, a) {
  if (!F.home.alive || F.home.hp < F.home.maxHp * a.homeHp || F.ai.threat > 0) return false;
  let top = 0;
  for (const E of world.factions) if (E !== F && E.alive && !E.invader && foe(world, F.idx, E.idx)) top = Math.max(top, E.strength);
  const r = F.strength / Math.max(1, top);
  return r >= a.minRatio && r <= a.maxRatio;
}

export function think(world, F) {
  const def = SUPERWEAPONS[F.def.superweapon];
  F.ai.swHold = 0;
  if (!def || !F.alive) return;
  const c = world.cfg.superweapon, a = c.ai, S = F.sw;
  const calm = stable(world, F, a);
  if (!F.tech.known.superweapon) return;
  if (S.phase === 'none') {
    if (!F.home.alive || F.ai.threat > 0) return;
    const cost = UNIT_DEFS[def.structure].cost;
    if (canBuildSuperweapon(world, F) && F.credits >= cost * a.buildReserve && calm) buildSuperweapon(world, F);
    else if (calm) F.ai.swHold = cost;
    return;
  }
  if (S.phase === 'idle') {
    if (F.home.alive && F.home.hp < F.home.maxHp * a.chargeHomeHp) return;
    if (canChargeSuperweapon(world, F) && F.credits >= c.chargeCost * a.chargeReserve) chargeSuperweapon(world, F);
    else if (F.ai.threat <= 0) F.ai.swHold = c.chargeCost;
    return;
  }
  if (S.phase === 'ready') aim(world, F, a);
}

// 两种用法比分量：打舰队按本家打击形状估落点能打掉的敌舰价值（候选落点是每支敌方编队的重心和每艘敌方大型舰）；
// 打基地按 previewBase 估（母星还能扣的那截 + 周围所有轨道建筑的造价，它们会被整座摧毁），最强对手的母星再加权。分量够门槛就打大的那个；等太久就把门槛逐渐放低。
function aim(world, F, a) {
  let best = 0, bx = 0, by = 0, top = 0, lead = null;
  const tryAt = (x, y) => { const v = previewFleet(world, F, x, y); if (v > best) { best = v; bx = x; by = y; } };
  for (const sq of world.squads) if (!sq.dead && sq.members.length && foe(world, F.idx, sq.f)) tryAt(sq.cx, sq.cy);
  for (const u of world.units) if (u.alive && !u.isStructure && u.cls === 'L' && foe(world, F.idx, u.f)) tryAt(u.x, u.y);
  for (const E of world.factions) if (E !== F && E.alive && foe(world, F.idx, E.idx) && E.strength > top) { top = E.strength; lead = E; }
  let E = null, ev = 0;
  for (const G of world.factions) {
    if (!baseTargetOk(world, F, G)) continue;
    const v = previewBase(world, F, G) * (G === lead ? a.leaderBase : 1);
    if (v > ev) { ev = v; E = G; }
  }
  const waited = world.time - F.sw.readyAt;
  // 门槛：最强对手战力的 fleetShare，至少 fleetMin；家门口有敌情时只看舰队且门槛放低；等得越久越低
  const threat = F.ai.threat > 0;
  let need = Math.max(a.fleetMin, top * a.fleetShare) * Math.max(a.decayFloor, 1 - waited / a.decayTime);
  if (threat) { need *= a.threatMul; ev = 0; }
  const baseWins = E && ev >= need * a.baseNeed && ev >= best * a.baseOver;
  if (baseWins) aimSuperweapon(world, F, 'base', E.home.x, E.home.y, E);
  else if (best >= need) aimSuperweapon(world, F, 'fleet', bx, by);
  else if (waited >= a.holdMax * 2) {
    // 等太久：哪种有分量就打哪种（有敌情时 ev 已清零，不会打基地；两种都没分量就继续等）
    if (best > 0 && best * a.baseOver >= ev) aimSuperweapon(world, F, 'fleet', bx, by);
    else if (E && ev > 0) aimSuperweapon(world, F, 'base', E.home.x, E.home.y, E);
  }
}
