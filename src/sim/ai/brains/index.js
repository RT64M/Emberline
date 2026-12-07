// AI 注册表：键名就是 ?ai= 与 --ai 里写的名字。新写一套 AI：复制 template/ 改名，在这里加一行。
import defaultBrain from './default/index.js';
import template from './template/index.js';

export const BRAINS = {
  default: defaultBrain,
  template,
};
