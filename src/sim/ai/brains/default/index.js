// 默认 AI：项目自带的那一套，也是所有自写 AI 没覆盖到的槽位的回落实现。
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
