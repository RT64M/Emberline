// 音效：全部用 WebAudio 现场合成，不带素材。默认开启。
// 浏览器要求页面先有过用户手势才允许出声：从封面点进来的已经有了，直接就响；
// 带参数直达对局的还没有，等第一次点击或按键再开始，在那之前事件一律丢弃。
export function createAudio(cam) {
  let ac = null, master = null, noise = null, on = true;
  const budget = { t: 0, n: 0 };

  function init() {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    master = ac.createGain();
    master.gain.value = 0.5;
    master.connect(ac.destination);
    noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }

  // 离镜头中心越远、镜头拉得越远，声音越小
  function gainAt(x, y) {
    const dx = (x - cam.x) * cam.zoom, dy = (y - cam.y) * cam.zoom;
    const d = Math.hypot(dx, dy) / Math.max(cam.vw, cam.vh);
    if (d > 0.9) return 0;
    return (1 - d / 0.9) * Math.min(1, 0.25 + cam.zoom * 0.9);
  }
  const panAt = (x) => Math.max(-1, Math.min(1, ((x - cam.x) * cam.zoom) / (cam.vw / 2)));

  function boom(x, y, size) {
    const g = gainAt(x, y) * Math.min(1, 0.25 + size * 0.25);
    if (g < 0.02) return;
    const t = ac.currentTime, src = ac.createBufferSource(), f = ac.createBiquadFilter(), v = ac.createGain(), p = ac.createStereoPanner();
    src.buffer = noise;
    src.playbackRate.value = 0.5 + Math.random() * 0.3;
    f.type = 'lowpass';
    f.frequency.setValueAtTime(900 / (0.6 + size * 0.5), t);
    f.frequency.exponentialRampToValueAtTime(60, t + 0.3 + size * 0.25);
    v.gain.setValueAtTime(g, t);
    v.gain.exponentialRampToValueAtTime(0.001, t + 0.35 + size * 0.35);
    p.pan.value = panAt(x);
    src.connect(f).connect(v).connect(p).connect(master);
    src.start(t, Math.random() * 0.5, 1.6);
  }

  function zap(x, y, f0, f1, dur, vol, type = 'sawtooth') {
    const g = gainAt(x, y) * vol;
    if (g < 0.01) return;
    const t = ac.currentTime, o = ac.createOscillator(), v = ac.createGain(), p = ac.createStereoPanner();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    v.gain.setValueAtTime(g, t);
    v.gain.exponentialRampToValueAtTime(0.001, t + dur);
    p.pan.value = panAt(x);
    o.connect(v).connect(p).connect(master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  // 光束：两个略微失谐的三角波过一道低通，起音放缓——听起来是一声「嗡」而不是尖啸。
  // deep 为旗舰主束：更低、更长，带一点下沉。
  function hum(x, y, deep) {
    const g = gainAt(x, y) * (deep ? 0.16 : 0.07);
    if (g < 0.01) return;
    const t = ac.currentTime, dur = deep ? 0.9 : 0.32, f0 = deep ? 150 : 330;
    const lp = ac.createBiquadFilter(), v = ac.createGain(), p = ac.createStereoPanner();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(deep ? 900 : 1400, t);
    lp.frequency.exponentialRampToValueAtTime(deep ? 220 : 500, t + dur);
    v.gain.setValueAtTime(0.0001, t);
    v.gain.linearRampToValueAtTime(g, t + (deep ? 0.08 : 0.03));
    v.gain.exponentialRampToValueAtTime(0.001, t + dur);
    p.pan.value = panAt(x);
    for (const mul of [1, 1.503]) {
      const o = ac.createOscillator();
      o.type = 'triangle';
      o.frequency.setValueAtTime(f0 * mul, t);
      o.frequency.exponentialRampToValueAtTime(f0 * mul * (deep ? 0.6 : 0.8), t + dur);
      o.connect(lp);
      o.start(t);
      o.stop(t + dur + 0.03);
    }
    lp.connect(v).connect(p).connect(master);
  }

  // 建好并唤醒声音设备；只能在有过用户手势之后调用
  function wake() {
    if (!ac) init();
    if (ac.state === 'suspended') ac.resume();
  }
  if (navigator.userActivation && navigator.userActivation.hasBeenActive) wake();
  else {
    const gestures = ['pointerdown', 'keydown'];
    const first = () => {
      for (const g of gestures) window.removeEventListener(g, first, true);
      if (on) wake();
    };
    for (const g of gestures) window.addEventListener(g, first, true);
  }

  return {
    get on() { return on; },
    toggle() {
      on = !on;
      if (on) wake();
      return on;
    },
    onEvents(events) {
      if (!on || !ac || ac.state !== 'running') return;
      // 每 50 毫秒最多发 6 个声音，免得大战时糊成一片
      const now = ac.currentTime;
      if (now - budget.t > 0.05) { budget.t = now; budget.n = 0; }
      for (const e of events) {
        if (budget.n >= 6) return;
        if (e.t === 'death') { const u = e.u; boom(u.x, u.y, u.isHome ? 5 : u.cls === 'X' ? 3 : u.cls === 'L' ? 2.4 : u.cls === 'M' ? 1.2 : 0.4); budget.n++; }
        else if (e.t === 'fire' && e.big) {
          if (e.k === 'beam') hum(e.x, e.y, !!e.sup);
          else if (e.k === 'missile') zap(e.x, e.y, 220, 90, 0.35, 0.09, 'triangle');
          else zap(e.x, e.y, 160, 40, 0.18, 0.2, 'square');
          budget.n++;
        } else if (e.t === 'impact' && e.blast) { boom(e.x, e.y, 0.9); budget.n++; }
      }
    },
  };
}
