// 自写 AI 的起点：复制整个 template/ 目录改名（比如 brains/mybot/），把 id 改掉，在 brains/index.js 注册一行，
// 然后用 `node tools/headless.mjs --ai mybot,default --runs 20` 或网址 `?ai=mybot,default` 让它和默认 AI 对打。
//
// 一套 AI 有三个槽位，每个都可以只写一部分；没写的槽位或函数自动用默认 AI（brains/default/）的实现：
//   economy.think(world, F)   运营。势力层每 cfg.ai.thinkEvery 步调用一次（流亡、出局时不调）。
//                             研发：写 F.ai.techShare（0–1，research 系统按这个比例从收入里划研发经费）。
//                             排产：往己方空船台写 slot.hull = 舰体 id、slot.progress = 0，同时扣 F.credits（只能造 F.def.roster 里已研发档位的舰）。
//                             扩建与重建：buildFacility(world, F, 槽位, false)；防御平台：deployPlatform(...)；工厂舰进退：写设施的 ctl。
//   command.think(world, F)   指挥。紧接在 economy 之后调用。
//                             出征：createSquad(world, F.idx, 'strike', x, y) 建编队，joinSquad(u, sq) 把预备队 F.reserve 里的舰拉进去。
//                             下令：sq.order = { type, x, y, unit, node, sq, tf }，type 为 attack / capture / intercept / defend / hold / deny。
//                             界面会读 F.ai.focus（主要在打哪家）与 F.ai.stance（attack / defend / muster）。
//   combat.squad(world, sq)   编队机动。每步为每支还有可战成员的编队调用一次（成员清理与战力 sq.str 已由调度器算好）。
//                             须维护 sq.cx / sq.cy（重心，别人的指挥与镜头会读）、sq.speed，并推进锚点 sq.ax / sq.ay。
//   combat.ship(world, u, F)  单舰。每步为每艘活着的己方舰船调用一次；写 u.ctl = { x, y, speed, face }（face 为 NaN 表示顺着航向）。
//                             u.ai.focus 是它的目标，武器会优先打它；u.ai.state === 'retreat' 表示脱离战斗（不计入编队战力）。
//
// 每次思考前，perception.js 已把局势写进 F.ai（threat、threatX/Y、threatBy、homeStr、enemyShare…），可以直接用。
// 常用工具在 ../../kit.js（hostileStrength、interceptOrbit、orderPoint、formationSlot…）；默认 AI 的任何函数都可以 import 来改着用。
//
// 规矩：只动自己势力的东西（自己的钱、单位、编队、设施）；只读别人的。
// 不用 Math.random、Date 与任何浏览器接口——要随机就用 world.rng，否则同一种子不再出同一局，对局无法复现、也就没法比。
// 自己的状态挂在 F.ai、sq、u.ai 上，起个不会撞名的键（比如 F.ai.mybot = {...}）。
import defaultBrain from '../default/index.js';

export default {
  id: 'template',
  // 示例：只覆盖运营槽位，先照默认 AI 做，再在后面加自己的调整。下面这样原样转交，对局与默认 AI 完全一致。
  economy: {
    think(world, F) {
      defaultBrain.economy.think(world, F);
    },
  },
  // command 与 combat 没写：用默认 AI。想改就照 economy 的样子加上。
};
