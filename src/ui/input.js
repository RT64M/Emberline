// 输入：拖动平移、滚轮缩放、点击跟随、键盘快捷键。任何镜头操作都会接管导演。
export function bindInput(canvas, cam, director, app) {
  let down = null, moved = false;

  const pick = (sx, sy) => {
    const world = app.world;
    if (!world) return null;
    const wx = cam.toWorldX(sx), wy = cam.toWorldY(sy);
    let best = null, bd = Infinity;
    for (const u of world.units) {
      if (!u.alive) continue;
      const d = Math.hypot(u.x - wx, u.y - wy) - u.radius;
      // 点在舰体上或附近 18 像素内都算；重叠时优先选舰船而不是建筑
      const s = d + (u.isStructure ? 30 / cam.zoom : 0);
      if (d < 18 / cam.zoom && s < bd) { bd = s; best = u; }
    }
    return best;
  };

  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    down = { x: e.clientX, y: e.clientY };
    moved = false;
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!down) return;
    const dx = e.clientX - down.x, dy = e.clientY - down.y;
    if (!moved && Math.hypot(dx, dy) < 4) return;
    if (!moved) director.setManual();
    moved = true;
    cam.x -= dx / cam.zoom;
    cam.y -= dy / cam.zoom;
    down.x = e.clientX; down.y = e.clientY;
  });
  const up = (e) => {
    if (down && !moved) {
      const u = pick(e.clientX, e.clientY);
      if (u) director.followUnit(u);
      else if (director.state.mode === 'follow') director.setManual();
    }
    down = null;
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', () => { down = null; });

  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    // 单次滚动限幅，避免高分辨率滚轮一下子拉到头
    const dy = Math.max(-120, Math.min(120, e.deltaY));
    const f = Math.exp(-dy * (e.ctrlKey ? 0.01 : 0.0016));
    if (director.state.mode === 'auto') director.setManual();
    // 跟随时围绕被跟随的舰缩放，否则围绕鼠标
    if (director.state.mode === 'follow') cam.zoomAt(cam.vw / 2, cam.vh / 2, f);
    else cam.zoomAt(e.clientX, e.clientY, f);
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
    else if (k === 'n') app.restart(true);
    else if (k === 'r') app.restart(false);
    else if (k === '=' || k === '+') { if (director.state.mode === 'auto') director.setManual(); cam.zoomAt(cam.vw / 2, cam.vh / 2, 1.25); }
    else if (k === '-') { if (director.state.mode === 'auto') director.setManual(); cam.zoomAt(cam.vw / 2, cam.vh / 2, 0.8); }
    else if (k === '0') { director.setManual(); cam.fit(app.world.size); }
  });
}
