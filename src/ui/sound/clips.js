// 音频素材登记表：唯一的事实来源。引擎按这里加载，tools/build.mjs 按这里把文件以 base64 内嵌进 index.html。
// 来源与许可见 CREDITS.md；frames 是母版在 44.1 kHz 下的帧数，用来在解码后定出无缝循环点（去掉 MP3 编码器垫的静音）；
// gain 是这首在音乐总线上的相对音量（母版统一 −18 LUFS）。音效全部现场合成，不在这里。
export const CLIPS = {
  bgm_orbit: { src: 'assets/audio/bgm_orbit.mp3', frames: 6482700, gain: 1 },   // 封面与对局共用：《A Quiet Orbit》（Gemini 生成，见 CREDITS.md）
};

export const BGM = 'bgm_orbit';
