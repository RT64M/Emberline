// 力场护盾：护盾不挂在每艘舰上，而是由发生器（单位定义里写了 field 的舰船与建筑）向外扩散成一个大圆。
//   field: { radius, hp, regen, delay, restore }
//     radius   覆盖半径；圈里的同家单位（含发生器自己）都受保护
//     hp       力场的护盾池；圈里任何一个单位挨打，伤害先扣这个池（见 damage.js 的 fieldAbsorb）
//     regen    每秒回复池上限的比例；delay 秒内没挨打才开始回复
//     restore  被打空后要回到这个比例才重新张开（之前圈里的单位直接挨打）
// 攻击者自己站在圈里时，打不到力场，直接打船体：近身突进就是力场的反制。
// 弹药（炮弹、导弹）从圈外飞进圈里的那一刻就在圈边被拦下（fieldBlock，projectiles.js 调用），不会先钻进来再显示拦截。
// 发生器状态挂在单位上：u.field = { hp, max, up, lastHit }；圈内单位打标记 u.fieldBy / u.fieldUntil（写法同节点护卫场）。
// world.fieldGens 由 entities.js 的 createUnit 登记；没有发生器的对局这里什么都不做。
import { pow } from '../math.js';
import { foe } from '../relations.js';

const EVERY = 6;

export function fields(world) {
  const G = world.fieldGens;
  if (!G || !G.length || world.tick % EVERY !== 0) return;
  const { time } = world, dt = world.dt * EVERY, until = time + dt * 1.5;
  let k = 0;
  for (let i = 0; i < G.length; i++) {
    const g = G[i];
    if (!g.alive) { if (g.field.up) world.events.push({ t: 'fieldDown', u: g, x: g.x, y: g.y, r: g.def.field.radius, lost: true }); continue; }
    G[k++] = g;
    if (g.building) continue;
    const def = g.def.field, F = g.field;
    if (F.hp < F.max && time - F.lastHit > def.delay) F.hp = Math.min(F.max, F.hp + F.max * def.regen * dt);
    if (!F.up && F.hp >= F.max * def.restore) { F.up = true; world.events.push({ t: 'fieldUp', u: g }); }
    if (!F.up) continue;
    const r = def.radius, us = world.grid.query(g.x, g.y, r, world.scratch);
    for (const u of us) {
      if (!u.alive || u.f !== g.f) continue;
      const dx = u.x - g.x, dy = u.y - g.y;
      if (dx * dx + dy * dy > r * r) continue;
      // 同时在几个力场里：挂到池子最满的那个
      if (u.fieldUntil > time && u.fieldBy !== g && u.fieldBy.alive && u.fieldBy.field.up && u.fieldBy.field.hp >= F.hp) continue;
      u.fieldBy = g;
      u.fieldUntil = until;
    }
  }
  G.length = k;
}

// 伤害结算的第一层：挨打的单位在力场里、攻击者在圈外，伤害先扣力场池。返回还剩多少伤害打到单位本身。
// mul 是武器对护盾的倍率；被扣掉的部分记到发生器的 taken 上（入侵计分按它分摊）。
export function fieldAbsorb(world, t, d, mul, attacker) {
  const g = t.fieldBy;
  if (!g.alive || !g.field.up) return d;
  const r = g.def.field.radius;
  if (attacker && attacker.alive && pow(attacker.x - g.x, 2) + pow(attacker.y - g.y, 2) < r * r) return d;
  const F = g.field, sd = d * mul;
  F.lastHit = world.time;
  let left = 0, took = sd;
  if (F.hp >= sd) F.hp -= sd;
  else { took = F.hp; left = d - F.hp / mul; F.hp = 0; F.up = false; }
  if (g.taken && attacker && attacker.f < g.taken.length) g.taken[attacker.f] += took;
  world.events.push({ t: 'field', u: g, x: t.x, y: t.y, ax: attacker ? attacker.x : t.x, ay: attacker ? attacker.y : t.y, broke: !F.up });
  return left;
}

// 弹药这一步（px,py → x,y）从圈外穿进敌方张开的力场：把它停在圈边，伤害扣力场池（打空就破，剩下的不再往里传），返回 true。
// 开火的单位自己在圈里时不拦（近身突进的反制）。拦截特效按入射点画（field 事件的 x / y）。
export function fieldBlock(world, p) {
  const G = world.fieldGens;
  if (!G || !G.length) return false;
  for (const g of G) {
    if (!g.alive || g.building || !g.field.up || !foe(world, g.f, p.f)) continue;
    const r = g.def.field.radius;
    const ox = p.px - g.x, oy = p.py - g.y;
    if (ox * ox + oy * oy <= r * r) continue;                 // 起点已在圈里
    const ex = p.x - g.x, ey = p.y - g.y;
    const dx = ex - ox, dy = ey - oy, a = dx * dx + dy * dy;
    if (a <= 0) continue;
    // 线段与圆的第一个交点
    const b = 2 * (ox * dx + oy * dy), c = ox * ox + oy * oy - r * r, disc = b * b - 4 * a * c;
    if (disc < 0) continue;
    const k = (-b - Math.sqrt(disc)) / (2 * a);
    if (k < 0 || k > 1) continue;
    const o = p.owner;
    if (o && o.alive && pow(o.x - g.x, 2) + pow(o.y - g.y, 2) < r * r) continue;
    p.x = g.x + ox + dx * k;
    p.y = g.y + oy + dy * k;
    const F = g.field, mul = p.w.shieldMul === undefined ? 1 : p.w.shieldMul, sd = p.w.dmg * mul;
    F.lastHit = world.time;
    const took = Math.min(F.hp, sd);
    F.hp -= took;
    if (F.hp <= 0) { F.hp = 0; F.up = false; }
    if (g.taken && o && o.f < g.taken.length) g.taken[o.f] += took;
    world.events.push({ t: 'field', u: g, x: p.x, y: p.y, ax: p.x, ay: p.y, edge: true, broke: !F.up });
    return true;
  }
  return false;
}
