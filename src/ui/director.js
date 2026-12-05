// 导演镜头：按「热度」自动把镜头带到最值得看的地方；玩家一动手就让出控制权。
// mode：auto 导演 / manual 自由 / follow 跟随单舰
import { T } from './i18n.js';
import { tr } from '../i18n/lang.js';

const CELL = 600;
// 导演取景参数：选点权重、取景团半径与下限、缩放范围（每个世界单位多少屏幕像素）、特写节奏
const SHOT = { minFight: 3, liveWeight: 4, cluster: 520, minSpread: 260, min: 0.42, max: 1.05, cruise: 0.6, hero: 1.2, heroEvery: 7, heroFor: 7 };

export function createDirector(cam) {
  let world = null, n = 0, heat = null, live = null;
  const st = {
    mode: 'auto', follow: null,
    fx: 0, fy: 0,            // 当前关注点
    dwell: 0,                // 在当前关注点停留的现实秒数
    tx: 0, ty: 0, tz: 0.2,   // 镜头目标
    hero: null, heroUntil: 0, nextHero: 8,
    pick: 0, clock: 0, label: '',
  };

  function setWorld(w) {
    world = w;
    n = Math.ceil(w.size / CELL);
    heat = new Float32Array(n * n);
    live = new Float32Array(n * n);
    st.mode = 'auto'; st.follow = null; st.hero = null; st.dwell = 99; st.clock = 0; st.nextHero = 8;
    st.fx = w.cx; st.fy = w.cy;
    cam.fit(w.size);
    st.tx = cam.x; st.ty = cam.y; st.tz = cam.zoom;
  }

  const add = (x, y, v) => {
    const cx = Math.min(n - 1, Math.max(0, Math.floor(x / CELL))), cy = Math.min(n - 1, Math.max(0, Math.floor(y / CELL)));
    heat[cy * n + cx] += v;
  };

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
  // 分数 = 衰减中的热度 + 此刻正在挨打的单位数（live，每次选点前重算），后者让镜头不会守着已经打完的地方
  function around(cx, cy) {
    let s = 0;
    for (let y = Math.max(0, cy - 1); y <= Math.min(n - 1, cy + 1); y++) for (let x = Math.max(0, cx - 1); x <= Math.min(n - 1, cx + 1); x++) {
      const i = y * n + x;
      s += (heat[i] + live[i] * SHOT.liveWeight) * (x === cx && y === cy ? 1 : 0.5);
    }
    return s;
  }
  function liveAround(cx, cy) {
    let s = 0;
    for (let y = Math.max(0, cy - 1); y <= Math.min(n - 1, cy + 1); y++) for (let x = Math.max(0, cx - 1); x <= Math.min(n - 1, cx + 1); x++) s += live[y * n + x];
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

  // 取景：只围住关注点附近「正在交火」的单位（近 3 秒挨过打），按价值加权取重心，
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
      const loser = world.factions.filter((F) => !F.alive).sort((a, b) => b.diedAt - a.diedAt)[0];
      if (loser) { st.tx = loser.home.x; st.ty = loser.home.y; st.tz = 0.55; st.label = T.shot.finale; }
      return;
    }

    countLive();
    let best = -1, bs = 0;
    for (let cy = 0; cy < n; cy++) for (let cx = 0; cx < n; cx++) {
      if (heat[cy * n + cx] < 0.5 && !live[cy * n + cx]) continue;
      const s = around(cx, cy);
      if (s > bs) { bs = s; best = cy * n + cx; }
    }
    const curCx = Math.floor(st.fx / CELL), curCy = Math.floor(st.fy / CELL);
    const cur = curCx >= 0 && curCy >= 0 && curCx < n && curCy < n ? around(curCx, curCy) : 0;

    if (best < 0 || bs < 4) { lull(); return; }

    const bx = ((best % n) + 0.5) * CELL, by = (Math.floor(best / n) + 0.5) * CELL;
    const moved = Math.hypot(bx - st.fx, by - st.fy) > CELL * 1.6;
    // 换场条件：别处明显更激烈且已停留够久；或者这里已经冷下来
    // 这里已经没人挨打、别处正在打：稍等一下就切过去
    const cold = curCx >= 0 && curCy >= 0 && curCx < n && curCy < n && liveAround(curCx, curCy) < 1 && liveAround(best % n, Math.floor(best / n)) >= 2;
    if (moved && ((bs > cur * 1.6 + 6 && st.dwell > 5) || cur < 3 || (cold && st.dwell > 1.5) || (st.dwell > 16 && bs > cur * 0.9))) {
      st.fx = bx; st.fy = by; st.dwell = 0; st.hero = null; st.nextHero = st.clock + 6;
    } else if (!moved) { st.fx += (bx - st.fx) * 0.3; st.fy += (by - st.fy) * 0.3; }

    const f = frame(st.fx, st.fy, 1300);
    if (!f) return;
    if (!f.firing && !st.hero) { lull(); return; }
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
    if (st.hero && st.hero.alive) { st.tx = st.hero.x; st.ty = st.hero.y; }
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
    setManual() { st.mode = 'manual'; st.follow = null; st.hero = null; },
    followUnit(u) { st.mode = 'follow'; st.follow = u; st.hero = null; if (cam.zoom < 0.7) cam.zoom = 0.9; },
    get followed() { return st.mode === 'follow' ? st.follow : st.mode === 'auto' ? st.hero : null; },
  };
}
