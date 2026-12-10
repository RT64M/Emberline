// 声音素材登记表：唯一的事实来源。引擎按这里加载，tools/build.mjs 按这里把文件以 base64 内嵌进 index.html。
// 来源与许可见 CREDITS.md。
export const CLIPS = {
  sfx_cannon: { src: 'assets/audio/sfx_cannon.wav' },                    // 动能炮开火（earshot explosion/near）
  sfx_explosion_large: { src: 'assets/audio/sfx_explosion_large.wav' },  // 大型 / 主力舰爆炸（earshot explosion/far）
  sfx_explosion_home: { src: 'assets/audio/sfx_explosion_home.wav' },    // 旗舰 / 母星毁灭（earshot thunder/roll）
};
