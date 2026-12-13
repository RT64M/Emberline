// 局内音效：把模拟事件翻译成声音。设备与总线在 sound/engine.js，每一声长什么样在 sound/voices.js；
// 这里只管「哪个事件播哪个音色、多响、在哪边、同时能响几声」。音效全部现场合成；背景音乐由引擎循环播放，这里只开关。
import { sound } from './sound/engine.js';
import { BGM } from './sound/clips.js';
import { playVoice, soundOf, EVENT_SOUND } from './sound/voices.js';

// 混音参数集中在这里
const MIX = {
  window: 0.05, perWindow: 6,            // 每 50 毫秒最多起 6 个声音，免得大战时糊成一片
  cap: { signal: 3, boom: 12, zap: 10, hum: 6, gun: 4, hit: 4 },  // 每类同时在响的上限；满了掐掉最小声的那个，新声音更小就不播
  // 很密的两类（gun：射速高的中小武器；hit：命中）一窗里各只起头一声，其余直接略过，不叠成一片噪音
  rate: { signal: 2, gun: 1, hit: 1 },
  hit: { min: 20, full: 160 },           // 命中声：伤害低于 min 不出声；音量随伤害从 40% 升到 100%（full 及以上）
  tone: 3200,                            // 所有音色出口的低通（Hz）：再怎么调音色也不会尖
  pitch: 0.04, vol: 0.1,                 // 随机变调 ±4%、音量 ±10%，同一种声音连响不再像复读
  steal: 0.015,                          // 被掐掉的声音用多快淡出（秒，时间常数）
  roar: { glide: 0.2, fade: 0.8, idle: 0.3 },   // 持续音（黑洞）：音量 / 声像跟随的平滑时间常数、声源消失后的淡出、暂停多久算停住（秒）
};

const vary = (k) => 1 + (Math.random() * 2 - 1) * k;

