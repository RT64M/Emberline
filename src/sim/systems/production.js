// 生产：船台上的舰体按进度成形，完工下线并加入预备队；舰载机库按间隔补充艇群。
import { UNIT_DEFS } from '../../data/index.js';
import { createUnit, joinSquad, localToWorld } from '../entities.js';

const P = { x: 0, y: 0 };

// 前沿船台的意义在于就近补员：下线的舰并入附近最近的打击编队，而不是飞回母星后院的预备队。
function frontSquad(world, F, x, y) {
  const r = world.cfg.production.frontJoinRadius;
  let best = null, bd = r * r;
  for (const sq of world.squads) {
    if (sq.f !== F.idx || sq.role !== 'strike' || sq.dead || !sq.members.length) continue;
    const dx = sq.cx - x, dy = sq.cy - y, d = dx * dx + dy * dy;
    if (d < bd) { bd = d; best = sq; }
  }
  return best;
}

export function production(world) {
  const { dt } = world;
  const mul = world.cfg.production.timeMul;
  for (let i = 0, n = world.units.length; i < n; i++) {
    const u = world.units[i];
    if (!u.alive || u.building) continue;
    const F = world.factions[u.f];
    if (u.prod && !world.finale) {   // 终局决战：生产线停摆，船台上的半成品就停在那里；机库是母舰的武器，照常放飞
      for (const s of u.prod.slots) {
        if (!s.hull) continue;
        s.progress += (dt * u.prod.rate * F.buildMul * (F.ai.threat > 0 ? world.cfg.production.emergencyMul : 1)) / (UNIT_DEFS[s.hull].build * mul);
        if (s.progress < 1) continue;
        localToWorld(u, s.ox, s.oy, P);
        const ship = createUnit(world, s.hull, u.f, P.x, P.y, u.rot);
        const front = u.def.nodeStructure ? frontSquad(world, F, P.x, P.y) : null;
        joinSquad(ship, front || F.reserve);        F.stats.built++;
        F.stats.valueBuilt += ship.value;
        s.hull = null;
        s.progress = 0;
        world.events.push({ t: 'built', u: ship, from: u });
      }
    }
    if (u.hangar) {
      const h = u.def.hangar, st = u.hangar;
      if ((world.tick + u.id) % 30 === 0) st.kids = st.kids.filter((k) => k.alive);
      if (st.kids.length < h.cap) {
        st.t += dt;
        if (st.t >= h.interval) {
          st.t = 0;
          // 有 alt 的机库每次放飞掷一次骰子；没有 alt 的不消耗随机数，其余势力的对局逐位不变
          const hull = h.alt && world.rng.next() < h.alt.chance ? h.alt.hull : h.hull;
          const kid = createUnit(world, hull, u.f, u.x, u.y, u.rot + Math.PI);
          kid.value = 0;   // 舰载机算作母舰的弹药，不计入战力与战损
          if (F.def.doctrine.hangarEscort) kid.ai.hangarParent = u;
          joinSquad(kid, u.squad);
          st.kids.push(kid);
        }
      }
    }
  }
}
