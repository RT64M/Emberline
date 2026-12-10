// 音色表：武器开火（每种武器一个）、命中（舰体 / 护盾）、爆炸（按体型分档），全部用 WebAudio 现场合成，游戏不带任何音频文件。
// 这里只管「一声是什么样」：返回未经定位与音量处理的节点；多响、在哪边、同时几声由 audio.js 管。
// 设计取向见 sfx/SOUND_STYLE.md：势力之间靠「音高走向 + 质感」区分，而不是靠高频——
//   赫利俄斯   动能炮：音高急坠的一声「嗵」，干净、不带噪声；
//   维尔蜂群   生物武器：空筒共鸣的「嘭」、湿的「咕啾」、带颤的低吼；
//   辉晶议会   晶体光束：纯音泛音叠出的「叮—嗡」，音高微微上扬；
//   灰烬流亡者 导弹：先「砰」一下出管，再是越来越高的点火声。
// 每个音色出口统一过一道 3.2 kHz 低通（audio.js 里加），所以再怎么调也不会尖。
//
// 命中：舰体是闷的一声「咚」，护盾是一声往下滑的柔和「嗡」，一听就知道打在什么上。
// 爆炸：战舰一档比一档低、长，大舰带接连的殉爆和舰体的低吟；基地是「垮」——空腔的余响加持续的隆隆声。
// 彗星：掠过时是唯一的持续音——低沉、缓慢起伏的轰鸣，音量与声像由 audio.js 跟着彗核每帧调；撞击是带冰裂的闷响。
//
// 加一种武器的声音：在 VOICES 里写一个函数，再在 WEAPON_SOUND 里登记武器 id。

