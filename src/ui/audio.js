// 局内音效与音乐：把模拟事件翻译成声音。设备、总线、素材加载和背景音乐在 sound/engine.js（封面也用它）。
// 用户试听选中的三种（动能炮、大型爆炸、旗舰 / 母星毁灭）播采样，其余仍是 WebAudio 现场合成；采样没加载好时也退回合成。
import { sound } from './sound/engine.js';

// 混音参数集中在这里
const MIX = {
  window: 0.05, perWindow: 6,            // 每 50 毫秒最多起 6 个声音，免得大战时糊成一片
  cap: { boom: 12, zap: 10, hum: 6, gun: 4 },  // 每类同时在响的上限；满了掐掉最小声的那个，新声音更小就不播
  // 中口径火炮（轨道炮、孢子臼炮）：齐射时一窗里只起头两声、同时最多 4 声，其余直接略过，不叠成一片噪音
  gun: { perWindow: 2, level: 0.11, dur: 0.24 },
  pitch: 0.04, vol: 0.1,                 // 随机变调 ±4%、音量 ±10%，同一种炮连发不再像复读
  steal: 0.015,                          // 被掐掉的声音用多快淡出（秒，时间常数）
  clip: { sfx_cannon: 2.0, sfx_explosion_large: 1.4, sfx_explosion_home: 1.4 },  // 采样相对合成音的增益（采样母版约 −20 LUFS）
};

const vary = (k) => 1 + (Math.random() * 2 - 1) * k;

