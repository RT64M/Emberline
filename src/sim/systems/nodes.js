// 节点：占领判定，以及各类型节点的效果（维修、节点建筑的生成 / 易手 / 重建）。
// 收入与建造加成在 economy 里按归属汇总。
import { createUnit } from '../entities.js';
import { atan2 } from '../math.js';

const EVERY = 10;   // 每多少步结算一次

// 节点建筑换主人：在建舰作废，武器清空目标
function transfer(world, u, to) {
  const from = world.factions[u.f], F = world.factions[to];
  if (u.prod) {
    from.facs = from.facs.filter((x) => x !== u);
    for (const s of u.prod.slots) { s.hull = null; s.progress = 0; }
    F.facs.push(u);
  }
  u.f = to;
  for (const m of u.mounts) { m.tgt = null; m.tgtP = null; m.burst = 0; }
  world.events.push({ t: 'facilityDone', u });
}

function structure(world, nd) {
  const T = nd.type;
  if (!T.structure) return;
  if (nd.struct && !nd.struct.alive) { nd.struct = null; nd.structAt = world.time + T.rebuild; }
  if (nd.struct || nd.owner < 0 || world.time < nd.structAt) return;
  const F = world.factions[nd.owner];
  const u = createUnit(world, F.def.nodeStructures?.[T.structure] ?? T.structure, nd.owner, nd.x, nd.y, atan2(world.cy - nd.y, world.cx - nd.x));
  u.building = { t: 0, total: u.def.build };
  u.hp = u.maxHp * 0.2;
  nd.struct = u;
  if (u.prod) F.facs.push(u);
}

function repair(world, nd, radius) {
  const rate = nd.type.repair * EVERY * world.dt, delay = world.cfg.damage.repairDelay;
  const us = world.grid.query(nd.x, nd.y, radius, world.scratch);
  for (const u of us) {
    if (!u.alive || u.f !== nd.owner || u.isStructure || u.hp >= u.maxHp || world.time - u.lastHit < delay) continue;
    const dx = u.x - nd.x, dy = u.y - nd.y;
    if (dx * dx + dy * dy < radius * radius) u.hp = Math.min(u.maxHp, u.hp + u.maxHp * rate);
  }
}

// 护卫场：给范围内的己方舰船打上短时标记，伤害结算时按比例减伤（见 damage.js）
function ward(world, nd) {
  const r = nd.type.range, until = world.time + EVERY * world.dt * 1.5;
  const us = world.grid.query(nd.x, nd.y, r, world.scratch);
  for (const u of us) {
    if (!u.alive || u.f !== nd.owner || u.isStructure) continue;
    const dx = u.x - nd.x, dy = u.y - nd.y;
    if (dx * dx + dy * dy < r * r) { u.ward = nd.type.ward; u.wardUntil = until; }
  }
}

export function nodes(world) {
  if (world.tick % EVERY !== 0) return;
  const nc = world.cfg.nodes;
  const step = (EVERY * world.dt) / nc.captureTime;
  for (const nd of world.nodes) {
    structure(world, nd);
    const cr = nd.type.captureRadius || nc.radius;
    if (nd.owner >= 0 && nd.type.repair) repair(world, nd, nd.type.range || cr);
    if (nd.type.ward && nd.struct && nd.struct.alive && !nd.struct.building) ward(world, nd);

    const us = world.grid.query(nd.x, nd.y, cr, world.scratch);
    let who = -1, count = 0, contested = false;
    for (const u of us) {
      if (!u.alive || u.isStructure) continue;
      const dx = u.x - nd.x, dy = u.y - nd.y;
      if (dx * dx + dy * dy > cr * cr) continue;
      // 入侵者不按常规占领（它侵蚀节点，见 systems/invasion.js），但它在场时谁也占不了
      if (world.factions[u.f].invader) { contested = true; break; }
      if (who < 0) who = u.f;
      else if (who !== u.f) { contested = true; break; }
      count++;
    }
    nd.contested = contested;
    if (world.nodesFrozen && nd.owner >= 0) continue;   // 入侵停火期间各家不再互抢节点；无主的（被入侵者抽干的）仍可占回
    if (contested || who < 0 || who === nd.owner) {
      if (!contested && nd.progress > 0) nd.progress = Math.max(0, nd.progress - step * 0.5);
      continue;
    }
    if (nd.capturer !== who) { nd.capturer = who; nd.progress = 0; }
    nd.progress += step * Math.min(4, count);
    if (nd.progress >= 1) {
      const prev = nd.owner;
      if (prev >= 0) world.factions[prev].stats.nodesLost++;
      nd.owner = who;
      nd.progress = 0;
      if (nd.struct && nd.struct.alive) {
        const mine = world.factions[who].def.nodeStructures?.[nd.type.structure] ?? nd.type.structure;
        if (mine === nd.struct.defId) transfer(world, nd.struct, who);
        else {
          // 新主人有自己风格的版本：旧建筑拆除（不算任何一方的战损），稍后重建
          const old = nd.struct;
          if (old.prod) { const O = world.factions[old.f]; O.facs = O.facs.filter((x) => x !== old); }
          old.alive = false;
          old.hp = 0;
          world.events.push({ t: 'death', u: old, by: -1, killer: null });
          nd.struct = null;
          nd.structAt = world.time + world.cfg.nodes.refitTime;
        }
      }
      world.events.push({ t: 'node', n: nd, f: who, prev });
    }
  }
}
