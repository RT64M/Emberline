// 星域事件（彗星、流星雨）的航道挑选：一条穿过圆形战场的弦，由航向 (dx, dy) 与离中心的偏移 b 决定。
// 彗星和流星雨共用这一套，各自的参数从调用方传入；随机数只用传入的独立随机流。
import { TAU, cos, sin } from '../math.js';

// 试 o.tries 条航道，一半纯随机、一半瞄着随机一艘舰船穿过；按路上舰船打分，在最好的三条里随机取一条。都不行返回 null。
// o：{ tries, offset（偏移上限，占战场半径比例）, aim（离航道这么近的舰船算「在路上」）, keep(lane) 可选的筛选 }
export function pickLane(world, rng, o) {
  const R = world.size / 2 - 40;   // 与渲染里的战场边界圈一致
  const picks = [];
  const ships = world.units.filter((u) => u.alive && u.mobile && !u.isStructure);
  for (let i = 0; i < o.tries; i++) {
    const th = rng.range(0, TAU), dx = cos(th), dy = sin(th);
    // 一半航道纯随机，一半瞄着一艘随机舰船所在的位置穿过：大图上纯随机的航道多半只扫过空地
    let b = rng.range(-o.offset, o.offset) * R;
    if (i % 2 && ships.length) {
      const u = ships[rng.int(ships.length)];
      b = (u.x - world.cx) * -dy + (u.y - world.cy) * dx + rng.range(-0.5, 0.5) * o.aim;
      if (Math.abs(b) > o.offset * R) continue;
    }
    const half = Math.sqrt(R * R - b * b);
    const lane = { dx, dy, b, R, len: half * 2, ex: world.cx - dy * b - dx * half, ey: world.cy + dx * b - dy * half, score: 0, i };
    if (o.keep && !o.keep(lane)) continue;
    lane.score = traffic(world, o.aim, lane);
    picks.push(lane);
  }
  if (!picks.length) return null;
  picks.sort((a, b) => b.score - a.score || a.i - b.i);
  return picks[rng.int(Math.min(3, picks.length))];
}

// 航道打分：各家路上的舰船价值分别开方再相加——穿过两家交火处的航道胜过只扫一家大舰队的，撞谁更接近随机
function traffic(world, aim, lane) {
  const per = new Array(world.factions.length).fill(0);
  for (const u of world.units) {
    if (!u.alive || !u.mobile || u.isStructure) continue;
    const rx = u.x - lane.ex, ry = u.y - lane.ey;
    const along = rx * lane.dx + ry * lane.dy;
    if (along < 0 || along > lane.len) continue;
    if (Math.abs(ry * lane.dx - rx * lane.dy) < aim) per[u.f] += u.value;
  }
  let score = 0;
  for (const v of per) score += Math.sqrt(v);
  return score;
}
