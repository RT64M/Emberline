import { foe } from '../relations.js';

// 局势感知：每次势力层思考前由调度器为每家算一遍，所有 AI 共用同一份情报。
// 写入 F.ai 的 threat / threatX / threatY / threatBy / homeStr / enemyShare / enemyMissileShare / enemyRange。
// 引擎也读其中的 threat（家门口告急时生产线赶工、增援条件判定），自写 AI 可以在此基础上再加工，但不要删掉这些字段。

export function assess(world, F) {
  const ac = world.cfg.ai, ai = F.ai, dg = F.def.doctrine.defenseGuard;
  const fragile = dg?.fragileHp && F.home.hp < F.home.maxHp * dg.fragileHp;
  const hr = (dg?.senseRadius ?? ac.homeRadius) * (fragile ? dg.fragileSenseMul : 1);
  const hr2 = hr * hr;
  let threat = 0, homeStr = 0;
  const by = world.factions.map(() => 0);
  const tx = by.slice(), ty = by.slice();
  const share = { S: 0, M: 0, L: 0 };
  let total = 0, missileVal = 0, rangeSum = 0;
  for (const u of world.units) {
    if (!u.alive || u.isStructure) continue;
    const v = u.value * (u.hp / u.maxHp);
    const dx = u.x - F.home.x, dy = u.y - F.home.y;
    let near = dx * dx + dy * dy < hr2;
    if (u.f === F.idx) { if (near) homeStr += v; continue; }
    if (!foe(world, u.f, F.idx)) continue;
    if (!world.factions[u.f].alive && !world.factions[u.f].invader) continue;
    share[u.cls] += u.value;
    total += u.value;
    // 统计敌军导弹占比与主炮最大射程，供防空/射程自适应排产参考
    let hasMissile = false, maxR = 0, assetRange = 0;
    for (const m of u.mounts) {
      if (m.w.kind === 'missile') hasMissile = true;
      if (m.w.kind !== 'pd' && m.w.range > maxR) maxR = m.w.range;
      if (m.w.targets.includes('X')) assetRange = Math.max(assetRange, m.w.range);
    }
    if (hasMissile) missileVal += u.value;
    rangeSum += maxR * u.value;
    const threatens = (asset) => {
      const ax = asset.x - u.x, ay = asset.y - u.y, d = Math.hypot(ax, ay) || 1;
      const closing = Math.max(0, ((u.vx - asset.vx) * ax + (u.vy - asset.vy) * ay) / d);
      const fire = assetRange + asset.radius;
      return assetRange > 0 && d <= Math.max(fire, Math.min(hr, fire + closing * ac.defense.warningLead));
    };
    // 健康母星只为真实射程/接近中的敌舰报警；已受击或危急时保留原来的宽范围回救。
    const urgent = world.time - F.home.lastHit < ac.defense.hitGrace || F.home.hp < F.home.maxHp * ac.defense.criticalHp;
    near = urgent && near || threatens(F.home);
    if (!near) {
      for (const fac of F.facs) {
        if (!fac.alive || fac.def.nodeStructure) continue;   // 前沿船台不触发全军回防
        if (threatens(fac)) { near = true; break; }
      }
    }
    if (near) { const wv = v + 6; threat += wv; tx[u.f] += u.x * wv; ty[u.f] += u.y * wv; by[u.f] += wv; }
  }
  ai.threat = threat;
  ai.threatBy = threat > 0 ? by.indexOf(Math.max(...by)) : -1;
  if (ai.threatBy >= 0) {
    // 两面受敌时，防守目标放在实际来敌上，而不是两路之间的空地。
    ai.threatX = tx[ai.threatBy] / by[ai.threatBy];
    ai.threatY = ty[ai.threatBy] / by[ai.threatBy];
  }
  ai.homeStr = homeStr;
  for (const c of 'SML') share[c] = total > 0 ? share[c] / total : 1 / 3;
  ai.enemyShare = share;
  ai.enemyMissileShare = total > 0 ? missileVal / total : 0;
  ai.enemyRange = total > 0 ? rangeSum / total : 700;
}
