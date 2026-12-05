// 收入：母星基础 + 占领的中继站，随时间升级。
export function economy(world) {
  const e = world.cfg.economy;
  const growth = 1 + (e.growthPerMin * world.time) / 60;
  for (const F of world.factions) {
    if (!F.alive) continue;
    if (F.exile) { F.income = 0; continue; }   // 流亡期间没有收入
    let n = 0, held = 0, mul = 1;
    for (const nd of world.nodes) {
      if (nd.owner !== F.idx) continue;
      held++;
      n += nd.value * (nd.type.income || 0);
      mul += nd.type.buildRate || 0;
    }
    F.nodes = held;
    F.buildMul = mul;
    // 终局决战：全场断供，手里剩多少钱也造不出东西了
    F.income = world.finale ? 0 : (e.homeIncome + n * e.nodeIncome) * growth * (F.def.incomeMul || 1);
    F.credits += F.income * world.dt;
  }
}
