// 封面与菜单的文案。外壳只用英文；势力、地图在这里用它们的 id 大写显示，不读数据表里的中文名。
export const S = {
  wordmark: 'EMBERLINE',
  nav: { start: 'Begin', setup: 'Arrange', guide: 'Guide' },
  versus: ' — ', sep: ' · ',
  setup: {
    title: 'Arrange',
    sides: (n, max) => `${n} of ${max}`, needMore: (min) => `At least ${min} sides`,
    presets: { duel: 'Duel', all: 'All', random: 'Random' },
    seed: 'Seed', seedHint: 'Random', dice: 'Roll',
    speed: 'Speed', map: 'Sector',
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
      ['M', 'Sound'],
    ],
    note: 'Nothing to control. The fleets fight on their own until one home world remains.',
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
  // 对局界面是中文的，添进去的返回按钮跟随它
  inGame: { menu: '菜单', menuTitle: '返回主菜单', back: '返回菜单' },
};
