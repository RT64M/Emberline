// 公转：推进所有轨道体，再把钉在它们上面的东西（母星、设施、节点建筑、集结点）带过去。
import { place } from '../mapgen.js';
import { facilitySlotPos } from '../entities.js';
import { superweaponPos } from './superweapon.js';
import { driftRock } from './asteroids.js';
import { cos, sin } from '../math.js';

// 固定建筑被轨道带着走时也记下速度，这样炮弹的提前量照样算得准
function pin(u, x, y, dt) {
  u.vx = (x - u.x) / dt;
  u.vy = (y - u.y) / dt;
  u.x = x;
  u.y = y;
}

export function orbits(world) {
  const dt = world.dt, md = world.mapDef, p = {};
  // bodies 的顺序保证父体先于子体更新
  // 刚碎开的小行星碎块还在飞散，位置在公转之外再叠一段位移
  const decay = world.cfg.asteroid.driftDecay;
  for (const b of world.bodies) { b.px = b.x; b.py = b.y; b.orbit.a += b.orbit.w * dt; place(b); if (b.drift) driftRock(b, dt, decay); }

  for (const F of world.factions) {
    if (F.invader) continue;   // 入侵者没有母星
    const h = F.body, a = h.orbit.a;
    F.homeAng = a;
    F.rally.x = h.x - cos(a) * md.backyardDist;
    F.rally.y = h.y - sin(a) * md.backyardDist;
    if (!F.alive) continue;
    pin(F.home, h.x, h.y, dt);
    F.home.rot = a + Math.PI;
    for (const fac of F.facSlots) {
      if (!fac || !fac.alive || fac.mobile) continue;
      facilitySlotPos(world, F, fac.slot, p);
      pin(fac, p.x, p.y, dt);
      fac.rot = p.a;
    }
    const sw = F.sw?.u;   // Lv6 武器建筑钉在母星背向中心一侧（sim/systems/superweapon.js）
    if (sw && sw.alive) { superweaponPos(world, F, p); pin(sw, p.x, p.y, dt); sw.rot = p.a; }
  }
  for (const nd of world.nodes) if (nd.struct && nd.struct.alive) pin(nd.struct, nd.x, nd.y, dt);

  world.agrid.clear();
  for (const a of world.asteroids) world.agrid.insert(a);
}
