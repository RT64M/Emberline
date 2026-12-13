// 胜负：母星被毁即出局，残部溃散；只剩一方时结束。超时后进入「终局决战」：全场停产，打到只剩一家。
// 无间断模式（world.endless）：没有母星剥蚀、决战与自燃；母星陷落一律进流亡（exile.js 里不限时、不限次数），没有人出局，对局永不结束。
// 终局机制（data/endgames.js）：finale 为 false 的机制没有剥蚀、决战与自燃；机制可以让全场（world.lastStand）
// 「母星没了舰队照打、不能复国」；world.holdEnd 时只剩一方也不结束，由机制自己调 endMatch 收场。入侵者（F.invader）不在这里判。
import { canExile, beginExile } from './exile.js';
import { pow } from '../math.js';

// 破城赏金：母星被舰队击毁时立刻发给击毁者。不看对方存款——被打到家门口的势力通常早就把钱花光了。
function sack(world, F) {
  const h = F.home, cq = world.cfg.conquest;
  if (h.sacked || F.killedBy < 0) return;
  h.sacked = true;
  const K = world.factions[F.killedBy];
  if (!K.alive) return;
  // 无间断单挑的赏金增长与收入一起封顶，不让同一方靠反复破城脱离经济上限。
  const age = world.endless && world.sides === 2 ? Math.min(world.time, world.cfg.endless.growthUntil) : world.time;
  const amount = cq.bounty + cq.perLevel * F.tech.level + (cq.perMinute * age) / 60;
  K.credits += amount;
  world.events.push({ t: 'bounty', f: K.idx, from: F.idx, amount });
}

// 统一的收场出口：how 是获胜方式（conquest 歼灭 / core 星核 / invasion 入侵排名），界面据此写结算页
// 只生效一次：结束后画面还会让模拟多跑几秒收尾，这期间机制再调也不改胜者与结束时刻（否则结算页一直等不到）
export function endMatch(world, winner, how) {
  if (world.over) return;
  world.over = true;
  world.winner = winner;
  world.endTime = world.time;
  world.endHow = how;
  world.events.push({ t: 'over', winner, how });
}

export function victory(world) {
  if (world.over) return;
  const fin = world.cfg.finale;
  if (world.endless) { for (const F of world.factions) if (F.alive && !F.home.alive && !F.exile) { sack(world, F); beginExile(world, F); } return; }
  if (world.endgame.def.finale !== false) finale(world, fin);
  eliminate(world);
}

function finale(world, fin) {
  if (world.time > fin.erodeFrom && !world.finale && world.tick % 30 === 0) {
    const k = 1 - Math.min(1, (world.time - fin.erodeFrom) / (fin.startAt - fin.erodeFrom));
    for (const F of world.factions) {
      const h = F.home;
      h.armor = h.def.armor * k;
      h.maxShield = h.def.shield * k;
      if (h.shield > h.maxShield) h.shield = h.maxShield;
    }
  }
  if (!world.finaleWarned && world.time >= fin.startAt - fin.warn) {
    world.finaleWarned = true;
    world.events.push({ t: 'finaleSoon', secs: fin.warn });
  }
  if (!world.finale && world.time >= fin.startAt) {
    // 终局决战：从此没有收入、生产与研发（见 economy / production / research），也没有复国（见 exile.canExile）
    world.finale = true;
    for (const F of world.factions) {
      const h = F.home; h.armor = 0; h.maxShield = 0; h.shield = 0;
      if (F.exile) { F.exile = null; F.homeless = true; }   // 正在流亡的不必再回去复国，直接作为无家舰队参战
    }
    world.events.push({ t: 'finale' });
  }
  const burnT = world.time - fin.startAt - fin.burnDelay;
  if (world.finale && burnT >= 0) {
    // 兜底：每家每秒承受同样的固定伤害（越烧越快），按当前生命比例摊到它所有的单位——舰船、设施（含节点建筑）与母星。
    // 家底厚的一方撑得久；自燃从不单独烧死某一艘残血舰，只在一家的总生命耗尽时才让它整体倒下，
    // 所以决战里的舰船是因为血少了被敌人打掉，而不是在路上自毁
    if (!world.burning) { world.burning = true; world.events.push({ t: 'burn' }); }
    const dmg = fin.burnDps * pow(2, burnT / fin.burnDouble) * world.dt;
    const pool = world.factions.map(() => 0);
    for (const u of world.units) if (u.alive) pool[u.f] += u.hp;
    for (const u of world.units) {
      if (!u.alive) continue;
      const k = pool[u.f] > dmg ? dmg / pool[u.f] : 1;
      u.hp -= u.hp * k;
      if (k >= 1) { u.hp = 0; u.alive = false; world.events.push({ t: 'death', u, by: -1, killer: null }); }
    }
  }
}

function eliminate(world) {
  let fell = false;
  for (const F of world.factions) {
    if (F.invader || !F.alive || F.home.alive) continue;
    // 用实际存活舰而不是半秒采样的造价战力；零造价的舰载机也有战斗力。
    if ((world.finale || world.lastStand) && world.units.some((u) => u.alive && !u.isStructure && u.f === F.idx)) {
      // 终局决战（以及入侵造成的死战）：母星没了，舰队照样打——打到最后一艘才算出局，胜负由舰队决定而不是谁先偷掉家
      if (!F.homeless) { F.homeless = true; sack(world, F); world.events.push({ t: 'homeless', f: F.idx, by: F.killedBy }); }
      continue;
    }
    // 被舰队打掉母星的先进入流亡，还有一次复国机会；复国失败、或决战中陷落的才真正出局
    if (F.exile && !F.exile.failed) continue;
    sack(world, F);
    if (!F.exile && canExile(world, F)) { beginExile(world, F); continue; }
    if (F.exile) F.killedBy = F.exile.by;
    F.exile = null;
    F.alive = false;
    F.diedAt = world.time;
    fell = true;
    for (const u of world.units) {
      if (u.f === F.idx && u.alive) u.doom = 0.3 + ((u.id * 37) % 100) / 40;   // 残部在几秒内陆续殉爆
    }
    for (const nd of world.nodes) if (nd.owner === F.idx) { nd.owner = -1; nd.progress = 0; }
    for (const sq of world.squads) if (sq.f === F.idx) { for (const m of sq.members) m.squad = null; sq.members.length = 0; sq.dead = true; }
    // 彻底覆灭：亲手打下母星的一方再缴获对方剩下的存款（赏金已在破城时发过）
    const K = F.killedBy >= 0 ? world.factions[F.killedBy] : null;
    if (K && K.alive && F.credits > 1) {
      const amount = F.credits * world.cfg.conquest.loot;
      K.credits += amount;
      world.events.push({ t: 'loot', f: K.idx, from: F.idx, amount });
    }
    F.credits = 0;
    world.events.push({ t: 'eliminated', f: F.idx, by: F.killedBy });
  }
  if (!fell || world.holdEnd) return;

  const alive = world.factions.filter((F) => F.alive && !F.invader);
  if (alive.length <= 1) {
    // 同一步内全灭（一起烧光）：在最后倒下的几家里，按整局击毁的敌舰总值判
    endMatch(world, alive.length ? alive[0].idx
      : world.factions.filter((F) => !F.invader && F.diedAt === world.time).reduce((b, F) => (F.stats.valueKilled > b.stats.valueKilled ? F : b)).idx, 'conquest');
  }
}
