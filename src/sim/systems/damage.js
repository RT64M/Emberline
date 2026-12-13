// 伤害结算与阵亡。防护三层：护盾 → 装甲（固定减伤）→ 船体。
import { createUnit, joinSquad } from '../entities.js';
import { foe } from '../relations.js';
import { cos, sin } from '../math.js';
import { fieldAbsorb } from './fields.js';

export function applyDamage(world, t, dmg, w, attacker) {
  if (!t.alive || dmg <= 0 || (world.invasion?.phase === 'active' && attacker && !foe(world, attacker.f, t.f))) return;
  if (attacker && !attacker.isStructure && foe(world, attacker.f, t.f)) {
    const ec = world.cfg.damage.engagement;
    const k = Math.max(0, Math.min(1, (world.time - ec.from) / (ec.fullAt - ec.from)));
    dmg *= 1 + k * (ec.multiplier - 1);
  }
  if (t.isHome && attacker && !attacker.isStructure && foe(world, attacker.f, t.f)) {
    const sc = world.cfg.damage.siege;
    const k = Math.max(0, Math.min(1, (world.time - sc.from) / (sc.fullAt - sc.from)));
    dmg *= 1 + k * (sc.multiplier - 1);
  }
  if (t.wardUntil > world.time) dmg *= 1 - t.ward;   // 防御节点的护卫场
  if (attacker && world.rage && attacker.f === world.rage.f) dmg *= world.rage.k;   // 入侵者狂暴（systems/invasion.js）
  // 计分只认实际扣掉的盾和船体，不认装甲挡住的部分或最后一炮的过量伤害。
  const credit = t.taken && attacker && attacker.f < t.taken.length;
  const before = credit ? t.hp + t.shield : 0;
  t.lastHit = world.time;
  const F = world.factions[t.f];
  let d = dmg, shielded = false;
  if (t.fieldUntil > world.time) d = fieldAbsorb(world, t, d, w.shieldMul === undefined ? 1 : w.shieldMul, attacker);   // 力场（systems/fields.js）
  if (d <= 0) { if (credit) t.taken[attacker.f] += before - (Math.max(0, t.hp) + t.shield); return; }
  if (t.shield > 0) {
    shielded = true;
    const mul = w.shieldMul === undefined ? 1 : w.shieldMul;
    const sd = d * mul;
    if (t.shield >= sd) { t.shield -= sd; d = 0; }
    else { d -= t.shield / mul; t.shield = 0; }
  }
  if (d > 0) {
    const red = Math.max(0, t.armor - (w.pierce || 0));
    let hd = Math.max(d * world.cfg.damage.minHullFrac, d - red);
    // 入侵先遣队只骚扰：打建筑最多打到 raider（血量比例）为止（systems/invasion.js）
    if (attacker && attacker.raider && t.isStructure) hd = Math.max(0, Math.min(hd, t.hp - t.maxHp * attacker.raider));
    t.hp -= hd;
    if (attacker) world.factions[attacker.f].stats.dmg += hd;
    if ((t.isHome || t.prod) && attacker) { F.hurtBy = attacker.f; F.hurtAt = world.time; }
  }
  if (credit) t.taken[attacker.f] += before - (Math.max(0, t.hp) + t.shield);
  if (dmg >= 20 || t.isStructure) world.events.push({ t: 'hit', x: t.x, y: t.y, d: dmg, f: t.f, sh: shielded && d <= 0, u: t });
  // 护盾挡下（或被打穿）的每一击：只给画面用（受击涟漪、护盾破碎），ax / ay 是攻击方位置，用来定涟漪的方向
  if (shielded) world.events.push({ t: 'shield', u: t, ax: attacker ? attacker.x : t.x, ay: attacker ? attacker.y : t.y, broke: t.shield <= 0 });
  if (t.hp <= 0) killUnit(world, t, attacker);
}

export function killUnit(world, u, attacker) {
  if (!u.alive) return;
  u.alive = false;
  u.hp = 0;
  const F = world.factions[u.f];
  if (u.prod) F.stats.facLost++;
  else if (u.mobile) { F.stats.lost++; F.stats.valueLost += u.value; if (u.cls === 'L') F.stats.capLost++; }
  if (attacker && foe(world, attacker.f, u.f)) {
    const A = world.factions[attacker.f];
    attacker.kills++;
    A.stats.kills++;
    A.stats.valueKilled += u.value;
    if (u.isHome) F.killedBy = attacker.f;
  }
  world.events.push({ t: 'death', u, by: attacker ? attacker.f : -1, killer: attacker });
  // 只在战斗中被击毁才放出：溃散、坍缩这类整支势力退场的死法不该再留下新单位
  if (u.def.spill && attacker && F.alive) spill(world, u);
}

// 巢舰被击毁：腹中的舰载机沿舰体四散而出，编入母舰原来的编队。
function spill(world, u) {
  const sp = u.def.spill, sq = u.squad && !u.squad.dead ? u.squad : world.factions[u.f].reserve;
  for (let i = 0; i < sp.count; i++) {
    const a = u.rot + (i / sp.count) * Math.PI * 2;
    const kid = createUnit(world, sp.hull, u.f, u.x + cos(a) * u.radius * 0.6, u.y + sin(a) * u.radius * 0.6, a);
    kid.value = 0;   // 与舰载机一样算作母舰的一部分，不计入战力与战损
    joinSquad(kid, sq);
  }
}

// 回盾、驻地维修、施工进度、溃散倒计时、光束余辉。
export function upkeep(world) {
  const { dt, time } = world;
  const dc = world.cfg.damage;
  const scan = world.tick % 15 === 0;
  for (const u of world.units) {
    if (!u.alive) continue;
    if (u.doom > 0) { u.doom -= dt; if (u.doom <= 0) { killUnit(world, u, null); continue; } }
    if (u.building) {
      u.building.t += dt;
      u.hp = Math.min(u.maxHp, u.hp + (u.maxHp * 0.8 * dt) / u.building.total);
      if (u.building.t >= u.building.total) { u.building = null; world.events.push({ t: 'facilityDone', u }); }
      continue;
    }
    if (u.maxShield > 0 && u.shield < u.maxShield && time - u.lastHit > dc.shieldDelay) {
      u.shield = Math.min(u.maxShield, u.shield + u.maxShield * (u.def.shieldRegen || 0.04) * dt);
    }
    if (scan && (u.isHome || u.prod)) {
      const near = world.grid.query(u.x, u.y, dc.repairRadius, world.scratch);
      for (const o of near) {
        if (!o.alive || o.f !== u.f || o.isStructure || o.hp >= o.maxHp || time - o.lastHit < dc.repairDelay) continue;
        const dx = o.x - u.x, dy = o.y - u.y;
        if (dx * dx + dy * dy < dc.repairRadius * dc.repairRadius) o.hp = Math.min(o.maxHp, o.hp + o.maxHp * dc.repairPerSec * 0.5);
      }
    }
  }
  const b = world.beams;
  let k = 0;
  for (let i = 0; i < b.length; i++) { b[i].ttl -= dt; if (b[i].ttl > 0) b[k++] = b[i]; }
  b.length = k;
}
