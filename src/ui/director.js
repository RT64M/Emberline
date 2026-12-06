// 导演镜头：按「过去热度 + 实时交火 + 提前预判」自动把镜头带到最值得看的地方；玩家一动手就让出控制权。
// mode：auto 导演 / manual 自由 / follow 跟随单舰
import { UNIT_DEFS } from '../data/index.js';
import { T } from './i18n.js';
import { tr } from '../i18n/lang.js';

const CELL = 600;
// 导演取景参数：选点权重、取景团半径与下限、缩放范围（每个世界单位多少屏幕像素）、特写节奏
const SHOT = { minFight: 3, liveWeight: 4, cluster: 520, minSpread: 260, min: 0.42, max: 1.05, cruise: 0.6, hero: 1.2, heroEvery: 7, heroFor: 7 };

export function createDirector(cam) {
  let world = null, n = 0, heat = null, live = null, pre = null;
  const cueCd = new Map();
  const st = {
    mode: 'auto', follow: null,
    fx: 0, fy: 0,            // 当前关注点
    dwell: 0,                // 在当前关注点停留的现实秒数
    tx: 0, ty: 0, tz: 0.2,   // 镜头目标
    hero: null, heroUntil: 0, nextHero: 8,
    cue: null,               // 高优先级预判镜头（主炮蓄力、母星濒危、增援跃迁、复国等）
    pick: 0, clock: 0, label: '',
  };

  function setWorld(w) {
    world = w;
    n = Math.ceil(w.size / CELL);
    heat = new Float32Array(n * n);
    live = new Float32Array(n * n);
    pre = new Float32Array(n * n);
    cueCd.clear();
    st.mode = 'auto'; st.follow = null; st.hero = null; st.cue = null; st.dwell = 99; st.clock = 0; st.nextHero = 8;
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
    if (c.u && c.u.alive) {
      x = c.u.x; y = c.u.y;
      if (c.t && c.t.alive) {
        const d = Math.hypot(c.t.x - x, c.t.y - y);
        if (d < 1600) {
          x = x * 0.55 + c.t.x * 0.45;
          y = y * 0.55 + c.t.y * 0.45;
          z = Math.min(SHOT.max, Math.max(SHOT.min, Math.min(cam.vw, cam.vh) / (d + 520)));
        }
      }
    }
    st.tx = x; st.ty = y; st.tz = z;
    st.fx = x; st.fy = y;
    st.label = c.label;
    return true;
  }

  // 取景：围住关注点附近正在交火（或即将交火）的单位，按价值加权取重心，
  // 半径取七成单位所在的距离，免得一两艘掉队的船把镜头拉远成一片空域。
  function frame(x, y, r) {
    const pts = [];
    let hero = null, hs = 0;
    for (const u of world.units) {
      if (!u.alive) continue;
      const dx = u.x - x, dy = u.y - y;
      if (dx * dx + dy * dy > r * r) continue;
      const hot = world.time - u.lastHit < 3;
      pts.push({ u, hot, w: (hot ? 3 : 1) * (u.isStructure ? 0.5 : 1) * (4 + (u.value || 0) * 0.05) });
      if (u.cls === 'L' && hot) { const s = u.value + u.kills * 20; if (s > hs) { hs = s; hero = u; } }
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
    use = use.filter((p) => { const dx = p.u.x - seed.u.x, dy = p.u.y - seed.u.y; return dx * dx + dy * dy < R2 * 2.25; });
    let sw = 0, cx = 0, cy = 0;
    for (const p of use) { sw += p.w; cx += p.u.x * p.w; cy += p.u.y * p.w; }
    cx /= sw; cy /= sw;
    const ds = use.map((p) => Math.hypot(p.u.x - cx, p.u.y - cy)).sort((a, b) => a - b);
    const spread = ds[Math.min(ds.length - 1, Math.floor(ds.length * 0.7))];
    return { x: cx, y: cy, r: Math.max(spread, SHOT.minSpread), hero, firing: firing && use.length >= SHOT.minFight };
  }

  // 没仗打（或只有零星几艘在互射）：跟最大的那支在途编队，实在没有就看全局
  function lull() {
    let sq = null;
    for (const s of world.squads) if (s.role === 'strike' && !s.dead && s.members.length && (!sq || s.str > sq.str)) sq = s;
    if (sq) { st.tx = sq.cx; st.ty = sq.cy; st.tz = SHOT.cruise; st.fx = sq.cx; st.fy = sq.cy; st.label = T.shot.fleet; }
    else { st.tx = world.cx; st.ty = world.cy; st.tz = Math.min(cam.vw, cam.vh) / world.size; st.label = T.shot.overview; }
    st.hero = null;
  }

  function think(realDt) {
    st.pick -= realDt;
    if (st.pick > 0) return;
    st.pick = 0.25;

    // 终局：定格在最后倒下的母星
    if (world.over) {
      st.cue = null;
      const loser = world.factions.filter((F) => !F.alive).sort((a, b) => b.diedAt - a.diedAt)[0];
      if (loser) { st.tx = loser.home.x; st.ty = loser.home.y; st.tz = 0.55; st.label = T.shot.finale; }
      return;
    }

    countLive();
    const bestCue = anticipate();

    // 高优先级预判事件：抢在爆发前就位并停留几秒
    if (st.cue && st.clock >= st.cue.until) st.cue = null;
    if (bestCue && (!st.cue || bestCue.priority > st.cue.priority + 15)) {
      st.cue = { ...bestCue, until: st.clock + bestCue.hold };
      cueCd.set(bestCue.key, st.clock + 12);
      st.hero = null;
      st.dwell = 0;
    }
    if (trackCue()) return;

    let best = -1, bs = 0;
    for (let cy = 0; cy < n; cy++) for (let cx = 0; cx < n; cx++) {
      const i = cy * n + cx;
      if (heat[i] < 0.5 && !live[i] && pre[i] < 1) continue;
      const s = around(cx, cy);
      if (s > bs) { bs = s; best = i; }
    }
    const curCx = Math.floor(st.fx / CELL), curCy = Math.floor(st.fy / CELL);
    const inBounds = curCx >= 0 && curCy >= 0 && curCx < n && curCy < n;
    const cur = inBounds ? around(curCx, curCy) : 0;

    if (best < 0 || bs < 4) { lull(); return; }

    const bx = ((best % n) + 0.5) * CELL, by = (Math.floor(best / n) + 0.5) * CELL;
    const moved = Math.hypot(bx - st.fx, by - st.fy) > CELL * 1.6;
    const bestPre = preAround(best % n, Math.floor(best / n));
    // 换场条件：别处明显更激烈且已停留够久；或者这里已冷下来而别处正在交火/即将接战
    const cold = inBounds && liveAround(curCx, curCy) < 1 && preAround(curCx, curCy) < 15 &&
      (liveAround(best % n, Math.floor(best / n)) >= 2 || bestPre >= 24);
    if (moved && ((bs > cur * 1.6 + 6 && st.dwell > 5) || cur < 3 || (cold && st.dwell > 1.5) || (st.dwell > 16 && bs > cur * 0.9))) {
      st.fx = bx; st.fy = by; st.dwell = 0; st.hero = null; st.nextHero = st.clock + 6;
    } else if (!moved) { st.fx += (bx - st.fx) * 0.3; st.fy += (by - st.fy) * 0.3; }

    const f = frame(st.fx, st.fy, 1300);
    if (!f) return;
    const fCx = Math.floor(st.fx / CELL), fCy = Math.floor(st.fy / CELL);
    const preHot = fCx >= 0 && fCy >= 0 && fCx < n && fCy < n && preAround(fCx, fCy) >= 18;
    if (!f.firing && !preHot && !st.hero) { lull(); return; }
    // 特写：隔一阵挑一艘正在交战的主力舰拉近看几秒
    if (st.hero && (!st.hero.alive || st.clock > st.heroUntil)) { st.hero = null; st.nextHero = st.clock + SHOT.heroEvery; }
    if (!st.hero && f.hero && st.clock > st.nextHero) { st.hero = f.hero; st.heroUntil = st.clock + SHOT.heroFor; }
    if (st.hero) { st.tx = st.hero.x; st.ty = st.hero.y; st.tz = SHOT.hero; st.label = T.shot.hero(tr(st.hero.def.name)); return; }
    st.tx = f.x; st.ty = f.y;
    // 框住交火圈再留一点边；最远也只拉到能看清舰形的距离
    st.tz = Math.min(SHOT.max, Math.max(SHOT.min, Math.min(cam.vw, cam.vh) / (2 * (f.r + 220))));
    st.label = T.shot.battle;
  }

  function update(realDt, simDt) {
    if (!world) return;
    st.clock += realDt;
    st.dwell += realDt;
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
    else if (st.hero && st.hero.alive) { st.tx = st.hero.x; st.ty = st.hero.y; }
    // 远距离换场用更快的缓动，近处微调则慢慢跟
    const far = Math.hypot(st.tx - cam.x, st.ty - cam.y) * cam.zoom > Math.max(cam.vw, cam.vh) * 0.9;
    // 高流速下战场变化也快：缓动按「现实时间」和「三分之一模拟时间」中较大的那个走，免得镜头跟不上
    const dt = Math.max(realDt, simDt / 3);
    const k = 1 - Math.exp(-dt * (far ? 3.2 : 1.8));
    cam.x += (st.tx - cam.x) * k;
    cam.y += (st.ty - cam.y) * k;
    cam.zoom *= Math.pow(st.tz / cam.zoom, 1 - Math.exp(-dt * 1.4));
  }

  return {
    state: st, setWorld, onEvents, update,
    setAuto() { st.mode = 'auto'; st.follow = null; st.pick = 0; st.dwell = 99; },
    setManual() { st.mode = 'manual'; st.follow = null; st.hero = null; st.cue = null; },
    followUnit(u) { st.mode = 'follow'; st.follow = u; st.hero = null; st.cue = null; if (cam.zoom < 0.7) cam.zoom = 0.9; },
    get followed() { return st.mode === 'follow' ? st.follow : st.mode === 'auto' ? (st.cue?.u?.alive ? st.cue.u : st.hero) : null; },
  };
}
