// 导演镜头：按「过去热度 + 实时交火 + 提前预判」自动把镜头带到最值得看的地方；玩家一动手就让出控制权。
// mode：auto 导演 / manual 自由 / follow 跟随单舰
// 节奏：每次换场（cut）后，镜头到位了才开始计停留时间；没到位、没停够，就不会再切到别处（就近微调不受限）。
// 景别：小规模交火拉近，大场面按交火范围拉远；几处同时开打就退到能同时看见它们的全景；行军时把舰队和目的地一起框进来。
import { UNIT_DEFS } from '../data/index.js';
import { orderPoint } from '../sim/ai/squad.js';
import { T } from './i18n.js';
import { tr } from '../i18n/lang.js';

const CELL = 600;
// 导演取景参数：选点权重、交火团与搜索半径、缩放上限（每个世界单位多少屏幕像素）、特写节奏
// min 是多线全景的最近景别上限；max / cruise / hero 分别限制交火、行军与特写的最近倍率
const SHOT = { minFight: 3, liveWeight: 4, cluster: 520, search: 1300, min: 0.42, max: 1.05, cruise: 0.6, hero: 1.2, heroEvery: 12, heroFor: 5, heroDelay: 8 };
// 取景按实际横纵包围框计算；留出 HUD 与舰体运动余量，不用固定缩放下限硬裁战场。
const FRAME = { pad: 80, body: 1.6, width: 0.88, height: 0.94, minSpan: 260, zoomChange: 0.35, top: 88, desktopTop: 176, desktopWidth: 1100, bottom: 56, portraitBottom: 88 };
// 运镜按现实时间推进；追踪同一批主体时兼顾模拟流速，避免高速行军甩开相机。
const MOTION = { far: 0.9, travel: 3.2, track: 6, zoom: 2, simScale: 3 };
// 热点需要明显占优才换场；回访冷却阻止两处战斗来回争夺镜头。
const PICK = { every: 0.25, stronger: 1.7, extra: 8, hold: 5, tour: 18, revisit: 12, fleetRatio: 1.4, fleetHold: 8 };
// 换场节奏：位置与缩放连续稳定 stable 秒才算到位，再完整停留 min 秒；没有超时放行。
// 追踪过程中再次落后则清零停留时间；缩放换景也经过同一把锁。
const HOLD = { min: 3, stable: 0.35, near: 0.06, zoomTol: 0.08, far: 0.6 };
// 全景：别处交火达到最热处的 enter 倍就退到全景，跌破 leave 倍（且已停够 hold 秒）才回到单处；
// 两处至少隔 gap 格、各自至少 live 艘正在挨打才算两条战线；pad 是全景四周留的边；march 以内的行军把目的地一起框进来
const WIDE = { enter: 0.6, leave: 0.35, gap: 3, live: 2, max: 3, hold: 4, pad: 240, march: 3200, readable: 0.22, glance: 7, detail: 12 };

