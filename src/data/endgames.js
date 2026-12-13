// 终局机制注册表：每局按种子抽一种（sim/world.js 的 drawEndgame，用种子派生的独立随机流，不打乱主随机序列），
// 开局公开在界面右上角；地址栏 ?endgame=<id>、无画面工具 --endgame <id> 可指定。
// 终局决战（balance.finale）在除入侵以外的各种机制下照常进行，是最后的兜底。
//   name    给人看的名字；规则说明按下面的数值在界面文案里现拼（ui/i18n.js 的 endgame）
//   weight  抽中的相对权重
//   finale  false：这种机制下不进终局决战、不自燃
//   off     true：这一版关闭（不参与抽签，地址栏与 --endgame 也指定不了），用于还没做完、暂不对外的机制
//   minSides  参战方数至少要多少才会出现（不写为不限）
// 其余字段是该机制自己的数值，由 sim/systems/<id>.js 读取。
export const ENDGAMES = {
  classic: { name: { zh: '经典决战', en: 'Classic' }, weight: 1 },

  // 星核争夺：中心升起星核，圈里只有一方时它的进度上涨，先占满者获胜
  core: {
    name: { zh: '星核争夺', en: 'Core Seizure' }, weight: 3, color: '#7fe7ff',
    warnAt: 330, openAt: 360,   // 秒
    radius: 660,                // 占领圈半径
    captureTime: 155,            // 圈内舰船价值正好等于 valueRef 时，从零占满要多少秒
    valueRef: 720,
    rate: [0.5, 2],             // 涨速倍率的下限与上限：一艘小艇也能慢慢占，大舰队最多快一倍
    every: 10,                  // 每多少步结算一次
  },

  // 第三方入侵：异次元恶魔「深渊军团」从裂隙里杀进来（sim/systems/invasion.js）。
  // 流程：预告 → 先遣队在每家母星背后骚扰（各家照常互打）→ 地图中心炸成黑洞，吸走附近的舰船 → 黑洞散去露出入侵者的巢门、船坞、
  // 母舰与舰队，全场停火联手迎敌 → 陆续再开几个小裂隙，各露出一座前哨和一支舰队 → 入侵者狂暴。按入侵期间的得分排名决胜，打到一方全灭为止。
  invasion: {
    name: { zh: '外敌入侵', en: 'Incursion' }, weight: 3, finale: false,
    minSides: 4,                // 参战方数不到这个数的对局不会抽到（指定了也改为按种子抽，见 sim/world.js 的 drawEndgame）
    warnAt: 360,                // 预告：异常空间读数
    // 先遣队：从 at 起按战力从低到高，每 every 秒在下一家母星背向中心一侧降一小股。规模在 at 时一次定好：这家当时的战力 × share，
    //   share 从第一股的 share[0] 线性涨到最后一股的 share[1]，不少于 min，且每股至少是前一股的 grow 倍——一股比一股强。
    //   只骚扰节点与前沿设施，不打母星，不停火。
    //   structFloor：先遣队的船打建筑（含母星）最多打到这个血量比例，只能骚扰、攻不下基地（sim/systems/damage.js）
    vanguard: { at: 390, every: 14, share: [0.12, 0.24], min: 150, grow: 1.2, maxShips: 18, dist: 1500, scatter: 240, structFloor: 0.3, roster: [['void_mite', 2.2], ['void_stalker', 1]] },
    // 主裂隙：地图中心的黑洞。r 吸引半径，horizon 视界（掉进去即毁），pull 视界处每秒拉多远（往外减到 edge 倍），grow 秒内涨满，life 秒后散去
    arriveAt: 480,
    rift: { life: 16, grow: 4, r: 2400, horizon: 240, pull: 300, edge: 0.15 },
    strength: 1.5,              // 入侵总兵力（造价）= 黑洞出现时各家舰队战力之和 × strength；主裂隙与各小裂隙按 share 分
    // 现身：巢门在中心，船坞在它两侧，母舰与舰队在外圈
    main: { share: 0.55, gate: 'void_gate', forge: 'void_forge', forges: 2, forgeDist: 560, fleetDist: 760 },
    // 小裂隙：主裂隙散去后 first 秒开第一个，之后每 every 秒一个；个数按参战方数（count[方数 - 4]）；
    // 位置在星系圆盘内（离中心不超过最远的母星或节点），离每家母星至少 minHome，离地图边缘至少 margin；散去后露出一座前哨（outpost）与一支舰队（总兵力 × share）
    minor: { count: [2, 3, 4], first: 70, every: 80, life: 10, grow: 3, r: 1300, horizon: 140, pull: 220, edge: 0.15, outpost: 'void_outpost', share: 0.15, minHome: 2600, margin: 1200, tries: 40 },
    scatter: 340,               // 一支部队的散布半径
    maxShips: 160,              // 一支部队最多多少艘
    hpMul: 2.2, dmgMul: 1.3,    // 入侵舰船体与力场的倍率、伤害倍率（建筑不乘）
    enrageAfter: 150,           // 最后一个小裂隙现身后多少秒开始狂暴
    enrageDouble: 60,           // 狂暴后伤害每过这么多秒翻倍：保证打到一方全灭
    retargetEvery: 6,           // 入侵部队每多少秒重选目标
    // 入侵者的经济：每秒基础收入 trickle，抽干节点另得一大笔；船坞每 every 秒把空船台排上舰（按 roster 权重，钱不够就等）
    economy: { trickle: 3, every: 4, launch: 6 },   // launch：预备队攒到这么多艘就编成一支打击部队出发
    // 侵蚀节点：入侵舰船在节点占领圈里、圈里没有参战势力的舰船时累积进度，time 秒占满；有人在场时按 decay 倍速回退。
    // 占满后：devour 里的类型（以及 value 不低于 relayValue 的中继站）被吞噬——从地图上永久消失；其余被抽干——入侵者得 drain × value，节点变回无主
    corrupt: { time: 25, decay: 2, devour: ['forge'], relayValue: 2, drain: 220 },
    // 额外增援（复用 sim/systems/reinforce.js 的 arrive，不占用整局那一次条件增援）：
    //   local  单家告急：母星 radius 内的入侵兵力超过这家舰队的 ratio 倍，或母星船体低于 homeHp；每家最多 max 次，间隔 cooldown 秒
    //   global 全场劣势：联军总战力低于入侵者总战力的 ratio 倍时，给每家各发一支，整局一次
    comeback: { local: { power: 0.6, ratio: 1.5, radius: 2600, homeHp: 0.5, max: 2, cooldown: 90 }, global: { power: 0.5, ratio: 0.6 } },
    // 入侵者：作为一个特殊势力挂在势力列表末尾（sim/systems/invasion.js），不进菜单、不参与胜负。
    // 舰体在 data/hulls.js、建筑在 data/facilities.js 的「深渊军团」一节；画面风格 style 见 render/models/abyss.js
    invader: {
      name: { zh: '深渊军团', en: 'Abyssal Legion' }, short: { zh: '深渊', en: 'Abyss' }, color: '#5ee62a', style: 'abyss',
      motto: { zh: '裂隙彼端的饥饿', en: 'The hunger beyond the rift' },
      roster: [['void_mite', 1.6], ['void_stalker', 1.4], ['void_maw', 1.0]],
      mothership: 'void_mothership',
      doctrine: {
        hangarEscort: { returnRadius: 2800, rejoinRadius: 1700, leash: 2400, guardRadius: 260, followSpeed: 1.2, followLead: 0.6, sensorPad: 130 },
      },
    },
  },
};
