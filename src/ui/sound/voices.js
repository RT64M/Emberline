// 音色表：武器开火（每种武器一个）、命中（舰体 / 护盾）、爆炸（按体型分档），全部音效用 Web Audio 现场合成。背景音乐单独加载。
// 这里只管「一声是什么样」：返回未经定位与音量处理的节点；多响、在哪边、同时几声由 audio.js 管。
// 设计取向见 sfx/SOUND_STYLE.md：势力之间靠「音高走向 + 质感」区分，而不是靠高频——
//   赫利俄斯   动能炮：音高急坠的一声「嗵」，干净、不带噪声；
//   维尔蜂群   生物武器：空筒共鸣的「嘭」、湿的「咕啾」、带颤的低吼；
//   辉晶议会   晶体光束：0.1.0 原版的一声低通三角波「嗡」，旗舰主束更低更长（用户 2026-12-10 指定用回）；
//   灰烬流亡者 导弹：0.1.0 原版的一声三角波下滑「啾」（用户 2026-12-10 指定用回）；蜂群导弹是一声很轻的「嗖」。
// 每个音色出口统一过一道 3.2 kHz 低通（audio.js 里加），所以再怎么调也不会尖。
//
// 命中：舰体是闷的一声「咚」，护盾是一声往下滑的柔和「嗡」，一听就知道打在什么上。
// 爆炸：战舰一档比一档低、长，大舰带接连的殉爆和舰体的低吟；基地是「垮」——空腔的余响加持续的隆隆声。
// 小行星被打碎：碎石崩开的「嘭—哗」。彗星不出声（用户 2026-12-10 决定移除）。
// 深渊军团（外敌入侵）：电弧是被高速颤动切碎的「噼啪」，连锁电弧一跳比一跳高；引力武器是往下弯的低频「嗡—呜」和吸气声；
//   黑洞是另一种持续音——比彗星更低、一下一下往里吸的搏动；力场受击是往上弯的玻璃质「嗡」，和舰船护盾往下滑的那声分开。
//
// 加一种武器的声音：在 VOICES 里写一个函数，再在 WEAPON_SOUND 里登记武器 id。

