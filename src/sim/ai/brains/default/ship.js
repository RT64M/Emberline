// 默认 AI · 单舰战斗：选对手、按舰种的机动风格给出控制点、重伤撤去维修、护盾轮换、舰载机拴绳。
// 开火由武器系统独立处理（各挂点自行索敌，默认优先打 u.fire.focusId）。
import { segDist2, atan2, cos, hypot, sin } from '../../../math.js';
import { foe } from '../../../relations.js';
import { joinSquad } from '../../../entities.js';
import { interceptOrbit, formationSlot, orderPoint, cruiseFactor } from '../../kit.js';

// 风筝按真正能打到自己的非近防武器估算安全圈，不把短射程等同于无害。
function threatReach(t, u) {
  let r = 0;
  for (const m of t.mounts) if (m.w.kind !== 'pd' && m.w.targets.includes(u.cls)) r = Math.max(r, m.w.range);
  return r + u.radius - t.radius;
}

// 原机动落点越过边界时，沿敌舰外侧找可达的切向点；不把退路直接混向敌舰所在的地图中心。
function kiteLane(u, t, R, side, world) {
  const sc = world.cfg.ai.salvo, pad = sc.wallPad + u.radius, hi = world.size - pad;
  const c = u.ctl;
  if (c.x >= pad && c.x <= hi && c.y >= pad && c.y <= hi) return;
  const a = atan2(u.y - t.y, u.x - t.x), radius = R + t.radius, danger = threatReach(t, u);
  let best = Infinity, bx = u.x, by = u.y;
  const consider = (x, y) => {
    if (x < pad || x > hi || y < pad || y > hi) return;
    const closest = Math.sqrt(segDist2(t.x, t.y, u.x, u.y, x, y)) - t.radius;
    const score = hypot(x - u.x, y - u.y) + sc.pathPenalty * Math.max(0, danger - closest);
    if (score < best) { best = score; bx = x; by = y; }
  };
  for (let i = 1; i <= sc.wallSteps; i++) for (const sign of [side, -side]) {
    const angle = a + sign * i * sc.wallStep;
    consider(t.x + cos(angle) * radius, t.y + sin(angle) * radius);
  }
  // 加入圆与边界的精确交点，角落可以沿墙切出，不必切穿敌舰身边。
  for (const edge of [pad, hi]) {
    const dx = edge - t.x, dy = edge - t.y;
    if (Math.abs(dx) <= radius) {
      const dy = Math.sqrt(radius * radius - dx * dx);
      consider(edge, t.y + dy); consider(edge, t.y - dy);
    }
    if (Math.abs(dy) <= radius) {
      const dx = Math.sqrt(radius * radius - dy * dy);
      consider(t.x + dx, edge); consider(t.x - dx, edge);
    }
  }
  c.x = bx; c.y = by;
}

// 机动风格注册表。入参：u 自己、t 对手、d 到对手表面的距离、R 理想交战距离、side 绕行方向(±1)。
// 每个函数负责写 u.ctl。
function orbitPoint(u, t, R, lead, side) {
  const a = atan2(u.y - t.y, u.x - t.x) + lead * side;
  u.ctl.x = t.x + cos(a) * (R + t.radius);
  u.ctl.y = t.y + sin(a) * (R + t.radius);
}

// 把机动落点收进母舰周围 r 以内（舰载机护航）
function leash(ctl, c, r, target, range, holdEdge) {
  const tx = target.x - c.x, ty = target.y - c.y, td = hypot(tx, ty);
  if (holdEdge && td + target.radius + range > r && td > 0) {
    // 绕射轨道会越界时，在目标靠母舰的一侧稳住射击，不沿钳制边缘反复折返。
    const hold = Math.max(0, Math.min(r, td - target.radius - range));
    ctl.x = c.x + tx / td * hold; ctl.y = c.y + ty / td * hold;
    ctl.face = atan2(ty, tx);
    return;
  }
  const dx = ctl.x - c.x, dy = ctl.y - c.y, d = hypot(dx, dy);
  if (d > r) { ctl.x = c.x + (dx / d) * r; ctl.y = c.y + (dy / d) * r; }
}

