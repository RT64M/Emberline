// 默认 AI · 指挥：回防与召回、出征、给每支打击编队选目标、打残撤回。
// 目标统一打分：母星、设施、防御平台、节点、敌方编队，多方局里的合纵、趁虚而入都从打分里出来。
import { aiStrategy } from '../../../control.js';
import { UNIT_DEFS } from '../../../../data/index.js';
import { createSquad, joinSquad } from '../../../entities.js';
import { clamp, hypot } from '../../../math.js';
import { hostileStrength, interceptOrbit, orbitAt } from '../../kit.js';
import { homeUrgent } from '../../../systems/threat.js';
import { maxRevivals } from '../../../systems/exile.js';
import { foe } from '../../../relations.js';
import { plan as endgamePlan, pick as endgamePick } from './endgame.js';

function chooseTarget(world, F, sq) {
  if (endgamePick(world, F, sq)) return;   // 终局机制（星核、歼星、入侵）接管了这支编队
  const ac = world.cfg.ai, doc = F.def.doctrine, bias = doc.bias, oc = ac.objectives;
  const opening = world.time < ac.openingRaid;
  const routes = !opening && !world.finale && doc.convoy?.routes && F.ai.enemyMissileShare >= doc.convoy.missileShare ? doc.convoy.routes : null;
  const embargo = world.sides > 2 && !opening ? doc.embargo : null;
  const end = ac.endgame, finale = world.finale ? ac.finale : null;
  let maxStr = 1;
  // 停收后地盘不再代表可转成舰队的经济，合纵只按手里的战力判断。
  const nodeValue = finale ? 0 : ac.leaderNodeValue;
  const profitValue = finale ? 0 : (ac.leaderProfitBySides?.[world.sides] ?? 0);
  let top = null, enemies = 0, topPower = 0, rest = F.strength + F.nodes * nodeValue +
    profitValue * Math.max(0, F.stats.valueKilled - F.stats.valueLost);
  for (const E of world.factions) {
    if (!E.alive || E === F) continue;
    enemies++;
    if (E.strength > maxStr) maxStr = E.strength;
    const power = E.strength + E.nodes * nodeValue + profitValue * Math.max(0, E.stats.valueKilled - E.stats.valueLost);
    if (!top || power > topPower) { if (top) rest = Math.max(rest, topPower); top = E; topPower = power; }
    else rest = Math.max(rest, power);
  }
  // 领先幅度平滑计分，避免战力稍过门槛就集体掉头。两方局不做合纵判断。
  const multi = enemies >= 2, multiMatch = world.sides > 2;
  const rawLead = multi ? clamp(((topPower - ac.leaderFloor) / Math.max(1, rest) - ac.leaderMargin) / ac.leaderSpan, 0, 1) : 0;
  // 单挑也需要把争地优势转成围攻；推进在决战前完成，收入与生产仍然照常。
  const siege = clamp((world.time - end.siegeFrom) / (end.siegeFull - end.siegeFrom), 0, 1);
  // 后期继续合纵，但不再因为一家暂时领先就全场跨图掉头，先完成已经打到门口的围攻。
  const lead = rawLead * (1 - siege * (end.leaderRelaxBySides?.[world.sides] ?? end.leaderRelax));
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
        hypot(other.cx - sq.cx, other.cy - sq.cy) < swarm.supportReach) swarmTargets.add(o.sq);
    if (multi && o.type === 'attack' && o.unit?.alive && o.unit.isHome &&
        world.factions[other.f].alive && other.str > 0) support[o.unit.f] += other.str;
  }
  const speed = sq.speed || F.reserve.speed;
  const column = opening ? null : doc.column;
  const sf = opening ? null : doc.supplyFront;
  const dg = doc.defenseGuard;
  const fragileHome = !finale && dg?.fragileHp && F.home.hp < F.home.maxHp * dg.fragileHp &&
    F.revivals >= maxRevivals(world);
  const partners = column || siege > 0 ? world.squads.filter((s) => s !== sq && s.f === F.idx &&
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
  const facBias = bias.facility * (multiMatch ? van?.multiFacMul ?? van?.facMul ?? 1 : van?.facMul ?? 1) * (finale ? finale.facilityBias : 1);
  let small = 0;
  for (const u of sq.members) if (u.cls === 'S') small++;
  const nodeBias = (1 - siege * (1 - end.nodeFloor)) * bias.node * (van ? (multiMatch ? van.multiNodeBonus ?? van.nodeBonus : van.nodeBonus) : 1) * (1 + ac.smallCapture * small / Math.max(1, sq.members.length));
  const fleetBias = bias.fleet * (van ? van.fleetMul : lineTag ? (lineTag.lineFleetBonus ?? 1) : 1);
  let best = null, bs = -1, bestRatio = 0;

  const consider = (type, x, y, owner, base, unit, node, esq, travel) => {
    const d = travel ?? hypot(x - sq.cx, y - sq.cy);
    // 正在进攻该母星的第三方仍可能交火，但不应当作完整守军来估算。
    const crossfire = multi && unit?.isHome && world.factions[owner].ai.threatBy >= 0 &&
      world.factions[owner].ai.threatBy !== F.idx ? end.crossfireWeight : 1;
    let strength = sq.str;
    if (unit?.isHome) for (const other of partners) {
      // 友军确实在附近围攻时才计入可合用兵力；辉晶保留自己的精英纵队协同尺度。
      if (other.order.unit === unit && hypot(other.cx - x, other.cy - y) < (column?.supportReach ?? end.supportReach)) {
        strength += other.str * (column?.supportShare ?? end.supportShare * siege);
      }
    }
    let ratio = strength / (hostileStrength(world, x, y, ac.localRadius, F.idx, owner, crossfire) * doc.caution + 30);
    if (finale && ratio < 1) ratio = 1;   // 没有以后了：不再因为守军强就绕着走
    // 剩余作战窗口有限，按该编队的实际航速压低远途目标，不让重舰为了偷家白走半张图。
    const eta = finale && speed > 0 ? hypot(x - sq.cx, y - sq.cy) / speed / finale.contactTime : 0;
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
      if (E === top && lead > 0) sc *= 1 + lead * ((ac.containLeaderBySides?.[world.sides] ?? ac.containLeader) - 1);
      else if (multi) sc *= 1 + (1 - lead) * ac.weakFirst * (1 - E.strength / maxStr);
      if (multi && E.ai.threat > 0 && E.ai.threatBy !== F.idx && E.ai.threatBy >= 0) sc *= ac.dogpile;
      if (unit) sc *= 1 + 0.5 * (1 - Math.min(1, E.ai.homeStr / (E.strength + 1)));  // 它的舰队不在家：趁虚而入
    }
    // 单支小队近身会逐次被吃掉；跟进附近友军正在拦截的同一编队，但不为此远赴另一条战线。
    if (swarmTargets?.has(esq) && d < swarm.supportReach) sc *= swarm.supportBias;
    if (cur.type === type && cur.unit === unit && cur.node === node && cur.sq === esq) sc *= opening ? 1.3 : oc.stick;
    if (fragileHome && type !== 'deny') {
      // 复国后残血母星已无第二次复国机会：优先处理离自家更近的威胁与节点，避免主力远征跨图导致残血母星被偷家
      const fromHome = hypot(x - F.home.x, y - F.home.y);
      sc /= 1 + fromHome / dg.fragileLeash;
    }
    if (F.brain.objective) sc *= F.brain.objective(world, F, sq, type, x, y, owner, unit, node, esq);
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
      const blockade = world.endless && world.sides === 2 ? world.cfg.endless.duelDenyRevivalMul : 1;
      consider('deny', E.body.x, E.body.y, E.idx, bias.home * ac.denyRevival * denyMul * blockade, null, null, null);
      for (const fac of E.facs) consider('attack', fac.x, fac.y, E.idx, bias.facility * 0.95, fac, null, null);
      continue;
    }
    const hp = E.home.hp / E.home.maxHp;
    // 越到后期越倾向直取母星，避免无休止地争夺外围
    const allied = multi ? support[E.idx] / (E.strength + ac.homeGuardValue + support[E.idx]) : 0;
    const assault = 1 + siege * ((multiMatch ? end.multiSiegeMax : end.siegeMax) + allied * end.coordinate);
    const vulnerability = 1 - hp;
    const d = hypot(E.home.x - sq.cx, E.home.y - sq.cy);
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
    // Lv6 武器建筑：在建、充能、已充满的都值得拔，越接近开火越急
    const sw = E.sw?.u;
    if (sw?.alive) {
      const S = E.sw, k = S.phase === 'ready' || S.phase === 'aiming' ? 1 : S.phase === 'charging' ? 0.5 + 0.5 * (world.time - S.at) / (S.until - S.at) : 0.4;
      consider('attack', sw.x, sw.y, E.idx, facBias * ac.superweaponTarget * k, sw, null, null);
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
    let d = hypot(nd.x - sq.cx, nd.y - sq.cy), risk = 1, nearHome = false, canHold = false, sfNear = false;
    if (!opening && speed > 0) {
      const t = interceptOrbit(nd, sq.cx, sq.cy, speed, ac.orbit.lookahead, projected);
      d = hypot(projected.x - sq.cx, projected.y - sq.cy);
      orbitAt(F.body, t, home);
      const ours = hypot(projected.x - home.x, projected.y - home.y);
      let nearest = Infinity;
      for (const E of world.factions) {
        if (!E.alive || E === F) continue;
        orbitAt(E.body, t, home);
        nearest = Math.min(nearest, hypot(projected.x - home.x, projected.y - home.y));
      }
      risk -= ac.orbit.approachRisk * clamp((ours - nearest) / ac.orbit.riskDistance, 0, 1);
      nearHome = column && ours < nearest && ours < column.supplyReach;
      canHold = foothold && ours < nearest + foothold.nearBias;
      sfNear = sf && ours < nearest + sf.nearBias;
    }
    let value = T.weight * nd.value;
    const fromHome = hypot(nd.x - F.home.x, nd.y - F.home.y);
    if (fromHome < oc.doorstep.radius) value *= oc.doorstep.bonus;
    if (nd.owner < 0 && world.time < oc.homeSide.until) {
      // 开局先把自己这一侧的空节点拿下，再去争中央和对方已占的点；否则空着自家后院去撞对面舰队。
      let nearest = Infinity;
      for (const E of world.factions) if (E !== F && E.alive) nearest = Math.min(nearest, hypot(nd.x - E.home.x, nd.y - E.home.y));
      if (fromHome < nearest) value *= oc.homeSide.bonus;
    }
    if (moonCovered && cur.node?.orbit.parent !== F.body) {
      // 首波已经照看家门口，其他编队不必重复绕母星；把战斗导向更容易相遇的节点。
      if (guarded.has(nd)) value *= oc.duplicate;
      else if (nd.orbit.parent !== F.body && hypot(nd.x - world.cx, nd.y - world.cy) < oc.openingFront.reach) value *= oc.openingFront.leader;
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
    if (!foe(world, es.f, F.idx) || (!finale && es.role !== 'strike' && es.role !== 'player') || es.dead || !es.members.length) continue;
    consider('intercept', es.cx, es.cy, es.f, fleetBias * 0.75 * (finale ? finale.fleetBias : 1), null, null, es);
  }
  if (best) {
    if (best.type !== cur.type || best.unit !== cur.unit || best.node !== cur.node || best.sq !== cur.sq) {
      const siegeTime = !finale && siege > 0 && best.unit?.isHome && speed > 0
        ? Math.min(end.maxCommit, end.commitTravel * hypot(best.x - sq.cx, best.y - sq.cy) / speed) : 0;
      sq.retargetAt = world.tick + (opening ? ac.retargetEvery
        : Math.max(ac.retargetEvery, Math.ceil(Math.max(oc.switchAfter, siegeTime) / world.dt)));
      // 锚点若已开去上一处，换令后从队伍当前位置重新带路。
      if (!opening) { sq.ax = sq.cx; sq.ay = sq.cy; }
    } else sq.retargetAt = world.tick + ac.retargetEvery;
    sq.order = best;
    sq.bestRatio = bestRatio;
  } else sq.retargetAt = world.tick + ac.retargetEvery;
}

