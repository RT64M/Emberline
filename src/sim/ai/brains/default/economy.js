// 默认 AI · 运营：研发投入、排产、设施重建与扩建、防御平台、工厂舰进退。
// 数值参数在 data/balance.js 的 ai 段与各势力的 doctrine 里。
import { TIERS, UNIT_DEFS, WEAPONS } from '../../../../data/index.js';
import { facilitySlotPos, buildFacility } from '../../../entities.js';
import { hostileStrength } from '../../kit.js';
import { bestPlatform, freePlatformSlot, deployPlatform } from '../../../systems/platforms.js';
import { think as superweaponThink } from './superweapon.js';

// 每次势力层思考调用一次（流亡与出局时不调）。决战里生产线停摆，只剩研发比例与工厂舰进退。
export function think(world, F) {
  chooseTechShare(world, F);
  superweaponThink(world, F);   // Lv6 终极武器：研发门槛、建造、充能、开火（决战中照样可以充能开火）
  if (!world.finale) {
    expand(world, F);
    produce(world, F);
    fortify(world, F);
  }
  relocate(world, F);
}

// ── 排产 ──────────────────────────────────────────────

// 某舰种在场与在建的数量（旗舰这类有数量上限的要用）
function fielded(world, F, id) {
  let n = 0;
  for (const u of world.units) if (u.alive && u.f === F.idx && u.defId === id) n++;
  for (const fac of F.facs) for (const s of fac.prod.slots) if (s.hull === id) n++;
  if (F.ai.want === id) n++;
  return n;
}

function introducingTier(F) {
  const tier = TIERS[F.tech.level - 1];
  return tier?.cls === 'L' && tier.id !== F.ai.orderedTier ? tier?.id : null;
}

function pickHull(world, F, budget = Infinity) {
  const pc = world.cfg.production, doc = F.def.doctrine;
  const firstTier = F.ai.threat <= 0 ? introducingTier(F) : null;
  const share = F.ai.enemyShare;
  const own = {};
  let ownTotal = 0;
  for (const u of world.units) if (u.alive && u.f === F.idx && !u.isStructure) { own[u.defId] = (own[u.defId] || 0) + u.value; ownTotal += u.value; }
  let sum = 0;
  const opts = [];
  for (const [id, base] of F.def.roster) {
    const h = UNIT_DEFS[id];
    // 没研发出来的造不了；旗舰与重装战列舰派系的主力舰值得多攒一会儿钱（家门口挨打时不攒大船）
    const patience = h.flagship ? (doc.keepLines && F.ai.threat > 0 ? doc.keepLines.alertPatience : pc.flagshipPatience)
      : h.cls === 'L' && doc.capitalPatience && F.ai.threat <= 0 ? doc.capitalPatience : 1;
    const debut = h.tier === firstTier;
    const window = debut ? Math.max(patience, pc.firstTier.patience) : patience;
    if (!F.tech.known[h.tier] || h.cost > budget || h.cost > F.credits + F.income * pc.lookahead * window) continue;
    if (h.limit && fielded(world, F, id) >= h.limit) continue;
    const counter = share.S * h.counters.S + share.M * h.counters.M + share.L * h.counters.L;
    const have = ownTotal > 0 ? (own[id] || 0) / ownTotal : 0;
    // 越克制当前敌人越想造；已经占比很高的舰种降权，保持混编
    let preference = (doc.hullWeight?.[id] ?? 1) * (debut ? pc.firstTier.weight : 1);
    const pa = doc.pdAdapt;
    if (pa) {
      // 战场侦测自适应：敌方导弹占比高且射程长时，增产多近防护航舰与远程战列舰，压低易挨鱼雷的短程主力舰
      let pdCount = 0;
      for (const m of h.mounts) if (WEAPONS[m.w]?.kind === 'pd') pdCount++;
      if (F.ai.enemyMissileShare >= pa.missileThreshold) {
        if (pdCount >= (pa.minPd ?? 2) && h.cls !== 'L') preference *= pa.escortPdBonus;
        if (h.cls === 'L' && !h.flagship) {
          preference *= h.prefRange >= F.ai.enemyRange * pa.rangeMatchFrac ? pa.longCapBonus : pa.shortCapPenalty;
        }
      }
    }
    const convoy = doc.convoy;
    if (convoy && world.time >= world.cfg.ai.openingRaid && F.ai.enemyMissileShare >= convoy.missileShare &&
        h.cls === 'M' && h.mounts.some((m) => WEAPONS[m.w]?.kind === 'pd')) {
      // 短射程光束舰遇到导弹封锁时，需要先补能跟随主力前推的点防舰。
      preference *= convoy.escortWeight;
    }
    const wgt = (base * preference * (0.4 + 1.6 * counter)) / (1 + 2.5 * have);
    opts.push(id, wgt);
    sum += wgt;
  }
  if (!opts.length) return null;
  let r = world.rng.next() * sum;
  for (let i = 0; i < opts.length; i += 2) { r -= opts[i + 1]; if (r <= 0) return opts[i]; }
  return opts[opts.length - 2];
}