function beamApproach(u, t, world) {
  const aim = world.factions[u.f].def.doctrine.duelBeamLead;
  const ahead = aim && world.sides === 2 && !t.isStructure &&
    t.vx * (t.x - u.x) + t.vy * (t.y - u.y) > 0 &&
    t.mounts.some((m) => m.w.kind === 'missile' && m.w.range >= aim.missileReach);
  // 只对正拉开距离的导弹舰走切入线；已经接战或目标没后撤时沿用原来落点。
  u.ctl.x = ahead ? t.x + t.vx * aim.seconds : t.x;
  u.ctl.y = ahead ? t.y + t.vy * aim.seconds : t.y;
}

export const BEHAVIORS = {
  // 绕射：保持距离绕着目标转
  orbit(u, t, d, R, side) {
    if (d > R * 1.5) { u.ctl.x = t.x; u.ctl.y = t.y; } else orbitPoint(u, t, R, 0.5, side);
    u.ctl.speed = u.def.speed;
  },
  // 战列线：进入射程后放慢，缓缓横移，把炮都亮出来
  line(u, t, d, R, side) {
    if (d > R) { u.ctl.x = t.x; u.ctl.y = t.y; u.ctl.speed = u.def.speed; }
    else { orbitPoint(u, t, R * 0.92, 0.22, side); u.ctl.speed = u.def.speed * 0.55; }
  },
  // 炮战阵线：有前射重炮就绪时停船正对目标开火，面对短程近身舰时缓慢拉距，发挥远程全向炮塔优势
  phalanx(u, t, d, R, side, world) {
    const pc = world.cfg.ai.phalanx;
    const screenGuns = world.factions[u.f].def.doctrine.duelScreenGuns;
    if (screenGuns && world.sides === 2 && t.cls === 'S' && d <= R && !u.def.flagship) {
      // 重轨不会打小艇；在已经接战时缩到能用副炮的位置，不让战列舰隔空陪着绕圈。
      let reach = 0;
      for (const m of u.mounts) if (m.w.targets.includes(t.cls)) reach = Math.max(reach, m.w.range);
      if (reach > 0) R = Math.min(R, reach * screenGuns.reachFrac);
    }
    let needBow = false;
    for (const m of u.mounts) {
      if (m.arc < Math.PI * 0.85 && m.w.kind !== 'pd' && m.cd <= pc.bowCd && d <= m.w.range * 0.98) { needBow = true; break; }
    }
    if (needBow || (t.isStructure && d <= R)) {
      if (d > R * pc.holdFrac) { u.ctl.x = t.x; u.ctl.y = t.y; u.ctl.speed = u.def.speed; }
      else { u.ctl.x = u.x; u.ctl.y = u.y; u.ctl.speed = 0; u.ctl.face = atan2(t.y - u.y, t.x - u.x); }
    } else if (d > R) {
      u.ctl.x = t.x; u.ctl.y = t.y; u.ctl.speed = u.def.speed;
    } else if (d < R * pc.standoffMin) {
      const a = atan2(u.y - t.y, u.x - t.x) + 0.35 * side;
      u.ctl.x = u.x + cos(a) * 450;
      u.ctl.y = u.y + sin(a) * 450;
      u.ctl.speed = u.def.speed;
    } else {
      orbitPoint(u, t, R * pc.holdFrac, 0.2, side);
      u.ctl.speed = u.def.speed * pc.creepSpeed;
    }
  },
  // 护航前压：带提前量直压进防空与中距炮有效圈，为战列主力提供前出拦截伞
  escort(u, t, d, R, side, world) {
    const ec = world.cfg.ai.escort;
    if (d > R * ec.closeFrac) {
      u.ctl.x = t.x + (t.vx || 0) * ec.leadTime;
      u.ctl.y = t.y + (t.vy || 0) * ec.leadTime;
    } else {
      orbitPoint(u, t, R * ec.closeFrac, ec.weaveLead, side);
    }
    u.ctl.speed = u.def.speed;
  },
  // 光束主力（壁垒突进）：前射光矛就绪时停船对准目标，冷却期间压进至副光束有效射程，避免远距侧身浪费火力
  aegis(u, t, d, R, side, world) {
    const ac = world.cfg.ai.aegis;
    let needBow = false;
    for (const m of u.mounts) {
      if (m.arc < Math.PI * 0.85 && m.w.kind !== 'pd' && m.cd <= ac.bowCd && d <= m.w.range * 0.96) { needBow = true; break; }
    }
    const closeR = R * ac.closeFrac;
    if (needBow && d <= R) {
      u.ctl.x = u.x; u.ctl.y = u.y; u.ctl.speed = 0;
      u.ctl.face = atan2(t.y - u.y, t.x - u.x);
    } else if (d > closeR) {
      beamApproach(u, t, world);
      u.ctl.speed = u.def.speed;
    } else {
      u.ctl.x = u.x; u.ctl.y = u.y; u.ctl.speed = 0;
      u.ctl.face = atan2(t.y - u.y, t.x - u.x);
    }
  },
  // 光束突击（晶矛切入）：压进到副光束也能命中的距离，主光矛就绪时顺势正对，兼顾躲弹与全火力输出
  spear(u, t, d, R, side, world) {
    const sc = world.cfg.ai.spear;
    let minR = R, needBow = false;
    for (const m of u.mounts) {
      if (m.w.kind === 'pd') continue;
      if (m.w.range < minR) minR = m.w.range;
      if (m.arc < Math.PI * 0.85 && m.cd <= sc.bowCd && d <= m.w.range * 0.96) needBow = true;
    }
    const engageR = Math.min(R, minR * sc.closeFrac);
    if (d > engageR * 1.15 || (needBow && d > engageR * 0.7)) {
      beamApproach(u, t, world);
    } else {
      orbitPoint(u, t, engageR, sc.weaveLead, side);
    }
    u.ctl.speed = u.def.speed;
  },
  // 风筝：敌人靠近就后撤，始终压在自己的射程边缘
  kite(u, t, d, R, side, world) {
    if (d < R * 0.75) {
      const a = atan2(u.y - t.y, u.x - t.x) + 0.35 * side;
      u.ctl.x = u.x + cos(a) * 500;
      u.ctl.y = u.y + sin(a) * 500;
      u.ctl.speed = u.def.speed;
    } else if (t.isStructure && world?.factions[u.f].def.doctrine.siegeStandoff) {
      // 围攻固定目标不必持续横移；横移时舰首鱼雷往往转不进射界。
      if (d > R * world.cfg.ai.kiteSiegeRange) {
        u.ctl.x = t.x; u.ctl.y = t.y; u.ctl.speed = u.def.speed;
      } else {
        u.ctl.x = u.x; u.ctl.y = u.y; u.ctl.speed = 0;
        u.ctl.face = atan2(t.y - u.y, t.x - u.x);
      }
    } else if (d > R * 1.02) { u.ctl.x = t.x; u.ctl.y = t.y; u.ctl.speed = u.def.speed; }
    else { orbitPoint(u, t, R, 0.3, side); u.ctl.speed = u.def.speed * 0.6; }
  },
  // 齐射风筝：始终保持长距风筝不给近程舰贴脸；仅在安全射距内前射鱼雷就绪时短停校准，贴近地图边缘时自动转切向避免被逼死角
  salvo(u, t, d, R, side, world) {
    const sc = world.cfg.ai.salvo;
    if (!t.isStructure) {
      let reach = 0;
      for (const m of u.mounts) if (m.w.kind !== 'pd' && m.w.targets.includes(t.cls)) reach = Math.max(reach, m.w.range);
      if (reach > 0) R = Math.min(reach * sc.fireFrac, Math.max(R, threatReach(t, u) + u.def.speed * sc.reactLead));
    }
    if (t.isStructure) {
      // 围攻建筑时站在射程外缘白打，规避母星与炮台反击
      if (d > R * sc.siegeRange) {
        u.ctl.x = t.x; u.ctl.y = t.y; u.ctl.speed = u.def.speed;
      } else {
        u.ctl.x = u.x; u.ctl.y = u.y; u.ctl.speed = 0;
        u.ctl.face = atan2(t.y - u.y, t.x - u.x);
      }
      return;
    }
    let hasBow = false, needBow = false;
    for (const m of u.mounts) {
      if (m.arc >= Math.PI * 0.85 || m.w.kind === 'pd' || !m.w.targets.includes(t.cls)) continue;
      hasBow = true;
      if (m.cd <= sc.snapCd && d <= m.w.range * sc.fireFrac) needBow = true;
    }
    // 对手射程更长时也要给前射鱼雷留出校准窗口，不能永远后退而一炮不发。
    const keepout = Math.min(R * (hasBow ? 1 - sc.snapSpace : 1),
      Math.max(R * sc.kiteMin, Math.min(R, threatReach(t, u) + u.def.speed * sc.reactLead)));
    if (d < keepout) {
      const a = atan2(u.y - t.y, u.x - t.x);
      u.ctl.x = u.x + cos(a) * sc.retreatStep;
      u.ctl.y = u.y + sin(a) * sc.retreatStep;
      u.ctl.speed = u.def.speed;
      kiteLane(u, t, R, side, world);
    } else if (needBow && d <= R * 1.1) {
      u.ctl.x = u.x; u.ctl.y = u.y; u.ctl.speed = 0;
      u.ctl.face = atan2(t.y - u.y, t.x - u.x);
    } else if (d > R * 1.02) {
      u.ctl.x = t.x; u.ctl.y = t.y; u.ctl.speed = u.def.speed;
    } else {
      orbitPoint(u, t, R, sc.weaveLead, side);
      kiteLane(u, t, R, side, world);
      u.ctl.speed = u.def.speed * 0.7;
    }
  },
  // 掠袭：冲过去打一轮，拉开，再掉头
  strafe(u, t, d, R, side, world) {
    const ai = u.ai;
    if (ai.state !== 'out') {
      u.ctl.x = t.x; u.ctl.y = t.y;
      if (d < 90) {
        ai.state = 'out';
        ai.t = world.time + 1.6 + (u.id % 5) * 0.2;
        const a = u.rot + 0.5 * side;
        ai.ox = u.x + cos(a) * 700;
        ai.oy = u.y + sin(a) * 700;
      }
    } else {
      u.ctl.x = ai.ox; u.ctl.y = ai.oy;
      if (world.time > ai.t || d > R * 1.6) ai.state = 'in';
    }
    u.ctl.speed = u.def.speed;
  },
  // 高速扑杀：按提前量全速咬住高速风筝舰，切入主武器有效距离后窄幅切线贴身输出，避免大角度横移丢掉前射射界
  pounce(u, t, d, R, side, world) {
    const pc = world.cfg.ai.pounce;
    if (d > R * pc.closeFrac) {
      u.ctl.x = t.x + (t.vx || 0) * pc.leadTime;
      u.ctl.y = t.y + (t.vy || 0) * pc.leadTime;
    } else {
      orbitPoint(u, t, R * pc.closeFrac, pc.weaveLead, side);
    }
    u.ctl.speed = u.def.speed;
  },
  // 俯冲轰炸：主力投弹武器就绪时直线切入，投弹后立刻拉离近防圈，减少白白滞留贴脸吃高射与激光的时间
  bombrun(u, t, d, R, side, world) {
    const bc = world.cfg.ai.bombrun, ai = u.ai;
    let bombCd = 0;
    for (const m of u.mounts) {
      if (m.w.kind === 'missile') { bombCd = m.cd; break; }
    }
    if (ai.state !== 'out') {
      u.ctl.x = t.x + (t.vx || 0) * 0.35;
      u.ctl.y = t.y + (t.vy || 0) * 0.35;
      if (bombCd > bc.firedCd || d < bc.minDist) {
        ai.state = 'out';
        const a = atan2(u.y - t.y, u.x - t.x) + 0.65 * side;
        ai.ox = u.x + cos(a) * 380;
        ai.oy = u.y + sin(a) * 380;
      }
    } else {
      u.ctl.x = ai.ox; u.ctl.y = ai.oy;
      if (bombCd <= bc.readyCd || d > R * bc.outMul) ai.state = 'in';
    }
    u.ctl.speed = u.def.speed;
  },
  // 航母压阵：前射重武器（如蜂后噬灭洪流）就绪时正对目标开火；否则保持在蜂群后侧压距放艇，贴脸时优先退向编队后方
  broodmother(u, t, d, R, side, world) {
    const bc = world.cfg.ai.broodmother;
    if (t.isStructure) {
      if (d > R * bc.siegeRange) { u.ctl.x = t.x; u.ctl.y = t.y; u.ctl.speed = u.def.speed; }
      else { u.ctl.x = u.x; u.ctl.y = u.y; u.ctl.speed = 0; u.ctl.face = atan2(t.y - u.y, t.x - u.x); }
      return;
    }
    let needBow = false;
    for (const m of u.mounts) {
      if (m.arc < Math.PI * 0.85 && m.w.kind !== 'pd' && m.cd <= bc.bowCd && d <= m.w.range * 0.96) { needBow = true; break; }
    }
    if (needBow && d <= R * 1.1) {
      u.ctl.x = u.x; u.ctl.y = u.y; u.ctl.speed = 0;
      u.ctl.face = atan2(t.y - u.y, t.x - u.x);
    } else if (d < R * bc.kiteMin) {
      let ax = u.x - t.x, ay = u.y - t.y;
      const len = hypot(ax, ay) || 1;
      ax /= len; ay /= len;
      const m = bc.edgeMargin, sz = world.size;
      if (u.x < m || u.x > sz - m || u.y < m || u.y > sz - m) {
        const cx = world.cx - u.x, cy = world.cy - u.y, cl = hypot(cx, cy) || 1;
        ax = ax * 0.45 + (cx / cl) * 0.55;
        ay = ay * 0.45 + (cy / cl) * 0.55;
      }
      const a = atan2(ay, ax) + 0.3 * side;
      u.ctl.x = u.x + cos(a) * 520;
      u.ctl.y = u.y + sin(a) * 520;
      u.ctl.speed = u.def.speed;
    } else if (d > R * 1.02) {
      u.ctl.x = t.x; u.ctl.y = t.y; u.ctl.speed = u.def.speed;
    } else {
      orbitPoint(u, t, R, 0.25, side);
      u.ctl.speed = u.def.speed * 0.55;
    }
  },
  // 蜂拥：贴身高速环绕
  swarm(u, t, d, R, side) {
    if (d > R * 2.2) { u.ctl.x = t.x; u.ctl.y = t.y; } else orbitPoint(u, t, R + (u.id % 5) * 22, 0.9, side);
    u.ctl.speed = u.def.speed;
  },
};

