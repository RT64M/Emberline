// 声音引擎：封面与对局共用一个 AudioContext。管总线（音效 / 音乐 / 限幅）、素材加载、背景音乐的切换与闪避。
// 浏览器要求页面先有过用户手势才允许出声：有过就直接唤醒，没有就等第一次点击或按键；在那之前点的曲子记下来，唤醒后再放。
import { CLIPS } from './clips.js';

// 混音参数集中在这里（可在控制台改 emberSound.MIX 试听）
export const MIX = {
  master: 0.5,
  music: 0.25,          // 音乐总线相对主音量；BGM 母版都是 −18 LUFS（2026-12-09 用户：0.42 太大）
  fade: 2.5,            // 换曲时新旧两首交叉淡化的秒数
  duck: 0.55,           // 大爆炸时音乐压到多少
  duckHold: 0.35, duckRelease: 1.2,
};
const MP3_DELAY = 1105;  // LAME 在开头垫的静音帧数（44.1 kHz）；解码器没去掉时按它找循环起点

let ac = null, master = null, sfx = null, musicBus = null, duckGain = null;
// 音效与音乐各一个开关，记在本机（刷新、下次打开都沿用）
const STORE = 'emberline.sound';
const saved = (() => { try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch (e) { return {}; } })();
let on = saved.sfx !== false, musicOn = saved.music !== false;
let want = null, playing = null, gen = 0;
const save = () => { try { localStorage.setItem(STORE, JSON.stringify({ sfx: on, music: musicOn })); } catch (e) { /* 存不了就只管这一次 */ } };
const live = new Set();   // 所有还在响或正在淡出的音乐声源：换曲时一律淡出，不会有漏掉没停的
const loads = {};

function init() {
  ac = new (window.AudioContext || window.webkitAudioContext)();
  master = ac.createGain();
  master.gain.value = MIX.master;
  // 限幅：几十个声音叠在一起时压住峰值，不削波破音
  const limit = ac.createDynamicsCompressor();
  limit.threshold.value = -10;
  limit.knee.value = 6;
  limit.ratio.value = 12;
  limit.attack.value = 0.003;
  limit.release.value = 0.25;
  master.connect(limit).connect(ac.destination);
  sfx = ac.createGain();
  sfx.gain.value = on ? 1 : 0;
  sfx.connect(master);
  musicBus = ac.createGain();
  musicBus.gain.value = musicOn ? MIX.music : 0;
  duckGain = ac.createGain();
  musicBus.connect(duckGain).connect(master);
  for (const key of Object.keys(CLIPS)) load(key);
}

function bytesOf(key) {
  const b64 = window.EMBER_AUDIO && window.EMBER_AUDIO[key];
  if (b64) {
    const s = atob(b64), u = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
    return Promise.resolve(u.buffer);
  }
  return fetch(CLIPS[key].src).then((r) => { if (!r.ok) throw new Error(`${r.status} ${CLIPS[key].src}`); return r.arrayBuffer(); });
}

// 解码一份素材；音乐另外算出循环区间 { buffer, loopStart, loopEnd }
function load(key) {
  if (loads[key]) return loads[key];
  loads[key] = bytesOf(key)
    .then((bytes) => new Promise((ok, fail) => ac.decodeAudioData(bytes, ok, fail)))
    .then((buffer) => {
      const clip = { buffer, loopStart: 0, loopEnd: buffer.duration };
      const frames = CLIPS[key].frames;
      if (frames) {
        const rate = buffer.sampleRate, expect = Math.round(frames * rate / 44100);
        const extra = buffer.length - expect;
        const front = extra > 0 ? Math.min(extra, Math.round(MP3_DELAY * rate / 44100)) : 0;
        clip.loopStart = front / rate;
        clip.loopEnd = (front + Math.min(expect, buffer.length - front)) / rate;
      }
      return clip;
    })
    .catch((e) => { console.warn('声音素材加载失败', key, e); return null; });
  return loads[key];
}

