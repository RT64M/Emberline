// 输入：拖动平移、滚轮 / 双指捏合缩放、点击跟随、键盘快捷键。任何镜头操作都会接管导演。
const SLOP = { mouse: 4, touch: 10 };   // 按下后移动多少像素才算拖动，不算点击
const REACH = { mouse: 18, touch: 28 };  // 点在舰体附近多少像素内都算点中

export function bindInput(canvas, cam, director, app) {
  const pts = new Map();   // 正按着的指针：pointerId → 上一次处理到的屏幕坐标
  let start = null, moved = false, pinch = null;

  const pick = (sx, sy, reach) => {
    const world = app.world;
    if (!world) return null;
    const wx = cam.toWorldX(sx), wy = cam.toWorldY(sy);
    let best = null, bd = Infinity;
    for (const u of world.units) {
      if (!u.alive) continue;
      const d = Math.hypot(u.x - wx, u.y - wy) - u.radius;
      // 重叠时优先选舰船而不是建筑
      const s = d + (u.isStructure ? 30 / cam.zoom : 0);
      if (d < reach / cam.zoom && s < bd) { bd = s; best = u; }
    }
    return best;
  };

  // 前两根手指的中点与间距
  const span = () => {
    const [a, b] = pts.values();
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) };
  };

  // 缩放：跟随时围绕被跟随的舰（画面中心），否则围绕给定的屏幕点
  const zoomAround = (sx, sy, f) => {
    if (director.state.mode === 'auto') director.setManual();
    if (director.state.mode === 'follow') cam.zoomAt(cam.vw / 2, cam.vh / 2, f);
    else cam.zoomAt(sx, sy, f);
  };

  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 1) {
      const kind = e.pointerType === 'touch' ? 'touch' : 'mouse';
      start = { x: e.clientX, y: e.clientY, slop: SLOP[kind], reach: REACH[kind] };
      moved = false;
    } else {
      moved = true;   // 第二根手指落下：这次不再算点击
      pinch = span();
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    const p = pts.get(e.pointerId);
    if (!p) return;
    if (pts.size >= 2) {
      p.x = e.clientX; p.y = e.clientY;
      const g = span();
      // 双指：中点的移动平移镜头（跟随时不平移），间距的变化缩放
      if (director.state.mode !== 'follow') {
        if (director.state.mode === 'auto') director.setManual();
        cam.x -= (g.x - pinch.x) / cam.zoom;
        cam.y -= (g.y - pinch.y) / cam.zoom;
      }
      zoomAround(g.x, g.y, g.d / pinch.d);
      pinch = g;
      return;
    }
    if (!moved && Math.hypot(e.clientX - start.x, e.clientY - start.y) < start.slop) return;
    if (!moved) director.setManual();
    moved = true;
    cam.x -= (e.clientX - p.x) / cam.zoom;
    cam.y -= (e.clientY - p.y) / cam.zoom;
    p.x = e.clientX; p.y = e.clientY;
  });

  const release = (e, tap) => {
    if (!pts.delete(e.pointerId)) return;
    if (pts.size === 0) {
      if (tap && !moved) {
        const u = pick(e.clientX, e.clientY, start.reach);
        if (u) director.followUnit(u);
        else if (director.state.mode === 'follow') director.setManual();
      }
      start = null;
      pinch = null;
    } else pinch = pts.size >= 2 ? span() : null;   // 抬起一根手指后，剩下那根接着单指拖动
  };
  canvas.addEventListener('pointerup', (e) => release(e, true));
  canvas.addEventListener('pointercancel', (e) => release(e, false));

  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    // 单次滚动限幅，避免高分辨率滚轮一下子拉到头
    const dy = Math.max(-120, Math.min(120, e.deltaY));
    zoomAround(e.clientX, e.clientY, Math.exp(-dy * (e.ctrlKey ? 0.01 : 0.0016)));
  }, { passive: false });

  window.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === ' ') { app.togglePause(); e.preventDefault(); }
    else if (k >= '1' && k <= '5') app.setSpeed(app.speeds[+k - 1]);
    else if (k === 'a') director.setAuto();
    else if (k === 'escape') director.setManual();
    else if (k === 'f') app.followFlagship();
    else if (k === 'm') app.toggleSound();
    else if (k === 'b') app.toggleMusic();
    else if (k === 'n') app.restart(true);
    else if (k === 'r') app.restart(false);
    else if (k === '=' || k === '+') zoomAround(cam.vw / 2, cam.vh / 2, 1.25);
    else if (k === '-') zoomAround(cam.vw / 2, cam.vh / 2, 0.8);
    else if (k === '0') app.overview();
  });
}
