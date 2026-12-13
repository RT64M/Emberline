import { freezeData } from '../data/index.js';

// 在终局和入侵者派生完毕后封存定义。资源、进度及其他战局状态仍可正常变化。
function pin(target, key) {
  Object.defineProperty(target, key, { writable: false, configurable: false });
}

export function lockWorldConfig(world) {
  freezeData(world.cfg);
  pin(world, 'cfg');
  pin(world, 'mapDef');
  freezeData(world.endgame.def);
  Object.freeze(world.endgame); // sys 是模拟模块，只固定引用。
  pin(world, 'endgame');
  for (const faction of world.factions) {
    freezeData(faction.def);
    pin(faction, 'def');
  }
}
