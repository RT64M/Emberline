// 默认 AI · 编队机动：重心、阵位编号、占点先锋，锚点按最慢舰的速度向命令目标推进，等大部队跟上再走。
// 成员清理、阵亡编队移除与战力 sq.str 由调度器（ai/index.js）先做好，这里只处理还有可战成员的编队。
import { cruiseFactor, orderPoint, formationDepth, interceptOrbit } from '../../kit.js';
import { atan2, cos, hypot, sin } from '../../../math.js';

const T = { x: 0, y: 0 };

export function squad(world, sq) {
  const { dt } = world;
  const ms = sq.members, n = ms.length;
  const fc = world.cfg.ai.formation;
  let active = 0, cruise = world.cfg.ai.cruiseBySides?.[world.sides] ?? world.cfg.ai.cruise;
  const capture = sq.order.type === 'capture' && world.time >= world.cfg.ai.openingRaid;
  for (let j = 0; j < n; j++) {
    const u = ms[j];
    // 远在维修坞的撤退舰不计入能当场作战的预备队，也不拖住编队重心。
    if (u.ai.state === 'retreat') continue;
    active++;
    // 舰载机是前出的母舰武器，不用远处蜂翼的索敌把后方整支编队提前降速。
    if (!u.hangarParent?.alive) cruise = Math.min(cruise, cruiseFactor(world, u));
  }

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
    if (hypot(nd.x - sq.ax, nd.y - sq.ay) > r) {
      const oc = world.cfg.ai.orbit;
      const nav = sq.nav ||= { node: null, x: 0, y: 0 };
      if (nav.node !== nd || (world.tick + sq.id) % oc.steerEvery === 0) {
        interceptOrbit(nd, sq.ax, sq.ay, slow, oc.steer, nav);
        nav.node = nd;
      }
      T.x = nav.x; T.y = nav.y;
    }
  }
  const task = sq.order.deviation === 'strict' || sq.order.deviation === 'mission';
  if (task) {
    // 单舰走廊和刹车必须用本帧的实际导航点（可能是轨道提前点）。
    const steer = sq.steer ||= {};
    steer.tick = world.tick; steer.x = T.x; steer.y = T.y;
  }
  const dx = T.x - sq.ax, dy = T.y - sq.ay;
  const d = Math.sqrt(dx * dx + dy * dy);
  if (d > (task ? 1 : 30)) {
    sq.heading = atan2(dy, dx);
    // 锚点不甩开大部队：拿重心和「已到场成员全部站好阵位时的重心」比，阵型本身的纵深不算落后
    const depth = formationDepth(idx, fc);
    const lag = hypot(sq.cx - (sq.ax - cos(sq.heading) * depth), sq.cy - (sq.ay - sin(sq.heading) * depth));
    if (lag < fc.regroupLag || sq.role === 'reserve') {
      const stepLen = Math.min(d, slow * cruise * dt);
      sq.ax += (dx / d) * stepLen;
      sq.ay += (dy / d) * stepLen;
    }
  }
}