// 音色函数签名：(k, r) => 时长（秒）。k 是下面 kit() 给的小工具，r 是这一声的随机变调系数（约 0.96–1.04）。
const VOICES = {
  // 轨道炮：一声干净的正弦急坠，前面带一点向下扫的三角波当电磁加速的「啾」。
  // 不加噪声——齐射时噪声叠起来就是「吵」（用户 2026-12-09 反馈）；起音放到 10 毫秒，不砸耳朵
  rail(k, r) {
    k.tone('sine', [[0, 130 * r], [0.16, 46 * r]], k.swell(1, 0.01, 0.16));
    k.tone('triangle', [[0, 420 * r], [0.06, 120 * r]], k.swell(0.18, 0.008, 0.06), 900);
    return 0.17;
  },
  // 重型轨道炮：同一个「啾—嗵」，更低更长；只垫一点 400 Hz 以下的闷气浪，不用爆炸采样
  railHeavy(k, r) {
    k.tone('sine', [[0, 84 * r], [0.4, 34 * r]], k.swell(0.9, 0.012, 0.4));
    k.tone('triangle', [[0, 320 * r], [0.1, 84 * r]], k.swell(0.28, 0.01, 0.1), 700);
    k.noise('lowpass', [[0, 400], [0.25, 90]], 0.7, k.swell(0.25, 0.015, 0.25), 0.4 * r);
    return 0.42;
  },
  // 新星主炮（赫利俄斯旗舰）：最低的一坠，后面拖一个纯五度的余鸣，像敲了一口大钟
  nova(k, r) {
    k.tone('sine', [[0, 72 * r], [0.9, 26 * r]], k.swell(1, 0.015, 0.9));
    k.tone('sine', [[0, 98 * r]], k.swell(0.22, 0.03, 1.0));
    k.tone('sine', [[0, 147 * r]], k.swell(0.14, 0.03, 0.8));
    k.tone('sine', [[0, 196 * r]], k.swell(0.08, 0.03, 0.6));   // 再高一个八度的一点余鸣：小音箱放不出 100 Hz 以下，靠它听见
    k.noise('lowpass', [[0, 500], [0.6, 80]], 0.7, k.swell(0.3, 0.02, 0.6), 0.4 * r);
    return 1.0;
  },
  // 孢子臼炮：臼炮出膛的空筒声「嘭」——低音一坠，加一圈 260 Hz 的筒腔共鸣，尾巴上一小口闷气
  spore(k, r) {
    k.tone('sine', [[0, 128 * r], [0.16, 60 * r]], k.swell(0.9, 0.006, 0.2));
    k.noise('bandpass', [[0, 260 * r]], 5, k.swell(0.8, 0.006, 0.13), 0.5);
    k.noise('lowpass', [[0, 700], [0.22, 200]], 0.7, k.swell(0.18, 0.03, 0.24), 0.4);
    return 0.24;
  },
  // 酸蚀弹：一道共振峰来回扫过的湿声，「咕啾」
  acid(k, r) {
    k.noise('bandpass', [[0, 260 * r], [0.12, 820 * r], [0.3, 300 * r]], 5, k.swell(1, 0.04, 0.32), 0.5);
    k.tone('sine', [[0, 120 * r], [0.2, 80 * r]], k.decay(0.35, 0.2));
    return 0.32;
  },
  // 裂解束：低沉的锯齿波被 28 Hz 颤动切碎，一声短促的「滋啦」
  lash(k, r) {
    const env = k.tremolo(k.swell(0.8, 0.02, 0.26), 28, 0.45);
    k.tone('sawtooth', [[0, 82 * r], [0.26, 70 * r]], env, 600);
    k.noise('bandpass', [[0, 900]], 3, k.swell(0.16, 0.02, 0.2), 0.5);
    return 0.26;
  },
  // 噬灭洪流（维尔旗舰）：两个低锯齿波过一道被 13 Hz 搅动的共振低通，持续的低吼
  devour(k, r) {
    const env = k.swell(0.8, 0.08, 1.1);
    const lp = k.filter('lowpass', [[0, 300], [0.35, 700], [1.1, 200]], 6, env);
    k.wobble(lp.frequency, 13, 140);
    k.tone('sawtooth', [[0, 55 * r]], lp);
    k.tone('sawtooth', [[0, 82.5 * r], [1.1, 74 * r]], lp);
    k.noise('bandpass', [[0, 350]], 2, k.swell(0.2, 0.1, 1.0), 0.4);
    return 1.1;
  },
  // 晶矛：纯音泛音（1 : 2 : 3）敲出的「叮」，底下一对微微失谐的三角波托着上扬的「嗡」
  lance(k, r) {
    const f = 392 * r;
    k.tone('sine', [[0, f]], k.swell(0.5, 0.005, 0.45));
    k.tone('sine', [[0, f * 2]], k.swell(0.2, 0.005, 0.3));
    k.tone('sine', [[0, f * 3.01]], k.swell(0.07, 0.005, 0.18));
    const hum = k.swell(0.45, 0.04, 0.4);
    k.tone('triangle', [[0, f / 2], [0.4, f / 2 * 1.06]], hum, 900);
    k.tone('triangle', [[0, f / 2 * 1.006], [0.4, f / 2 * 1.066]], hum, 900);
    return 0.45;
  },
  // 日耀晶矛（辉晶旗舰）：大三和弦慢慢亮起来，失谐的成对正弦带着缓慢的拍音，顶上一点微颤的泛光
  sunLance(k, r) {
    const env = k.swell(0.5, 0.12, 1.2);
    for (const m of [1, 1.5, 2, 2.52]) {
      k.tone('sine', [[0, 110 * m * r * 0.97], [0.25, 110 * m * r]], env);
      k.tone('sine', [[0, 110 * m * r * 0.975], [0.25, 110 * m * r * 1.005]], env);
    }
    const glow = k.tremolo(k.swell(0.07, 0.2, 1.1), 9, 0.5);
    k.tone('sine', [[0, 660 * r]], glow);
    return 1.2;
  },
  // 蜂群导弹：很轻的一声「嗖」，音色往上走
  swarm(k, r) {
    k.noise('bandpass', [[0, 400 * r], [0.14, 1100 * r]], 1.5, k.swell(1, 0.03, 0.18), 0.6);
    return 0.18;
  },
  // 重型鱼雷：出管的「砰」，接着发动机点火——音高往上爬，和炮的下坠正好相反
  torpedo(k, r) {
    k.tone('sine', [[0, 95 * r], [0.15, 50 * r]], k.decay(0.7, 0.15));
    k.tone('triangle', [[0, 70 * r], [0.5, 112 * r]], k.swell(0.35, 0.1, 0.5), 400);
    k.noise('bandpass', [[0, 300], [0.25, 1000], [0.5, 500]], 1.2, k.swell(0.55, 0.08, 0.5), 0.5);
    return 0.5;
  },
  // 灭世鱼雷（灰烬旗舰）：更沉的出管声，发动机带 11 Hz 的搏动，慢慢爬升
  doom(k, r) {
    k.tone('sine', [[0, 70 * r], [0.25, 35 * r]], k.decay(0.9, 0.25));
    const motor = k.tremolo(k.swell(0.45, 0.15, 1.1), 11, 0.4);
    k.tone('triangle', [[0, 50 * r], [1.1, 92 * r]], motor, 600);
    k.tone('triangle', [[0, 75 * r], [1.1, 138 * r]], motor, 600);
    k.noise('bandpass', [[0, 200], [0.6, 700], [1.1, 350]], 1.2, k.swell(0.7, 0.12, 1.1), 0.4);
    return 1.1;
  },

  // ── 命中 ──
  // 打在舰体上：很短的一声闷「咚」，带一点 480 Hz 的钣金共鸣
  hitHull(k, r) {
    k.tone('sine', [[0, 190 * r], [0.08, 105 * r]], k.swell(0.9, 0.005, 0.09));
    k.noise('bandpass', [[0, 480 * r]], 4, k.swell(0.5, 0.005, 0.06), 0.5);
    return 0.1;
  },
  // 打在护盾上：两个纯音（纯五度）往下滑一点，带 34 Hz 的细颤，像敲在一层能量膜上
  hitShield(k, r) {
    const env = k.tremolo(k.swell(0.8, 0.012, 0.22), 34, 0.35);
    k.tone('sine', [[0, 540 * r], [0.22, 455 * r]], env);
    k.tone('sine', [[0, 810 * r], [0.22, 682 * r]], k.swell(0.25, 0.012, 0.14));
    return 0.22;
  },

  // ── 爆炸 ──
  // 小型舰：一声短促的「噗」
  boomS(k, r) {
    k.tone('sine', [[0, 115 * r], [0.12, 50 * r]], k.swell(0.9, 0.006, 0.14));
    k.noise('lowpass', [[0, 800], [0.2, 140]], 0.7, k.swell(0.45, 0.008, 0.22), 0.5 * r);
    return 0.24;
  },
  // 中型舰、弹头爆炸：「嘭」，后面拖半秒闷响
  boomM(k, r) {
    k.tone('sine', [[0, 92 * r], [0.28, 38 * r]], k.swell(1, 0.008, 0.32));
    k.noise('lowpass', [[0, 1000], [0.45, 100]], 0.7, k.swell(0.5, 0.01, 0.5), 0.45 * r);
    return 0.52;
  },
  // 大型舰：主爆之后 0.2 秒一次殉爆，底下是舰体断裂的低吟（带颤的低锯齿波）
  boomL(k, r) {
    k.tone('sine', [[0, 74 * r], [0.6, 28 * r]], k.swell(1, 0.01, 0.7));
    k.noise('lowpass', [[0, 1100], [0.9, 70]], 0.7, k.swell(0.55, 0.012, 1.0), 0.4 * r);
    k.later(0.2, () => k.tone('sine', [[0, 100 * r], [0.3, 40 * r]], k.swell(0.6, 0.008, 0.35)));
    k.tone('sawtooth', [[0, 62 * r], [1.1, 40 * r]], k.tremolo(k.swell(0.22, 0.15, 1.1), 17, 0.5), 320);
    return 1.15;
  },
  // 旗舰：三次接连的殉爆，一次比一次低，舰体的低吟拖得更长
  boomFlag(k, r) {
    k.tone('sine', [[0, 68 * r], [0.9, 24 * r]], k.swell(1, 0.012, 1.0));
    k.noise('lowpass', [[0, 1100], [1.5, 60]], 0.7, k.swell(0.6, 0.015, 1.7), 0.35 * r);
    k.later(0.24, () => k.tone('sine', [[0, 96 * r], [0.35, 36 * r]], k.swell(0.7, 0.008, 0.4)));
    k.later(0.55, () => k.tone('sine', [[0, 80 * r], [0.5, 28 * r]], k.swell(0.75, 0.008, 0.6)));
    k.tone('sawtooth', [[0, 58 * r], [1.8, 34 * r]], k.tremolo(k.swell(0.25, 0.2, 1.8), 13, 0.5), 300);
    return 1.85;
  },
  // 设施、平台、据点建筑：先「嘭」一声，再是空腔的余响（两个不成整数比的纯音）和垮塌的隆隆声
  boomBase(k, r) {
    k.tone('sine', [[0, 84 * r], [0.4, 32 * r]], k.swell(1, 0.01, 0.5));
    k.tone('sine', [[0, 176 * r]], k.swell(0.2, 0.01, 0.5));
    k.tone('sine', [[0, 263 * r]], k.swell(0.1, 0.01, 0.35));
    k.noise('bandpass', [[0, 240], [0.9, 110]], 1.5, k.tremolo(k.swell(0.8, 0.05, 0.95), 9, 0.6), 0.4 * r);
    return 1.0;
  },
  // 母星：一连串越来越沉的爆炸，一个慢慢往下掉的长音，三秒的隆隆声
  boomHome(k, r) {
    k.tone('sine', [[0, 62 * r], [1.4, 22 * r]], k.swell(1, 0.015, 1.6));
    for (const [dt, f] of [[0.3, 90], [0.7, 76], [1.2, 64], [1.8, 54]]) {
      k.later(dt, () => k.tone('sine', [[0, f * r], [0.5, f * 0.38 * r]], k.swell(0.7, 0.01, 0.6)));
    }
    k.tone('sine', [[0, 132 * r], [2.8, 44 * r]], k.swell(0.22, 0.3, 2.9));
    k.tone('sine', [[0, 198 * r], [2.8, 66 * r]], k.swell(0.1, 0.3, 2.4));
    k.noise('lowpass', [[0, 900], [3.0, 50]], 0.7, k.tremolo(k.swell(0.6, 0.03, 3.1), 7, 0.45), 0.3 * r);
    return 3.2;
  },

  // ── 彗星 ──
  // 掠过：一层缓慢起伏的低频风啸、一层更低的闷雷，底下两个相差半音多一点的低音互相拍出慢颤，再垫一点很闷的锯齿当质感。
  // 包络是平的，40 秒足够横穿六方局的大图；彗星飞走时 audio.js 提前淡出
  cometRoar(k, r) {
    const dur = 40;
    const deep = k.noise('lowpass', [[0, 150]], 0.8, k.tremolo(k.hold(1, 1.5, dur), 0.6, 0.35), 0.35 * r);
    k.wobble(deep.frequency, 0.23, 60, dur);
    const air = k.noise('bandpass', [[0, 420]], 0.7, k.hold(0.3, 2, dur), 0.6 * r);
    k.wobble(air.frequency, 0.17, 180, dur);
    k.tone('sine', [[0, 41 * r]], k.hold(0.5, 2, dur));
    k.tone('sine', [[0, 61.5 * r]], k.tremolo(k.hold(0.25, 2, dur), 3.3, 0.6));
    k.tone('sawtooth', [[0, 55 * r]], k.tremolo(k.hold(0.12, 2, dur), 0.7, 0.5), 240);
    return dur;
  },
  // 撞上舰船或建筑：一记很沉的「咚」，带一阵冰壳碎裂的细碎颤音，0.12 秒后舰体再闷响一下
  cometImpact(k, r) {
    k.tone('sine', [[0, 78 * r], [0.7, 26 * r]], k.swell(1, 0.006, 0.8));
    k.noise('lowpass', [[0, 1400], [0.5, 150]], 0.7, k.swell(0.7, 0.005, 0.55), 0.6 * r);
    k.noise('bandpass', [[0, 1100], [0.3, 600]], 2, k.tremolo(k.swell(0.35, 0.004, 0.3), 26, 0.7), 0.8 * r);
    k.later(0.12, () => k.tone('sine', [[0, 110 * r], [0.4, 40 * r]], k.swell(0.45, 0.008, 0.45)));
    return 0.85;
  },
  // 撞碎小行星：一声闷响，接着是碎石滚落一样的、带颤的沙沙隆隆声
  cometRock(k, r) {
    k.tone('sine', [[0, 95 * r], [0.5, 34 * r]], k.swell(0.8, 0.006, 0.55));
    k.noise('bandpass', [[0, 700], [0.9, 180]], 1.2, k.tremolo(k.swell(0.8, 0.01, 1.0), 13, 0.65), 0.5 * r);
    k.noise('lowpass', [[0, 500], [1.0, 80]], 0.7, k.swell(0.5, 0.01, 1.1), 0.35 * r);
    return 1.1;
  },
};