// 自家轨道上的设施数；占来的节点船台不计入，免得影响重建与扩建判断
function homeFacs(F) {
  let n = 0;
  for (const f of F.facs) if (!f.def.nodeStructure) n++;
  return n;
}

function produce(world, F) {
  const facCost = UNIT_DEFS[F.def.facility].cost;
  const eg = F.def.doctrine.expandGoal;
  const nHome = homeFacs(F);
  const targetFacs = eg ? (eg.lateCount && world.time >= eg.lateAfter ? eg.lateCount : eg.count) : 0;
  // 设施不足时留出一半重建款；配置了主动扩建目标的势力在安全期也预留扩建款，避免产能长期落后
  const wantExpand = eg && nHome < targetFacs && world.time >= eg.after && F.ai.threat <= 0 &&
    !F.facs.some((f) => f.building && !f.def.nodeStructure);
  const hold = (nHome < F.def.facilities ? facCost * world.cfg.ai.invest.rebuildHold
    : wantExpand ? facCost * eg.hold : 0) + (F.ai.swHold || 0);   // swHold：为 Lv6 武器的建造或充能存的钱（ai/brains/default/superweapon.js）
  for (const fac of F.facs) {
    if (fac.building) continue;
    for (const s of fac.prod.slots) {
      if (s.hull) continue;
      if (!F.ai.want) F.ai.want = pickHull(world, F);
      if (!F.ai.want) return;
      let id = F.ai.want;
      let cost = UNIT_DEFS[id].cost;
      const convoy = F.def.doctrine.convoy;
      if (convoy && F.ai.threat > 0 && F.ai.enemyMissileShare >= convoy.missileShare &&
          F.credits < cost + hold && UNIT_DEFS[id].cls === 'L') {
        // 工厂挨打时大型订单可改期，先把已经攒得起的拦截兵送上场。
        const substitute = pickHull(world, F, F.credits - hold);
        if (substitute) { id = substitute; cost = UNIT_DEFS[id].cost; }
      }
      const keep = F.def.doctrine.keepLines;
      const firstOrder = UNIT_DEFS[id].tier === introducingTier(F);
      // 太平时让新档首单攒足资金；否则廉价补单会把同一笔钱反复花掉。被围时照常先补当前兵力。
      if (keep && F.credits < cost + hold && (F.ai.threat > 0 || (!firstOrder && !UNIT_DEFS[id].flagship)) &&
          world.time - (F.ai.lastBridge ?? -Infinity) >= keep.interval) {
        // 蜂巢多而便宜：一笔尚未凑足的订单不该让所有槽位一起停工。
        const substitute = pickHull(world, F, F.credits - hold);
        if (substitute) { id = substitute; cost = UNIT_DEFS[id].cost; F.ai.lastBridge = world.time; }
      }
      if (F.credits < cost + hold) return;
      F.credits -= cost;
      world.events.push({ t: 'spend', f: F.idx, amount: cost, what: UNIT_DEFS[id].name });   // 只给界面看，不影响模拟
      s.hull = id;
      s.progress = 0;
      if (UNIT_DEFS[id].tier === introducingTier(F)) F.ai.orderedTier = UNIT_DEFS[id].tier;
      if (!keep || id === F.ai.want || F.ai.threat > 0) F.ai.want = null;
    }
  }
}

