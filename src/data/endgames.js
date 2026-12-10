// 终局机制注册表：每局按种子抽一种（sim/world.js 的 drawEndgame，用种子派生的独立随机流，不打乱主随机序列），
// 开局公开在界面右上角；地址栏 ?endgame=<id>、无画面工具 --endgame <id> 可指定。
// 终局决战（balance.finale）在除入侵以外的各种机制下照常进行，是最后的兜底。
//   name    给人看的名字；规则说明按下面的数值在界面文案里现拼（ui/i18n.js 的 endgame）
//   weight  抽中的相对权重
//   finale  false：这种机制下不进终局决战、不自燃
//   off     true：这一版关闭（不参与抽签，地址栏与 --endgame 也指定不了），用于还没做完、暂不对外的机制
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

  // 第三方入侵：全场停火，所有势力联手对付入侵者；按入侵期间的得分排名决胜，打到一方全灭为止
  invasion: {
    name: { zh: '外敌入侵', en: 'Incursion' }, weight: 3, finale: false,
    off: true,                  // 发布版暂不开放（还没做完）
    warnAt: 360, arriveAt: 420,
    strength: 2.9,              // 入侵总兵力（造价）= 到达时各家舰队战力之和 × strength
    // 分波：at 为到达后多少秒，share 为占总兵力的比例；landing 在每家母星外侧各降一支同等规模的部队，main 是追打最强一家的主力（含母舰）
    waves: [
      { at: 0, share: 0.4, landing: true },
      { at: 60, share: 0.25, landing: true },
      { at: 120, share: 0.35, main: true },
    ],
    landingDist: 1500,          // 登陆点在母星背向地图中心一侧多远
    scatter: 320,               // 一支部队的散布半径
    minGroup: 260,              // 每支登陆部队至少这么多造价
    maxShips: 160,              // 一波最多多少艘
    hpMul: 3.4, dmgMul: 1.65,     // 入侵舰的船体与护盾倍率、伤害倍率：舰数不多但每艘都硬
    enrageAfter: 120,           // 最后一波到场后多少秒开始狂暴
    enrageDouble: 60,           // 狂暴后伤害每过这么多秒翻倍：保证打到一方全灭
    retargetEvery: 6,           // 入侵部队每多少秒重选目标
    // 入侵者：作为一个特殊势力挂在势力列表末尾（sim/systems/invasion.js），不进菜单、没有经济与研发。
    // 外观暂用现有舰体造型占位，配专属颜色；舰体在 data/hulls.js 的「入侵者」一节，score 是击毁它的得分。
    invader: {
      name: { zh: '虚空舰群', en: 'Void Host' }, short: { zh: '虚空', en: 'Void' }, color: '#5ee62a',
      motto: { zh: '来自星域之外', en: 'From beyond the sector' },
      roster: [['void_mite', 1.6], ['void_stalker', 1.4], ['void_maw', 1.0]],
      mothership: 'void_mothership',
      doctrine: {
        hangarEscort: { returnRadius: 2800, rejoinRadius: 1700, leash: 2400, guardRadius: 260, followSpeed: 1.2, followLead: 0.6, sensorPad: 130 },
      },
    },
  },
};