// 音量按离线测量校平（tools/audio/weapons.html）：中小武器峰值约 −24 ～ −28 dBFS，重武器约 −15 ～ −22，旗舰主武器约 −13
// 武器 id → 音色、音量、声部类别（类别决定同时能响几声，见 audio.js 的 MIX.cap）
//   gun：射速高的中小武器，齐射时每 50 毫秒只起头两声；zap：重武器；hum：光束
export const WEAPON_SOUND = {
  rail_light: { voice: 'rail', level: 0.08, kind: 'gun' },
  rail_heavy: { voice: 'railHeavy', level: 0.14, kind: 'zap' },
  nova_cannon: { voice: 'nova', level: 0.22, kind: 'zap' },
  spit: { voice: 'spore', level: 0.125, kind: 'gun' },
  acid_bomb: { voice: 'acid', level: 0.25, kind: 'gun' },
  lash: { voice: 'lash', level: 0.13, kind: 'hum' },
  devour_beam: { voice: 'devour', level: 0.25, kind: 'hum' },
  lance: { voice: 'lance', level: 0.16, kind: 'hum' },
  sun_lance: { voice: 'sunLance', level: 0.125, kind: 'hum' },
  swarm_missile: { voice: 'swarm', level: 0.16, kind: 'gun' },
  torpedo: { voice: 'torpedo', level: 0.3, kind: 'zap' },
  doom_torpedo: { voice: 'doom', level: 0.44, kind: 'zap' },
};

