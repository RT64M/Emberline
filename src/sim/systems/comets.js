// 彗星过境：对局中期起周期性横穿战场的星域事件，数值见 balance.comet。与流星雨（meteors.js）轮流出现，共用这里的排期。
// 排期与选航道用由种子派生的独立随机流：第一颗彗星出现前，战局与没有彗星时逐 tick 一致。
// world.comet 是当前（或正在预告的）那一颗，公开给界面与 AI：
//   { id, x, y, dx, dy, speed, radius, ex, ey, len, t0, s, phase: 'warn' | 'pass' | 'out' }
//   (ex, ey) 是彗核越过战场边界的入口，(dx, dy) 是航向，len 是穿过战场的弦长，t0 是越界时刻，s 是彗核已越过入口多远。
import { createRng } from '../rng.js';
import { pickLane } from './lanes.js';
import { launchShower } from './meteors.js';
import { killUnit } from './damage.js';
import { pruneRocks } from './asteroids.js';
import { cos, pow, sin } from '../math.js';

const SALT = 0x5bd1e995;

export function initComets(world) {
  const cc = world.cfg.comet;
  const rng = createRng(((world.seed >>> 0) ^ SALT) >>> 0 || 1);
  world.comet = null;
  world.shower = null;
  world.meteors = [];
  const next = cc.enabled ? rng.range(cc.first[0], cc.first[1]) : -1;
  // 星域事件轮流来：彗星、流星雨、彗星……第一场是哪种由种子定
  const kind = world.cfg.meteor.enabled && rng.next() < 0.5 ? 'shower' : 'comet';
  world.cometSched = { rng, next, n: 0, kind };
}

export function comets(world) {
  const cc = world.cfg.comet, st = world.cometSched;
  const stopAt = world.endless || world.endgame.def.finale === false ? Infinity : world.cfg.finale.startAt - world.cfg.finale.warn;   // 无间断模式没有决战，彗星一直来
  // 决战预告之后不再排新彗星：高潮留给舰队，不让天灾替双方决定胜负
  if (st.next >= 0 && st.next - cc.warn >= stopAt) st.next = -1;
  if (!world.comet && !world.shower && st.next >= 0 && !world.over && world.time >= st.next - cc.warn) {
    if (st.kind === 'shower') {
      world.shower = launchShower(world, cc, st);
      if (world.shower) { world.events.push({ t: 'showerWarn', s: world.shower, secs: cc.warn }); st.kind = 'comet'; }
    } else {
      world.comet = launch(world, cc, st);
      if (world.comet) { world.events.push({ t: 'cometWarn', c: world.comet, secs: cc.warn }); if (world.cfg.meteor.enabled) st.kind = 'shower'; }
    }
  }
  const c = world.comet;
  if (!c) return;

  c.px = c.x; c.py = c.y;
  c.s = (world.time - c.t0) * c.speed;
  c.x = c.ex + c.dx * c.s;
  c.y = c.ey + c.dy * c.s;
  const phase = c.s < 0 ? 'warn' : c.s <= c.len ? 'pass' : 'out';
  if (phase === 'pass' && c.phase === 'warn') world.events.push({ t: 'cometEnter', c });
  c.phase = phase;
  // 舰船被推到方形地图的四角时仍可能在边界圈外，所以只要彗核还在地图里就结算撞击
  if (c.x > -c.radius && c.y > -c.radius && c.x < world.size + c.radius && c.y < world.size + c.radius) strike(world, cc, c);
  else if (phase === 'out') {
    world.events.push({ t: 'cometGone', c });
    world.comet = null;
  }
}

function launch(world, cc, st) {
  const t0 = st.next;
  const L = pickLane(world, st.rng, { tries: cc.candidates, offset: cc.offset, aim: cc.aimWidth, keep: (lane) => clearOfHomes(world, cc, lane, t0) });
  if (!L) { st.next += 10; return null; }
  st.next = t0 + st.rng.range(cc.interval[0], cc.interval[1]);
  const c = {
    id: ++st.n, dx: L.dx, dy: L.dy, ex: L.ex, ey: L.ey, len: L.len, t0,
    speed: cc.speed, radius: cc.radius, s: 0, phase: 'warn',
    x: 0, y: 0, px: 0, py: 0,
    hit: new Set(), wrecked: 0, hurt: 0, rocks: 0,
  };
  c.s = (world.time - t0) * c.speed;
  c.x = c.px = c.ex + c.dx * c.s;
  c.y = c.py = c.ey + c.dy * c.s;
  return c;
}