function expand(world, F) {
  const def = UNIT_DEFS[F.def.facility];
  const ac = world.cfg.ai, invest = ac.invest;
  const n = homeFacs(F);
  if (n >= F.def.maxFacilities) return;
  const rebuilding = n < F.def.facilities;
  if (F.facs.some((f) => f.building && !f.def.nodeStructure)) return;
  const eg = F.def.doctrine.expandGoal;
  const targetFacs = eg ? (eg.lateCount && world.time >= eg.lateAfter ? eg.lateCount : eg.count) : 0;
  const planned = eg && n < targetFacs && world.time >= eg.after;
  if (!rebuilding) {
    // 扩建只在船台全满、钱花不完时才做；处于规划扩建期时按更低的存款门槛尽快补足核心产能
    const reserveMul = planned ? eg.reserve : ac.facilityReserve;
    if (F.credits < def.cost * reserveMul) return;
    if (!planned && F.credits < def.cost * invest.idleStock) {
      for (const f of F.facs) if (!f.building) for (const s of f.prod.slots) if (!s.hull) return;
    }
  } else if (F.credits < def.cost) return;
  // 家门口正挨打就别往枪口上送；但一座设施都不剩、或钱多到花不掉时照样重建——否则只能抱着存款等死
  const siegeStock = F.def.doctrine.defenseGuard?.siegeStock ?? invest.siegeStock;
  if (F.ai.threat > F.ai.homeStr + invest.threatMargin && n > 0 && F.credits < def.cost * siegeStock) return;
  let slot = -1, safety = Infinity;
  const p = {};
  for (let i = 0; i < world.mapDef.facilitySlots; i++) {
    // 隔位优先，让设施分散开
    const k = (i * 3) % world.mapDef.facilitySlots;
    const cur = F.facSlots[k];
    if (cur && cur.alive) continue;
    if (!F.ai.threat) { slot = k; break; }
    // 必须冒险重建时，优先把新设施放到守军压力更小的一侧。
    facilitySlotPos(world, F, k, p);
    const danger = hostileStrength(world, p.x, p.y, ac.localRadius, F.idx);
    if (danger < safety) { slot = k; safety = danger; }
  }
  if (slot < 0) return;
  F.credits -= def.cost;
  world.events.push({ t: 'spend', f: F.idx, amount: def.cost, what: def.name });
  buildFacility(world, F, slot, false);
}

// 防御工事：有余钱时部署已解锁的最高一级防御平台。
// 优先级低于补设施和造舰——只有存款明显宽裕，或敌人已经打到家门口时才修。
// 先在母星外圈放几座；之后把一部分送到己方最值钱、眼下又没有敌军的节点上，那一段路没有护航，是赌。
function fortify(world, F) {
  const ac = world.cfg.ai, fc = ac.fortify;
  const id = bestPlatform(world, F);
  if (!id || world.time - (F.ai.lastFort ?? -Infinity) < fc.interval) return;
  let home = 0, forward = 0;
  for (const p of F.platforms) {
    if (!p.alive) continue;
    if (!p.plat.anchored) return;   // 同一时间只飞一座
    if (p.plat.node) forward++; else home++;
  }
  if (homeFacs(F) < F.def.facilities) return;
  const cost = UNIT_DEFS[id].cost;
  // 非紧急防守时，不能截胡当前正在攒钱的主力舰/旗舰订单，免得昂贵舰船派系反复把存款花在平台上
  const wantHold = F.ai.threat <= 0 && F.ai.want ? UNIT_DEFS[F.ai.want].cost * (fc.wantHold ?? 0) : 0;
  if (F.credits < Math.max(cost * (F.ai.threat > 0 ? fc.alertReserve : fc.reserve), cost + wantHold + (F.ai.swHold || 0))) return;
  let node = null, slot = -1;
  if (F.ai.threat <= 0 && home >= fc.homeFirst && forward < fc.forward) {
    let best = 0;
    for (const nd of world.nodes) {
      if (nd.owner !== F.idx) continue;
      const k = freePlatformSlot(world, F, nd);
      if (k < 0 || hostileStrength(world, nd.x, nd.y, ac.localRadius, F.idx) > fc.forwardDanger) continue;
      const v = nd.type.weight * nd.value;
      if (v > best) { best = v; node = nd; slot = k; }
    }
  }
  if (!node) {
    if (home >= fc.max) return;
    slot = freePlatformSlot(world, F, null);
  }
  if (slot < 0) return;
  F.credits -= cost;
  F.ai.lastFort = world.time;
  world.events.push({ t: 'spend', f: F.idx, amount: cost, what: UNIT_DEFS[id].name });
  deployPlatform(world, F, id, node, slot);
}