// 其余事件的音色：命中两种、爆炸六档（体型怎么对到哪一档在 audio.js 的 cue）。
//   hit：命中声，很密，每 50 毫秒只起一声；boom：爆炸
export const EVENT_SOUND = {
  hit_hull: { voice: 'hitHull', level: 0.07, kind: 'hit' },
  hit_shield: { voice: 'hitShield', level: 0.07, kind: 'hit' },
  boom_S: { voice: 'boomS', level: 0.1, kind: 'boom' },
  boom_M: { voice: 'boomM', level: 0.16, kind: 'boom' },
  boom_L: { voice: 'boomL', level: 0.26, kind: 'boom' },
  boom_flagship: { voice: 'boomFlag', level: 0.36, kind: 'boom' },
  boom_base: { voice: 'boomBase', level: 0.24, kind: 'boom' },
  boom_home: { voice: 'boomHome', level: 0.42, kind: 'boom' },
  comet_hit: { voice: 'cometImpact', level: 0.3, kind: 'boom' },
  comet_rock: { voice: 'cometRock', level: 0.22, kind: 'boom' },
  rock_break: { voice: 'cometRock', level: 0.17, kind: 'boom' },   // 小行星被武器打碎：复用撞石的「嘭—哗」，轻一些
  comet_roar: { voice: 'cometRoar', level: 0.34, kind: 'roar' },   // 持续音：不走声部抢占，由 audio.js 单独管
};