// 已解码好的素材，没好返回 null（音效拿不到就退回合成音）
const ready = {};
function track(key) { if (!(key in ready)) { ready[key] = null; load(key).then((c) => { ready[key] = c; }); } return ready[key]; }

// 换到 key：先把其余音乐全部淡出，再等它解码好淡入。连续换曲时只有最后一次生效（gen 递增作废前面还在等解码的）
function fadeOthers(key) {
  const t = ac.currentTime;
  for (const m of live) {
    if (m.key === key) continue;
    m.gain.gain.cancelScheduledValues(t);
    m.gain.gain.setValueAtTime(m.gain.gain.value, t);
    m.gain.gain.linearRampToValueAtTime(0, t + MIX.fade);
    m.src.stop(t + MIX.fade + 0.05);
    live.delete(m);
  }
  if (playing && playing.key !== key) playing = null;
}

async function startMusic(key) {
  const my = ++gen;
  const crossfade = !!playing;
  fadeOthers(key);
  if (playing) return;                       // 这首已经在放
  const clip = await load(key);
  if (!clip || my !== gen || want !== key) return;
  const t = ac.currentTime;
  const src = ac.createBufferSource(), gain = ac.createGain();
  src.buffer = clip.buffer;
  src.loop = true;
  src.loopStart = clip.loopStart;
  src.loopEnd = clip.loopEnd;
  const level = CLIPS[key].gain ?? 1;
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(level, t + (crossfade ? MIX.fade : 1));
  src.connect(gain).connect(musicBus);
  src.start(t, clip.loopStart);
  playing = { key, src, gain };
  live.add(playing);
}

// 唤醒声音设备；只能在有过用户手势之后调用
export function wake() {
  if (!ac) init();
  if (ac.state === 'suspended') ac.resume();
  if (want) startMusic(want);
}

if (navigator.userActivation && navigator.userActivation.hasBeenActive) wake();
else {
  const gestures = ['pointerdown', 'keydown'];
  const first = () => {
    for (const g of gestures) window.removeEventListener(g, first, true);
    wake();
  };
  for (const g of gestures) window.addEventListener(g, first, true);
}

// 标签页切到后台就整体暂停声音，回来再接着放：开着几个烬线页面时只有眼前这个出声
document.addEventListener('visibilitychange', () => {
  if (!ac) return;
  if (document.hidden) ac.suspend().catch(() => {});
  else ac.resume().catch(() => {});
});

export const sound = {
  // 音效开关
  get on() { return on; },
  setOn(v) {
    on = v;
    save();
    if (on) wake();
    if (sfx) sfx.gain.setTargetAtTime(on ? 1 : 0, ac.currentTime, 0.05);
    return on;
  },
  // 音乐开关：关掉只是把音乐总线拉到 0，曲子照常往下走，再打开接着放
  get musicOn() { return musicOn; },
  setMusic(v) {
    musicOn = v;
    save();
    if (musicOn) wake();
    if (musicBus) musicBus.gain.setTargetAtTime(musicOn ? MIX.music : 0, ac.currentTime, 0.05);
    return musicOn;
  },
  // 可以出声了：设备已唤醒且正在运行
  get live() { return on && !!ac && ac.state === 'running'; },
  get playing() { return playing ? playing.key : null; },
  get ctx() { return ac; },
  get bus() { return sfx; },
  clip: track,
  // 切换背景音乐（交叉淡化）；同一首正在放就不动
  music(key) {
    want = key;
    if (!ac) return;                         // 还没唤醒：记下来，唤醒时再放
    if (ac.state !== 'running') ac.resume().catch(() => {});
    startMusic(key);                         // 设备暂时挂起也照样排上，恢复后按时间表接着走
  },
  // 大爆炸时把音乐短暂压低
  duck() {
    if (!ac) return;
    const g = duckGain.gain, t = ac.currentTime;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(MIX.duck, t, 0.03);
    g.setTargetAtTime(1, t + MIX.duckHold, MIX.duckRelease / 3);
  },
};

if (typeof window !== 'undefined') window.emberSound = { MIX, sound };
