// 终局机制的系统注册表：键名与 data/endgames.js 一致。setup(world, ctx) 在建局末尾调用一次（ctx.brain 是给特殊势力用的默认 AI），
// step(world) 每步在 exile 之后、victory 之前调用。经典局没有条目。
import * as core from './core.js';
import * as invasion from './invasion.js';

export const ENDGAME_SYSTEMS = { core, invasion };
