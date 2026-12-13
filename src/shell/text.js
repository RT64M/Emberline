// 封面与菜单的文案，中英各一份、键完全一致（tools/i18n-check.mjs 会核对）。字标 EMBERLINE 两种语言都不译。
// 势力、地图的名字读数据表；这里只有外壳自己的话。
import { tr } from '../i18n/lang.js';

const en = {
  pageTitle: 'Emberline',
  wordmark: 'EMBERLINE',
  nav: { start: 'Begin', setup: 'Arrange', atlas: 'Hangar', guide: 'Guide' },
  music: { on: 'Music on', off: 'Music off' },
  look: { caption: 'Look', mesh: 'Models', flat: 'Shapes', title: 'Full 3D models or flat geometric shapes (G)' },
  versus: ' — ', sep: ' · ',
  setup: {
    title: 'Arrange',
    sides: (n, max) => `${n} of ${max}`, needMore: (min) => `At least ${min} sides`,
    presets: { duel: 'Duel', all: 'All', random: 'Random' },
    seed: 'Seed', seedHint: 'Random', dice: 'Roll',
    speed: 'Speed', map: 'Sector',
    strength:'AI level', levels:{basic:'Low',default:'Mid',expert:'High',ultra:'Ultra'},
    levelHint:{basic:'Simple orders and direct pursuit',default:'Original faction tactics',expert:'Forecasts, coordination and adaptive production',ultra:'Faction-specific plans trained offline'},
    seat: 'Control', watch: 'Watch', play: 'Command',
    mode: 'Mode', modes: { standard: 'Standard', endless: 'Endless' },
    modeHint: { standard: 'A final battle settles the match', endless: 'No final battle and no one is knocked out: the weakest sides keep getting reinforcements' },
    back: 'Back', go: 'Begin',
  },
  guide: {
    title: 'Guide',
    keys: [
      ['Drag · Scroll', 'Pan and zoom'],
      ['Click', 'Follow a ship'],
      ['C', 'Director camera'],
      ['F', 'Cycle flagships'],
      ['Space', 'Pause'],
      ['1 – 5', 'Speed'],
      ['0', 'Whole field'],
      ['N · R', 'New match · Replay'],
      ['M', 'Sound effects'],
      ['B', 'Music'],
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
    note: 'Delegate the economy or tactics alone. AI strategy always includes tactics. Press T to hand selected ships over or take them back. WASD, arrows or right-drag to pan. Drag to select, right-click to order. X stops. On touch, hold and drag to select, then tap a target.',
    back: 'Back',
  },
  challengeFailed: 'Challenge preview unavailable. Run npm run challenge:serve and open dev.html with your match parameters.',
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
  nav: { start: '开始', setup: '编排', atlas: '星港', guide: '指南' },
  music: { on: '音乐 开', off: '音乐 关' },
  look: { caption: '画面', mesh: '模型', flat: '几何', title: '完整 3D 模型或几何图形（G）' },
  versus: ' — ', sep: ' · ',
  setup: {
    title: '编排战局',
    sides: (n, max) => `${n} / ${max} 方`, needMore: (min) => `至少 ${min} 方`,
    presets: { duel: '对决', all: '全员', random: '随机' },
    seed: '种子', seedHint: '随机', dice: '掷骰',
    speed: '流速', map: '星域',
    strength:'AI 强度', levels:{basic:'低',default:'中',expert:'高',ultra:'Ultra'},
    levelHint:{basic:'基础决策，近敌直追',default:'原版阵营策略',expert:'预判增援、协同集火、动态排产',ultra:'离线模拟训练，按阵营和对手选择策略'},
    seat: '指挥席', watch: '观战', play: '玩家指挥',
    mode: '模式', modes: { standard: '标准', endless: '无间断' },
    modeHint: { standard: '终局决战决出胜负', endless: '没有终局决战，也没有人出局：弱势方会不断获得增援' },
    back: '返回', go: '开战',
  },
  guide: {
    title: '操作指南',
    keys: [
      ['拖动 · 滚轮', '平移与缩放'],
      ['点击', '跟随一艘舰'],
      ['C', '导演镜头'],
      ['F', '轮看旗舰'],
      ['空格', '暂停'],
      ['1 – 5', '流速'],
      ['0', '看全局'],
      ['N · R', '新的一局 · 重放'],
      ['M', '音效'],
      ['B', '音乐'],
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
    note: '经济、战术可单独托管，战略托管必含战术。选中舰队按 T 单独交接。WASD、方向键或右键拖动平移，暂停也能用。左键框选，右键下令，X 停舰。触屏长按拖动框选，再点目标。',
    back: '返回',
  },
  challengeFailed: '挑战赛预览未能启动。请在开发版运行 npm run challenge:serve，再用原对局参数打开 dev.html。',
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