export function createAudio(cam) {
  let ac = null, master = null, noise = null;
  const budget = { t: 0, n: 0, gun: 0 };
  const voices = { boom: [], zap: [], hum: [], gun: [] };

  // 第一次真正出声时取设备与音效总线，并备好噪声缓冲
  function bind() {
    ac = sound.ctx;
    master = sound.bus;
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

  // 声部管理：声音按指数衰减，用「起始音量 × 剩余时长占比」估算它此刻还有多响
  const loudness = (v, now) => v.g * Math.max(0, (v.end - now) / (v.end - v.t0));

  // 给新声音腾位置。返回 false 表示这一类已满、而且新声音比谁都小，不必播
  function claim(kind, g, now) {
    const list = voices[kind];
    for (let i = list.length - 1; i >= 0; i--) if (list[i].end <= now) list.splice(i, 1);
    if (list.length < MIX.cap[kind]) return true;
    let q = 0, qv = Infinity;
    for (let i = 0; i < list.length; i++) {
      const l = loudness(list[i], now);
      if (l < qv) { qv = l; q = i; }
    }
    if (g <= qv) return false;
    const old = list[q];
    list.splice(q, 1);
    old.out.gain.cancelScheduledValues(now);
    old.out.gain.setTargetAtTime(0, now, MIX.steal);
    for (const s of old.srcs) s.stop(now + MIX.steal * 5);
    return true;
  }

  function track(kind, g, t0, dur, out, srcs) {
    voices[kind].push({ g, t0, end: t0 + dur, out, srcs });
  }

  function boom(g, x, size) {
    const t = ac.currentTime;
    if (!claim('boom', g, t)) return false;
    const src = ac.createBufferSource(), f = ac.createBiquadFilter(), v = ac.createGain(), p = ac.createStereoPanner();
    const dur = 0.35 + size * 0.35;
    src.buffer = noise;
    src.playbackRate.value = 0.5 + Math.random() * 0.3;
    f.type = 'lowpass';
    f.frequency.setValueAtTime(900 / (0.6 + size * 0.5), t);
    f.frequency.exponentialRampToValueAtTime(60, t + 0.3 + size * 0.25);
    v.gain.setValueAtTime(g, t);
    v.gain.exponentialRampToValueAtTime(0.001, t + dur);
    p.pan.value = panAt(x);
    src.connect(f).connect(v).connect(p).connect(master);
    src.start(t, Math.random() * 0.5, 1.6);
    track('boom', g, t, dur, v, [src]);
    return true;
  }

  function zap(g, x, f0, f1, dur, type) {
    const t = ac.currentTime;
    if (!claim('zap', g, t)) return false;
    const o = ac.createOscillator(), v = ac.createGain(), p = ac.createStereoPanner(), r = vary(MIX.pitch);
    o.type = type;
    o.frequency.setValueAtTime(f0 * r, t);
    o.frequency.exponentialRampToValueAtTime(f1 * r, t + dur);
    v.gain.setValueAtTime(g, t);
    v.gain.exponentialRampToValueAtTime(0.001, t + dur);
    p.pan.value = panAt(x);
    o.connect(v).connect(p).connect(master);
    o.start(t);
    o.stop(t + dur + 0.02);
    track('zap', g, t, dur, v, [o]);
    return true;
  }

  // 光束：两个略微失谐的三角波过一道低通，起音放缓——听起来是一声「嗡」而不是尖啸。
  // deep 为旗舰主束：更低、更长，带一点下沉。
  function hum(g, x, deep) {
    const t = ac.currentTime;
    if (!claim('hum', g, t)) return false;
    const dur = deep ? 0.9 : 0.32, f0 = (deep ? 150 : 330) * vary(MIX.pitch);
    const lp = ac.createBiquadFilter(), v = ac.createGain(), p = ac.createStereoPanner(), srcs = [];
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
      srcs.push(o);
    }
    lp.connect(v).connect(p).connect(master);
    track('hum', g, t, dur, v, srcs);
    return true;
  }

  // 中口径火炮：一个正弦「咚」（110 → 45 Hz 下沉）垫底，叠一小段低通噪声作炮口气浪；
  // 全部能量压在 2 kHz 以下，短而闷，远处听像隔着舰体传来的炮声（见 sfx/SOUND_STYLE.md）。
  function gun(g, x) {
    const t = ac.currentTime;
    if (!claim('gun', g, t)) return false;
    const dur = MIX.gun.dur, r = vary(MIX.pitch);
    const o = ac.createOscillator(), og = ac.createGain();
    const n = ac.createBufferSource(), lp = ac.createBiquadFilter(), ng = ac.createGain();
    const v = ac.createGain(), p = ac.createStereoPanner();
    o.type = 'sine';
    o.frequency.setValueAtTime(110 * r, t);
    o.frequency.exponentialRampToValueAtTime(45 * r, t + dur);
    og.gain.setValueAtTime(1, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + dur);
    n.buffer = noise;
    n.playbackRate.value = 0.6 * r;
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1600, t);
    lp.frequency.exponentialRampToValueAtTime(180, t + dur * 0.6);
    ng.gain.setValueAtTime(0.55, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + dur * 0.6);
    v.gain.setValueAtTime(0.0001, t);
    v.gain.linearRampToValueAtTime(g, t + 0.004);   // 4 毫秒起音，免得咔哒
    v.gain.setValueAtTime(g, t + dur);
    p.pan.value = panAt(x);
    o.connect(og).connect(v);
    n.connect(lp).connect(ng).connect(v);
    v.connect(p).connect(master);
    o.start(t); o.stop(t + dur + 0.02);
    n.start(t, Math.random() * 0.5, dur);
    track('gun', g, t, dur, v, [o, n]);
    return true;
  }

  // 播一段采样；没加载好返回 null，由调用方退回合成音
  function sample(kind, key, g, x) {
    const clip = sound.clip(key);
    if (!clip) return null;
    const t = ac.currentTime;
    const gain = g * (MIX.clip[key] || 1);
    if (!claim(kind, gain, t)) return false;
    const src = ac.createBufferSource(), v = ac.createGain(), p = ac.createStereoPanner(), rate = vary(MIX.pitch);
    src.buffer = clip.buffer;
    src.playbackRate.value = rate;
    v.gain.value = gain;
    p.pan.value = panAt(x);
    src.connect(v).connect(p).connect(master);
    src.start(t);
    track(kind, gain, t, clip.buffer.duration / rate, v, [src]);
    return true;
  }

  // 爆炸：大型舰播大爆炸采样，旗舰与母星播最重的那档并压低音乐；其余合成
  function explode(g, x, size, key) {
    if (key) {
      const r = sample('boom', key, g, x);
      if (r !== null) { if (r && key === 'sfx_explosion_home') sound.duck(); return r; }
    }
    return boom(g, x, size);
  }

  // 把一个事件翻译成「多响 + 怎么播」；听不见或不出声的返回 null
  function cue(e) {
    if (e.t === 'death') {
      const u = e.u, size = u.isHome ? 5 : u.cls === 'X' ? 3 : u.cls === 'L' ? 2.4 : u.cls === 'M' ? 1.2 : 0.4;
      const g = gainAt(u.x, u.y) * Math.min(1, 0.25 + size * 0.25);
      const key = u.isHome || u.cls === 'X' ? 'sfx_explosion_home' : u.cls === 'L' ? 'sfx_explosion_large' : null;
      return g < 0.02 ? null : { g, play: () => explode(g, u.x, size, key) };
    }
    if (e.t === 'impact' && e.blast) {
      const g = gainAt(e.x, e.y) * Math.min(1, 0.25 + 0.9 * 0.25);
      return g < 0.02 ? null : { g, play: () => boom(g, e.x, 0.9) };
    }
    if (e.t === 'fire' && e.k === 'shell' && !e.big) {
      const g = gainAt(e.x, e.y) * MIX.gun.level * vary(MIX.vol);
      return g < 0.008 ? null : { g, gun: true, play: () => gun(g, e.x) };
    }
    if (e.t === 'fire' && e.big) {
      const near = gainAt(e.x, e.y);
      if (e.k === 'beam') {
        const deep = !!e.sup, g = near * (deep ? 0.16 : 0.07) * vary(MIX.vol);
        return g < 0.01 ? null : { g, play: () => hum(g, e.x, deep) };
      }
      const missile = e.k === 'missile', g = near * (missile ? 0.09 : 0.2) * vary(MIX.vol);
      if (g < 0.01) return null;
      if (missile) return { g, play: () => zap(g, e.x, 220, 90, 0.35, 'triangle') };
      return { g, play: () => { const r = sample('zap', 'sfx_cannon', g, e.x); return r === null ? zap(g, e.x, 160, 40, 0.18, 'square') : r; } };
    }
    return null;
  }

  sound.music('bgm_battle');

  return {
    get on() { return sound.on; },
    toggle() { return sound.setOn(!sound.on); },
    get musicOn() { return sound.musicOn; },
    toggleMusic() { return sound.setMusic(!sound.musicOn); },
    // 新开一局：音乐回到对局曲（从终局曲交叉淡化回来）
    matchStart() { sound.music('bgm_battle'); },
    onEvents(events) {
      if (!events.length) return;
      for (const e of events) if (e.t === 'finale') sound.music('bgm_finale');
      if (!sound.live) return;
      if (!ac) bind();
      const now = ac.currentTime;
      if (now - budget.t > MIX.window) { budget.t = now; budget.n = 0; budget.gun = 0; }
      if (budget.n >= MIX.perWindow) return;
      // 同一批里先播最响的：主星、旗舰爆炸不会被排在前面的小炮挤掉
      const cues = [];
      for (const e of events) { const c = cue(e); if (c) cues.push(c); }
      cues.sort((a, b) => b.g - a.g);
      for (const c of cues) {
        if (budget.n >= MIX.perWindow) return;
        if (c.gun && budget.gun >= MIX.gun.perWindow) continue;
        if (c.play()) { budget.n++; if (c.gun) budget.gun++; }
      }
    },
  };
}