export function createDirector(cam) {
  let world = null, n = 0, heat = null, live = null, pre = null;
  const cueCd = new Map(), visited = new Map();
  let stableFor = 0, nextWide = 0, marchSq = null, composition = null, heroPoints = null;
  const st = {
    mode: 'auto', follow: null,
    fx: 0, fy: 0,            // 当前关注点
    dwell: 0,                // 镜头到位后已停留的现实秒数（运镜途中不计）
    arrived: true, cutAt: 0, // 上次换场后镜头是否已到位、换场时刻
    cutting: false,          // 这一轮决策里已经决定换场：本轮后续取景可以落到别处
    wide: false,             // 正在用全景同时看几处战线
    tx: 0, ty: 0, tz: 0.2,   // 镜头目标
    hero: null, nextHero: SHOT.heroDelay,
    cue: null,               // 高优先级预判镜头（主炮蓄力、母星濒危、增援跃迁、复国等）
    pick: 0, clock: 0, label: '',
  };

  function setWorld(w) {
    world = w;
    n = Math.ceil(w.size / CELL);
    heat = new Float32Array(n * n);
    live = new Float32Array(n * n);
    pre = new Float32Array(n * n);
    cueCd.clear(); visited.clear(); stableFor = 0; nextWide = 0; marchSq = null; composition = null; heroPoints = null;
    st.mode = 'auto'; st.follow = null; st.hero = null; st.cue = null; st.dwell = 99; st.arrived = true; st.wide = false; st.clock = 0; st.nextHero = SHOT.heroDelay;
    st.cutAt = 0; st.cutting = false; st.pick = 0; st.label = T.shot.overview;
    st.fx = w.cx; st.fy = w.cy;
    cam.fit(w.size);
    st.tx = cam.x; st.ty = cam.y; st.tz = cam.zoom;
  }

  const addTo = (grid, x, y, v) => {
    const cx = Math.min(n - 1, Math.max(0, Math.floor(x / CELL))), cy = Math.min(n - 1, Math.max(0, Math.floor(y / CELL)));
    grid[cy * n + cx] += v;
  };
  const add = (x, y, v) => addTo(heat, x, y, v);
  const addPre = (x, y, v) => addTo(pre, x, y, v);

  // ── 景别与换场 ──
  const overview = () => Math.min(cam.vw, cam.vh) / (world.size * 1.02);
  // 横纵各算一次能容纳的倍率，取较小值：竖屏不裁左右，横屏不浪费横向空间。
  function bounds(points, cap = SHOT.max, pad = FRAME.pad) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of points) {
      const r = (p.radius || 0) * FRAME.body;
      x0 = Math.min(x0, p.x - r); x1 = Math.max(x1, p.x + r);
      y0 = Math.min(y0, p.y - r); y1 = Math.max(y1, p.y + r);
    }
    // HUD 上沿与底部控制条不是战场；横屏短边尤其要扣掉它们，再把主体放在可用区中心。
    const top = Math.min(cam.vh / 4, cam.vw >= FRAME.desktopWidth ? FRAME.desktopTop : FRAME.top);
    const bottom = Math.min(cam.vh / 4, cam.vh > cam.vw ? FRAME.portraitBottom : FRAME.bottom);
    const z = Math.min(cap, cam.vw * FRAME.width / Math.max(FRAME.minSpan, x1 - x0 + pad * 2),
      (cam.vh - top - bottom) * FRAME.height / Math.max(FRAME.minSpan, y1 - y0 + pad * 2));
    return { x: (x0 + x1) / 2, y: (y0 + y1) / 2 - (top - bottom) / (2 * z), z };
  }
  const isFar = (x, y) => Math.hypot(x - st.tx, y - st.ty) * st.tz > Math.max(cam.vw, cam.vh) * HOLD.far;
  const settled = (secs = HOLD.min) => st.arrived && st.dwell >= secs;
  function cut() { st.cutAt = st.clock; st.arrived = false; st.dwell = 0; stableFor = 0; st.cutting = true; composition = null; heroPoints = null; }
  // 位置和景别都算换景；所有自主选点只在停稳后运行，连续追踪仍然保留。
  function aim(x, y, z, label) {
    if ((isFar(x, y) || Math.abs(Math.log(z / st.tz)) > FRAME.zoomChange) && !st.cutting) {
      if (!settled()) return false;
      cut();
    }
    composition = null;
    st.tx = x; st.ty = y; st.tz = z; st.label = label;
    return true;
  }

  // 选场和追踪分开：锁住的是主体，不是旧坐标；运镜途中只跟原主体，不重新挑热区。
  function aimFrame(f, label, cap = SHOT.max, pad = FRAME.pad) {
    if (!aim(f.x, f.y, f.z, label)) return false;
    composition = { points: f.points, cap, pad };
    return true;
  }
  function trackFrame() {
    if (!composition) return;
    const f = bounds(composition.points, composition.cap, composition.pad);
    st.tx = f.x; st.ty = f.y; st.tz = f.z;
  }

  function onEvents(events) {
    for (const e of events) {
      switch (e.t) {
        case 'hit': add(e.x, e.y, e.d * (e.u.isHome ? 0.06 : e.u.isStructure ? 0.04 : 0.02)); break;
        case 'death': add(e.u.x, e.u.y, e.u.isHome ? 400 : e.u.prod ? 60 : 2 + e.u.value * 0.12); break;
        case 'impact': add(e.x, e.y, 0.3); break;
        case 'fire': add(e.x, e.y, e.sup ? 12 : 0.5); break;
        case 'node': add(e.n.x, e.n.y, 6); break;
        case 'reinforce': add(e.x, e.y, 120); break;
        case 'exile': add(e.x, e.y, 300); break;
        case 'restored': add(e.x, e.y, 200); break;
      }
    }
  }

  function decay(simDt) {
    const k = Math.exp(-simDt / 5);
    for (let i = 0; i < heat.length; i++) heat[i] *= k;
  }

  // 一格连同周围八格的分数，避免战斗横跨格子边界时被低估。
  // 分数 = 衰减中的热度 + 此刻正在挨打的单位数（live） + 即将发生的热点预判（pre）
  function around(cx, cy) {
    let s = 0;
    for (let y = Math.max(0, cy - 1); y <= Math.min(n - 1, cy + 1); y++) for (let x = Math.max(0, cx - 1); x <= Math.min(n - 1, cx + 1); x++) {
      const i = y * n + x;
      s += (heat[i] + live[i] * SHOT.liveWeight + pre[i]) * (x === cx && y === cy ? 1 : 0.5);
    }
    return s;
  }
  function liveAround(cx, cy) {
    let s = 0;
    for (let y = Math.max(0, cy - 1); y <= Math.min(n - 1, cy + 1); y++) for (let x = Math.max(0, cx - 1); x <= Math.min(n - 1, cx + 1); x++) s += live[y * n + x];
    return s;
  }
  function preAround(cx, cy) {
    let s = 0;
    for (let y = Math.max(0, cy - 1); y <= Math.min(n - 1, cy + 1); y++) for (let x = Math.max(0, cx - 1); x <= Math.min(n - 1, cx + 1); x++) {
      s += pre[y * n + x] * (x === cx && y === cy ? 1 : 0.5);
    }
    return s;
  }
  function countLive() {
    live.fill(0);
    for (const u of world.units) {
      if (!u.alive || world.time - u.lastHit > 3) continue;
      const cx = Math.min(n - 1, Math.max(0, Math.floor(u.x / CELL))), cy = Math.min(n - 1, Math.max(0, Math.floor(u.y / CELL)));
      live[cy * n + cx] += u.isStructure ? 0.5 : 1;
    }
  }

  // 提前预判即将爆发的热点：向 pre 网格注入预告热度，并挑出最值得抢先切镜的高优先级事件（cue）
  function anticipate() {
    pre.fill(0);
    let bestCue = null;
    const wantCue = (key, priority, hold, x, y, zoom, u, t, label) => {
      if ((cueCd.get(key) || 0) > st.clock) return;
      if (!bestCue || priority > bestCue.priority) bestCue = { key, priority, hold, x, y, zoom, u, t, label };
    };

    // 1. 旗舰主炮蓄力预判 & 旗舰即将下水
    for (const u of world.units) {
      if (!u.alive || u.building) continue;
      if (u.mounts) {
        for (let i = 0; i < u.mounts.length; i++) {
          const m = u.mounts[i];
          if (!m.w.super || !m.tgt || !m.tgt.alive || m.cd > 2.6) continue;
          const d = Math.hypot(m.tgt.x - u.x, m.tgt.y - u.y) - (m.tgt.radius || 0);
          if (d > m.w.range * 1.05) continue;
          const urg = 1 - Math.max(0, m.cd) / 2.6;
          addPre(u.x, u.y, 45 + 85 * urg);
          addPre(m.tgt.x, m.tgt.y, 35 + 65 * urg);
          wantCue(`sup:${u.id}`, 100 + urg * 20, 3.4, u.x, u.y, 0.84, u, m.tgt, T.shot.hero(tr(u.def.name)));
        }
      }
      if (u.prod && !world.finale) {
        for (const s of u.prod.slots) {
          if (s.hull && s.progress >= 0.88 && UNIT_DEFS[s.hull]?.limit === 1) addPre(u.x, u.y, 40);
        }
      }
    }

    // 2. 超级弹体（灭世鱼雷 / 新星炮弹）即将命中
    for (const p of world.projectiles) {
      if (!p.alive || !p.w.super || !p.tgt || !p.tgt.alive) continue;
      const d = Math.hypot(p.tgt.x - p.x, p.tgt.y - p.y);
      const spd = Math.max(120, Math.hypot(p.vx, p.vy));
      const eta = d / spd;
      if (eta <= 2.8) {
        addPre(p.tgt.x, p.tgt.y, 90 + (1 - eta / 2.8) * 70);
        wantCue(`proj:${p.id}`, 96, 2.8, p.tgt.x, p.tgt.y, 0.78, p.tgt, null, T.shot.battle);
      }
    }

    // 3. 母星濒危、流亡复国/覆灭、增援即将跃迁抵达
    const rc = world.cfg.reinforce, cond = world.reinforce?.cond;
    for (const F of world.factions) {
      if (!F.alive) continue;
      if (F.home && F.home.alive && F.home.hp < F.home.maxHp * 0.28 && world.time - F.home.lastHit < 5) {
        addPre(F.home.x, F.home.y, 220);
        wantCue(`home:${F.idx}`, 130, 4.0, F.home.x, F.home.y, 0.65, F.home, null, T.shot.battle);
      }
      if (F.exile && !F.exile.failed) {
        const X = F.exile, h = F.body;
        const nearRestore = X.progress >= 0.68;
        const nearFall = X.until - world.time <= 6 && X.progress <= 0.15;
        if (nearRestore || nearFall || X.contested) {
          addPre(h.x, h.y, nearRestore || nearFall ? 160 : 80);
          if (X.progress >= 0.78 || (X.until - world.time <= 4 && X.progress <= 0.15)) {
            wantCue(`exile:${F.idx}`, 118, 4.0, h.x, h.y, 0.65, null, null, T.shot.battle);
          }
        }
      }
      if (rc && cond && !F.reinforce.done && F.reinforce.since >= 0) {
        const left = (cond.hold || 0) - (world.time - F.reinforce.since);
        if (left <= 3.5) {
          const dx = F.home.x - world.cx, dy = F.home.y - world.cy, d = Math.hypot(dx, dy) || 1;
          const wx = F.home.x + (dx / d) * rc.spawnDist, wy = F.home.y + (dy / d) * rc.spawnDist;
          addPre(wx, wy, 130);
          wantCue(`reinf:${F.idx}`, 108, 3.8, wx, wy, 0.62, null, null, T.shot.battle);
        }
      }
    }

    // 终局决战打响：拉到全局看一眼全场（每局一次）
    if (world.finale && !cueCd.has('finale')) wantCue('finale', 150, 4.5, world.cx, world.cy, overview(), null, null, T.shot.finale);

    // 4. 编队逼近敌方母星/设施，以及两支敌对编队即将正面接战
    const act = [];
    for (const sq of world.squads) {
      if (sq.dead || !sq.members.length || sq.str < 60) continue;
      act.push(sq);
      const u = sq.order?.unit;
      if (u && u.alive && u.f !== sq.f) {
        const d = Math.hypot(u.x - sq.cx, u.y - sq.cy);
        if (d < 1650) {
          const mult = u.isHome ? 2.4 : u.prod ? 1.5 : 1.15;
          addPre(sq.cx * 0.4 + u.x * 0.6, sq.cy * 0.4 + u.y * 0.6, Math.min(90, sq.str * 0.04) * mult * (1 - d / 1650));
        }
      }
    }
    for (let i = 0; i < act.length; i++) {
      const a = act[i];
      for (let j = i + 1; j < act.length; j++) {
        const b = act[j];
        if (a.f === b.f) continue;
        const d = Math.hypot(b.cx - a.cx, b.cy - a.cy);
        if (d < 1550) {
          const tot = a.str + b.str || 1;
          addPre((a.cx * a.str + b.cx * b.str) / tot, (a.cy * a.str + b.cy * b.str) / tot, Math.min(95, Math.min(a.str, b.str) * 0.06) * (1 - d / 1550));
        }
      }
    }

    // 5. 高价值战略节点激烈争夺或即将易手
    for (const nd of world.nodes) {
      const hi = nd.type.structure || (nd.type.income || 0) > 1.1 ? 1.8 : 1;
      if (nd.contested) addPre(nd.x, nd.y, 35 * hi);
      else if (nd.progress >= 0.72) addPre(nd.x, nd.y, 28 * hi);
    }

    return bestCue;
  }

  function trackCue() {
    const c = st.cue;
    if (!c) return false;
    let x = c.x, y = c.y, z = c.zoom;
    if (c.key === 'finale') z = overview();
    else {
      // 一个预告镜头只选一次主体；途中不因目标阵亡或局部权重变化换到另一团。
      if (!c.points) {
        c.points = [c.u?.alive ? c.u : { x: c.x, y: c.y }];
        if (c.t?.alive) c.points.push(c.t);
        // 母星、弹着点和增援带上附近交火；主炮同时包含发射者与目标。
        if (!c.t) {
          const f = frame(c.points[0].x, c.points[0].y, SHOT.cluster);
          if (f) c.points.push(...f.points);
        }
      }
      ({ x, y, z } = bounds(c.points, c.zoom));
    }
    st.tx = x; st.ty = y; st.tz = z;
    st.fx = x; st.fy = y;
    st.label = c.label;
    return true;
  }

  // 取景：按邻域价值挑出关注点附近的主交火团，再用包围框取中心。
  // 只纳入同一交火团与其射击目标；团内不再丢弃边缘三成舰船，避免窄屏裁掉交战一方。
  function frame(x, y, r) {
    const pts = [];
    let hero = null, hs = 0;
    for (const u of world.units) {
      if (!u.alive) continue;
      const dx = u.x - x, dy = u.y - y;
      if (dx * dx + dy * dy > r * r) continue;
      const hot = world.time - u.lastHit < 3;
      pts.push({ u, hot, w: (hot ? 3 : 1) * (u.isStructure ? 0.5 : 1) * (4 + (u.value || 0) * 0.05) });
    }
    if (!pts.length) return null;
    const hot = pts.filter((p) => p.hot);
    const firing = hot.length >= SHOT.minFight;
    let use = firing ? hot : pts;
    // 关注区里可能有两处分开的交火：取加权邻居最多的那个单位为种子，只框它所在的那一团，
    // 否则重心会落在两团之间的空地上
    const R2 = SHOT.cluster * SHOT.cluster;
    let seed = use[0], best = -1;
    for (const a of use) {
      let s = 0;
      for (const b of use) { const dx = a.u.x - b.u.x, dy = a.u.y - b.u.y; if (dx * dx + dy * dy < R2) s += b.w; }
      if (s > best) { best = s; seed = a; }
    }
    // 连通扩展能框住会战，不把大阵型强行截成固定半径的小团。
    const group = [seed], seen = new Set([seed]);
    for (let i = 0; i < group.length; i++) for (const p of use) {
      if (!seen.has(p) && Math.hypot(p.u.x - group[i].u.x, p.u.y - group[i].u.y) <= SHOT.cluster) { seen.add(p); group.push(p); }
    }
    const points = group.map((p) => p.u), ids = new Set(points);
    for (const p of group) {
      const u = p.u;
      if (u.cls === 'L' && p.hot) { const s = u.value + u.kills * 20; if (s > hs) { hs = s; hero = u; } }
      for (const m of u.mounts || []) if (m.tgt?.alive && !ids.has(m.tgt) && Math.hypot(m.tgt.x - u.x, m.tgt.y - u.y) <= SHOT.search) {
        ids.add(m.tgt); points.push(m.tgt);
      }
    }
    return { ...bounds(points), points, hero, firing: firing && group.length >= SHOT.minFight };
  }

  // 没仗打（或只有零星几艘在互射）：跟最大的那支在途编队——离目的地不远就把目的地一起框进来，越近越拉近；
  // 实在没有编队就看全局。换不过去（还没停够）返回 false
  const dest = { x: 0, y: 0 };
  function lull() {
    let sq = null;
    for (const s of world.squads) if (s.role === 'strike' && !s.dead && s.members.length && (!sq || s.str > sq.str)) sq = s;
    if (marchSq && marchSq.role === 'strike' && !marchSq.dead && marchSq.members.length && (!sq || sq.str < marchSq.str * PICK.fleetRatio || !settled(PICK.fleetHold))) sq = marchSq;
    if (sq) {
      const points = sq.members.filter((u) => u.alive);
      if (!points.length) points.push({ x: sq.cx, y: sq.cy });
      if (sq.order) {
        orderPoint(sq, dest);
        const d = Math.hypot(dest.x - sq.cx, dest.y - sq.cy);
        if (d < WIDE.march) points.push({ x: dest.x, y: dest.y });
      }
      const f = bounds(points, SHOT.cruise);
      if (!aimFrame({ ...f, points }, T.shot.fleet, SHOT.cruise)) return false;
      marchSq = sq; st.fx = sq.cx; st.fy = sq.cy;
    } else if (!aim(world.cx, world.cy, overview(), T.shot.overview)) return false;
    st.hero = null;
    return true;
  }

  // 同时在打的几条战线：以最热的一格为首，再找远离它、热度够、确实在交火的格子；不足两处返回 null
  function fronts(best, bs, cand) {
    const n0 = best % n, m0 = Math.floor(best / n);
    if (liveAround(n0, m0) < WIDE.live) return null;
    const k = st.wide ? WIDE.leave : WIDE.enter;
    const list = [{ cx: n0, cy: m0, s: bs }];
    cand.sort((a, b) => b.s - a.s);
    for (const c of cand) {
      if (list.length >= WIDE.max || c.s < bs * k) break;
      const cx = c.i % n, cy = Math.floor(c.i / n);
      if (list.some((f) => Math.max(Math.abs(f.cx - cx), Math.abs(f.cy - cy)) < WIDE.gap)) continue;
      if (liveAround(cx, cy) < WIDE.live) continue;
      list.push({ cx, cy, s: c.s });
    }
    return list.length >= 2 ? list.map((f) => ({ x: (f.cx + 0.5) * CELL, y: (f.cy + 0.5) * CELL, s: f.s })) : null;
  }
  // 全景按各条真实交火团的包围框取景，不以网格中心和热度重心代替战场边界。
  function wideFrame(fs) {
    const points = [];
    for (const f of fs) {
      const local = frame(f.x, f.y, SHOT.search);
      if (local) points.push(...local.points);
      else points.push(f);
    }
    return { ...bounds(points, SHOT.min, WIDE.pad), points };
  }
  function aimWide(fs) {
    const f = wideFrame(fs);
    aimFrame(f, T.shot.fronts, SHOT.min, WIDE.pad);
  }

  function trackHero() {
    const u = st.hero;
    if (!u?.alive) return;
    if (!heroPoints || heroPoints[0] !== u) {
      heroPoints = [u];
      for (const m of u.mounts || []) if (m.tgt?.alive && Math.hypot(m.tgt.x - u.x, m.tgt.y - u.y) <= SHOT.search) heroPoints.push(m.tgt);
    }
    const f = bounds(heroPoints, SHOT.hero);
    st.tx = f.x; st.ty = f.y; st.tz = f.z;
  }

  function think(realDt) {
    st.pick -= realDt;
    if (st.pick > 0) return;
    st.pick = PICK.every;
    st.cutting = false;

    // 所有选场路径（包括近处预判、特写与结算）共用停稳锁；运镜途中不抢镜。
    if (!settled()) return;

    // 终局：定格在最后倒下的母星
    if (world.over) {
      st.cue = null; st.hero = null; st.wide = false;
      const loser = world.factions.filter((F) => !F.alive).sort((a, b) => b.diedAt - a.diedAt)[0];
      if (loser) { const f = bounds([loser.home], SHOT.cruise); aim(f.x, f.y, f.z, T.shot.finale); }
      return;
    }

    countLive();
    const bestCue = anticipate();

    // 高优先级预判事件：到位后停够 hold 秒才结束；附近新事件也不绕过停稳锁。
    if (st.cue && settled(st.cue.hold)) st.cue = null;
    if (st.wide && !settled(WIDE.hold)) return;
    if (bestCue && (!st.cue || bestCue.priority > st.cue.priority + 15) && settled()) {
      st.cue = { ...bestCue };
      cueCd.set(bestCue.key, st.clock + 12);
      st.hero = null;
      st.wide = false;
      cut();
    }
    if (trackCue()) return;

    let best = -1, bs = 0;
    const cand = [];
    for (let cy = 0; cy < n; cy++) for (let cx = 0; cx < n; cx++) {
      const i = cy * n + cx;
      if (heat[i] < 0.5 && !live[i] && pre[i] < 1) continue;
      const s = around(cx, cy);
      cand.push({ i, s });
      if (s > bs) { bs = s; best = i; }
    }
    if (best < 0 || bs < 4) { if (lull()) st.wide = false; return; }

    const bx = ((best % n) + 0.5) * CELL, by = (Math.floor(best / n) + 0.5) * CELL;

    // 几处同时开打：先给全景交代局势；太远看不清时，短暂总览后留出一段局部细看时间
    const fs = fronts(best, bs, cand);
    if (st.wide) {
      if (fs && !(wideFrame(fs).z < WIDE.readable && settled(WIDE.glance))) { aimWide(fs); return; }
      nextWide = st.clock + WIDE.detail;
      if (!settled(WIDE.hold)) return;
      st.wide = false;
      st.fx = bx; st.fy = by; st.hero = null; st.nextHero = st.clock + SHOT.heroDelay;
      cut();
    } else if (fs && st.clock >= nextWide && settled()) {
      st.wide = true; st.hero = null;
      cut();
      aimWide(fs);
      return;
    }

    const curCx = Math.floor(st.fx / CELL), curCy = Math.floor(st.fy / CELL);
    const inBounds = curCx >= 0 && curCy >= 0 && curCx < n && curCy < n;
    const cur = inBounds ? around(curCx, curCy) : 0;
    const moved = Math.hypot(bx - st.fx, by - st.fy) > CELL * 1.6;
    const bestPre = preAround(best % n, Math.floor(best / n));
    // 换场条件（都要求当前镜头已到位并停够）：别处明显更激烈；或者这里已冷下来而别处正在交火/即将接战
    const cold = inBounds && liveAround(curCx, curCy) < 1 && preAround(curCx, curCy) < 15 &&
      (liveAround(best % n, Math.floor(best / n)) >= 2 || bestPre >= 24);
    if (moved && settled() && (visited.get(best) || 0) <= st.clock && ((bs > cur * PICK.stronger + PICK.extra && st.dwell > PICK.hold) || cur < 3 || cold || (st.dwell > PICK.tour && bs > cur * 0.9))) {
      if (inBounds) visited.set(curCy * n + curCx, st.clock + PICK.revisit);
      st.fx = bx; st.fy = by; st.hero = null; st.nextHero = st.clock + SHOT.heroDelay;
      cut();
    } else if (!moved) { st.fx += (bx - st.fx) * 0.3; st.fy += (by - st.fy) * 0.3; }

    const f = frame(st.fx, st.fy, SHOT.search);
    if (!f) return;
    const fCx = Math.floor(st.fx / CELL), fCy = Math.floor(st.fy / CELL);
    const preHot = fCx >= 0 && fCy >= 0 && fCx < n && fCy < n && preAround(fCx, fCy) >= 18;
    if (!f.firing && !preHot && !st.hero) { lull(); return; }
    // 特写：隔一阵挑一艘正在交战的主力舰拉近，到位后看 heroFor 秒
    if (st.hero && (!st.hero.alive || settled(SHOT.heroFor))) { st.hero = null; st.nextHero = st.clock + SHOT.heroEvery; cut(); }
    if (!st.hero && f.hero && st.clock > st.nextHero && settled()) { st.hero = f.hero; cut(); }
    if (st.hero) { trackHero(); st.label = T.shot.hero(tr(st.hero.def.name)); return; }
    // 小规模交火自然拉近，会战按完整交火团退远；缩放无硬下限。
    aimFrame(f, T.shot.battle);
  }

  function update(realDt, simDt) {
    if (!world) return;
    st.clock += realDt;
    if (simDt > 0) decay(simDt);
    cam.shake *= Math.exp(-realDt * 6);
    if (cam.shake < 0.2) cam.shake = 0;

    if (st.mode === 'follow') {
      // 跟随的舰船没了：镜头留在原地转为自由镜头。跟随是观众自己点的，不替他切回导演镜头（按 A 才回）
      if (!st.follow || !st.follow.alive) { st.follow = null; st.mode = 'manual'; return; }
      const k = 1 - Math.exp(-realDt * 8);
      cam.x += (st.follow.x - cam.x) * k;
      cam.y += (st.follow.y - cam.y) * k;
      return;
    }
    if (st.mode !== 'auto') return;
    think(realDt);
    if (st.cue) trackCue();
    else if (st.hero && st.hero.alive) trackHero();
    else trackFrame();
    // 连续稳定才计停留；目标又跑远、缩放未到位时重新等，绝不靠超时假装到位。
    const near = Math.hypot(st.tx - cam.x, st.ty - cam.y) * cam.zoom < Math.min(cam.vw, cam.vh) * HOLD.near && Math.abs(Math.log(st.tz / cam.zoom)) < HOLD.zoomTol;
    if (!near) { stableFor = 0; st.arrived = false; st.dwell = 0; }
    else if (!st.arrived) { stableFor += realDt; if (stableFor >= HOLD.stable) st.arrived = true; }
    else st.dwell += realDt;
    // 远距离换场用更快的缓动，近处微调则慢慢跟
    const far = Math.hypot(st.tx - cam.x, st.ty - cam.y) * cam.zoom > Math.max(cam.vw, cam.vh) * MOTION.far;
    // 追踪同一主体按模拟流速跟上；无主体的全局镜头仍缓慢运镜。
    const tracking = st.cue || st.hero || composition;
    const dt = Math.max(realDt, simDt / (tracking ? 1 : MOTION.simScale));
    const k = 1 - Math.exp(-dt * (far ? MOTION.travel : MOTION.track));
    cam.x += (st.tx - cam.x) * k;
    cam.y += (st.ty - cam.y) * k;
    cam.zoom *= Math.pow(st.tz / cam.zoom, 1 - Math.exp(-dt * MOTION.zoom));
  }

  return {
    state: st, setWorld, onEvents, update,
    setAuto() {
      if (st.mode === 'auto') return;
      st.mode = 'auto'; st.follow = null; st.hero = null; st.cue = null; st.wide = false; st.pick = 0;
      st.tx = cam.x; st.ty = cam.y; st.tz = cam.zoom; st.fx = cam.x; st.fy = cam.y;
      st.dwell = HOLD.min; st.arrived = true; stableFor = 0; composition = null;
    },
    setManual() { st.mode = 'manual'; st.follow = null; st.hero = null; st.cue = null; composition = null; },
    followUnit(u) { st.mode = 'follow'; st.follow = u; st.hero = null; st.cue = null; composition = null; if (cam.zoom < 0.7) cam.zoom = 0.9; },
    get followed() { return st.mode === 'follow' ? st.follow : st.mode === 'auto' ? (st.cue?.u?.alive ? st.cue.u : st.hero) : null; },
  };
}