function captureCohesionOn(world, sq, cohesion) {
  return cohesion && sq?.order.type === 'capture' && world.sides > 2 &&
    world.sides <= cohesion.maxMatchSides && world.time >= world.cfg.ai.openingRaid;
}

function findFocus(world, u) {
  const doctrine = world.factions[u.f].def.doctrine, cohesion = doctrine.captureCohesion;
  const carrier = u.hangarParent, escort = carrier?.alive && doctrine.hangarEscort;
  // 蜂翼共享母舰出击圈警戒；自身绕到母舰背侧时，也能发现出击圈另一侧的可达目标。
  const origin = escort ? carrier : u;
  const r = escort ? escort.leash + u.def.prefRange + escort.sensorPad : world.cfg.sensors.ship;
  const us = world.grid.query(origin.x, origin.y, r, world.scratch);
  const hunt = u.def.hunt;
  let formationReach = Infinity;
  if (captureCohesionOn(world, u.squad, cohesion)) {
    // 脱盾的舰还要有机会进入原有轮换；没到低盾时才优先随队争地。
    const shieldLow = u.def.shieldRetreat &&
      u.shield < u.maxShield * (doctrine.shieldTactics?.startFrac ?? u.def.shieldRetreat);
    if (!shieldLow && u.ai.state !== 'recover') {
      formationReach = Math.max(world.cfg.ai.objectives.screenDanger, u.def.prefRange * cohesion.rangeMul);
    }
  }
  const sqFocus = u.squad?.order.unit, end = world.cfg.ai.endgame;
  const siege = sqFocus?.isHome && world.time >= end.siegeFrom;
  let best = null, bs = Infinity;
  for (const t of us) {
    if (!t.alive || !foe(world, t.f, u.f)) continue;
    const pi = hunt.indexOf(t.cls);
    if (pi < 0) continue;
    const dx = t.x - u.x, dy = t.y - u.y;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (!escort && d > r) continue;
    // 先过滤母舰出击圈外的敌人，再在可达目标中选敌，避免远处高优先级目标遮住近敌。
    if (escort && hypot(t.x - carrier.x, t.y - carrier.y) - t.radius > escort.leash + u.def.prefRange) continue;
    // 在选敌时跳过射程外的导弹拖拽，仍给更近的可战目标留一席，不是先锁定再清空。
    if (d - t.radius > formationReach && !t.isStructure &&
        t.mounts.some((m) => m.w.kind === 'missile' && m.w.range >= cohesion.missileReach)) continue;
    // 等级优先级折算成距离：宁可多跑一段去打该打的目标，但不会无视贴脸的敌人
    // 围攻时别总被外围护航舰引走；贴脸威胁仍有机会压过远处母星。
    const priority = t === sqFocus ? (siege ? end.focusBonus : 400)
      : siege && !t.isStructure ? Math.max(0, end.closeThreat - d) : 0;
    const s = d + pi * 350 - priority - (t === u.ai.focus ? 120 : 0);
    if (s < bs) { bs = s; best = t; }
  }
  u.ai.focus = best;
  u.fire.focusId = best?.id ?? null;
}

