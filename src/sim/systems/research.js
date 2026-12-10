// 研发：按档位整档解锁（data/tiers.js），小型开局即有，之后中型 → 大型 → 主力 → 旗舰逐档往上。
// 每个势力把一部分收入划进研发经费（比例由 AI 按局势自选）；攒够这一档的费用就立项，再过一段研发时间才解锁，之后该档全部舰种都能排产。
// 费用与时间来自势力的 research 表（data/factions.js）；势力没有舰种的档位直接跳过。
// 舰船档位全部解锁后还有一档 Lv6 终极武器（research.superweapon，见 sim/systems/superweapon.js）：它不在 TIERS 里，
// 只有势力层 AI 认为时机合适（F.ai.swGo）才开始往里投钱。
import { TIERS, UNIT_DEFS, SUPERWEAPONS } from '../../data/index.js';

// 下一档：按顺序第一个还没解锁、且本势力编制里有舰种的档位；舰船档位都解锁了就是 Lv6
function next(F) {
  for (const t of TIERS) {
    if (F.tech.known[t.id]) continue;
    if (!F.def.research?.[t.id] || !F.def.roster.some(([id]) => UNIT_DEFS[id].tier === t.id)) continue;
    return t.id;
  }
  if (!F.tech.known.superweapon && F.def.research?.superweapon && SUPERWEAPONS[F.def.superweapon]) return 'superweapon';
  return null;
}

// 等级 = 从第一档起连续解锁到第几档；舰船档位全齐且有 Lv6 时为 TIERS.length + 1
function level(F) {
  let n = 0;
  while (n < TIERS.length && F.tech.known[TIERS[n].id]) n++;
  return n === TIERS.length && F.tech.known.superweapon ? n + 1 : n;
}

export function research(world) {
  const dt = world.dt;
  if (world.finale) return;   // 终局决战：研发停摆
  for (const F of world.factions) {
    if (!F.alive) continue;
    const T = F.tech;
    if (!T.current) {
      const id = next(F);
      if (!id || id === 'superweapon' && !F.ai.swGo) continue;
      const [cost, time] = F.def.research[id];
      const ships = id === 'superweapon' ? [SUPERWEAPONS[F.def.superweapon].name] : F.def.roster.filter(([h]) => UNIT_DEFS[h].tier === id).map(([h]) => UNIT_DEFS[h].name);
      T.current = { id, ships, cost, time, fund: 0, t: 0, started: false };
    }
    const c = T.current;
    if (!c.started) {
      if (c.id === 'superweapon' && !F.ai.swGo) continue;   // 时机不对就先不往 Lv6 投钱，已投的留着
      const take = Math.min(F.credits, F.income * F.ai.techShare * dt);   // 比例由 AI 自己定
      F.credits -= take;
      c.fund += take;
      if (c.fund >= c.cost) {
        c.started = true;
        world.events.push({ t: 'spend', f: F.idx, amount: c.cost, what: { tech: c.id } });
      }
    } else {
      c.t += dt;
      if (c.t >= c.time) {
        T.known[c.id] = true;
        T.level = level(F);
        T.current = null;
        world.events.push({ t: 'tech', f: F.idx, id: c.id, ships: c.ships });
      }
    }
  }
}
