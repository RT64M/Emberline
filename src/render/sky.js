// 净屏的远景。只在首次使用时生成一次，WebGL 和 Canvas 共用同一张底图。
// 低频噪声弯曲星云，高频分量刻出亮边和尘带，画面中心减少高光给主体让位。
export function createSky() {
  const size = 768, sky = document.createElement('canvas');
  sky.width = sky.height = size;
  const g = sky.getContext('2d');
  const img = g.createImageData(size, size), pixels = img.data;
  let seed = 0x7f31da;
  const random = () => {
    seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
    return (seed >>> 0) / 4294967296;
  };
  const grid = Float32Array.from({ length: 256*256 }, () => random()-0.5);
  const smooth = t => t*t*(3-2*t);
  function noise(x,y) {
    const ix = Math.floor(x), iy = Math.floor(y);
    const a = smooth(x-ix), b = smooth(y-iy);
    const l = ix & 255, r = (ix+1) & 255, t = (iy & 255) << 8, d = ((iy+1) & 255) << 8;
    return (grid[t+l]*(1-a)+grid[t+r]*a)*(1-b) + (grid[d+l]*(1-a)+grid[d+r]*a)*b;
  }
  for (let j=0, i=0; j<size; j++) for (let k=0; k<size; k++, i+=4) {
    const u = k/size, v = j/size;
    const x = 4*u + noise(3*u,3*v)*0.63;
    const y = 4*v + noise(3*v,3*u+8)*0.78;
    const cloud = noise(x,y) + 0.53*noise(x*2.15,y*2.15) + 0.26*noise(x*4.4,y*4.4)
      + 0.15*noise(x*9,y*9) + 0.085*noise(x*18,y*18) + 0.05*noise(x*37,y*37);
    const lane = v + 0.52*u - 0.78 + cloud*0.32;
    const light = 1/(1+lane*lane*39);
    const dust = (1-0.8/(1+lane*lane*1150)) * (0.68 + cloud*0.8) * light;
    const ridge = 1/(1+(lane-0.055)**2*2100);
    const warm = smooth(u);
    const glow = dust * (0.55 + 1.4*((u-0.5)**2+(v-0.5)**2));
    const grain = random()*1.55;
    const strand = Math.max(0,noise(18*x,14*y)+.45*noise(39*x,41*y)+.21);
    const filament = glow*(.48+strand*1.1)+.14*ridge*strand;
    pixels[i]   = 5 + grain + filament*(17 + 56*warm) + ridge*6;
    pixels[i+1] = 8 + grain + filament*(44 - 19*warm) + ridge*4;
    pixels[i+2] = 18 + grain + filament*(84 - 32*warm) + light*4 + ridge*6;
    pixels[i+3] = 255;
  }
  g.putImageData(img,0,0);
  for(let i=0;i<2800;i++){
    const x=random(),y=random();
    const env=Math.exp(-Math.abs(y+.52*x-.78)*7);
    g.fillStyle='rgba(185,211,255,'+(.065+env*.49*random())+')';
    g.fillRect(x*size,y*size,.4+random()*.72,.4+random()*.72);
  }
  return sky;
}
