// 引力场（world.wells）：地图事件里的黑洞、舰载引力井、母舰主炮的奇点共用这一套。每步在机动之后，把范围内的舰船朝中心拉。
//   kind 'hole'   黑洞：拉范围内所有参战势力的舰船（入侵者自己的不拉），有视界，掉进去即毁；建筑、母星不动
//   kind 'well'   引力井：只拉敌舰，没有视界、不秒杀；场内敌舰持续掉血、减速，并被打上「引力缠绕」标记
//                 （u.gravUntil，连锁电弧的导体，见 weapons.js 的 chain）
//   collapse      存在时，到期时坍缩：对范围内敌方单位造成一次爆炸伤害（奇点）
// 字段：{ id, kind, x, y, r, horizon, pull, dps, slow, born, until, grow, f, owner, w, collapse }
//   pull 是视界 / 中心处每秒拉动的距离，往外线性减到边缘的 edge 倍；grow 秒内从零涨满（黑洞诞生）
// 没有引力场的对局什么都不做，不改变任何结果。
import { foe } from '../relations.js';
import { hypot } from '../math.js';
import { applyDamage, killUnit } from './damage.js';

const MAX_UNIT_RADIUS = 130;
const DOT_EVERY = 6;   // 持续伤害每多少步结算一次（每步一点点伤害会全被装甲吃掉）

export function addWell(world, o) {
  if (!world.wells) world.wells = [];
  const W = { id: world.nextId++, kind: 'well', horizon: 0, dps: 0, slow: 0, grow: 0, edge: 0.3, collapse: null, owner: null, w: null, ...o, born: world.time };
  W.until = world.time + o.life;
  world.wells.push(W);
  world.events.push({ t: 'well', well: W });
  return W;
}

export function gravity(world) {
  const W = world.wells;
  if (!W || !W.length) return;
  const { dt, time } = world, dot = world.tick % DOT_EVERY === 0;
  let k = 0;
  for (let i = 0; i < W.length; i++) {
    const g = W[i];
    if (time >= g.until) {
      if (g.collapse) collapse(world, g);
      world.events.push({ t: 'wellEnd', well: g });
      continue;
    }
    W[k++] = g;
    const ramp = g.grow > 0 ? Math.min(1, (time - g.born) / g.grow) : 1, r = g.r * (g.kind === 'hole' ? 0.4 + 0.6 * ramp : 1);
    const hole = g.kind === 'hole';
    const us = world.grid.query(g.x, g.y, r + MAX_UNIT_RADIUS, world.scratch2);
    for (const u of us) {
      if (!u.alive || u.isStructure || !u.mobile || u.building) continue;
      if (hole ? u.f === g.f : !foe(world, g.f, u.f)) continue;
      const dx = g.x - u.x, dy = g.y - u.y, d = Math.sqrt(dx * dx + dy * dy);
      if (d > r) continue;
      if (hole && d < g.horizon) { world.events.push({ t: 'swallow', u, x: u.x, y: u.y, well: g }); killUnit(world, u, null); continue; }
      const s = g.pull * ramp * (g.edge + (1 - g.edge) * (1 - d / r));
      if (d > 1) { const m = Math.min(d - (hole ? 0 : u.radius * 0.5), s * dt); if (m > 0) { u.x += (dx / d) * m; u.y += (dy / d) * m; } }
      if (hole) continue;
      u.slow = g.slow;
      u.slowUntil = time + 0.3;
      u.gravUntil = time + 0.5;
      if (dot && g.dps > 0) applyDamage(world, u, g.dps * DOT_EVERY * dt, g.w, g.owner);
    }
  }
  W.length = k;
}

function collapse(world, g) {
  const c = g.collapse;
  const us = world.grid.query(g.x, g.y, c.blast + MAX_UNIT_RADIUS, world.scratch2);
  for (const t of us) {
    if (!t.alive || !foe(world, g.f, t.f)) continue;
    const d = hypot(t.x - g.x, t.y - g.y) - t.radius;
    if (d < c.blast) applyDamage(world, t, c.dmg * (0.4 + 0.6 * (1 - Math.max(0, d) / c.blast)), g.w, g.owner);
  }
  world.events.push({ t: 'collapse', x: g.x, y: g.y, r: c.blast, f: g.f });
}