const S = { x: 0, y: 0 };

function repairPoint(body, range, u, out) {
  const dx = u.x - body.x, dy = u.y - body.y, d = hypot(dx, dy);
  const k = d > range ? range / d : 1;
  out.x = body.x + dx * k;
  out.y = body.y + dy * k;
}

function pickRepair(world, u, F) {
  const ac = world.cfg.ai, rc = ac.repair, r = ac.localRadius;
  let best = null, cost = Math.max(0, hypot(u.x - F.home.x, u.y - F.home.y) - world.cfg.damage.repairRadius * rc.radiusFrac);
  for (const nd of world.nodes) {
    if (nd.owner !== F.idx || !nd.type.repair || nd.contested) continue;
    const range = nd.type.range || nd.type.captureRadius || world.cfg.nodes.radius;
    interceptOrbit(nd, u.x, u.y, u.def.speed, ac.orbit.lookahead, S);
    const d = Math.max(0, hypot(S.x - u.x, S.y - u.y) - range * rc.radiusFrac) -
      (nd === u.ai.repairNode ? rc.switchDistance : 0);
    if (d >= cost) continue;
    let danger = 0;
    for (const t of world.grid.query(nd.x, nd.y, r, world.scratch)) {
      if (!t.alive || !foe(world, t.f, u.f)) continue;
      const dx = nd.x - t.x, dy = nd.y - t.y;
      if (dx * dx + dy * dy > r * r) continue;
      danger += t.isHome ? ac.homeGuardValue : t.value * (t.hp / t.maxHp);
      if (danger > rc.danger) break;
    }
    if (danger <= rc.danger) { best = nd; cost = d; }
  }
  u.ai.repairNode = best;
}

