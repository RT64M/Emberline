// 封面与菜单的文案，中英各一份、键完全一致（tools/i18n-check.mjs 会核对）。字标 EMBERLINE 两种语言都不译。
// 势力、地图的名字读数据表；这里只有外壳自己的话。
import { tr } from '../i18n/lang.js';

const en = {
  pageTitle: 'Emberline',
  wordmark: 'EMBERLINE',
  nav: { start: 'Begin', setup: 'Arrange', guide: 'Guide' },
  look: { caption: 'Look', mesh: 'Models', flat: 'Shapes', title: 'Full 3D models or flat geometric shapes (G)' },
  versus: ' — ', sep: ' · ',
  setup: {
    title: 'Arrange',
    sides: (n, max) => `${n} of ${max}`, needMore: (min) => `At least ${min} sides`,
    presets: { duel: 'Duel', all: 'All', random: 'Random' },
    seed: 'Seed', seedHint: 'Random', dice: 'Roll',
    speed: 'Speed', map: 'Sector',
    mode: 'Mode', modes: { standard: 'Standard', endless: 'Endless' },
    modeHint: { standard: 'A final battle settles the match', endless: 'No final battle and no one is knocked out: the weakest sides keep getting reinforcements' },
    back: 'Back', go: 'Begin',
  },
  guide: {
    title: 'Guide',
    keys: [
      ['Drag · Scroll', 'Pan and zoom'],
      ['Click', 'Follow a ship'],
      ['A', 'Director camera'],
      ['F', 'Cycle flagships'],
      ['Space', 'Pause'],
      ['1 – 5', 'Speed'],
      ['0', 'Whole field'],
      ['N · R', 'New match · Replay'],
      ['M', 'Sound effects'],
      ['G', 'Models / shapes'],
    ],
    // 触屏设备上换成这一张（没有键盘，F / 0 在对局底栏里有按钮）
    touch: [
      ['Drag', 'Pan'],
      ['Pinch', 'Zoom'],
      ['Tap a ship', 'Follow it'],
      ['Tap a faction card', 'Its home world'],
      ['Minimap', 'Move the camera'],
      ['Bottom bar', 'Pause · Speed · Director · Flagships'],
    ],
    note: 'Nothing to control. The fleets fight on their own until one home world remains — or forever in Endless mode.',
    back: 'Back',
  },
  loadFailed: 'The match failed to load. Reload the page.',
  // 各势力的一句话；没写的势力只显示名字
  blurb: {
    helios: 'Kinetic guns and heavy armor',
    veil: 'Drones, carriers, endless swarm',
    lumen: 'Beams and shields, few but elite',
    ash: 'Missile salvos from the edge of range',
  },
  // 添进对局界面的返回按钮
  inGame: { menu: 'Menu', menuTitle: 'Back to the main menu', back: 'Back to menu' },
};

const zh = {
  pageTitle: '烬线 Emberline',
  wordmark: 'EMBERLINE',
  nav: { start: '开始', setup: '编排', guide: '指南' },
  look: { caption: '画面', mesh: '模型', flat: '几何', title: '完整 3D 模型或几何图形（G）' },
  versus: ' — ', sep: ' · ',
  setup: {
    title: '编排战局',
    sides: (n, max) => `${n} / ${max} 方`, needMore: (min) => `至少 ${min} 方`,
    presets: { duel: '对决', all: '全员', random: '随机' },
    seed: '种子', seedHint: '随机', dice: '掷骰',
    speed: '流速', map: '星域',
    mode: '模式', modes: { standard: '标准', endless: '无间断' },
    modeHint: { standard: '终局决战决出胜负', endless: '没有终局决战，也没有人出局：弱势方会不断获得增援' },
    back: '返回', go: '开战',
  },
  guide: {
    title: '观战指南',
    keys: [
      ['拖动 · 滚轮', '平移与缩放'],
      ['点击', '跟随一艘舰'],
      ['A', '导演镜头'],
      ['F', '轮看旗舰'],
      ['空格', '暂停'],
      ['1 – 5', '流速'],
      ['0', '看全局'],
      ['N · R', '新的一局 · 重放'],
      ['M', '音效'],
      ['G', '模型 / 几何'],
    ],
    touch: [
      ['单指拖动', '平移'],
      ['双指捏合', '缩放'],
      ['轻点舰船', '跟随'],
      ['轻点势力卡', '跳到母星'],
      ['小地图', '移动镜头'],
      ['底栏', '暂停 · 流速 · 导演镜头 · 旗舰'],
    ],
    note: '不需要操作。各方舰队自行交战，直到只剩一颗母星；无间断模式下永不停歇。',
    back: '返回',
  },
  loadFailed: '对局载入失败，请刷新页面。',
  blurb: {
    helios: '动能炮与厚装甲',
    veil: '无人机与航母，无尽的蜂群',
    lumen: '光束与护盾，少而精',
    ash: '压在射程边缘的导弹齐射',
  },
  inGame: { menu: '菜单', menuTitle: '返回主菜单', back: '返回菜单' },
};

export const TEXTS = { zh, en };
export const S = tr(TEXTS);