// 按彗核经过时母星所在的位置检查：彗星不穿过任何星球本体
function clearOfHomes(world, cc, lane, t0) {
  const step = 200;
  for (let s = 0; s <= lane.len; s += step) {
    const hx = lane.ex + lane.dx * s, hy = lane.ey + lane.dy * s;
    const ahead = t0 + s / cc.speed - world.time;
    for (const F of world.factions) {
      if (F.invader) continue;
      const o = F.body.orbit, a = o.a + o.w * ahead;
      const px = o.parent.x + cos(a) * o.r, py = o.parent.y + sin(a) * o.r;
      if (pow(px - hx, 2) + pow(py - hy, 2) < cc.homeClear * cc.homeClear) return false;
    }
  }
  return true;
}

function strike(world, cc, c) {
  const { x, y, radius } = c;
  for (const u of world.grid.query(x, y, radius + 80, world.scratch2)) {
    if (!u.alive || u.isHome || c.hit.has(u.id)) continue;
    const dx = u.x - x, dy = u.y - y;
    if (Math.sqrt(dx * dx + dy * dy) - u.radius * 0.8 > radius) continue;
    c.hit.add(u.id);
    u.lastHit = world.time;
    if (u.isStructure) {
      const s = cc.structure, floor = u.maxHp * s.floor;
      if (u.hp > floor) u.hp = Math.max(floor, u.hp - u.maxHp * s.frac);
      c.hurt++;
      world.events.push({ t: 'cometHit', u, x: u.x, y: u.y, killed: false, c });
      continue;
    }
    // 横向推出航道并带一点顺着彗星的分量：看起来是被彗核撞飞，而不是被弹开
    const side = (dx * -c.dy + dy * c.dx) >= 0 ? 1 : -1;
    const k = cc.kick[u.cls] ?? cc.kick.M;
    u.vx += (-c.dy * side * 0.8 + c.dx * 0.6) * k;
    u.vy += (c.dx * side * 0.8 + c.dy * 0.6) * k;
    u.tumble = (cc.tumble[u.cls] ?? cc.tumble.M) * side;
    // 彗核直接撞舰体：固定伤害，护盾不吸收这次伤害，也不因此被扣掉。偏离航线越远（擦边）伤害越低
    const off = Math.abs(dx * c.dy - dy * c.dx) / (radius + u.radius * 0.8);
    u.hp -= cc.hit * (1 - (1 - cc.glance) * Math.min(1, off));
    const killed = u.hp <= 0;
    if (killed) { c.wrecked++; killUnit(world, u, null); } else c.hurt++;
    world.events.push({ t: 'cometHit', u, x: u.x, y: u.y, killed, c });
  }

  let smashed = false;
  for (const a of world.agrid.query(x, y, radius + 200, world.scratch2)) {
    if (a.dead) continue;
    const dx = a.x - x, dy = a.y - y;
    if (dx * dx + dy * dy > pow(radius + a.r * 0.7, 2)) continue;
    a.dead = true;
    smashed = true;
    c.rocks++;
    world.events.push({ t: 'cometRock', x: a.x, y: a.y, r: a.r, seed: a.seed, c });
  }
  if (smashed) pruneRocks(world);

  const r2 = radius * radius * 0.9;
  for (const p of world.projectiles) {
    if (!p.alive) continue;
    const dx = p.x - x, dy = p.y - y;
    if (dx * dx + dy * dy > r2) continue;
    p.alive = false;
    world.events.push({ t: 'impact', x: p.x, y: p.y, size: p.w.size, blast: 0, f: p.f, rock: true, comet: true });
  }
}

// 舰船的避让：彗核快扫到、而自己又在航道里时，往离航道中线近的那一侧横推。
// 在移动层做（和绕小行星同一层），所以任何一套 AI 的舰船都会躲。out.x / out.y 乘舰船航速后叠加到位移上；
// out.nx / out.ny 是逃离方向，移动层据此去掉往航道里冲的那部分速度——否则巡航中的舰船会被自己的 AI 拉回航道
export function cometDodge(world, u, out) {
  const c = world.comet;
  out.x = 0; out.y = 0; out.nx = 0; out.ny = 0;
  if (!c) return out;
  const cc = world.cfg.comet;
  const rx = u.x - c.x, ry = u.y - c.y;
  const ahead = rx * c.dx + ry * c.dy;
  if (ahead < -(c.radius + u.radius) || ahead > cc.react * c.speed) return out;
  const side = ry * c.dx - rx * c.dy;
  if (Math.abs(side) > c.radius + u.radius + 60) return out;
  const sgn = side > 0 ? 1 : side < 0 ? -1 : u.id & 1 ? 1 : -1;
  out.nx = -c.dy * sgn; out.ny = c.dx * sgn;
  out.x = out.nx * cc.dodge;
  out.y = out.ny * cc.dodge;
  return out;
}
