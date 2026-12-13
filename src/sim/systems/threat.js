// 母星告警只读战场事实。世界按自己的节拍采样，AI 也可在任意时刻独立查询。
import { foe } from '../relations.js';
import { hypot } from '../math.js';

export function homeRadius(world, F) {
  const dg = F.def.doctrine.defenseGuard;
  const fragile = dg?.fragileHp && F.home.hp < F.home.maxHp * dg.fragileHp;
  return (dg?.senseRadius ?? world.cfg.siege.homeRadius) * (fragile ? dg.fragileSenseMul : 1);
}

export function homeUrgent(world, F) {
  const c = world.cfg.siege, h = F.home;
  return world.time - h.lastHit < c.hitGrace || h.hp < h.maxHp * c.criticalHp;
}

function nearHome(u, h, r) {
  const dx = u.x - h.x, dy = u.y - h.y;
  return dx * dx + dy * dy < r * r;
}

// 只用可见舰船估算驻防战力，供原生与镜像两侧使用。
export function homeStrength(world, F) {
  const r = homeRadius(world, F);
  let value = 0;
  for (const u of world.units) {
    if (u.f === F.idx && u.alive && !u.isStructure && nearHome(u, F.home, r)) value += u.value * (u.hp / u.maxHp);
  }
  return value;
}

function threatens(u, asset, range, radius, lead) {
  const ax = asset.x - u.x, ay = asset.y - u.y, d = hypot(ax, ay) || 1;
  const closing = Math.max(0, ((u.vx - asset.vx) * ax + (u.vy - asset.vy) * ay) / d);
  const fire = range + asset.radius;
  return d <= Math.max(fire, Math.min(radius, fire + closing * lead));
}

export function scanThreat(world, F) {
  const c = world.cfg.siege, radius = homeRadius(world, F), urgent = homeUrgent(world, F);
  const weights = world.factions.map(() => 0), tx = weights.slice(), ty = weights.slice();
  let total = 0;
  for (const u of world.units) {
    if (!u.alive || u.isStructure || !foe(world, u.f, F.idx)) continue;
    if (!world.factions[u.f].alive && !world.factions[u.f].invader) continue;
    // 受击或危急时扩大至整个母星警戒圈；平时只看对建筑射程及相对接近速度。
    if (!(F.home.alive && urgent && nearHome(u, F.home, radius))) {
      let range = 0;
      for (const m of u.mounts) if (m.w.targets.includes('X')) range = Math.max(range, m.w.range);
      if (!range) continue;
      if (!(F.home.alive && threatens(u, F.home, range, radius, c.warningLead)) &&
          !F.facs.some(f => f.alive && !f.def.nodeStructure && threatens(u, f, range, radius, c.warningLead))) continue;
    }
    const weight = u.value * (u.hp / u.maxHp) + c.shipWeight;
    total += weight;
    weights[u.f] += weight;
    tx[u.f] += u.x * weight;
    ty[u.f] += u.y * weight;
  }
  if (!total) return {total, by: -1};
  const by = weights.indexOf(Math.max(...weights));
  return {total, by, x: tx[by] / weights[by], y: ty[by] / weights[by]};
}

export function updateSieges(world) {
  let first;
  for (const F of world.factions) {
    // 流亡或出局时冻结最后一次采样（含 since 和 by），复国后在下个采样点恢复更新。
    if (F.invader || !F.alive || F.exile) continue;
    if ((world.tick + F.idx * world.cfg.factionStagger) % world.cfg.siege.checkEvery !== 0) continue;
    const s = F.siege, threat = scanThreat(world, F), { by } = threat;
    first ??= { faction: F, threat };
    if (by < 0) s.since = null;
    else if (!s.active) s.since = world.time;
    s.active = by >= 0;
    s.by = by;
  }
  return first;
}
