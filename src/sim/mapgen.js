// 地图生成。按种子算出母星、节点、小行星的初始位置与公转轨道；势力数 n 是参数。
// 所有天体都是「轨道体」：orbit = { parent, r, a, w }，位置 = 父体位置 + 半径 r、角度 a，a 每秒走 w 弧度。
// 每一家拿到的轨道完全相同（只差一个旋转角），所以不管怎么转，各家的处境始终对称。
import { TAU } from './math.js';

export function place(b) {
  const o = b.orbit;
  b.x = o.parent.x + Math.cos(o.a) * o.r;
  b.y = o.parent.y + Math.sin(o.a) * o.r;
  return b;
}
const body = (parent, r, a, w, extra) => { const b = place({ ...extra, orbit: { parent, r, a, w } }); b.px = b.x; b.py = b.y; return b; };

export const GENERATORS = {
  ring(def, n, rng, captureRadius) {
    const ob = def.orbits;
    const rot = rng.range(0, TAU);
    const sign = () => (rng.next() < 0.5 ? -1 : 1);
    const pick = (arr) => arr[rng.int(arr.length)];
    const shuffle = (arr) => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = rng.int(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const spin = (period) => (TAU / rng.range(period[0], period[1])) * sign();

    // ── 先定排布，再由最小间距 D 推出各层半径 ──
    const D = (ob.nodeGapBySides?.[n] ?? ob.nodeGap) * 2 * captureRadius;
    // k 个成员等角度排在圆上、相邻两个正好相距 D 时的圆半径；也是一个多星系统向外占的范围
    const extent = (k) => (k > 1 ? D / (2 * Math.sin(Math.PI / k)) : 0);
    // 一圈上等角度放 count 个星系、相邻两个的成员之间至少隔 D，所需的最小半径
    const fit = (count, ext) => (count > 1 ? (D + 2 * ext) / (2 * Math.sin(Math.PI / count)) : 0);

    const centerSpec = pick(ob.center);
    const types = shuffle(def.sector);
    // 每家一份的节点按随机的分组方式编成单星 / 双星 / 三星。多星系统放内圈；单星先保证一个去外圈，其余内外交替。
    const inner = [], outer = [];
    let ti = 0, singles = 0;
    for (const count of pick(ob.groupings)) {
      const sys = { members: types.slice(ti, ti + count).map((type) => ({ type, value: 1 })), ext: extent(count) };
      ti += count;
      if (count > 1) inner.push(sys);
      else (singles++ % 2 === 0 ? outer : inner).push(sys);
    }
    const extIn = Math.max(0, ...inner.map((s) => s.ext));
    const r1 = Math.max(extent(centerSpec.count) + D + extIn, fit(n * inner.length, extIn));
    const R = Math.max(def.homeRadius + def.homeRadiusPerFaction * n, r1 + extIn + D + ob.moon.r);
    const r2 = Math.max(R + ob.moon.r + D, fit(n * outer.length, 0));
    const half = r2 + def.margin;
    const center = { x: half, y: half };

    // 绕中心公转用同一个线速度：内圈角速度快，外圈慢，内圈、母星、外圈之间的相对位置一直在变
    const v = rng.range(ob.speed[0], ob.speed[1]) * sign();
    const homes = [], nodes = [], pivots = [];

    for (let i = 0; i < n; i++) {
      const a = rot + (i / n) * TAU;
      const h = body(center, R, a, v / R, { ang: a });
      // 集结点始终在母星朝向中心的一侧，由 orbits 系统跟着母星更新
      h.rally = { x: h.x - Math.cos(a) * def.backyardDist, y: h.y - Math.sin(a) * def.backyardDist };
      homes.push(h);
    }

    // 多星系统的成员绕 parent 等角度排开、一起转
    const cluster = (members, parent, r) => {
      const a0 = rng.range(0, TAU), w = spin(ob.multiPeriod);
      return (copy, i = 0) => members.forEach((mem, k) => nodes.push(body(copy || parent, r, a0 + (k / members.length) * TAU, w, thin(mem, i))));
    };

    // 第 i 家的那一份节点：被 thin 规则稀疏掉的类型换成替代类型
    const thin = (mem, i) => {
      const rule = def.thin?.[mem.type];
      return rule && i % rule.every !== 0 ? { ...mem, type: rule.to } : { ...mem };
    };

    for (const spec of def.nodes) {
      if (spec.at === 'center') {
        const members = Array.from({ length: centerSpec.count }, () => ({ type: centerSpec.type || spec.type, value: centerSpec.value }));
        if (!members.length) continue;   // 这一局中心空着
        if (members.length === 1) nodes.push(body(center, 0, 0, 0, members[0]));
        else cluster(members, center, extent(members.length))();
      } else if (spec.at === 'backyard') {
        // 每颗母星带一颗卫星
        const phase = rng.range(0, TAU), w = spin(ob.moon.period);
        for (let i = 0; i < n; i++) nodes.push(body(homes[i], ob.moon.r, homes[i].ang + phase, w, { type: spec.type, value: spec.value || 1 }));
      }
    }

    // 一圈：每家的星系按同样的顺序等角度排开，整圈同速公转
    const ring = (systems, r) => {
      const phase = rng.next();
      shuffle(systems).forEach((sys, j) => {
        const put = sys.members.length > 1 ? cluster(sys.members, null, sys.ext) : null;
        for (let i = 0; i < n; i++) {
          const a = rot + ((i + (j + phase) / systems.length) / n) * TAU;
          if (!put) { nodes.push(body(center, r, a, v / r, thin(sys.members[0], i))); continue; }
          const pivot = body(center, r, a, v / r, {});
          pivots.push(pivot);
          put(pivot, i);
        }
      });
    };
    ring(inner, r1);
    ring(outer, r2);

    // 小行星与母星同角速度整体旋转：这样母星永远不会撞进石头堆
    const asteroids = [];
    const want = def.asteroids + def.asteroidsPerFaction * n;
    for (let tries = 0; asteroids.length < want && tries < want * 30; tries++) {
      const a = rng.range(0, TAU), d = Math.sqrt(rng.next()) * (half - 250);
      const x = center.x + Math.cos(a) * d, y = center.y + Math.sin(a) * d;
      const r = rng.range(def.asteroidRadius[0], def.asteroidRadius[1]);
      let ok = true;
      for (const h of homes) if (Math.hypot(h.x - x, h.y - y) < ob.moon.r + 160 + r) ok = false;
      for (const nd of nodes) if (Math.hypot(nd.x - x, nd.y - y) < 430 + r) ok = false;
      for (const o of asteroids) if (Math.hypot(o.x - x, o.y - y) < o.r + r + 60) ok = false;
      if (ok) asteroids.push(body(center, d, a, v / R, { r, seed: rng.int(1e6) }));
    }
    return { size: half * 2, cx: center.x, cy: center.y, homes, nodes, asteroids, pivots };
  },
};
