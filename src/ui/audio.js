// 局内音效：把模拟事件翻译成声音。设备与总线在 sound/engine.js，每一声长什么样在 sound/voices.js；
// 这里只管「哪个事件播哪个音色、多响、在哪边、同时能响几声」。全部现场合成，没有音频文件，也没有背景音乐。
import { sound } from './sound/engine.js';
import { playVoice, soundOf, EVENT_SOUND } from './sound/voices.js';
import { COMET } from '../render/comet.js';

// 混音参数集中在这里
const MIX = {
  window: 0.05, perWindow: 6,            // 每 50 毫秒最多起 6 个声音，免得大战时糊成一片
  cap: { boom: 12, zap: 10, hum: 6, gun: 4, hit: 4 },  // 每类同时在响的上限；满了掐掉最小声的那个，新声音更小就不播
  // 很密的两类（gun：射速高的中小武器；hit：命中）一窗里各只起头一声，其余直接略过，不叠成一片噪音
  rate: { gun: 1, hit: 1 },
  hit: { min: 20, full: 160 },           // 命中声：伤害低于 min 不出声；音量随伤害从 40% 升到 100%（full 及以上）
  tone: 3200,                            // 所有音色出口的低通（Hz）：再怎么调音色也不会尖
  pitch: 0.04, vol: 0.1,                 // 随机变调 ±4%、音量 ±10%，同一种声音连响不再像复读
  steal: 0.015,                          // 被掐掉的声音用多快淡出（秒，时间常数）
  roar: { glide: 0.2, fade: 0.8, idle: 0.3 },   // 彗星轰鸣：音量 / 声像跟随的平滑时间常数、彗星飞走后的淡出、暂停多久算停住（秒）
};

const vary = (k) => 1 + (Math.random() * 2 - 1) * k;

