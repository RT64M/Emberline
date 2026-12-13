// 原生观战与本地指挥辅助。隔离挑战席只执行参赛包已声明的回调。
import { think as economyThink } from './economy.js';
import { think as commandThink } from './command.js';
import { squad } from './fleet.js';
import { ship } from './ship.js';

export default {
  id: 'default',
  economy: { think: economyThink },
  command: { think: commandThink },
  combat: { squad, ship },
};
