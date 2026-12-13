// 星核争夺（data/endgames.js 的 core）：到点后地图中心升起星核，占领圈里只有一个阵营的舰船时，
// 圈内各家按自己的舰船价值涨进度（价值越高涨得越快，有上下限）；敌对双方同在则冻结，空圈不回落。先占满的一家直接获胜。
// 终局决战期间照常有效，是决战之外的另一条胜利途径。
import { foe } from '../relations.js';
import { endMatch } from './victory.js';
import { hypot } from '../math.js';

export function setup(world) {
  world.core = {
    phase: 'idle', x: world.cx, y: world.cy, r: world.endgame.def.radius,
    prog: world.factions.map(() => 0),   // 各家的占领进度 0–1，分开累计
    zone: world.factions.map(() => 0),   // 圈内各家的舰船价值（每次结算刷新，给 AI 与界面看）
    holder: -1,                          // 正在涨进度的一家；-1 没人，-2 有敌对双方同在（冻结）
    marks: world.factions.map(() => 0),  // 已播报过的进度档位（25% / 50% / 75%）
  };
}

export function step(world) {
  const C = world.core, def = world.endgame.def;
  if (world.over) return;   // 收尾的几秒里不再结算（否则占满的一方每次结算都再「夺取」一次）
  if (C.phase === 'idle') {
    if (!C.warned && world.time >= def.warnAt) { C.warned = true; world.events.push({ t: 'coreSoon', secs: def.openAt - def.warnAt, x: C.x, y: C.y }); }
    if (world.time >= def.openAt) { C.phase = 'open'; world.events.push({ t: 'coreRise', x: C.x, y: C.y }); }
    return;
  }
  if (world.tick % def.every !== 0) return;
  C.zone.fill(0);
  const present = [];
  for (const u of world.grid.query(C.x, C.y, C.r, world.scratch)) {
    if (!u.alive || u.isStructure || !u.mobile || hypot(u.x - C.x, u.y - C.y) > C.r) continue;
    const F = world.factions[u.f];
    if (!F.alive || F.invader) continue;
    if (!present.includes(u.f)) present.push(u.f);
    C.zone[u.f] += u.value;
  }
  let contested = false;
  for (let i = 0; i < present.length && !contested; i++) {
    for (let j = i + 1; j < present.length; j++) if (foe(world, present[i], present[j])) { contested = true; break; }
  }
  C.holder = contested ? -2 : present.length ? present[0] : -1;
  if (contested || !present.length) return;
  const dt = def.every * world.dt;
  for (const f of present) {
    const rate = Math.max(def.rate[0], Math.min(def.rate[1], C.zone[f] / def.valueRef));
    C.prog[f] = Math.min(1, C.prog[f] + (dt * rate) / def.captureTime);
    const mark = Math.floor(C.prog[f] * 4);
    if (mark > C.marks[f] && mark < 4) { C.marks[f] = mark; world.events.push({ t: 'coreProgress', f, p: mark / 4 }); }
    if (C.prog[f] >= 1) {
      world.events.push({ t: 'coreSeized', f, x: C.x, y: C.y });
      endMatch(world, f, 'core');
      return;
    }
  }
}
