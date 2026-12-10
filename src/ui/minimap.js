// 小地图：全局态势、谁在打谁、当前镜头范围；点击或拖动可移动镜头。
import { COMET } from '../render/comet.js';
// 档位标记：小型三角、中型矩形、大型五边形、主力六边形、旗舰圆形，一眼分出编队成色。新档位在这里加一项（键名同 data/tiers.js）。
const ngon = (n, r) => (ctx, x, y) => {
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (i / n) * Math.PI * 2;
    i ? ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r) : ctx.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  ctx.fill();
};
const TIER_MARK = {
  small: ngon(3, 2.6),
  medium: (ctx, x, y) => ctx.fillRect(x - 2.5, y - 1.8, 5, 3.6),
  large: ngon(5, 4.2),
  capital: ngon(6, 5),
  flagship: (ctx, x, y) => { ctx.beginPath(); ctx.arc(x, y, 6, 0, Math.PI * 2); ctx.fill(); },
};

export function createMinimap(canvas, cam, director, app) {
  const S = 188;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = canvas.height = S * dpr;
  canvas.style.width = canvas.style.height = S + 'px';
  const ctx = canvas.getContext('2d');

  const jump = (e) => {
    const w = app.world;
    if (!w) return;
    const r = canvas.getBoundingClientRect();
    director.setManual();
    cam.x = ((e.clientX - r.left) / S) * w.size;
    cam.y = ((e.clientY - r.top) / S) * w.size;
  };
  let drag = false;
  canvas.addEventListener('pointerdown', (e) => { drag = true; canvas.setPointerCapture(e.pointerId); jump(e); });
  canvas.addEventListener('pointermove', (e) => { if (drag) jump(e); });
  canvas.addEventListener('pointerup', () => { drag = false; });

  function draw(world) {
    const k = S / world.size;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, S, S);
    ctx.fillStyle = 'rgba(6,9,16,0.82)';
    ctx.beginPath(); ctx.arc(S / 2, S / 2, S / 2 - 1, 0, 6.283); ctx.fill();
    ctx.strokeStyle = 'rgba(140,165,220,0.25)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = 'rgba(90,100,125,0.5)';
    for (const a of world.asteroids) { ctx.beginPath(); ctx.arc(a.x * k, a.y * k, Math.max(1, a.r * k), 0, 6.283); ctx.fill(); }

    for (const nd of world.nodes) {
      ctx.strokeStyle = nd.owner >= 0 ? world.factions[nd.owner].color : 'rgba(150,165,200,0.5)';
      ctx.lineWidth = nd.owner >= 0 ? 1.6 : 1;
      const r = nd.value > 1 ? 5 : nd.type.structure || nd.type.buildRate ? 4.2 : 3;
      ctx.strokeRect(nd.x * k - r / 2, nd.y * k - r / 2, r, r);
    }

    // 星核：占领圈，正在涨进度时换成那一家的颜色
    const C = world.core;
    if (C && (C.phase === 'open' || C.warned)) {
      ctx.strokeStyle = C.holder >= 0 ? world.factions[C.holder].color : C.holder === -2 ? '#ff5a4a' : world.endgame.def.color;
      ctx.globalAlpha = C.phase === 'open' ? 0.9 : 0.4 + 0.3 * Math.sin(world.time * 5);
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(C.x * k, C.y * k, Math.max(4, C.r * k), 0, 6.283); ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // 打击编队的去向
    ctx.lineWidth = 1;
    for (const sq of world.squads) {
      if (sq.role !== 'strike' || sq.dead || !sq.members.length) continue;
      const o = sq.order;
      const tx = o.unit && o.unit.alive ? o.unit.x : o.sq && !o.sq.dead ? o.sq.cx : o.x;
      const ty = o.unit && o.unit.alive ? o.unit.y : o.sq && !o.sq.dead ? o.sq.cy : o.y;
      ctx.strokeStyle = world.factions[sq.f].color;
      ctx.globalAlpha = 0.45;
      ctx.beginPath(); ctx.moveTo(sq.cx * k, sq.cy * k); ctx.lineTo(tx * k, ty * k); ctx.stroke();
    }
    ctx.globalAlpha = 1;

    for (const u of world.units) {
      if (!u.alive) continue;
      ctx.fillStyle = world.factions[u.f].color;
      if (u.isHome) { ctx.beginPath(); ctx.arc(u.x * k, u.y * k, 5, 0, 6.283); ctx.fill(); }
      else if (u.isStructure) ctx.fillRect(u.x * k - 1.5, u.y * k - 1.5, 3, 3);
      else (TIER_MARK[u.def.tier] || TIER_MARK.small)(ctx, u.x * k, u.y * k);
    }

    // 正在充能或已充满的 Lv6 武器：外面套一圈闪烁的环（充满后闪得更快）
    for (const F of world.factions) {
      const u = F.sw?.u;
      if (!u?.alive || F.sw.phase !== 'charging' && F.sw.phase !== 'ready') continue;
      ctx.strokeStyle = F.color;
      ctx.globalAlpha = 0.5 + 0.5 * Math.sin(world.time * (F.sw.phase === 'ready' ? 14 : 6));
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(u.x * k, u.y * k, 7, 0, 6.283); ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // 流亡势力的母星遗址：空心圈
    for (const F of world.factions) {
      if (!F.alive || !F.exile) continue;
      ctx.strokeStyle = F.color;
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(F.body.x * k, F.body.y * k, 5, 0, 6.283); ctx.stroke();
    }

    // 彗星：预告期画出航道虚线，进场后画彗核与一截彗尾
    const c = world.comet;
    if (c) {
      const ex = c.ex * k, ey = c.ey * k, xx = (c.ex + c.dx * c.len) * k, xy = (c.ey + c.dy * c.len) * k;
      if (c.phase === 'warn') {
        ctx.strokeStyle = COMET.lane;
        ctx.globalAlpha = 0.55 + 0.35 * Math.sin(world.time * 6);
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 3]);
        ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(xx, xy); ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath(); ctx.arc(ex, ey, 4, 0, 6.283); ctx.stroke();
      } else {
        const hx = c.x * k, hy = c.y * k, tl = Math.min(COMET.tailLen, Math.max(0, c.s)) * k;
        ctx.strokeStyle = COMET.halo;
        ctx.globalAlpha = 0.8;
        ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx - c.dx * tl, hy - c.dy * tl); ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.fillStyle = COMET.core;
        ctx.beginPath(); ctx.arc(hx, hy, 3.2, 0, 6.283); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    // 镜头范围
    const vw = (cam.vw / cam.zoom) * k, vh = (cam.vh / cam.zoom) * k;
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 1;
    ctx.strokeRect(cam.x * k - vw / 2, cam.y * k - vh / 2, vw, vh);
  }
  return { draw };
}