function orderDone(world, sq, F) {
  const o = sq.order;
  if (o.type === 'attack') return !o.unit || !o.unit.alive || !foe(world, o.unit.f, F.idx);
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

// 每次势力层思考调用一次（流亡与出局时不调，流亡期间由 exile 系统直接下令回防）。
export function think(world, F) {
  const ac = world.cfg.ai, doc = F.def.doctrine, ai = F.ai;
  const R = F.reserve;
  const player = !aiStrategy(F);
  // 手动战略只委托 strike 队。新舰和援军仍待命，不参与自动组队。
  if (player) {
    Object.assign(R.order, { type: 'hold', x: F.rally.x, y: F.rally.y });
    F.reinforce.units = null;
  }
  const strikes = world.squads.filter(s => s.f === F.idx && s.role === 'strike' && !s.dead &&
    (!player || s.members.some(u => u.alive && u.value > 0)));
  if (player && !strikes.length) return;
  endgamePlan(world, F, strikes);
  const eg = F.ai.eg;

  // 终局决战：所有人都知道不会再有新船了——取消回防与撤退，手里有什么就全部压上去
  const finale = world.finale;
  if (finale && !ai.finaleOn) {
    ai.finaleOn = true;
    for (const sq of strikes) { sq.recalled = false; chooseTarget(world, F, sq); }
  }
  // 回防：预备队先顶上；不够就按距离从近到远召回打击编队
  if (!player && ai.threat > 0) { R.order.type = 'defend'; R.order.x = ai.threatX; R.order.y = ai.threatY; }
  else if (!player) { R.order.type = 'hold'; R.order.x = F.rally.x; R.order.y = F.rally.y; }
  const dc = ac.defense, dg = doc.defenseGuard;
  const fragile = dg?.fragileHp && F.home.hp < F.home.maxHp * dg.fragileHp;
  const threatMul = (dg ? dg.threatScale : 1) * (fragile ? dg.fragileThreatMul : 1);
  let need = finale ? 0 : ai.threat * threatMul - dc.reserveShare * (R.str + ac.homeGuardValue * (dg ? dg.homeGuardScale : 1));
  const byDist = strikes.slice().sort((a, b) => Number(b.recalled) - Number(a.recalled) ||
    hypot(a.cx - ai.threatX, a.cy - ai.threatY) / (a.speed || 1) -
    hypot(b.cx - ai.threatX, b.cy - ai.threatY) / (b.speed || 1) || a.id - b.id);
  for (const sq of byDist) {
    // 眼看就要打下对方母星的编队不召回：换家；但若自家母星已危在旦夕，则优先回救
    const o = sq.order;
    const abortFinish = dg && (F.home.hp < F.home.maxHp * dg.abortFinishHomeHp ||
      ai.threat > (F.ai.homeStr + ac.homeGuardValue) * dg.abortFinishThreat);
    const finishing = !abortFinish && o.type === 'attack' && o.unit?.alive && o.unit.isHome &&
      o.unit.hp < o.unit.maxHp * dc.finishHp && hypot(sq.cx - o.unit.x, sq.cy - o.unit.y) < dc.finishDistance;
    // 一艘远处骚扰舰不应让整条战列线反复折返；母星真正挨打或残血时仍立即回救。
    const urgent = homeUrgent(world, F);
    if (need > 0 && !finishing && (urgent || need >= sq.str * dc.minRecallShare)) {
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
    // 明显打不过时提早撤：已折损一截且局部敌军远强于自己，保住剩下的船去抢点，而不是耗到见底。
    if (!player && !finale && (sq.str < sq.launchStr * doc.breakAt || sq.str < sq.launchStr * ac.retreat.below)) {
      const local = hostileStrength(world, sq.cx, sq.cy, ac.localRadius, F.idx);
      if ((world.time > sq.commitUntil && sq.str < sq.launchStr * doc.breakAt && local > sq.str) ||
        (sq.str < sq.launchStr * ac.retreat.below && local > sq.str * ac.retreat.outmatched)) { mergeInto(sq, R); continue; }
    }
    if (sq.str > sq.launchStr) sq.launchStr = sq.str;
    if (orderDone(world, sq, F) || world.tick >= sq.retargetAt || eg && (eg.all || eg.set.has(sq))) chooseTarget(world, F, sq);
  }

  if (player) return;

  // 援军到场：和预备队里能打的船合成一支反击编队立刻出征，家门口有敌情就先解围；出征后一段时间内不轻易撤
  // （援军散进预备队按波次慢慢送出去时，多半被逐批吃掉，翻不了盘）
  const rv = F.reinforce;
  if (rv?.units && rv.at > (ai.reliefSeen ?? -Infinity)) {
    ai.reliefSeen = rv.at;
    const units = rv.units.filter((u) => u.alive && u.squad?.role !== 'player');
    for (const u of R.members) if (u.alive && u.ai.state !== 'retreat' && !units.includes(u)) units.push(u);
    if (units.length) {
      const str = units.reduce((s, u) => s + u.value * (u.hp / u.maxHp), 0);
      const sq = launchSquad(world, F, units, str, 'relief');
      if (ai.threat > 0) sq.order = { type: 'defend', x: ai.threatX, y: ai.threatY, unit: null, node: null, sq: null, tf: ai.threatBy };
      sq.commitUntil = world.time + ac.relief.commit;
      ai.lastLaunch = world.time;
      world.events.push({ t: 'launch', f: F.idx, sq, tf: sq.order.tf, str });
    }
  }

  // 出征：攒够一波就走；憋太久也强制走，保证一直有仗打
  const sf = doc.supplyFront;
  const reinforceSurge = sf && F.reinforce?.done && world.time - F.reinforce.at <= sf.reinforceWindow;
  // 决战里不再攒波次：预备队里有一艘算一艘，立刻出征
  // 无间断单挑与收入一起封顶；否则舰队出征门槛每分钟上涨，最后攒够也出不去。
  const waveAge = world.endless && world.sides === 2 ? Math.min(world.time, world.cfg.endless.growthUntil) : world.time;
  const wave = finale ? 0 : (doc.waveValue + (doc.waveGrowth * waveAge) / 60) * (reinforceSurge ? sf.reinforceLaunchFrac : 1);
  const waited = world.time - ai.lastLaunch;
  const ready = [];
  let rs = 0;
  for (const u of R.members) if (u.alive && u.ai.state !== 'retreat') { ready.push(u); rs += u.value * (u.hp / u.maxHp); }
  if (doc.vanguard) {
    if ((finale || ai.threat <= 0) && ready.length) {
      const live = strikes.filter((s) => !s.dead && s.members.length);
      const vc = doc.vanguard;
      const multiMap = world.sides > 2;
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
