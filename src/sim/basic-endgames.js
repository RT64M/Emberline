// 全场低档的标准局使用同一份公开时间表。局部副本避免污染下局和挑战赛。
export function basicEndgame(w) {
  const {id,def}=w.endgame;
  if (id==='classic') {
    const finale={...w.cfg.finale,erodeFrom:390,startAt:465,warn:45};
    w.cfg={...w.cfg,finale};
    w.endgame.def={...def,basicPace:true,startAt:finale.startAt};
  } else if (id==='core') {
    const openAt=w.sides===2?330:390;
    w.endgame.def={...def,basicPace:true,openAt,warnAt:openAt-30,
      captureTime:w.sides===2?155:180};
  } else if (id==='invasion') {
    const extra=Math.min(2,w.sides-4);
    w.endgame.def={...def,basicPace:true,warnAt:220,arriveAt:326,
      vanguard:{...def.vanguard,at:250,every:12,share:[0.10,0.19],grow:1.04},
      minor:{...def.minor,first:58,every:[54,42,34][extra],share:0.45/(2+extra)},
      partialCredit:0.6};
  }
}

// 黑洞散去时重新取样。预算只按在场势力的可用舰队计算，不按阵营和档位设优势。
export function invasionBudget(w) {
  let total=0, top=0, ready=0;
  for(const f of w.factions) if(!f.invader&&f.alive){
    total+=f.strength;
    top=Math.max(top,f.strength);
    if(f.strength>0)ready++;
  }
  const cover=total?Math.min(1,2*(1-top/total)):0;
  // 固定的巢门与母舰占小队联军更大的份额。四支舰队以上按完整预算，额外前哨不再叠加兵力系数。
  const scale=ready>=4 ? 1 : 0.90;
  return Math.max(320*Math.max(1,ready),total*scale*(0.75+0.25*cover));
}
