// 编队层：维护成员、战力、重心；锚点按最慢舰的速度向命令目标推进，等大部队跟上再走。
export function orderPoint(sq, out) {
  const o = sq.order;
  if (o.unit && o.unit.alive) { out.x = o.unit.x; out.y = o.unit.y; }
  else if (o.sq && !o.sq.dead && o.sq.members.length) { out.x = o.sq.cx; out.y = o.sq.cy; }
  else if (o.node) { out.x = o.node.x; out.y = o.node.y; }   // 节点在公转，得追着走
  else { out.x = o.x; out.y = o.y; }
  return out;
}

const T = { x: 0, y: 0 };

// 阵型几何的唯一来源：每排 cols 艘排成短楔，排与排向后错开 rearSpacing。
const WING_STEP_BACK = 46, WING_STEP_SIDE = 54;

export function formationSlot(sq, i, cfg, out) {
  // 大编队用数个短楔排开，避免后队拖得太长。
  const cols = cfg.wingRanks * 2 + 1;
  const j = i % cols, rank = (j + 1) >> 1, side = j & 1 ? 1 : -1;
  const fx = -rank * WING_STEP_BACK - Math.floor(i / cols) * cfg.rearSpacing, fy = j === 0 ? 0 : side * rank * WING_STEP_SIDE;
  const c = Math.cos(sq.heading), s = Math.sin(sq.heading);
  out.x = sq.ax + fx * c - fy * s;
  out.y = sq.ay + fx * s + fy * c;
}

// n 艘舰全部站到阵位时，重心落在锚点后方多远（左右对称，只有纵向偏移）。
// 等人判断要扣掉这一段，否则百艘以上的编队即使到齐也永远「落后」，锚点卡死。
function formationDepth(n, cfg) {
  if (n <= 0) return 0;
  const cols = cfg.wingRanks * 2 + 1;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const j = i % cols;
    sum += ((j + 1) >> 1) * WING_STEP_BACK + Math.floor(i / cols) * cfg.rearSpacing;
  }
  return sum / n;
}

// 双星、三星和卫星都要把父轨道一起向前推，不能只沿当前速度走直线。
export function orbitAt(body, seconds, out) {
  const o = body.orbit;
  if (!o) { out.x = body.x; out.y = body.y; return out; }
  orbitAt(o.parent, seconds, out);
  const a = o.a + o.w * seconds;
  out.x += Math.cos(a) * o.r;
  out.y += Math.sin(a) * o.r;
  return out;
}

export function interceptOrbit(body, x, y, speed, horizon, out) {
  let t = Math.min(horizon, Math.hypot(body.x - x, body.y - y) / speed);
  orbitAt(body, t, out);
  t = Math.min(horizon, Math.hypot(out.x - x, out.y - y) / speed);
  orbitAt(body, t, out);
  return t;
}

export function squads(world) {
  const { dt } = world;
  const list = world.squads;
  let k = 0;
  for (let i = 0; i < list.length; i++) {
    const sq = list[i];
    if (sq.dead) continue;
    const ms = sq.members;
    const fc = world.cfg.ai.formation;
    let n = 0, active = 0, str = 0;
    const capture = sq.order.type === 'capture' && world.time >= world.cfg.ai.openingRaid;
    for (let j = 0; j < ms.length; j++) {
      const u = ms[j];
      if (!u.alive) continue;
      ms[n++] = u;
      // 远在维修坞的撤退舰不计入能当场作战的预备队，也不拖住编队重心。
      if (u.ai.state === 'retreat') continue;
      active++;
      str += u.value * (u.hp / u.maxHp);
    }
    ms.length = n;
    if (n === 0 && sq.role !== 'reserve') { sq.dead = true; continue; }
    list[k++] = sq;
    sq.str = str;
    if (active === 0) continue;

    // 刚并入、还远在后方的增援只管自己追上来：不计入重心与航速，阵位排在已到场成员之后。
    const jd2 = sq.role === 'reserve' ? Infinity : fc.joinDistance * fc.joinDistance;
    let near = 0;
    for (let j = 0; j < n; j++) {
      const u = ms[j];
      if (u.ai.state === 'retreat') continue;
      const dx = u.x - sq.ax, dy = u.y - sq.ay;
      if (dx * dx + dy * dy <= jd2) near++;
    }
    const all = near === 0;   // 全队都离锚点很远（例如刚打散）：仍按全体计算
    let idx = 0, late = all ? active : near, sx = 0, sy = 0, slow = Infinity, scout = null;
    for (let j = 0; j < n; j++) {
      const u = ms[j];
      if (u.ai.state === 'retreat') continue;
      const dx = u.x - sq.ax, dy = u.y - sq.ay;
      if (!all && dx * dx + dy * dy > jd2) { u.ai.formationIndex = late++; continue; }
      u.ai.formationIndex = idx++;
      sx += u.x; sy += u.y;
      if (u.def.speed < slow) slow = u.def.speed;
      // 进占领圈的差事优先交给小型舰，其次才比谁贴得近、跑得快
      const small = u.cls === 'S', scoutSmall = scout && scout.cls === 'S';
      if (capture && (!scout || small && !scoutSmall || small === scoutSmall && (u.def.prefRange < scout.def.prefRange ||
          u.def.prefRange === scout.def.prefRange && u.def.speed > scout.def.speed))) scout = u;
    }
    sq.cx = sx / idx; sq.cy = sy / idx;
    sq.speed = slow;
    sq.captureScout = idx > 1 ? scout : null;

    orderPoint(sq, T);
    if (capture) {
      // 远处切向前方，抵达时仍以实时占领圈为准，避免只追提前点。
      const nd = sq.order.node;
      const r = nd.type.captureRadius || world.cfg.nodes.radius;
      if (Math.hypot(nd.x - sq.ax, nd.y - sq.ay) > r) {
        const oc = world.cfg.ai.orbit;
        const nav = sq.nav ||= { node: null, x: 0, y: 0 };
        if (nav.node !== nd || (world.tick + sq.id) % oc.steerEvery === 0) {
          interceptOrbit(nd, sq.ax, sq.ay, slow, oc.steer, nav);
          nav.node = nd;
        }
        T.x = nav.x; T.y = nav.y;
      }
    }
    const dx = T.x - sq.ax, dy = T.y - sq.ay;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d > 30) {
      sq.heading = Math.atan2(dy, dx);
      // 锚点不甩开大部队：拿重心和「已到场成员全部站好阵位时的重心」比，阵型本身的纵深不算落后
      const depth = formationDepth(idx, fc);
      const lag = Math.hypot(sq.cx - (sq.ax - Math.cos(sq.heading) * depth), sq.cy - (sq.ay - Math.sin(sq.heading) * depth));
      if (lag < fc.regroupLag || sq.role === 'reserve') {
        const stepLen = Math.min(d, slow * dt);
        sq.ax += (dx / d) * stepLen;
        sq.ay += (dy / d) * stepLen;
      }
    }
  }
  list.length = k;
}
