// 势力层：评估局势、排产、重建与扩建、给编队下命令。
// 对所有敌人统一打分，不假设只有一个对手——趁虚而入、先打弱者、两线受敌都从打分里自然出现。
import { TIERS, UNIT_DEFS, WEAPONS } from '../../data/index.js';
import { createUnit, createSquad, joinSquad } from '../entities.js';
import { clamp, TAU } from '../math.js';
import { interceptOrbit, orbitAt } from './squad.js';
import { bestPlatform, freePlatformSlot, deployPlatform } from '../systems/platforms.js';

// ── 评估 ──────────────────────────────────────────────

// 某点周围对 f 有敌意的战力（含建筑的折算火力）
export function hostileStrength(world, x, y, r, f, owner = -1, crossfire = 1) {
  const us = world.grid.query(x, y, r, world.scratch);
  const ac = world.cfg.ai;
  let s = 0;
  for (const u of us) {
    if (!u.alive || u.f === f) continue;
    const dx = u.x - x, dy = u.y - y;
    if (dx * dx + dy * dy > r * r) continue;
    const power = u.isHome ? ac.homeGuardValue : u.isStructure ? 30 : u.value * (u.hp / u.maxHp);
    s += u.f === owner ? power : power * crossfire;
  }
  return s;
}

function assess(world, F) {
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
    if (!world.factions[u.f].alive) continue;
    share[u.cls] += u.value;
    total += u.value;
    // 统计敌军导弹占比与主炮最大射程，供防空/射程自适应排产参考
    let hasMissile = false, maxR = 0;
    for (const m of u.mounts) {
      if (m.w.kind === 'missile') hasMissile = true;
      if (m.w.kind !== 'pd' && m.w.range > maxR) maxR = m.w.range;
    }
    if (hasMissile) missileVal += u.value;
    rangeSum += maxR * u.value;
    if (!near) {
      for (const fac of F.facs) {
        if (fac.def.nodeStructure) continue;   // 前沿船台丢了就丢了，不为它全军回防
        const ex = u.x - fac.x, ey = u.y - fac.y;
        if (ex * ex + ey * ey < 800 * 800) { near = true; break; }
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
  const hold = nHome < F.def.facilities ? facCost * world.cfg.ai.invest.rebuildHold
    : wantExpand ? facCost * eg.hold : 0;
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

export function facilitySlotPos(world, F, k, out) {
  const md = world.mapDef;
  const a = F.homeAng + Math.PI + ((k + 0.5) / md.facilitySlots) * TAU;
  out.x = F.home.x + Math.cos(a) * md.facilityOrbit;
  out.y = F.home.y + Math.sin(a) * md.facilityOrbit;
  out.a = a;
  return out;
}

export function buildFacility(world, F, k, instant) {
  const p = facilitySlotPos(world, F, k, {});
  const u = createUnit(world, F.def.facility, F.idx, p.x, p.y, p.a);
  u.slot = k;
  F.facSlots[k] = u;
  F.facs.push(u);
  if (!instant) {
    u.building = { t: 0, total: u.def.build };
    u.hp = u.maxHp * 0.2;
    u.shield = 0;
    world.events.push({ t: 'facility', u });
  }
  return u;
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
  if (F.credits < Math.max(cost * (F.ai.threat > 0 ? fc.alertReserve : fc.reserve), cost + wantHold)) return;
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

// ── 指挥 ──────────────────────────────────────────────

function chooseTarget(world, F, sq) {
  const ac = world.cfg.ai, doc = F.def.doctrine, bias = doc.bias, oc = ac.objectives;
  const opening = world.time < ac.openingRaid;
  const routes = !opening && !world.finale && doc.convoy?.routes && F.ai.enemyMissileShare >= doc.convoy.missileShare ? doc.convoy.routes : null;
  const embargo = world.factions.length > 2 && !opening ? doc.embargo : null;
  const end = ac.endgame, fin = world.cfg.finale, finale = world.finale ? ac.finale : null;
  let maxStr = 1;
  // 停收后地盘不再代表可转成舰队的经济，合纵只按手里的战力判断。
  const nodeValue = finale ? 0 : ac.leaderNodeValue;
  let top = null, enemies = 0, topPower = 0, rest = F.strength + F.nodes * nodeValue;
  for (const E of world.factions) {
    if (!E.alive || E === F) continue;
    enemies++;
    if (E.strength > maxStr) maxStr = E.strength;
    const power = E.strength + E.nodes * nodeValue;
    if (!top || power > topPower) { if (top) rest = Math.max(rest, topPower); top = E; topPower = power; }
    else rest = Math.max(rest, power);
  }
  // 领先幅度平滑计分，避免战力稍过门槛就集体掉头。两方局不做合纵判断。
  const multi = enemies >= 2, multiMatch = world.factions.length > 2;
  const lead = multi ? clamp(((topPower - ac.leaderFloor) / Math.max(1, rest) - ac.leaderMargin) / ac.leaderSpan, 0, 1) : 0;
  const siege = multiMatch ? clamp((world.time - end.siegeFrom) / Math.max(1, fin.startAt - end.siegeFrom), 0, 1) : 0;
  const docks = F.facs.filter((f) => f.alive && !f.building && f.def.nodeStructure).length;
  const support = multi ? world.factions.map(() => 0) : [];
  const guarded = new Set();
  const swarm = finale && multiMatch ? doc.finaleSwarm : null;
  const swarmTargets = swarm ? new Set() : null;
  for (const other of world.squads) {
    if (other === sq || other.dead || !other.members.length) continue;
    const o = other.order;
    if (other.f === F.idx && o.type === 'capture') guarded.add(o.node);
    if (swarm && other.f === F.idx && o.type === 'intercept' && o.sq && !o.sq.dead &&
        Math.hypot(other.cx - sq.cx, other.cy - sq.cy) < swarm.supportReach) swarmTargets.add(o.sq);
    if (multi && o.type === 'attack' && o.unit?.alive && o.unit.isHome &&
        world.factions[other.f].alive && other.str > 0) support[o.unit.f] += other.str;
  }
  const speed = sq.speed || F.reserve.speed;
  const column = opening ? null : doc.column;
  const sf = opening ? null : doc.supplyFront;
  const dg = doc.defenseGuard;
  const fragileHome = !finale && dg?.fragileHp && F.home.hp < F.home.maxHp * dg.fragileHp &&
    F.revivals >= world.cfg.exile.maxRevivals;
  const partners = column ? world.squads.filter((s) => s !== sq && s.f === F.idx &&
    s.role === 'strike' && !s.dead && !s.recalled && s.members.length) : [];
  const projected = {}, home = {};
  const cur = sq.order;
  const van = doc.vanguard && sq.tag === 'vanguard' ? doc.vanguard : null;
  const raid = multiMatch && !opening && van ? doc.raidEconomy : null;
  const assignedYards = raid ? new Set() : null;
  const deniedExiles = sf ? new Set() : null;
  if (assignedYards || deniedExiles) for (const other of world.squads) {
    if (other === sq || other.f !== F.idx || other.dead || other.recalled) continue;
    if (assignedYards && other.order.unit?.prod &&
        other.str >= ac.homeGuardValue * raid.minCoverage) assignedYards.add(other.order.unit);
    // 已有一支足够强的编队在封锁该流亡遗址时，其他编队不必重复堆过去白丢节点节奏
    if (deniedExiles && other.order.type === 'deny' && other.order.tf >= 0 &&
        other.str >= ac.homeGuardValue * sf.denyCoverage) deniedExiles.add(other.order.tf);
  }
  const lineTag = doc.vanguard && sq.tag === 'line' ? doc.vanguard : null;
  // 决战先接战，再清失去舰队的母星；没有收入，设施和平台只在顺路时才碰。
  const homeBias = bias.home * (van ? van.homeMul : lineTag ? lineTag.lineHomeBonus : 1) * (finale ? finale.homeBias : 1);
  const facBias = bias.facility * (van?.facMul ?? 1) * (finale ? finale.facilityBias : 1);
  let small = 0;
  for (const u of sq.members) if (u.cls === 'S') small++;
  const nodeBias = bias.node * (van ? van.nodeBonus : 1) * (1 + ac.smallCapture * small / Math.max(1, sq.members.length));
  const fleetBias = bias.fleet * (van ? van.fleetMul : lineTag ? (lineTag.lineFleetBonus ?? 1) : 1);
  let best = null, bs = -1, bestRatio = 0;

  const consider = (type, x, y, owner, base, unit, node, esq, travel) => {
    const d = travel ?? Math.hypot(x - sq.cx, y - sq.cy);
    // 正在进攻该母星的第三方仍可能交火，但不应当作完整守军来估算。
    const crossfire = multi && unit?.isHome && world.factions[owner].ai.threatBy >= 0 &&
      world.factions[owner].ai.threatBy !== F.idx ? end.crossfireWeight : 1;
    let strength = sq.str;
    if (column && unit?.isHome) for (const other of partners) {
      // 精英舰不分头啃重防御目标；友军确实在附近围攻时才计入可合用兵力。
      if (other.order.unit === unit && Math.hypot(other.cx - x, other.cy - y) < column.supportReach) {
        strength += other.str * column.supportShare;
      }
    }
    let ratio = strength / (hostileStrength(world, x, y, ac.localRadius, F.idx, owner, crossfire) * doc.caution + 30);
    if (finale && ratio < 1) ratio = 1;   // 没有以后了：不再因为守军强就绕着走
    // 剩余作战窗口有限，按该编队的实际航速压低远途目标，不让重舰为了偷家白走半张图。
    const eta = finale && speed > 0 ? Math.hypot(x - sq.cx, y - sq.cy) / speed / finale.contactTime : 0;
    let sc = (base * clamp(ratio, 0.1, 1.6)) / (eta ? 1 + eta * eta : 1 + d / 2600);
    if (routes) {
      // 射程吃亏时不要被移动舰队带着跑；切补给线，迫使远程舰回头争夺固定目标。
      if (type === 'intercept' && d > routes.interceptReach) sc *= routes.chase;
      else if (unit?.alive && unit.prod && ratio >= routes.minPressure) sc *= routes.yard;
      else if (node?.type.ward && ratio >= routes.minPressure) sc *= routes.ward;
    }
    if (owner >= 0) {
      const E = world.factions[owner];
      if (embargo && d < embargo.reach && E.nodes >= F.nodes + embargo.margin &&
          (node?.type.income || node?.type.buildRate || unit?.prod) && ratio >= embargo.minRatio) {
        // 别只按在场舰队认定首领；领先方的近处产能与现金来源，值得优先切断。
        sc *= embargo.priority;
      }
      // 多方局：有人一家独大就先合力压它，否则先打弱者。两方局只有一个对手，这两项不起作用。
      if (E === top && lead > 0) sc *= 1 + lead * (ac.containLeader - 1);
      else if (multi) sc *= 1 + (1 - lead) * ac.weakFirst * (1 - E.strength / maxStr);
      if (multi && E.ai.threat > 0 && E.ai.threatBy !== F.idx && E.ai.threatBy >= 0) sc *= ac.dogpile;
      if (unit) sc *= 1 + 0.5 * (1 - Math.min(1, E.ai.homeStr / (E.strength + 1)));  // 它的舰队不在家：趁虚而入
    }
    // 单支小队近身会逐次被吃掉；跟进附近友军正在拦截的同一编队，但不为此远赴另一条战线。
    if (swarmTargets?.has(esq) && d < swarm.supportReach) sc *= swarm.supportBias;
    if (cur.type === type && cur.unit === unit && cur.node === node && cur.sq === esq) sc *= opening ? 1.3 : oc.stick;
    if (fragileHome && type !== 'deny') {
      // 复国后残血母星已无第二次复国机会：优先处理离自家更近的威胁与节点，避免主力远征跨图导致残血母星被偷家
      const fromHome = Math.hypot(x - F.home.x, y - F.home.y);
      sc /= 1 + fromHome / dg.fragileLeash;
    }
    if (sc > bs) { bs = sc; bestRatio = ratio; best = { type, x, y, unit, node, sq: esq, tf: owner }; }
  };

  for (const E of world.factions) {
    if (!E.alive || E === F) continue;
    if (!E.home.alive && !E.exile) {
      // 决战里失去母星的对手：只剩舰队可打（见下面的 intercept），残存设施顺路清掉
      for (const fac of E.facs) consider('attack', fac.x, fac.y, E.idx, facBias * 0.95, fac, null, null);
      continue;
    }
    if (E.exile) {
      // 对方母星已毁、正在流亡：守住遗址不让它复国，顺手清掉剩下的设施；已有友军封锁时避免多队重复扎堆
      const denyMul = deniedExiles?.has(E.idx) ? sf.denyDuplicate : 1;
      consider('deny', E.body.x, E.body.y, E.idx, bias.home * ac.denyRevival * denyMul, null, null, null);
      for (const fac of E.facs) consider('attack', fac.x, fac.y, E.idx, bias.facility * 0.95, fac, null, null);
      continue;
    }
    const hp = E.home.hp / E.home.maxHp;
    // 越到后期越倾向直取母星，避免无休止地争夺外围
    const allied = multi ? support[E.idx] / (E.strength + ac.homeGuardValue + support[E.idx]) : 0;
    const assault = 1 + siege * (end.siegeMax + allied * end.coordinate);
    const vulnerability = 1 - hp;
    const d = Math.hypot(E.home.x - sq.cx, E.home.y - sq.cy);
    // 离得近的舰队才有机会完成围攻，别为了全图最弱者横穿战区。
    const travel = siege > 0 ? d * (1 + siege * (d / end.homeTravel - 1)) : d;
    consider('attack', E.home.x, E.home.y, E.idx,
      homeBias * (1 + 1.2 * vulnerability) * (0.8 + world.time / 400) * assault, E.home, null, null, travel);
    for (const fac of E.facs) {
      let priority = facBias * 0.95;
      if (raid) {
        // 快队拆正在出舰的船台；已有足够友军突袭时改去另一条生产线。
        const slots = fac.prod.slots;
        const busy = slots.reduce((n, s) => n + Number(!!s.hull), 0);
        priority *= (1 + raid.busy * busy / slots.length) * (fac.def.nodeStructure ? raid.frontDock : 1);
        if (assignedYards.has(fac)) priority *= raid.duplicate;
      }
      consider('attack', fac.x, fac.y, E.idx, priority, fac, null, null);
    }
    // 防御平台：锚定的当作一座设施来拔；还在飞的更值得拦截
    for (const p of E.platforms) {
      if (p.alive) consider('attack', p.x, p.y, E.idx, facBias * ac.platformTarget * (p.plat.anchored ? 1 : ac.platformIntercept), p, null, null);
    }
  }
  const early = world.time < 120 ? 1.7 : 1;
  const foothold = !opening && !multiMatch ? doc.foothold : null;
  const quota = foothold ? world.nodes.length * foothold.share / (enemies + 1) : 0;
  const shortage = quota > 0 ? clamp(1 - F.nodes / quota, 0, 1) : 0;
  const sfQuota = sf ? world.nodes.length * sf.quotaShare / (enemies + 1) : 0;
  const sfShortage = sfQuota > 0 ? clamp(1 - F.nodes / sfQuota, 0, 1) : 0;
  const moonCovered = opening && world.nodes.some((nd) => nd.orbit.parent === F.body &&
    (nd.owner === F.idx || guarded.has(nd)));
  for (const nd of world.nodes) {
    if (finale) break;   // 决战里没有收入，节点不再值得分兵
    if (nd.owner === F.idx) continue;
    const T = nd.type;
    let d = Math.hypot(nd.x - sq.cx, nd.y - sq.cy), risk = 1, nearHome = false, canHold = false, sfNear = false;
    if (!opening && speed > 0) {
      const t = interceptOrbit(nd, sq.cx, sq.cy, speed, ac.orbit.lookahead, projected);
      d = Math.hypot(projected.x - sq.cx, projected.y - sq.cy);
      orbitAt(F.body, t, home);
      const ours = Math.hypot(projected.x - home.x, projected.y - home.y);
      let nearest = Infinity;
      for (const E of world.factions) {
        if (!E.alive || E === F) continue;
        orbitAt(E.body, t, home);
        nearest = Math.min(nearest, Math.hypot(projected.x - home.x, projected.y - home.y));
      }
      risk -= ac.orbit.approachRisk * clamp((ours - nearest) / ac.orbit.riskDistance, 0, 1);
      nearHome = column && ours < nearest && ours < column.supplyReach;
      canHold = foothold && ours < nearest + foothold.nearBias;
      sfNear = sf && ours < nearest + sf.nearBias;
    }
    let value = T.weight * nd.value;
    if (Math.hypot(nd.x - F.home.x, nd.y - F.home.y) < oc.doorstep.radius) value *= oc.doorstep.bonus;
    if (moonCovered && cur.node?.orbit.parent !== F.body) {
      // 首波已经照看家门口，其他编队不必重复绕母星；把战斗导向更容易相遇的节点。
      if (guarded.has(nd)) value *= oc.duplicate;
      else if (nd.orbit.parent !== F.body && Math.hypot(nd.x - world.cx, nd.y - world.cy) < oc.openingFront.reach) value *= oc.openingFront.leader;
    }
    // 单挑丢光近处节点，战列舰还没打到对方家门，产能就先落后一截。
    // 缺地时让前卫和主力都先找可守的立足点，足够之后才回到常态目标排序。
    if (canHold && !guarded.has(nd)) value *= 1 + shortage * foothold.claimBonus;
    if (sfNear && !guarded.has(nd)) {
      // 脆皮远程流亡舰队极度依赖前沿补给：优先抢占自家一侧的船台、维修坞与锻炉，领地偏少时加大补地力度
      if (T.repair) value *= sf.repairBonus;
      else if (T.structure && UNIT_DEFS[T.structure].prod) value *= sf.dockBonus;
      else if (T.buildRate) value *= sf.forgeBonus;
      value *= 1 + sfShortage * sf.shortageBonus;
    }
    if (column && nearHome) {
      // 昂贵的精英舰要能就近守住补给点，先把母星附近的护卫场和维修圈连起来。
      value *= T.ward || T.repair ? column.protectedFront : column.nearby;
    }
    if (!opening) {
      if (T.buildRate) value /= 1 + oc.forgeRepeat * (F.buildMul - 1) / T.buildRate;
      if (T.structure && UNIT_DEFS[T.structure].prod) value /= 1 + oc.dockRepeat * docks;
      if (T.repair) value *= 1 + oc.repairFront / (1 + d / oc.repairDistance);
      if (nd.capturer === F.idx && nd.progress > 0 && cur.node === nd) value *= 1 + oc.captureStick * nd.progress;
      if (guarded.has(nd)) value *= oc.duplicate;
    }
    value = value * 0.8 * early * (nd.owner >= 0 ? 1.15 : 1);
    consider('capture', nd.x, nd.y, nd.owner, nodeBias * value * risk, null, nd, null, d);
  }
  for (const es of world.squads) {
    // 刚集结的预备队也是战斗目标；否则会越过家门口的敌人才向远处打击队下令。
    if (es.f === F.idx || (!finale && es.role !== 'strike') || es.dead || !es.members.length) continue;
    consider('intercept', es.cx, es.cy, es.f, fleetBias * 0.75 * (finale ? finale.fleetBias : 1), null, null, es);
  }
  if (best) {
    if (best.type !== cur.type || best.unit !== cur.unit || best.node !== cur.node || best.sq !== cur.sq) {
      const siegeTime = !finale && siege > 0 && best.unit?.isHome && speed > 0
        ? Math.min(end.maxCommit, end.commitTravel * Math.hypot(best.x - sq.cx, best.y - sq.cy) / speed) : 0;
      sq.retargetAt = world.tick + (opening ? ac.retargetEvery
        : Math.max(ac.retargetEvery, Math.ceil(Math.max(oc.switchAfter, siegeTime) / world.dt)));
      // 锚点若已开去上一处，换令后从队伍当前位置重新带路。
      if (!opening) { sq.ax = sq.cx; sq.ay = sq.cy; }
    } else sq.retargetAt = world.tick + ac.retargetEvery;
    sq.order = best;
    sq.bestRatio = bestRatio;
  } else sq.retargetAt = world.tick + ac.retargetEvery;
}

function orderDone(sq, F) {
  const o = sq.order;
  if (o.type === 'attack') return !o.unit || !o.unit.alive || o.unit.f === F.idx;
  if (o.type === 'capture') return o.node.owner === F.idx;
  if (o.type === 'intercept') return !o.sq || o.sq.dead || !o.sq.members.length;
  return true;
}

function mergeInto(sq, dst) {
  for (const u of sq.members.slice()) joinSquad(u, dst);
}

function launchSquad(world, F, units, str, tag = null) {
  const sq = createSquad(world, F.idx, 'strike', 0, 0);
  sq.tag = tag;
  // 大舰排在阵型中央靠前
  units.sort((a, b) => b.value - a.value || a.id - b.id);
  let sx = 0, sy = 0;
  sq.speed = Infinity;
  for (const u of units) { sx += u.x; sy += u.y; sq.speed = Math.min(sq.speed, u.def.speed); }
  sq.ax = sq.cx = sx / units.length;
  sq.ay = sq.cy = sy / units.length;
  sq.str = str;
  sq.commitUntil = world.time + 35;
  for (const u of units) joinSquad(u, sq);
  sq.launchStr = Math.max(sq.launchStr, sq.str, str);
  chooseTarget(world, F, sq);
  return sq;
}

function command(world, F) {
  const ac = world.cfg.ai, doc = F.def.doctrine, ai = F.ai;
  const R = F.reserve;
  const strikes = world.squads.filter((s) => s.f === F.idx && s.role === 'strike' && !s.dead);

  // 终局决战：所有人都知道不会再有新船了——取消回防与撤退，手里有什么就全部压上去
  const finale = world.finale;
  if (finale && !ai.finaleOn) {
    ai.finaleOn = true;
    for (const sq of strikes) { sq.recalled = false; chooseTarget(world, F, sq); }
  }
  // 回防：预备队先顶上；不够就按距离从近到远召回打击编队
  if (ai.threat > 0) { R.order.type = 'defend'; R.order.x = ai.threatX; R.order.y = ai.threatY; }
  else { R.order.type = 'hold'; R.order.x = F.rally.x; R.order.y = F.rally.y; }
  const dc = ac.defense, dg = doc.defenseGuard;
  const fragile = dg?.fragileHp && F.home.hp < F.home.maxHp * dg.fragileHp;
  const threatMul = (dg ? dg.threatScale : 1) * (fragile ? dg.fragileThreatMul : 1);
  let need = finale ? 0 : ai.threat * threatMul - dc.reserveShare * (R.str + ac.homeGuardValue * (dg ? dg.homeGuardScale : 1));
  const byDist = strikes.slice().sort((a, b) => Number(b.recalled) - Number(a.recalled) ||
    Math.hypot(a.cx - ai.threatX, a.cy - ai.threatY) / (a.speed || 1) -
    Math.hypot(b.cx - ai.threatX, b.cy - ai.threatY) / (b.speed || 1) || a.id - b.id);
  for (const sq of byDist) {
    // 眼看就要打下对方母星的编队不召回：换家；但若自家母星已危在旦夕，则优先回救
    const o = sq.order;
    const abortFinish = dg && (F.home.hp < F.home.maxHp * dg.abortFinishHomeHp ||
      ai.threat > F.ai.homeStr * dg.abortFinishThreat);
    const finishing = !abortFinish && o.type === 'attack' && o.unit?.alive && o.unit.isHome &&
      o.unit.hp < o.unit.maxHp * dc.finishHp && Math.hypot(sq.cx - o.unit.x, sq.cy - o.unit.y) < dc.finishDistance;
    if (need > 0 && !finishing) {
      need -= sq.str;
      sq.releaseAt = world.time + dc.releaseAfter;
      if (!sq.recalled) { sq.recalled = true; sq.order = { type: 'defend', x: ai.threatX, y: ai.threatY, unit: null, node: null, sq: null, tf: ai.threatBy }; }
      else { sq.order.x = ai.threatX; sq.order.y = ai.threatY; sq.order.tf = ai.threatBy; }
    } else if (sq.recalled && world.time >= sq.releaseAt) {
      sq.recalled = false; sq.retargetAt = 0; sq.order.type = 'hold';
    } else if (sq.recalled) {
      // 短暂脱离侦测不马上出走，先回当下防守点，留出重整时间。
      sq.order.x = R.order.x; sq.order.y = R.order.y; sq.order.tf = ai.threatBy;
      need -= sq.str;
    }
  }

  for (const sq of strikes) {
    if (sq.recalled) continue;
    // 打残了就撤回去并入预备队，下一波再来
    if (!finale && world.time > sq.commitUntil && sq.str < sq.launchStr * doc.breakAt &&
      hostileStrength(world, sq.cx, sq.cy, ac.localRadius, F.idx) > sq.str) { mergeInto(sq, R); continue; }
    if (sq.str > sq.launchStr) sq.launchStr = sq.str;
    if (orderDone(sq, F) || world.tick >= sq.retargetAt) chooseTarget(world, F, sq);
  }

  // 出征：攒够一波就走；憋太久也强制走，保证一直有仗打
  const sf = doc.supplyFront;
  const reinforceSurge = sf && F.reinforce?.done && world.time - F.reinforce.at <= sf.reinforceWindow;
  // 决战里不再攒波次：预备队里有一艘算一艘，立刻出征
  const wave = finale ? 0 : (doc.waveValue + (doc.waveGrowth * world.time) / 60) * (reinforceSurge ? sf.reinforceLaunchFrac : 1);
  const waited = world.time - ai.lastLaunch;
  const ready = [];
  let rs = 0;
  for (const u of R.members) if (u.alive && u.ai.state !== 'retreat') { ready.push(u); rs += u.value * (u.hp / u.maxHp); }
  if (doc.vanguard) {
    if ((finale || ai.threat <= 0) && ready.length) {
      const live = strikes.filter((s) => !s.dead && s.members.length);
      const vc = doc.vanguard;
      const multiMap = world.factions.length > 2;
      const maxStrikes = doc.maxStrikes + (multiMap && doc.multiExtraStrikes ? doc.multiExtraStrikes : 0);
      const vanCap = multiMap && vc.multiCount ? vc.multiCount : 1;
      const vans = live.filter((s) => s.tag === 'vanguard');
      const fast = [], heavy = [];
      let fastStr = 0;
      for (const u of ready) {
        if (u.cls === 'L') heavy.push(u);
        else { fast.push(u); fastStr += u.value * (u.hp / u.maxHp); }
      }
      const lineEscort = multiMap ? null : doc.lineEscort;
      const screened = lineEscort && heavy.length && fastStr >= rs * lineEscort.screenFrac && vans.length;
      const lineWave = wave * (screened ? lineEscort.launchFrac : 1);
      // 轻装前卫队只编入非主力快舰，避免被战列舰拖慢节奏，负责抢节点与快速回防；多方大图可编多支前卫覆盖更广领地
      if (vans.length < vanCap && live.length < maxStrikes && fast.length &&
          (fastStr >= wave * vc.waveFrac || (rs >= wave * 0.35 && waited > ac.forceLaunchAfter))) {
        ai.lastLaunch = world.time;
        const sq = launchSquad(world, F, fast, fastStr, 'vanguard');
        world.events.push({ t: 'launch', f: F.idx, sq, tf: sq.order.tf, str: fastStr });
      // 主力舰已带上足够护航就可出征，不必继续等一个任意的战力总数。
      } else if (rs >= lineWave || (rs >= wave * 0.35 && waited > ac.forceLaunchAfter)) {
        ai.lastLaunch = world.time;
        if (live.length < maxStrikes) {
          const sq = launchSquad(world, F, ready, rs, 'line');
          world.events.push({ t: 'launch', f: F.idx, sq, tf: sq.order.tf, str: rs });
        } else {
          const lines = live.filter((s) => s.tag !== 'vanguard');
          // 旗舰所在的编队优先得到补充：主力舰跟上去，快舰也先给它护航
          const flagSq = live.find((s) => s.members.some((u) => u.alive && u.def.flagship));
          const lineDst = flagSq || (lines.length ? lines : live).reduce((a, b) => (b.str < a.str ? b : a));
          const vanTotal = vans.reduce((s, q) => s + q.str, 0);
          const weakVan = vans.length ? vans.reduce((a, b) => (b.str < a.str ? b : a)) : null;
          const vanShare = vc.maxShare * (flagSq && flagSq !== weakVan ? ac.flagEscort.vanKeep : 1);
          const fastDst = weakVan && vanTotal < F.strength * vanShare ? weakVan : lineDst;
          const escort = lineEscort;
          let gap = 0;
          if (escort && fastDst !== lineDst && ai.enemyMissileShare >= escort.missileThreat) {
            let onLine = 0, joining = 0;
            for (const u of lineDst.members) if (u.alive && u.mounts.some((m) => m.w.kind === 'pd')) {
              onLine += u.value * (u.hp / u.maxHp);
            }
            for (const u of heavy) joining += u.value * (u.hp / u.maxHp);
            gap = (lineDst.str + joining) * escort.share - onLine;
          }
          for (const u of heavy) joinSquad(u, lineDst);
          for (const u of fast) {
            // 对长程导弹舰列，先把近防舰分给主力线，快队只拿超出护航缺口的部分。
            if (gap > 0 && u.mounts.some((m) => m.w.kind === 'pd')) {
              joinSquad(u, lineDst);
              gap -= u.value * (u.hp / u.maxHp);
            } else joinSquad(u, fastDst);
          }
          lineDst.launchStr = Math.max(lineDst.launchStr, lineDst.str);
          if (fastDst !== lineDst) fastDst.launchStr = Math.max(fastDst.launchStr, fastDst.str);
          if (lineDst.order.type === 'hold') chooseTarget(world, F, lineDst);
          if (fastDst.order.type === 'hold') chooseTarget(world, F, fastDst);
          const lead = heavy.length ? lineDst : fastDst;
          world.events.push({ t: 'launch', f: F.idx, sq: lead, tf: lead.order.tf, str: rs });
        }
      }
    }
  } else if ((finale || ai.threat <= 0) && ready.length && (rs >= wave || (rs >= wave * 0.35 && waited > ac.forceLaunchAfter))) {
    ai.lastLaunch = world.time;
    const live = strikes.filter((s) => !s.dead && s.members.length);
    let sq;
    if (live.length < doc.maxStrikes) {
      sq = launchSquad(world, F, ready, rs, null);
    } else {
      // 编队数已满：增援最弱的那支
      sq = live.reduce((a, b) => (b.str < a.str ? b : a));
      for (const u of ready) joinSquad(u, sq);
      sq.launchStr = Math.max(sq.launchStr, sq.str, rs);
      if (sq.order.type === 'hold') chooseTarget(world, F, sq);
    }
    world.events.push({ t: 'launch', f: F.idx, sq, tf: sq.order.tf, str: rs });
  }

  // 给界面用的「主要在打谁」
  const tally = world.factions.map(() => 0);
  for (const sq of strikes) if (!sq.dead && sq.order.tf >= 0) tally[sq.order.tf] += sq.str + 1;
  const top = Math.max(...tally);
  ai.focus = top > 0 ? tally.indexOf(top) : -1;
  ai.stance = !finale && ai.threat > 0.5 * (F.strength + 1) ? 'defend' : top > 0 ? 'attack' : 'muster';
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
  if (!F.tech.current || F.tech.current.started || world.time > fin.startAt - world.cfg.ai.finale.prepLead) mode = null;                 // 没东西可研发，或已立项只等时间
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

export function strategic(world) {
  const every = world.cfg.ai.thinkEvery;
  for (const F of world.factions) {
    if (!F.alive || F.exile || (world.tick + F.idx * 7) % every !== 0) continue;   // 流亡中由 exile 系统直接指挥回防
    assess(world, F);
    chooseTechShare(world, F);
    if (!world.finale) {   // 决战里生产线已停摆，扩建、排产、修平台都没有意义
      expand(world, F);
      produce(world, F);
      fortify(world, F);
    }
    command(world, F);
    relocate(world, F);
  }
}
