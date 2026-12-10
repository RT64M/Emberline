// 声音引擎：封面与对局共用一个 AudioContext。管总线（音效 / 限幅）与素材加载。
// 浏览器要求页面先有过用户手势才允许出声：有过就直接唤醒，没有就等第一次点击或按键。
import { CLIPS } from './clips.js';

// 混音参数集中在这里（可在控制台改 emberSound.MIX 试听）
export const MIX = {
  master: 0.5,
};

let ac = null, master = null, sfx = null;
// 音效开关，记在本机（刷新、下次打开都沿用）
const STORE = 'emberline.sound';
const saved = (() => { try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch (e) { return {}; } })();
let on = saved.sfx !== false;
const save = () => { try { localStorage.setItem(STORE, JSON.stringify({ sfx: on })); } catch (e) { /* 存不了就只管这一次 */ } };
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

// 解码一份素材 { buffer }
function load(key) {
  if (loads[key]) return loads[key];
  loads[key] = bytesOf(key)
    .then((bytes) => new Promise((ok, fail) => ac.decodeAudioData(bytes, ok, fail)))
    .then((buffer) => ({ buffer }))
    .catch((e) => { console.warn('声音素材加载失败', key, e); return null; });
  return loads[key];
}

// 已解码好的素材，没好返回 null（音效拿不到就退回合成音）
const ready = {};
function track(key) { if (!(key in ready)) { ready[key] = null; load(key).then((c) => { ready[key] = c; }); } return ready[key]; }

// 唤醒声音设备；只能在有过用户手势之后调用
export function wake() {
  if (!ac) init();
  if (ac.state === 'suspended') ac.resume();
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
  // 可以出声了：设备已唤醒且正在运行
  get live() { return on && !!ac && ac.state === 'running'; },
  get ctx() { return ac; },
  get bus() { return sfx; },
  clip: track,
};

if (typeof window !== 'undefined') window.emberSound = { MIX, sound };
