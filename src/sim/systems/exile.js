// 流亡与复国：母星被舰队击毁后，该势力并不立刻出局——残部全体回防，只要在时限内开始重新占领母星就还有机会。
// 占领完成即复国（母星残血重建），代价是交出一半存款给击毁者；时限到了而占领进度为零，才彻底覆灭。
// 被恒星坍缩吞掉的母星没有这个机会。
// 无间断模式：流亡不限时、复国不限次数（victory.js 直接让陷落的母星进流亡），舰队打光了就等增援来夺回。
import { createUnit } from '../entities.js';
import { foe } from '../relations.js';

const EVERY = 10;   // 每多少步结算一次

export function canExile(world, F) {
  if (world.finale) return false;   // 终局决战里母星陷落就是出局，不再有复国
  if (world.lastStand) return false;   // 入侵期间陷落的母星不能复国
  return F.killedBy >= 0 && F.revivals < maxRevivals(world) && F.ships > 0;
}

// 大阵容里每次复国都把淘汰链再拖一截，可按参战方数单独设上限。
export function maxRevivals(world) {
  if (world.endless) return Infinity;
  const xc = world.cfg.exile;
  return xc.maxRevivalsBySides?.[world.sides] ?? xc.maxRevivals;
}

export function beginExile(world, F) {
  F.exile = { until: world.endless ? Infinity : world.time + world.cfg.exile.window, progress: 0, by: F.killedBy, failed: false, contested: false };
  world.events.push({ t: 'exile', f: F.idx, by: F.killedBy, x: F.body.x, y: F.body.y });
}

function restore(world, F) {
  const xc = world.cfg.exile, X = F.exile, h = F.body;
  const home = createUnit(world, F.def.home, F.idx, h.x, h.y, F.homeAng + Math.PI);
  home.hp = home.maxHp * xc.reviveHp;
  home.shield = 0;
  F.home = home;
  const K = world.factions[X.by];   // 无间断模式下可能没有击毁者（X.by 为 -1），那就不用交钱
  const tribute = K ? F.credits * xc.tribute : 0;
  F.credits -= tribute;
  if (K && K.alive) K.credits += tribute;
  F.revivals++;
  F.killedBy = -1;
  F.exile = null;
  // 解除回防令，交还给势力层指挥
  for (const sq of world.squads) if (sq.f === F.idx && !sq.dead) { sq.order.type = 'hold'; sq.retargetAt = 0; }
  world.events.push({ t: 'restored', f: F.idx, by: X.by, amount: tribute, x: h.x, y: h.y });
}

export function exile(world) {
  if (world.tick % EVERY !== 0) return;
  const xc = world.cfg.exile;
  const step = (EVERY * world.dt) / xc.captureTime;
  for (const F of world.factions) {
    const X = F.exile;
    if (!X || !F.alive || X.failed) continue;
    const h = F.body;
    // 势力层在流亡期间停摆，所有编队直接由这里下令回防（母星遗址还在公转，所以每次都刷新位置）
    for (const sq of world.squads) {
      if (sq.f !== F.idx || sq.dead) continue;
      Object.assign(sq.order, { type: 'defend', x: h.x, y: h.y, unit: null, node: null, sq: null, tf: X.by });
      sq.recalled = false;
    }
    let own = 0, enemy = 0;
    for (const u of world.grid.query(h.x, h.y, xc.radius, world.scratch)) {
      if (!u.alive || u.isStructure) continue;
      const dx = u.x - h.x, dy = u.y - h.y;
      if (dx * dx + dy * dy > xc.radius * xc.radius) continue;
      if (u.f === F.idx) own++; else if (foe(world, u.f, F.idx)) enemy++;
    }
    X.contested = own > 0 && enemy > 0;
    if (own > 0 && enemy === 0) X.progress += step * Math.min(4, own);
    else if (own === 0) X.progress = Math.max(0, X.progress - step * xc.decay);
    if (X.progress >= 1) restore(world, F);
    else if (world.time >= X.until && X.progress <= 0) X.failed = true;   // 交给 victory 收尾
  }
}
