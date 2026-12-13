import { foe } from '../relations.js';
import { homeStrength, scanThreat } from '../systems/threat.js';

// 本席的战略感知。世界结算不读这些缓存，也不要求本席按时思考。
export function assess(world, F, threat = scanThreat(world, F)) {
  const ai = F.ai;
  ai.threat = threat.total;
  ai.threatBy = threat.by;
  if (threat.by >= 0) {
    ai.threatX = threat.x;
    ai.threatY = threat.y;
  }
  ai.homeStr = homeStrength(world, F);
  const share = { S: 0, M: 0, L: 0 };
  let total = 0, missileVal = 0, rangeSum = 0;
  for (const u of world.units) {
    if (!u.alive || u.isStructure || !foe(world, u.f, F.idx)) continue;
    if (!world.factions[u.f].alive && !world.factions[u.f].invader) continue;
    share[u.cls] += u.value;
    total += u.value;
    let hasMissile = false, maxR = 0;
    for (const m of u.mounts) {
      if (m.w.kind === 'missile') hasMissile = true;
      if (m.w.kind !== 'pd' && m.w.range > maxR) maxR = m.w.range;
    }
    if (hasMissile) missileVal += u.value;
    rangeSum += maxR * u.value;
  }
  for (const c of 'SML') share[c] = total > 0 ? share[c] / total : 1 / 3;
  ai.enemyShare = share;
  ai.enemyMissileShare = total > 0 ? missileVal / total : 0;
  ai.enemyRange = total > 0 ? rangeSum / total : 700;
}
