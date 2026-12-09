// 声音素材登记表：唯一的事实来源。引擎按这里加载，tools/build.mjs 按这里把文件以 base64 内嵌进 index.html。
// 来源与许可见 CREDITS.md；frames 是母版在 44.1 kHz 下的帧数，用来在解码后定出无缝循环点（去掉 MP3 编码器垫的静音）；
// gain 是这首在音乐总线上的相对音量（母版都是 −18 LUFS，但封面曲峰值高、听感偏响）。
export const CLIPS = {
  bgm_menu: { src: 'assets/audio/bgm_menu.mp3', frames: 5928361, gain: 0.6 },      // 封面：yd《Observing the Star》（CC0）
  bgm_battle: { src: 'assets/audio/bgm_battle.mp3', frames: 4536000 },  // 对局：福利亚低音型变奏（第 2 层自制）
  bgm_finale: { src: 'assets/audio/bgm_finale.mp3', frames: 3386880 },  // 终局决战：《末日经》动机（第 2 层自制）
  sfx_cannon: { src: 'assets/audio/sfx_cannon.wav' },                    // 动能炮开火（earshot explosion/near）
  sfx_explosion_large: { src: 'assets/audio/sfx_explosion_large.wav' },  // 大型 / 主力舰爆炸（earshot explosion/far）
  sfx_explosion_home: { src: 'assets/audio/sfx_explosion_home.wav' },    // 旗舰 / 母星毁灭（earshot thunder/roll）
};