// 没登记的武器按弹道种类和大小借一个最接近的音色；太小的不出声
const FALLBACK = {
  shell: ['rail_light', 'rail_heavy', 'nova_cannon'],
  missile: [null, 'torpedo', 'doom_torpedo'],
  beam: ['lash', 'lance', 'sun_lance'],
};
export function soundOf(e) {
  if (WEAPON_SOUND[e.w]) return WEAPON_SOUND[e.w];
  const row = FALLBACK[e.k];
  return (row && WEAPON_SOUND[row[e.sup ? 2 : e.big ? 1 : 0]]) || null;
}

// 在 out 上搭出一声 name 音色，从 t 时刻开始。返回 { dur, srcs }；srcs 是所有声源，抢占时由调用方提前停掉。
// ac 可以是真设备也可以是 OfflineAudioContext（试听页用它离线测量）；noise 是一秒白噪声。
export function playVoice(ac, name, t, out, r, noise) {
  const srcs = [];
  const ramp = (param, pts) => {
    param.setValueAtTime(pts[0][1], t);
    for (let i = 1; i < pts.length; i++) param.exponentialRampToValueAtTime(pts[i][1], t + pts[i][0]);
  };
  const gain = (v) => { const g = ac.createGain(); g.gain.value = v; g.connect(out); return g; };
  const k = {
    // 包络（life 记下它的时长，接在上面的声源到点就停）：decay 一起音就到顶然后指数衰减；swell 用 a 秒升到顶再衰减到 dur（起音至少 4 毫秒，免得咔哒）
    decay(peak, dur) { return k.swell(peak, 0.004, dur); },
    swell(peak, a, dur) {
      const g = gain(0.0001);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(peak, t + a);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      g.gain.setValueAtTime(0, t + dur + 0.005);
      g.life = dur;
      return g;
    },
    // 平的包络：a 秒升到顶，一直保持，最后一秒降下去（持续音用）
    hold(peak, a, dur) {
      const g = gain(0.0001);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(peak, t + a);
      g.gain.setValueAtTime(peak, t + dur - 1);
      g.gain.linearRampToValueAtTime(0, t + dur);
      g.life = dur;
      return g;
    },
    filter(type, pts, q, dest) {
      const f = ac.createBiquadFilter();
      f.type = type;
      f.Q.value = q;
      ramp(f.frequency, pts);
      f.connect(dest);
      f.life = dest.life;
      return f;
    },
    // 振荡器：pts 是 [秒, 赫兹] 的折点；lp 给了就先过一道固定低通
    tone(type, pts, dest, lp) {
      const o = ac.createOscillator();
      o.type = type;
      ramp(o.frequency, pts);
      o.connect(lp ? k.filter('lowpass', [[0, lp]], 0.7, dest) : dest);
      o.start(t);
      o.stop(t + (dest.life || 1.5) + 0.03);
      srcs.push(o);
    },
    noise(type, pts, q, dest, rate) {
      const n = ac.createBufferSource();
      n.buffer = noise;
      n.loop = true;
      n.playbackRate.value = rate;
      const f = k.filter(type, pts, q, dest);
      n.connect(f);
      n.start(t, Math.random() * 0.5);
      n.stop(t + dest.life + 0.03);
      srcs.push(n);
      return f;   // 返回滤波器，持续音可以让它的频率来回摆
    },
    // 低频振荡器：tremolo 在包络前面加一级抖动的音量，返回它，声源接到它上面；wobble 让一个参数（如滤波频率）来回摆
    tremolo(env, hz, depth) {
      const am = ac.createGain();
      am.gain.value = 1 - depth / 2;
      am.connect(env);
      am.life = env.life;
      k.wobble(am.gain, hz, depth / 2, env.life);
      return am;
    },
    wobble(param, hz, amount, life = 1.5) {
      const l = ac.createOscillator(), g = ac.createGain();
      l.frequency.value = hz;
      g.gain.value = amount;
      l.connect(g).connect(param);
      l.start(t);
      l.stop(t + life + 0.03);
      srcs.push(l);
    },
    // 把 fn 里搭的声音整体推后 dt 秒（殉爆、连环爆炸）
    later(dt, fn) { t += dt; fn(); t -= dt; },
  };
  const dur = VOICES[name](k, r);
  return { dur, srcs };
}

export const VOICE_NAMES = Object.keys(VOICES);
