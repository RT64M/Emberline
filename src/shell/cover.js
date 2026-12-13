// 封面画：一片近乎全黑的空间里，一颗将要坍缩的恒星只露出一道烧亮的弧——「烬线」。除此之外什么都不画。
// 画面参数集中在这里
const LOOK = {
  stars: 215,
  top: 0.64,          // 弧线最高点在屏幕高度的位置
  embers: 32,
};

const rand = (a, b) => a + Math.random() * (b - a);

export function createCover(canvas) {
  const ctx = canvas.getContext('2d');
  const still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const stars = Array.from({ length: LOOK.stars }, () => ({ x: Math.random(), y: Math.random() * LOOK.top, z: Math.random(), p: Math.random() * 6.28 }));
  const embers = [];
  let w = 0, h = 0, dpr = 1, raf = 0, last = 0, t = 0, heat = 0, heatTo = 0;

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    w = window.innerWidth; h = window.innerHeight;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    if (still) draw();
  }

  // 恒星的圆：圆心远在屏幕下方，只有顶上很平的一段弧进画面
  function limb() {
    const R = Math.max(w * 1.9, h * 2.6);
    return { cx: w / 2, cy: h * LOOK.top + R, R };
  }

  function spawnEmber(L, born) {
    const a = -Math.PI / 2 + rand(-1, 1) * rand(0, 1) * (w * 0.22) / L.R, life = rand(5, 11);
    embers.push({ x: L.cx + Math.cos(a) * L.R, y: L.cy + Math.sin(a) * L.R, vx: rand(-3, 3), vy: -rand(4, 13), life, age: born ? rand(0, life) : 0, r: rand(0.5, 1.2) });
  }

  function update(dt) {
    t += dt;
    heat += (heatTo - heat) * Math.min(1, dt * 5);
    const L = limb();
    while (embers.length < LOOK.embers) spawnEmber(L, t < 1);   // 开场那批直接铺开，不从零冒出来
    for (let i = embers.length - 1; i >= 0; i--) {
      const e = embers[i];
      e.age += dt; e.x += e.vx * dt; e.y += e.vy * dt;
      if (e.age > e.life) embers.splice(i, 1);
    }
  }

  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const { cx, cy, R } = limb(), top = cy - R, hot = 1 + heat * 2.5, breathe = 0.92 + 0.08 * Math.sin(t * 0.7);
    ctx.fillStyle = '#030408';
    ctx.fillRect(0, 0, w, h);
    for (const s of stars) {
      ctx.fillStyle = `rgba(205,215,240,${(0.08 + s.z * 0.3) * (0.7 + 0.3 * Math.sin(t * (0.3 + s.z) + s.p))})`;
      const r = 0.6 + s.z * 0.7;
      ctx.fillRect(s.x * w, s.y * h, r, r);
    }
    // 弧线最亮的那一点上方的一小团光
    const gr = Math.min(w, h) * 0.5;
    let g = ctx.createRadialGradient(cx, top, 0, cx, top, gr);
    g.addColorStop(0, `rgba(255,128,60,${0.2 * hot * breathe})`); g.addColorStop(0.35, `rgba(255,96,40,${0.055 * hot})`); g.addColorStop(1, 'rgba(255,90,40,0)');
    ctx.save();
    ctx.translate(cx, top); ctx.scale(2.1, 1); ctx.translate(-cx, -top);
    ctx.fillStyle = g; ctx.fillRect(cx - gr, top - gr, gr * 2, gr * 2);
    ctx.restore();
    // 日珥从切线升起，沿成束的弧线折回恒星边缘。
    ctx.save();
    ctx.globalCompositeOperation='lighter';
    for(let i=0;i<11;i++){
      const f=(i+.5)/11,dx=(f-.5)*w*.73, x=cx+dx, y=cy-Math.sqrt(R*R-dx*dx);
      const phase=t*.19+i*3.1, size=gr*(.02+.053*(.5+.5*Math.sin(phase)))*(1+heat);
      for(let j=0;j<7;j++){
        const s=size*(.72+.05*j),a=Math.sin(phase+j*.31);
        ctx.strokeStyle='rgba(255,123,54,'+(.033+.039*(1+a))+')';
        ctx.lineWidth=j%3?.8:2.1;
        ctx.beginPath();ctx.moveTo(x-s*.69,y+2);
        ctx.bezierCurveTo(x-s*.17,y-s*1.12,x+s*(.82+a*.31),y-s*.84,x+s*.47,y+s*.2);
        ctx.stroke();
      }
    }
    ctx.restore();
    // 星体：纯黑，盖掉光团的下半边
    ctx.fillStyle = '#020204';
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();
    // 烬线：正中白热，向两侧暗下去直到消失
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const along = (r, gch, b, a) => {
      const lg = ctx.createLinearGradient(0, 0, w, 0), span = Math.min(0.5, 0.36 + heat * 0.14);
      lg.addColorStop(Math.max(0, 0.5 - span), `rgba(${r},${gch},${b},0)`);
      lg.addColorStop(0.5, `rgba(${r},${gch},${b},${a})`);
      lg.addColorStop(Math.min(1, 0.5 + span), `rgba(${r},${gch},${b},0)`);
      return lg;
    };
    for (const [lw, col] of [[14, along(255, 96, 36, 0.1 * hot)], [5, along(255, 128, 56, 0.3 * hot * breathe)], [1.6, along(255, 190, 130, 0.95)], [0.7, along(255, 246, 230, 1)]]) {
      ctx.lineWidth = lw * (1 + heat * 0.8);
      ctx.strokeStyle = col;
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();
    }
    for (const e of embers) {
      const k = e.age / e.life;
      ctx.fillStyle = `rgba(255,170,110,${Math.sin(Math.PI * k) * 0.7})`;
      ctx.beginPath(); ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    if (heat > 0.01) { ctx.fillStyle = `rgba(255,226,196,${heat * 0.16})`; ctx.fillRect(0, 0, w, h); }
  }

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    draw();
    raf = requestAnimationFrame(frame);
  }

  return {
    start() {
      window.addEventListener('resize', resize);
      resize();
      if (still) { update(0.6); draw(); return; }
      last = performance.now();
      raf = requestAnimationFrame(frame);
    },
    stop() {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    },
    // 开战的一瞬：烬线烧亮
    ignite() { heatTo = 1; },
  };
}