const waypoint = { x: 0, y: 0 };

function followFormation(world, u, sq, t) {
  const def = u.def;
  formationSlot(sq, u.ai.formationIndex ?? 0, world.cfg.ai.formation, S);
  const mode = sq.order.deviation;
  let remaining = Infinity;
  if (mode === 'strict' || mode === 'mission') {
    const goal = sq.steer?.tick === world.tick ? sq.steer : orderPoint(sq, waypoint);
    const dx = goal.x - sq.ax, dy = goal.y - sq.ay, d = hypot(dx, dy);
    // 预测最终阵位，而不是追逐锚点时就制动。偏航量不计入终点。
    remaining = hypot(S.x + dx - u.x, S.y + dy - u.y);
    if (mode === 'mission') {
      const limit = world.cfg.ai.missionDeviation;
      let want = 0;
      if (t && limit > 0 && d > 1) {
        const distance = Math.sqrt(segDist2(t.x, t.y, sq.ax, sq.ay, goal.x, goal.y));
        const lateral = ((t.y - sq.ay) * dx - (t.x - sq.ax) * dy) / d;
        // 走廊外侧四分之一逐渐收回偏移。走廊外只归队，不追击。
        want = lateral * Math.max(0, Math.min(1, 4 * (1 - distance / limit)));
      }
      const prev = u.ai.missionShift ?? 0, step = def.speed * world.dt;
      const shift = prev + Math.max(-step, Math.min(step, want - prev));
      u.ai.missionShift = shift;
      if (d > 1 && limit > 0) {
        const offset = shift * Math.min(1, d / limit);
        S.x -= offset * dy / d;
        S.y += offset * dx / d;
      }
    }
  }
  u.ctl.x = S.x; u.ctl.y = S.y;
  const off = hypot(S.x - u.x, S.y - u.y);
  const cruise = cruiseFactor(world, u);
  u.ctl.speed = off > 140 ? def.speed * cruise : Math.min(def.speed * cruise, sq.speed * cruise * 1.05 + 4);
  if (remaining < Infinity) {
    // movement 以 k = accel / speed * dt 逼近期望速度。零油门下余程是
    // v * dt * (1-k) / k；只为超出惯性余程的距离给油。
    const coast = hypot(u.vx, u.vy) * Math.max(0, def.speed / def.accel - world.dt);
    u.ctl.speed = remaining < 14 ? 0 : Math.min(u.ctl.speed, Math.max(0, remaining - coast) / world.dt);
  }
  u.ctl.face = sq.heading;
}

