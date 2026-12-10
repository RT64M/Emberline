// 声音引擎：管声音设备、总线（音效 → 主音量 → 限幅）和音效开关。所有声音都是现场合成的，没有素材要加载。
// 浏览器要求页面先有过用户手势才允许出声：有过就直接唤醒，没有就等第一次点击或按键。

// 混音参数集中在这里（可在控制台改 emberSound.MIX 试听）
export const MIX = {
  master: 0.5,
};

let ac = null, master = null, sfx = null;
// 音效开关记在本机（刷新、下次打开都沿用）
const STORE = 'emberline.sound';
const saved = (() => { try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch (e) { return {}; } })();
let on = saved.sfx !== false;
const save = () => { try { localStorage.setItem(STORE, JSON.stringify({ sfx: on })); } catch (e) { /* 存不了就只管这一次 */ } };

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
}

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
};

if (typeof window !== 'undefined') window.emberSound = { MIX, sound };