// 可移动的设施（工厂舰）：平时前推，受威胁或受伤时退回母星轨道
function relocate(world, F) {
  const mf = F.def.doctrine.mobileFactory;
  let topEnemy = 0;
  if (mf) {
    for (const E of world.factions) if (E.alive && E !== F && E.strength > topEnemy) topEnemy = E.strength;
  }
  let i = 0;
  for (const fac of F.facs) {
    const mob = fac.def.mobile;
    if (!mob) continue;
    const p = facilitySlotPos(world, F, fac.slot, {});
    if (mf) {
      // 保守机动工厂舰：仅在全场安全且战力不落明显下风时适度前推；遇险立刻退回母星背向战场一侧的防空与维修伞下
      const side = (i++ & 1 ? 1 : -1) * 260;
      const dx = world.cx - F.home.x, dy = world.cy - F.home.y, d = Math.hypot(dx, dy) || 1;
      const fx = F.home.x + dx * mob.advance * mf.advanceMul - (dy / d) * side;
      const fy = F.home.y + dy * mob.advance * mf.advanceMul + (dx / d) * side;
      const nearDanger = hostileStrength(world, fac.x, fac.y, mf.dangerRadius, F.idx);
      const fwdDanger = hostileStrength(world, fx, fy, mf.dangerRadius, F.idx);
      const safe = fac.hp > fac.maxHp * mf.minHp && world.time - fac.lastHit > mf.hitCooldown &&
        F.ai.threat <= 0 && nearDanger <= 0 && fwdDanger <= 0 && F.strength >= topEnemy * mf.minStrengthRatio;
      if (safe) {
        p.x = fx; p.y = fy;
      } else if (mf.evadeThreat && F.ai.threat > 0) {
        // 遇袭时直接躲到母星背向来敌的一侧，避免机械退向地图外侧反而撞进侧翼偷袭敌群
        const tx = F.ai.threatX - F.home.x, ty = F.ai.threatY - F.home.y, td = Math.hypot(tx, ty) || 1;
        p.x = F.home.x - (tx / td) * mf.rearDist - (ty / td) * (side * 0.7);
        p.y = F.home.y - (ty / td) * mf.rearDist + (tx / td) * (side * 0.7);
      } else {
        // 撤至母星后方安全区（维修与炮台覆盖范围内）
        p.x = F.home.x - (dx / d) * mf.rearDist - (dy / d) * (side * 0.7);
        p.y = F.home.y - (dy / d) * mf.rearDist + (dx / d) * (side * 0.7);
      }
    } else {
      const safe = fac.hp > fac.maxHp * 0.55 && world.time - fac.lastHit > 12 && F.ai.threat <= 0;
      if (safe) {
        const side = (i++ & 1 ? 1 : -1) * 300;
        const dx = world.cx - F.home.x, dy = world.cy - F.home.y, d = Math.hypot(dx, dy) || 1;
        p.x = F.home.x + dx * mob.advance - (dy / d) * side;
        p.y = F.home.y + dy * mob.advance + (dx / d) * side;
      }
    }
    fac.ctl.x = p.x; fac.ctl.y = p.y; fac.ctl.speed = fac.def.speed; fac.ctl.face = NaN;
  }
}

// 研发投入比例：AI 自己按局势选档。research 系统每步按这个比例从收入里划钱。
function chooseTechShare(world, F) {
  const tc = world.cfg.ai.tech, ai = F.ai;
  let top = 0;
  for (const E of world.factions) if (E.alive && E !== F && E.strength > top) top = E.strength;
  let mode;
  const fin = world.cfg.finale;
  // 决战前夕立项的研发来不及用上，把钱留给造舰
  const prep = !world.endless && world.endgame.def.finale !== false && world.time > fin.startAt - world.cfg.ai.finale.prepLead;
  if (!F.tech.current || F.tech.current.started || prep) mode = null;
  else if (ai.threat > 0) mode = 'defend';
  else if (F.credits > tc.flushCredits) mode = 'flush';
  else if (F.strength < top * tc.behindRatio) mode = 'behind';
  else if (F.strength > top * tc.aheadRatio) mode = 'ahead';
  else mode = 'even';
  ai.techMode = mode;
  const doc = F.def.doctrine;
  const raw = mode ? tc[mode] * (doc.techBias ?? 1) : 0;
  ai.techShare = mode && mode !== 'defend' ? Math.min(1, Math.max(doc.techFloor ?? 0, raw)) : Math.min(1, raw);
}