// 音色函数签名：(k, r) => 时长（秒）。k 是下面 kit() 给的小工具，r 是这一声的随机变调系数（约 0.96–1.04）。
// 短音标有不同的音程走向。共用现有的声音预算与抢占淡出。
const motif = (notes, length, timbre = 'sine') => (k, r) => {
  for (const [at, hz, amp, bend = 1] of notes) k.later(at, () => {
    const span = length - at;
    k.tone(timbre, [[0, hz*r], [span, hz*r*bend]], k.swell(amp, Math.min(.035, span*.12), span), 2150);
  });
  return length;
};
const VOICES = {
  link: motif([[0,391,.55],[.095,587,.39],[.17,782,.19]],.68),
  launch: motif([[0,156,.46,1.5],[.07,311,.21,1.2]],.34,'triangle'),
  ready: motif([[0,196,.43],[.13,293,.37],[.26,392,.32]],.96),
  star: motif([[0,130,.65],[.07,196,.39],[.21,392,.3],[.31,523,.23]],1.65,'triangle'),
  shatter: motif([[0,1078,.32,.6],[.031,711,.51,.46],[.079,1364,.21,.65],[.12,211,.62,.34]],.66),
  deflect: motif([[0,484,.43,.43],[.024,1200,.2,.3]],.14),
  jump(k,r) {
    k.noise('bandpass',[[0,120],[.24,1500],[.5,340],[1.3,80]],1.2,k.swell(.66,.27,1.32),r);
    k.tone('triangle',[[0,44*r],[.32,218*r],[.39,66*r],[1,38]],k.swell(.54,.29,1.03),740);
    k.later(.34,()=>k.tone('sine',[[0,112],[.26,42]],k.decay(.92,.8)));
    return 1.32;
  },
  impactStone(k,r) {
    k.noise('bandpass',[[0,1940],[.13,210],[.45,105]],.68,k.decay(1,.48),r);
    k.tone('triangle',[[0,171*r],[.14,56]],k.decay(.55,.34),760);
    return .48;
  },
  corona: motif([[0,130,.51,2],[.07,260,.38,2],[.18,98,.54,.42]],1.24,'triangle'),
  spores: motif([[0,162,.56,.47],[.13,184,.37,.38],[.26,82,.48,.6]],1.5,'sawtooth'),
  split: motif([[0,391,.45],[.085,587,.35],[.17,782,.32],[.27,1174,.22]],1.45),
  salvo: motif([[0,138,.62,.53],[.105,103,.53,.64],[.21,84,.58,.63]],.82,'triangle'),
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
  // 晶矛（0.1.0 原版）：两个纯五度的三角波过一道往下扫的低通，起音放缓，一声「嗡」
  lance(k, r) {
    const f0 = 330 * r;
    const lp = k.filter('lowpass', [[0, 1400], [0.32, 500]], 1, k.swell(1, 0.03, 0.32));
    for (const m of [1, 1.503]) k.tone('triangle', [[0, f0 * m], [0.32, f0 * m * 0.8]], lp);
    return 0.32;
  },
  // 日耀晶矛（0.1.0 旗舰主束原版）：同一声「嗡」，更低、更长，往下沉得更多
  sunLance(k, r) {
    const f0 = 150 * r;
    const lp = k.filter('lowpass', [[0, 900], [0.9, 220]], 1, k.swell(1, 0.08, 0.9));
    for (const m of [1, 1.503]) k.tone('triangle', [[0, f0 * m], [0.9, f0 * m * 0.6]], lp);
    return 0.9;
  },
  // 蜂群导弹：很轻的一声「嗖」，音色往上走（2026-12-09 版，用户 2026-12-10 指定用回）
  swarm(k, r) {
    k.noise('bandpass', [[0, 400 * r], [0.14, 1100 * r]], 1.5, k.swell(1, 0.03, 0.18), 0.6);
    return 0.18;
  },
  // 重型鱼雷与灭世鱼雷：用回 0.1.0 最早的合成音（用户 2026-12-10 指定），共用一声三角波下滑「啾」
  missile(k, r) {
    k.tone('triangle', [[0, 220 * r], [0.35, 90 * r]], k.decay(1, 0.35));
    return 0.35;
  },

  // ── 深渊军团 ──
  // 邪能电弧（魔仆）：一小段被 70 Hz 颤动切碎的带通噪声，底下一点闷的锯齿嗡声，「噼啪」
  felArc(k, r) {
    k.noise('bandpass', [[0, 1300 * r], [0.12, 700 * r]], 2.5, k.tremolo(k.swell(0.8, 0.004, 0.13), 70, 0.9), 0.9);
    k.tone('sawtooth', [[0, 120 * r], [0.12, 100 * r]], k.swell(0.3, 0.004, 0.12), 700);
    return 0.13;
  },
  // 连锁电弧（怨灵）：三下接连的噼啪，一跳比一跳高，最后留一点嗡鸣
  chainArc(k, r) {
    [[0, 1], [0.08, 1.26], [0.16, 1.5]].forEach(([dt, m]) => k.later(dt, () => {
      k.noise('bandpass', [[0, 900 * m * r], [0.1, 600 * m * r]], 3, k.tremolo(k.swell(0.75, 0.004, 0.11), 60, 0.9), 0.9);
      k.tone('sawtooth', [[0, 110 * m * r]], k.swell(0.35, 0.004, 0.1), 800);
    }));
    k.tone('triangle', [[0, 220 * r], [0.35, 200 * r]], k.tremolo(k.swell(0.2, 0.02, 0.35), 24, 0.6), 900);
    return 0.36;
  },
  // 引力井（渊锚）：往下弯的低频「嗡—呜」，带 6 Hz 的慢颤，像空间被往里压
  gravWell(k, r) {
    k.tone('sine', [[0, 96 * r], [0.5, 48 * r]], k.tremolo(k.swell(0.9, 0.03, 0.5), 6, 0.5));
    k.tone('triangle', [[0, 144 * r], [0.5, 70 * r]], k.swell(0.25, 0.03, 0.4), 500);
    k.noise('lowpass', [[0, 300], [0.45, 90]], 1, k.swell(0.3, 0.05, 0.45), 0.35 * r);
    return 0.5;
  },
  // 奇点（深渊之主）：一口往里吸的长气——噪声由亮到暗、音高往下掉，底下一个越压越低的正弦
  singularity(k, r) {
    k.noise('bandpass', [[0, 1500 * r], [0.9, 160 * r]], 2, k.swell(0.7, 0.25, 0.95), 0.6);
    k.tone('sine', [[0, 110 * r], [0.95, 33 * r]], k.swell(0.9, 0.15, 0.95));
    k.tone('sine', [[0, 165 * r], [0.95, 50 * r]], k.swell(0.25, 0.15, 0.8));
    return 0.95;
  },
  // 奇点坍缩：先一小口往里收（慢起音），再一记很沉的「咚」和带颤的余响
  collapse(k, r) {
    k.noise('bandpass', [[0, 900], [0.2, 250]], 2, k.swell(0.5, 0.18, 0.22), 0.5 * r);
    k.later(0.2, () => {
      k.tone('sine', [[0, 70 * r], [0.9, 24 * r]], k.swell(1, 0.006, 1.0));
      k.tone('sine', [[0, 140 * r], [0.6, 60 * r]], k.swell(0.3, 0.006, 0.6));
      k.noise('lowpass', [[0, 700], [0.9, 60]], 0.7, k.tremolo(k.swell(0.6, 0.01, 0.95), 9, 0.5), 0.35 * r);
    });
    return 1.25;
  },
  // 黑洞：持续音。两个相差小三度的低音被 1.1 Hz 的搏动一下一下往里吸，上面一层滤波频率慢慢下沉的气流
  holeRoar(k, r) {
    const dur = 40;
    k.tone('sine', [[0, 36 * r]], k.tremolo(k.hold(0.8, 1.2, dur), 1.1, 0.7));
    k.tone('sine', [[0, 43 * r]], k.tremolo(k.hold(0.45, 1.2, dur), 1.1, 0.7));
    k.tone('sawtooth', [[0, 72 * r]], k.tremolo(k.hold(0.22, 1.5, dur), 2.2, 0.6), 220);   // 小音箱放不出 40 Hz，靠这一层听见
    const air = k.noise('bandpass', [[0, 380], [dur, 150]], 0.8, k.tremolo(k.hold(0.45, 1, dur), 1.1, 0.5), 0.5 * r);
    k.wobble(air.frequency, 0.3, 80, dur);
    return dur;
  },
  // 裂隙撕开：低频的「撕」——一道往下扫的闷锯齿加一大团隆隆声，最后落进一个很低的长音
  riftOpen(k, r) {
    k.tone('sawtooth', [[0, 160 * r], [1.4, 40 * r]], k.swell(0.5, 0.05, 1.5), 400);
    k.noise('lowpass', [[0, 1200], [2.2, 60]], 0.7, k.tremolo(k.swell(0.9, 0.04, 2.3), 8, 0.5), 0.4 * r);
    k.tone('sine', [[0, 58 * r], [2.4, 28 * r]], k.swell(1, 0.02, 2.5));
    k.tone('sine', [[0, 87 * r], [2, 42 * r]], k.swell(0.3, 0.05, 2));
    return 2.5;
  },
  // 力场受击：往上弯的一声玻璃质「嗡」，带 18 Hz 细颤（舰船护盾那声是往下滑的，两者一听能分开）
  fieldHit(k, r) {
    const env = k.tremolo(k.swell(0.6, 0.01, 0.2), 18, 0.5);
    k.tone('sine', [[0, 330 * r], [0.2, 400 * r]], env);
    k.tone('sine', [[0, 495 * r], [0.2, 600 * r]], k.swell(0.15, 0.01, 0.14));
    return 0.2;
  },
  // 力场被打空：一串往下掉的「叮」碎开，再一记闷响
  fieldBreak(k, r) {
    [[0, 660], [0.06, 520], [0.12, 410], [0.19, 330], [0.27, 260]].forEach(([dt, f]) => k.later(dt, () => k.tone('sine', [[0, f * r], [0.15, f * 0.9 * r]], k.swell(0.3, 0.004, 0.16))));
    k.tone('sine', [[0, 120 * r], [0.5, 50 * r]], k.swell(0.8, 0.01, 0.55));
    return 0.6;
  },
  // 节点被吞噬：越吸越紧的一口气（音高往上爬），然后一声塌陷的闷响
  nodeDevour(k, r) {
    k.noise('bandpass', [[0, 200 * r], [0.7, 1100 * r]], 3, k.swell(0.6, 0.6, 0.75), 0.5);
    k.tone('sine', [[0, 60 * r], [0.7, 130 * r]], k.swell(0.4, 0.6, 0.72));
    k.later(0.72, () => {
      k.tone('sine', [[0, 90 * r], [0.7, 30 * r]], k.swell(1, 0.006, 0.8));
      k.noise('lowpass', [[0, 600], [0.6, 80]], 0.7, k.swell(0.5, 0.01, 0.65), 0.4 * r);
    });
    return 1.55;
  },
  // 节点被抽干：一道往远处流走的气声，音高慢慢往下沉
  nodeDrain(k, r) {
    k.noise('bandpass', [[0, 700 * r], [1.0, 220 * r]], 2, k.tremolo(k.swell(0.6, 0.15, 1.0), 5, 0.5), 0.5);
    k.tone('triangle', [[0, 180 * r], [1.0, 90 * r]], k.swell(0.3, 0.1, 1.0), 500);
    return 1.0;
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

  // ── 小行星 ──
  // 小行星被打碎：一声闷响，接着是碎石滚落一样的、带颤的沙沙隆隆声
  rockBreak(k, r) {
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
  lance: { voice: 'lance', level: 0.07, kind: 'hum' },
  sun_lance: { voice: 'sunLance', level: 0.16, kind: 'hum' },
  swarm_missile: { voice: 'swarm', level: 0.16, kind: 'gun' },
  torpedo: { voice: 'missile', level: 0.09, kind: 'zap' },
  doom_torpedo: { voice: 'missile', level: 0.09, kind: 'zap' },
  fel_arc: { voice: 'felArc', level: 0.18, kind: 'gun' },
  chain_arc: { voice: 'chainArc', level: 0.3, kind: 'zap' },
  grav_well: { voice: 'gravWell', level: 0.16, kind: 'zap' },
  singularity: { voice: 'singularity', level: 0.38, kind: 'zap' },
};

// 其余事件的音色：命中两种、爆炸六档（体型怎么对到哪一档在 audio.js 的 cue）。
//   hit：命中声，很密，每 50 毫秒只起一声；boom：爆炸
export const EVENT_SOUND = {
  jump: { voice: 'jump', level: .235, kind: 'signal' },
  link: { voice: 'link', level: .095, kind: 'signal' },
  launch: { voice: 'launch', level: .054, kind: 'signal' },
  ready: { voice: 'ready', level: .115, kind: 'signal' },
  star: { voice: 'star', level: .175, kind: 'signal' },
  shatter: { voice: 'shatter', level: .154, kind: 'zap' },
  deflect: { voice: 'deflect', level: .064, kind: 'hit' },
  meteor: { voice: 'impactStone', level: .144, kind: 'hit' },
  lance: { voice: 'corona', level: .26, kind: 'signal' },
  bloom: { voice: 'spores', level: .175, kind: 'signal' },
  prism: { voice: 'split', level: .205, kind: 'signal' },
  barrage: { voice: 'salvo', level: .25, kind: 'signal' },
  hit_hull: { voice: 'hitHull', level: 0.07, kind: 'hit' },
  hit_shield: { voice: 'hitShield', level: 0.07, kind: 'hit' },
  boom_S: { voice: 'boomS', level: 0.1, kind: 'boom' },
  boom_M: { voice: 'boomM', level: 0.16, kind: 'boom' },
  boom_L: { voice: 'boomL', level: 0.26, kind: 'boom' },
  boom_flagship: { voice: 'boomFlag', level: 0.36, kind: 'boom' },
  boom_base: { voice: 'boomBase', level: 0.24, kind: 'boom' },
  boom_home: { voice: 'boomHome', level: 0.42, kind: 'boom' },
  rock_break: { voice: 'rockBreak', level: 0.17, kind: 'boom' },   // 小行星被武器打碎
  // 深渊军团（外敌入侵）
  hole_roar: { voice: 'holeRoar', level: 0.3, kind: 'roar' },      // 黑洞持续音，由 audio.js 单独管
  collapse: { voice: 'collapse', level: 0.3, kind: 'boom' },
  rift_open: { voice: 'riftOpen', level: 0.32, kind: 'boom' },
  field_hit: { voice: 'fieldHit', level: 0.09, kind: 'hit' },
  field_break: { voice: 'fieldBreak', level: 0.18, kind: 'boom' },
  node_devour: { voice: 'nodeDevour', level: 0.3, kind: 'boom' },
  node_drain: { voice: 'nodeDrain', level: 0.45, kind: 'boom' },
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
  let dur = VOICES[name](k, r);
  // 断裂的金属回弹和冲击后的低频尾音，保留原来各阵营的主音色。
  if (['boomFlag','boomBase','boomL','boomHome'].includes(name)) {
    const at = name === 'boomHome' ? 1.4 : .18;
    k.later(at, () => {
      k.tone('sine', [[0,96*r],[.29,44],[1.05,31]],k.swell(.39,.022,1.14));
      k.tone('triangle',[[0,375*r],[.41,156]],k.tremolo(k.swell(.12,.06,.65),17,.46),820);
    });
    dur = Math.max(dur, at+1.14);
  }
  return { dur, srcs };
}
