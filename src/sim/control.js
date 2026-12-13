// 按权限判断，席位是否属于本机不改变模拟规则。
export const aiEconomy = F => F.assist?.economy ?? true;
export const aiStrategy = F => F.assist?.strategy ?? true;
export const autoTarget = (F, sq) => !F.assist || sq?.role === 'strike' ||
  (sq === F.reserve && aiStrategy(F));