// 每步为每艘活着的、可移动的己方舰船调用一次；负责写 u.ctl（目标点、速度、朝向）。
export function ship(world, u, F) {
  const { tick, time } = world;
  const def = u.def, ai = u.ai;
  const side = u.id & 1 ? 1 : -1;

  const deviation = u.squad?.order.deviation;
  if (u.hangarParent && !u.hangarParent.alive) u.hangarParent = null;
  if (deviation !== 'mission' && ai.missionShift) ai.missionShift = 0;
  const onTask = deviation === 'strict' || deviation === 'mission';

  // 重伤撤退：走最近安全的维修坞；没有就回母星维修圈，修好后归预备队。
  // 终局决战里没有修好再来的机会：不再撤退，已经在撤的也掉头归队。
  if (!onTask && !world.finale && !F.invader && ai.state !== 'retreat' && def.cls !== 'S' && u.hp < u.maxHp * 0.28 && time - u.lastHit < 2) {
    ai.state = 'retreat';
    ai.repairAt = 0;
    joinSquad(u, F.reserve);
  }
  if (ai.state === 'retreat') {
    if (onTask || world.finale || u.hp > u.maxHp * 0.75) {
      ai.state = 'idle';
      ai.repairNode = null;
      // 这一拍编队还没来得及给返回的船重排队形。
      ai.formationIndex = u.squad ? u.squad.members.length - 1 : 0;
    }
    else {
      const rc = world.cfg.ai.repair;
      if (tick >= ai.repairAt || ai.repairNode && (ai.repairNode.owner !== F.idx || ai.repairNode.contested)) {
        pickRepair(world, u, F);
        ai.repairAt = tick + rc.searchEvery;
      }
      const nd = ai.repairNode;
      const range = nd ? nd.type.range || nd.type.captureRadius || world.cfg.nodes.radius : world.cfg.damage.repairRadius;
      // 集结点可能在维修圈外；跟踪轨道，只驶入真实的生效范围。
      repairPoint(nd || F.home, range * rc.radiusFrac, u, u.ctl);
      u.ctl.speed = def.speed; u.ctl.face = NaN;
      return;
    }
  }

  if ((tick + u.id * 7) % 15 === 0 || (ai.focus && (!ai.focus.alive || !foe(world, ai.focus.f, u.f)))) findFocus(world, u);
  // 仍照常下达索敌偏好；任务航线不受接敌、回盾、护航或舰种行为改写。
  if (onTask) {
    ai.state = 'idle';
    return followFormation(world, u, u.squad, ai.focus);
  }
  let t = ai.focus;
  u.ctl.face = NaN;

  const carrier = u.hangarParent, escort = carrier && F.def.doctrine.hangarEscort;
  const leashed = escort && carrier.alive;
  // 母舰脱战巡航时，护翼也要能追上，不能按原护卫慢速被越甩越远。
  const followSpeed = leashed ? hypot(carrier.vx, carrier.vy) * escort.followSpeed : 0;
  if (leashed) {
    const dc = hypot(carrier.x - u.x, carrier.y - u.y);
    // 离母舰太远先归队，回到缓冲带以内才放开；返航期间武器仍可自主开火。
    if (ai.recall ? dc > escort.rejoinRadius : dc > escort.returnRadius) {
      ai.recall = true;
      u.ctl.x = carrier.x; u.ctl.y = carrier.y; u.ctl.speed = Math.max(def.speed, followSpeed);
      return;
    }
    ai.recall = false;
    // 目标在拴绳范围外够不着：不去追，留在母舰身边
    if (t && hypot(t.x - carrier.x, t.y - carrier.y) - t.radius > escort.leash + def.prefRange) t = null;
  }
  const sq = u.squad;
  const goal = sq?.order.type === 'attack' ? sq.order.unit : null;
  const end = world.cfg.ai.endgame;
  if (t && goal?.isHome && goal.alive && t !== goal && time >= end.siegeFrom) {
    let reach = 0;
    for (const m of u.mounts) if (m.w.targets.includes(t.cls)) reach = Math.max(reach, m.w.range);
    if (hypot(t.x - u.x, t.y - u.y) - t.radius > Math.max(end.closeThreat, Math.min(def.prefRange, reach) * end.marchRange)) {
      // 按当前目标真正可用的武器判断，不让主炮不能打的小艇把战列舰拴在千米外空转。
      t = null;
    }
  }
  if (sq?.captureScout === u) {
    const nd = sq.order.node, oc = world.cfg.ai.objectives;
    const nearest = t ? hypot(t.x - u.x, t.y - u.y) - t.radius : Infinity;
    // 护航舰可以远射，但需要一艘短射程舰吃进占领圈；贴脸有敌就先接战。
    if (nd.owner !== u.f && nearest > oc.screenDanger &&
        hypot(nd.x - sq.cx, nd.y - sq.cy) < oc.escortRadius) {
      u.ctl.x = nd.x; u.ctl.y = nd.y; u.ctl.speed = def.speed;
      return;
    }
  }

  if (t) {
    const d = hypot(t.x - u.x, t.y - u.y) - t.radius;
    // 护盾舰：盾打空了先拉开回盾，回到六成再压上去
    if (def.shieldRetreat) {
      const st = F.def.doctrine.shieldTactics;
      if (st) {
        // 护盾轮换：向己方编队后方短暂脱离让满盾友舰顶上；若持续挨远程火力黏住无法回盾，果断回头迎战
        const startFrac = st.startFrac ?? def.shieldRetreat;
        const readyFrac = st.readyFrac ?? 0.55;
        if (ai.state !== 'recover' && !t.isStructure && u.shield < u.maxShield * startFrac &&
            time - (ai.recoverEnd ?? -99) > st.cooldown) {
          ai.state = 'recover';
          const cohesion = F.def.doctrine.captureCohesion;
          // 时间应覆盖脱离、回盾延迟和充能；若仍挨打，沿用下方提前停止撤退的判断。
          ai.t = time + (captureCohesionOn(world, sq, cohesion) ? cohesion.recoverTime : st.maxTime);
          ai.recoverAt = time;
        } else if (ai.state === 'recover') {
          const stuckUnderFire = time - ai.recoverAt > st.abortUnderFire && time - u.lastHit < st.hitGrace && u.shield < u.maxShield * startFrac;
          if (t.isStructure || u.shield >= u.maxShield * readyFrac || time > ai.t || stuckUnderFire) {
            ai.state = 'idle';
            ai.recoverEnd = time;
          }
        }
        if (ai.state === 'recover') {
          const dx = u.x - t.x, dy = u.y - t.y, len = hypot(dx, dy) || 1;
          let ex = u.x + (dx / len) * 600, ey = u.y + (dy / len) * 600;
          if (sq && sq.members.length > 2) {
            const sx = sq.cx - t.x, sy = sq.cy - t.y;
            if (sx * dx + sy * dy > 0) {
              ex = sq.cx + (dx / len) * st.behindSquad;
              ey = sq.cy + (dy / len) * st.behindSquad;
            }
          }
          u.ctl.x = ex; u.ctl.y = ey; u.ctl.speed = def.speed;
          return;
        }
      } else {
        if (ai.state !== 'recover' && u.shield < u.maxShield * def.shieldRetreat) { ai.state = 'recover'; ai.t = time + 14; }
        else if (ai.state === 'recover' && (u.shield > u.maxShield * 0.6 || time > ai.t)) ai.state = 'idle';
        if (ai.state === 'recover') { BEHAVIORS.kite(u, t, d, 1500, side); return; }
      }
    }
    const beh = F.def.doctrine.behaviorMap?.[def.behavior] || def.behavior;
    BEHAVIORS[beh](u, t, d, def.prefRange, side, world);
    if (leashed) leash(u.ctl, carrier, escort.leash, t, def.prefRange, def.behavior === 'swarm');
    return;
  }

  // 没有对手：回编队位置（舰载机则绕母舰护卫）
  if (ai.state === 'out' || ai.state === 'recover') ai.state = 'idle';
  if (leashed) {
    orbitPoint(u, carrier, escort.guardRadius, 0.6, side);
    u.ctl.x += carrier.vx * escort.followLead; u.ctl.y += carrier.vy * escort.followLead;
    u.ctl.speed = Math.max(def.speed * 0.7, followSpeed);
    return;
  }
  if (!sq) { u.ctl.x = F.rally.x; u.ctl.y = F.rally.y; u.ctl.speed = def.speed; return; }
  followFormation(world, u, sq, null);
}