export function createAudio(cam) {
  let ac = null, master = null, noise = null;
  const budget = { t: 0, n: 0, kind: {} };
  const voices = { boom: [], zap: [], hum: [], gun: [], hit: [] };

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

  // 播一声：音色之外只加定位、音量和一道低通
  function play(snd, g, x) {
    const t = ac.currentTime;
    if (!claim(snd.kind, g, t)) return false;
    const lp = ac.createBiquadFilter(), v = ac.createGain(), p = ac.createStereoPanner();
    lp.type = 'lowpass';
    lp.frequency.value = MIX.tone;
    v.gain.value = g;
    p.pan.value = panAt(x);
    lp.connect(v).connect(p).connect(master);
    const { dur, srcs } = playVoice(ac, snd.voice, t, lp, vary(MIX.pitch), noise);
    voices[snd.kind].push({ g, t0: t, end: t + dur, out: v, srcs });
    return true;
  }

  // 被击毁的是什么 → 爆炸哪一档
  function boomOf(u) {
    if (u.isHome) return EVENT_SOUND.boom_home;
    if (u.isStructure) return EVENT_SOUND.boom_base;
    if (u.def && u.def.flagship) return EVENT_SOUND.boom_flagship;
    return EVENT_SOUND[`boom_${u.cls}`] || EVENT_SOUND.boom_S;
  }

  // 把一个事件翻译成「哪个音色、在哪、多响」；不出声的返回 null
  function pick(e) {
    if (e.t === 'fire') return [soundOf(e), e.x, e.y, 1];
    if (e.t === 'death') return [boomOf(e.u), e.u.x, e.u.y, 1];
    if (e.t === 'cometHit') return [EVENT_SOUND.comet_hit, e.x, e.y, e.u.cls === 'S' ? 0.6 : 1];
    if (e.t === 'cometRock') return [EVENT_SOUND.comet_rock, e.x, e.y, Math.min(1, 0.5 + e.r / 300)];
    if (e.t === 'rockBreak') return [EVENT_SOUND.rock_break, e.x, e.y, Math.min(1, 0.35 + e.r / 250)];
    if (e.t === 'impact' && e.blast) return [e.sup ? EVENT_SOUND.boom_L : EVENT_SOUND.boom_M, e.x, e.y, 1];
    if (e.t === 'hit' && e.d >= MIX.hit.min) {
      const k = Math.min(1, (e.d - MIX.hit.min) / (MIX.hit.full - MIX.hit.min));
      return [e.sh ? EVENT_SOUND.hit_shield : EVENT_SOUND.hit_hull, e.x, e.y, 0.4 + 0.6 * k];
    }
    return null;
  }
  function cue(e) {
    const c = pick(e);
    if (!c || !c[0]) return null;
    const [snd, x, y, k] = c, g = gainAt(x, y) * snd.level * k * vary(MIX.vol);
    return g < 0.008 ? null : { g, kind: snd.kind, play: () => play(snd, g, x) };
  }

  // 彗星轰鸣：唯一的持续音。彗核一进场就起声，之后每帧按彗核与彗尾离镜头最近的那一点调音量和声像
  let roar = null, lastTime = -1, still = 0;
  function startRoar(c) {
    const snd = EVENT_SOUND.comet_roar, t = ac.currentTime;
    const lp = ac.createBiquadFilter(), v = ac.createGain(), p = ac.createStereoPanner();
    lp.type = 'lowpass';
    lp.frequency.value = MIX.tone;
    v.gain.value = 0;
    lp.connect(v).connect(p).connect(master);
    const { srcs } = playVoice(ac, snd.voice, t, lp, 1, noise);
    roar = { c, v, p, srcs, level: snd.level };
  }
  function stopRoar(fade) {
    const t = ac.currentTime;
    roar.v.gain.cancelScheduledValues(t);
    roar.v.gain.setTargetAtTime(0, t, fade / 3);
    for (const s of roar.srcs) s.stop(t + fade + 0.05);
    roar = null;
  }
  function nearestOnComet(c) {
    const L = COMET.tailLen, rx = cam.x - c.x, ry = cam.y - c.y;
    const back = Math.max(0, Math.min(L, -(rx * c.dx + ry * c.dy)));   // 沿彗尾往回多远离镜头最近
    return { x: c.x - c.dx * back, y: c.y - c.dy * back, head: 1 - back / L };
  }

  return {
    // 每帧调用：彗星轰鸣跟着彗核走；模拟停住（暂停、结算）时轰鸣也静下来
    update(world, realDt) {
      if (!sound.live) { if (roar && ac) stopRoar(0.1); return; }
      if (!ac) bind();
      still = world.time === lastTime ? still + realDt : 0;
      lastTime = world.time;
      const c = world.comet;
      if (roar && roar.c !== c) stopRoar(MIX.roar.fade);
      if (!roar && c && c.phase === 'pass') startRoar(c);
      if (!roar) return;
      const n = nearestOnComet(c), t = ac.currentTime;
      const g = still > MIX.roar.idle ? 0 : gainAt(n.x, n.y) * roar.level * (0.55 + 0.45 * n.head);
      roar.v.gain.setTargetAtTime(g, t, MIX.roar.glide);
      roar.p.pan.setTargetAtTime(panAt(n.x), t, MIX.roar.glide);
    },
    get on() { return sound.on; },
    toggle() { return sound.setOn(!sound.on); },
    onEvents(events) {
      if (!events.length || !sound.live) return;
      if (!ac) bind();
      const now = ac.currentTime;
      if (now - budget.t > MIX.window) { budget.t = now; budget.n = 0; budget.kind = {}; }
      if (budget.n >= MIX.perWindow) return;
      // 同一批里先播最响的：主星、旗舰爆炸不会被排在前面的小炮挤掉
      const cues = [];
      for (const e of events) { const c = cue(e); if (c) cues.push(c); }
      cues.sort((a, b) => b.g - a.g);
      for (const c of cues) {
        if (budget.n >= MIX.perWindow) return;
        const used = budget.kind[c.kind] || 0;
        if (MIX.rate[c.kind] && used >= MIX.rate[c.kind]) continue;
        if (c.play()) { budget.n++; budget.kind[c.kind] = used + 1; }
      }
    },
  };
}
