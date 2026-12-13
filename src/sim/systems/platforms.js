// 防御平台：母星出资建造，从母星飞向指定轨道上的空位，到位后锚定——此后不能再移动，只随轨道转动。
// 轨道有两种：母星外圈，或己方节点外圈。飞往节点的路更长，途中没有锚定、也没有护航，可能被敌人拦截击毁。
// 建不建、建哪一级、送去哪里由势力层 AI 决定（默认 AI 在 ai/brains/default/economy.js 的 fortify），这里只管部署、飞行与锚定。
import { createUnit } from '../entities.js';
import { cos, hypot, sin } from '../math.js';

const TAU = Math.PI * 2;

// 平台空位此刻的位置。node 为空表示母星轨道（母星被毁后仍以它原来的轨道体为圆心），否则是那个节点的轨道。
export function platformSlotPos(world, F, node, k, out) {
  const pc = world.cfg.platforms;
  const c = node || F.body, r = node ? pc.nodeOrbit : pc.orbit, n = node ? pc.nodeSlots : pc.slots;
  const a = (node ? 0 : F.homeAng) + (k / n) * TAU + world.time * pc.spin * (node ? 3 : 1);   // 节点轨道小，转得快些才看得出在转
  out.x = c.x + cos(a) * r;
  out.y = c.y + sin(a) * r;
  out.a = a;
  return out;
}

// 已解锁的最高一级平台的单位定义 id；还没解锁任何一级时返回 null
export function bestPlatform(world, F) {
  const unlock = world.cfg.platforms.unlock, ids = F.def.platforms;
  let id = null;
  if (ids) for (let i = 0; i < ids.length; i++) if (F.tech.level >= unlock[i]) id = ids[i];
  return id;
}

// 某条轨道上的空位；没有返回 -1
export function freePlatformSlot(world, F, node) {
  const n = node ? world.cfg.platforms.nodeSlots : world.cfg.platforms.slots;
  for (let i = 0; i < n; i++) {
    const k = (i * 3) % n;   // 隔位优先，让平台分散开
    if (!F.platforms.some((p) => p.alive && p.plat.node === node && p.plat.slot === k)) return k;
  }
  return -1;
}

// 从母星放出一座平台，飞向 node（空为母星轨道）的第 k 个空位
export function deployPlatform(world, F, id, node, k) {
  const u = createUnit(world, id, F.idx, F.home.x, F.home.y, F.homeAng);
  u.plat = { node: node || null, slot: k, anchored: false };
  F.platforms.push(u);
  world.events.push({ t: 'platform', u, node: node || null });
  return u;
}

const P = {};
export function platforms(world) {
  const pc = world.cfg.platforms, dt = world.dt;
  for (const F of world.factions) {
    if (!F.platforms.length) continue;
    if (world.tick % 30 === 0) F.platforms = F.platforms.filter((p) => p.alive);
    for (const u of F.platforms) {
      if (!u.alive) continue;
      platformSlotPos(world, F, u.plat.node, u.plat.slot, P);
      if (u.plat.anchored) {
        // 与其他被轨道带着走的建筑一样记下速度，炮弹的提前量才算得准
        u.vx = (P.x - u.x) / dt;
        u.vy = (P.y - u.y) / dt;
        u.x = P.x;
        u.y = P.y;
        u.rot = P.a;
      } else if (hypot(P.x - u.x, P.y - u.y) < pc.arrive) {
        u.plat.anchored = true;
        u.mobile = false;   // 锚定后退出移动系统
        world.events.push({ t: 'facilityDone', u });
      } else {
        u.ctl.x = P.x;
        u.ctl.y = P.y;
        u.ctl.speed = u.def.speed;
        u.ctl.face = P.a;
      }
    }
  }
}