export function createAudio(cam) {
  let ac = null, master = null, noise = null;
  const budget = { t: 0, n: 0, kind: {} };
  const voices = { signal: [], boom: [], zap: [], hum: [], gun: [], hit: [] };

  // 第一次真正出声时取设备与音效总线，并备好噪声缓冲
  function bind() {
    ac = sound.ctx;
    master = sound.bus;
    noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    hole = drone(EVENT_SOUND.hole_roar);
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
  function play(snd, g, x, y) {
    const t = ac.currentTime;
    if (!claim(snd.kind, g, t)) return false;
    const lp = ac.createBiquadFilter(), v = ac.createGain(), p = ac.createStereoPanner();
    lp.type = 'lowpass';
    const distance = Math.hypot(x-cam.x,y-cam.y)*cam.zoom / Math.max(cam.vw,cam.vh);
    lp.frequency.value = MIX.tone * (1 - .61 * Math.min(1,distance*1.5));
    lp.Q.value = .45;
    v.gain.value = g;
    p.pan.value = panAt(x) * .84;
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
    if (e.t === 'shield' && e.broke) return [EVENT_SOUND.shatter,e.u.x,e.u.y,1];
    if (e.t === 'reinforce') return [EVENT_SOUND.jump,e.x,e.y,1,true];
    if (e.t === 'invWave') return [EVENT_SOUND.rift_open,e.x,e.y,.58];
    if (e.t === 'node') return [EVENT_SOUND.link,e.n.x,e.n.y,1];
    if (e.t === 'built' || e.t === 'facilityDone' || e.t === 'fieldUp') return [EVENT_SOUND[e.u.def.flagship || e.t !== 'built' ? 'ready':'launch'],e.u.x,e.u.y,1];
    if (e.t === 'coreRise' || e.t === 'coreSeized' || e.t === 'restored') return [EVENT_SOUND.star,e.x,e.y,1,true];
    if (e.t === 'swReady') return [EVENT_SOUND.ready,e.x,e.y,1,true];
    if (e.t === 'swFire') return [EVENT_SOUND[e.kind],e.x,e.y,1,true];
    if (e.t === 'swPulse' || e.t === 'swBase') return [EVENT_SOUND.boom_L,e.x,e.y,.76];
    if (e.t === 'swShell') return [EVENT_SOUND.meteor,e.x,e.y,.73];
    if (e.t === 'intercept') return [EVENT_SOUND.deflect,e.x,e.y,.72];
    if (e.t === 'meteorHit') return [EVENT_SOUND.meteor,e.x,e.y,Math.min(1,.38+e.r/60)];
    if (e.t === 'fire') return [soundOf(e), e.x, e.y, 1];
    if (e.t === 'death') return [boomOf(e.u), e.u.x, e.u.y, 1];
    if (e.t === 'rockBreak') return [EVENT_SOUND.rock_break, e.x, e.y, Math.min(1, 0.35 + e.r / 250)];
    if (e.t === 'collapse') return [EVENT_SOUND.collapse, e.x, e.y, 1];
    if (e.t === 'invRift') return [EVENT_SOUND.rift_open, e.x, e.y, e.main ? 1 : 0.6, true];
    if (e.t === 'nodeDevoured') return [EVENT_SOUND.node_devour, e.x, e.y, 1];
    if (e.t === 'nodeDrained') return [EVENT_SOUND.node_drain, e.x, e.y, 1];
    if (e.t === 'field') return [e.broke ? EVENT_SOUND.field_break : EVENT_SOUND.field_hit, e.x, e.y, 1];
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
    // 第五项 wide：全图大事件（裂隙张开），镜头不在附近也听得到一点
    const [snd, x, y, k, wide] = c, g = Math.max(gainAt(x, y), wide ? 0.35 : 0) * snd.level * k * vary(MIX.vol);
    return g < 0.008 ? null : { g, kind: snd.kind, play: () => play(snd, g, x, y) };
  }

  // 持续音：黑洞低吼（彗星不出声，用户 2026-12-10 决定）。声源一出现就起声，之后每帧按它离镜头最近的那一点调音量和声像；声源换了或没了就淡出
  function drone(snd) {
    const d = { src: null, v: null, p: null, srcs: null };
    d.start = (src) => {
      const t = ac.currentTime;
      const lp = ac.createBiquadFilter(), v = ac.createGain(), p = ac.createStereoPanner();
      lp.type = 'lowpass';
      lp.frequency.value = MIX.tone;
      v.gain.value = 0;
      lp.connect(v).connect(p).connect(master);
      Object.assign(d, { src, v, p, srcs: playVoice(ac, snd.voice, t, lp, 1, noise).srcs });
    };
    d.stop = (fade) => {
      const t = ac.currentTime;
      d.v.gain.cancelScheduledValues(t);
      d.v.gain.setTargetAtTime(0, t, fade / 3);
      for (const s of d.srcs) s.stop(t + fade + 0.05);
      d.src = null;
    };
    // src：此刻的声源（没有就是 null）；at(src) 给出 { x, y, k, floor }：听点、额外的音量系数、镜头离得再远也保留的距离衰减下限
    d.follow = (src, at, mute) => {
      if (d.src && d.src !== src) d.stop(MIX.roar.fade);
      if (!d.src && src) d.start(src);
      if (!d.src) return;
      const n = at(src), t = ac.currentTime;
      d.v.gain.setTargetAtTime(mute ? 0 : Math.max(gainAt(n.x, n.y), n.floor || 0) * snd.level * n.k, t, MIX.roar.glide);
      d.p.pan.setTargetAtTime(panAt(n.x), t, MIX.roar.glide);
    };
    return d;
  }
  let hole = null, lastTime = -1, still = 0;
  // 黑洞：取离镜头最近的那个；按它的涨落（诞生时涨、散去前收）调音量，镜头不在附近也留一点
  function nearestHole(world) {
    let best = null, bd = Infinity;
    for (const g of world.wells || []) {
      if (g.kind !== 'hole') continue;
      const d = Math.hypot(g.x - cam.x, g.y - cam.y);
      if (d < bd) { bd = d; best = g; }
    }
    return best;
  }
  const atHole = (world) => (g) => {
    const t = world.time, k = Math.min(g.grow > 0 ? (t - g.born) / g.grow : 1, (g.until - t) / 1.5, 1);
    return { x: g.x, y: g.y, k: Math.max(0, k), floor: 0.3 };
  };

  sound.music(BGM);   // 直达对局（地址里带参数）时从这里开始放；从封面进来时已经在放，不会重来

  return {
    // 每帧调用：黑洞低吼跟着离镜头最近的黑洞；模拟停住（暂停、结算）时持续音也静下来
    update(world, realDt) {
      if (!sound.live) { if (ac) { if (hole?.src) hole.stop(0.1); } return; }
      if (!ac) bind();
      still = world.time === lastTime ? still + realDt : 0;
      lastTime = world.time;
      const mute = still > MIX.roar.idle;
      hole.follow(nearestHole(world), atHole(world), mute);
    },
    get on() { return sound.on; },
    toggle() { return sound.setOn(!sound.on); },
    get musicOn() { return sound.musicOn; },
    toggleMusic() { return sound.setMusic(!sound.musicOn); },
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
