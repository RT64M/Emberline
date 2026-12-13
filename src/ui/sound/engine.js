// 声音引擎：管声音设备、总线（音效 / 音乐 → 主音量 → 限幅）、音效与音乐两个开关，以及背景音乐的加载与循环。
// 音效全部现场合成；背景音乐是 clips.js 登记的一首循环曲，封面与对局共用，从封面进对局不断开。
// 浏览器要求页面先有过用户手势才允许出声：有过就直接唤醒，没有就等第一次点击或按键；在那之前点的曲子记下来，唤醒后再放。
import { CLIPS } from './clips.js';

// 混音参数集中在这里（可在控制台改 emberSound.MIX 试听）
export const MIX = {
  master: 0.5,
  music: 0.2,           // 音乐总线相对主音量（母版 −18 LUFS；作背景用，压在音效底下）
  fadeIn: 3,            // 开始播放时淡入的秒数
};
const MP3_DELAY = 1105;  // LAME 在开头垫的静音帧数（44.1 kHz）；解码器没去掉时按它找循环起点

let input = null, ac = null, master = null, sfx = null, musicBus = null;
// 音效与音乐各一个开关，记在本机（刷新、下次打开都沿用）
const STORE = 'emberline.sound';
const saved = (() => { try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch (e) { return {}; } })();
let on = saved.sfx !== false, musicOn = saved.music !== false;
const save = () => { try { localStorage.setItem(STORE, JSON.stringify({ sfx: on, music: musicOn })); } catch (e) { /* 存不了就只管这一次 */ } };
let want = null, playing = null;
const loads = Object.create(null);   // Promise 为加载中或已就绪，null 为失败，手动开启音乐时重试
// 在首帧之后下载音乐，首次交互创建声音设备后再解码。两个条件可以按任意顺序满足。
let painted = false, audioReady;
const contextReady = new Promise(resolve => { audioReady = resolve; });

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
  // 仅音效通过两个暗而短的早期反射。返回到开关之前，关闭音效时尾声也静音。
  const dry = ac.createGain();
  dry.connect(sfx);
  for (const [seconds,pan,level] of [[.046,-.66,.102],[.091,.63,.068]]) {
    const delay = ac.createDelay(.2), tone = ac.createBiquadFilter(), tap = ac.createGain(), side = ac.createStereoPanner();
    delay.delayTime.value = seconds;
    tone.frequency.value = 1510;
    tap.gain.value = level;
    side.pan.value = pan;
    dry.connect(delay).connect(tone).connect(tap).connect(side).connect(sfx);
  }
  input = dry;
  sfx.connect(master);
  musicBus = ac.createGain();
  musicBus.gain.value = musicOn ? MIX.music : 0;
  musicBus.connect(master);
  audioReady(ac);
}

// 离线版从单文件读取，网页和源码预览共用同一条相对路径。
async function bytesOf(key) {
  const b64 = window.EMBER_AUDIO && window.EMBER_AUDIO[key];
  if (b64) {
    const s = atob(b64), u = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
    return u.buffer;
  }
  const { src } = CLIPS[key];
  const response = await fetch(src, { priority: 'low' });
  if (!response.ok) throw new Error(`${response.status} ${src}`);
  return response.arrayBuffer();
}

// 解码一首曲子，并算出循环区间 { buffer, loopStart, loopEnd }
function load(key) {
  if (key in loads) return loads[key];
  loads[key] = bytesOf(key)
    .then(async (bytes) => {
      const ctx = await contextReady;
      return new Promise((ok, fail) => ctx.decodeAudioData(bytes, ok, fail));
    })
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
    .catch((e) => {
      loads[key] = null;
      console.warn('背景音乐加载失败', key, e);
      return null;
    });
  return loads[key];
}

async function startMusic(key) {
  if (playing && playing.key === key) return;   // 已经在放
  const clip = await load(key);
  if (!clip || !musicOn || want !== key || (playing && playing.key === key)) return;
  const t = ac.currentTime;
  const src = ac.createBufferSource(), gain = ac.createGain();
  src.buffer = clip.buffer;
  src.loop = true;
  src.loopStart = clip.loopStart;
  src.loopEnd = clip.loopEnd;
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(CLIPS[key].gain ?? 1, t + MIX.fadeIn);
  src.connect(gain).connect(musicBus);
  src.start(t, clip.loopStart);
  playing = { key, src, gain };
}

function requestMusic() {
  if (!painted || !musicOn || !want) return;
  if (window.EMBER_AUDIO && !ac) return;   // 离线音频等交互后再展开
  void startMusic(want);
}

// 先让菜单或直达对局画出来。支持 Paint Timing 时等待实际首屏内容，
// 其他浏览器让出一帧。纯画布页面可能不报告 FCP，不能让音乐一直等。
function afterFirstPaint() {
  if (painted) return;
  painted = true;
  requestMusic();
}
requestAnimationFrame(() => requestAnimationFrame(() => {
  if (!window.PerformanceObserver?.supportedEntryTypes?.includes('paint') ||
      performance.getEntriesByName('first-contentful-paint').length) return afterFirstPaint();
  const observer = new PerformanceObserver(list => {
    if (list.getEntriesByName('first-contentful-paint').length) finish();
  });
  const timer = setTimeout(finish, 1000);
  function finish() {
    observer.disconnect();
    clearTimeout(timer);
    afterFirstPaint();
  }
  observer.observe({ type: 'paint', buffered: true });
}));

// 唤醒声音设备；只能在有过用户手势之后调用
export function wake() {
  if (!ac) init();
  if (ac.state === 'suspended') ac.resume();
  requestMusic();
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
    if (musicOn) {
      if (loads[want] === null) delete loads[want];
      wake();
    }
    if (musicBus) musicBus.gain.setTargetAtTime(musicOn ? MIX.music : 0, ac.currentTime, 0.1);
    return musicOn;
  },
  // 放背景音乐（循环）；同一首正在放就不动。还没唤醒就记下来，唤醒时再放
  music(key) {
    want = key;
    if (ac && ac.state !== 'running') ac.resume().catch(() => {});
    requestMusic();
  },
  // 可以出声了：设备已唤醒且正在运行
  get live() { return on && !!ac && ac.state === 'running'; },
  get ctx() { return ac; },
  get bus() { return input; },
};

if (typeof window !== 'undefined') window.emberSound = { MIX, sound };
