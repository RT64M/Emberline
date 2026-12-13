// 机动：朝控制点转向、沿舰首方向加速，速度向期望值逼近（大舰因此有明显的惯性漂移）。
import { angDiff, clamp, atan2, cos, sin } from '../math.js';
import { cometDodge } from './comets.js';

const dodge = { x: 0, y: 0, nx: 0, ny: 0 };

export function movement(world) {
  const { dt } = world;
  const sep = world.cfg.sensors.separation;
  const max = world.size;
  for (const u of world.units) {
    u.px = u.x;
    u.py = u.y;
    u.prot = u.rot;
    if (!u.alive || !u.mobile || u.building) continue;
    const def = u.def, c = u.ctl;
    const dx = c.x - u.x, dy = c.y - u.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const arrived = dist < 14;
    const want = arrived ? (c.face === c.face ? c.face : u.rot) : atan2(dy, dx);
    const diff = angDiff(want, u.rot);
    u.rot += clamp(diff, -def.turn * dt, def.turn * dt);
    // 被彗核撞到后的翻滚：盖过舵效，约一秒后停下
    if (u.tumble) { u.rot += u.tumble * dt; u.tumble *= 0.96; if (Math.abs(u.tumble) < 0.05) u.tumble = 0; }

    let sp = arrived ? 0 : Math.min(c.speed, dist * 2);
    if (u.slowUntil > world.time) sp *= 1 - u.slow;   // 引力井里的敌舰（systems/gravity.js）
    // 舰首没对准时少给油，否则大舰会绕着目标画大圈
    const align = cos(diff);
    sp *= align > 0 ? 0.25 + 0.75 * align : 0.25;
    const k = Math.min(1, (def.accel / def.speed) * dt);
    u.vx += (cos(u.rot) * sp - u.vx) * k;
    u.vy += (sin(u.rot) * sp - u.vy) * k;

    // 同阵营舰船互相让开
    let px = 0, py = 0;
    const near = world.grid.query(u.x, u.y, u.radius + 60, world.scratch);
    for (const o of near) {
      if (o === u || !o.alive || o.f !== u.f) continue;
      const ox = u.x - o.x, oy = u.y - o.y;
      const min = u.radius + o.radius + sep * (o.isStructure ? 0.3 : 1);
      const d2 = ox * ox + oy * oy;
      if (d2 < min * min && d2 > 0.01) {
        const d = Math.sqrt(d2), f = (min - d) / min;
        px += (ox / d) * f;
        py += (oy / d) * f;
      }
    }
    // 绕开小行星
    const rocks = world.agrid.query(u.x, u.y, 220, world.scratch);
    for (const a of rocks) {
      const ox = u.x - a.x, oy = u.y - a.y;
      const min = a.r + u.radius + 40;
      const d2 = ox * ox + oy * oy;
      if (d2 < min * min && d2 > 0.01) {
        const d = Math.sqrt(d2), f = ((min - d) / min) * 3;
        // 加一点切向分量，免得正对着石头时卡住
        px += (ox / d) * f - (oy / d) * f * 0.5;
        py += (oy / d) * f + (ox / d) * f * 0.5;
      }
    }
    cometDodge(world, u, dodge);
    if (dodge.x || dodge.y) {
      const inward = u.vx * dodge.nx + u.vy * dodge.ny;
      if (inward < 0) { u.vx -= dodge.nx * inward; u.vy -= dodge.ny * inward; }
      px += dodge.x;
      py += dodge.y;
    }
    const push = def.speed * 0.9;
    u.x = clamp(u.x + (u.vx + px * push) * dt, 20, max - 20);
    u.y = clamp(u.y + (u.vy + py * push) * dt, 20, max - 20);
  }
}
