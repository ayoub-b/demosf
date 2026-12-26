// Northwesterly sea breeze. Probe upwind rather than sampling every building
// every frame. Two side rays let air through cross streets and gaps in a block.
export function exposure(city, x, z, coast) {
  let clear = 0;
  for (const lateral of [-.38,0,.38]) {
    let reach = 1;
    for (const d of [5,13,26,45]) {
      const h = city.roof(x-d*(.6+lateral*.8),z-d*(.8-lateral*.6));
      if (h > 3) { reach = d/(d+h*3); break; }
    }
    clear += reach/3;
  }
  return (.16+.84*clear)*(1.55+2.55*Math.max(0,1-coast/400));
}

export function drivetrain(b, dt, go, grip) {
  const v = Math.max(0,b.v), k = 1-Math.exp(-dt*3);
  const target = (b.exposure || 0)*(b.wet ? 1.17 : 1)*
    (1+.14*Math.sin(b.clock*.84)+.09*Math.sin(b.clock*1.72+b.x*.04));
  b.breeze = (b.breeze || 0)+(target-(b.breeze || 0))*k;
  const s = Math.sin(b.yaw), c = Math.cos(b.yaw);
  const head = b.breeze*(.8*c-.6*s), cross = b.breeze*(.6*c+.8*s);
  b.airSpeed = Math.hypot(v+head,cross);
  const air = .012*b.airSpeed*(v+head);
  const resistance = .35+(1-grip)*1.6;
  // Three hub ratios with hysteresis. Downshift earlier into a headwind.
  const bias = .14*head+.8*(1-grip);
  let gear = b.gear || 1;
  if (gear>1 && v < (gear===3 ? 6.5 : 3.8)+bias) gear--;
  else if (gear<3 && v > (gear===1 ? 4.7 : 7.6)+bias) gear++;
  if (b.gear && gear !== b.gear && go>0) b.shift = .16;
  b.shift = Math.max(0,(b.shift || 0)-dt);
  b.gear = gear;
  const rate = Math.max(1.5,v*(gear===1 ? 1.81 : gear===2 ? 1.19 : .85));
  b.cadence = (b.cadence || 0)+(rate-(b.cadence || 0))*(1-Math.exp(-dt*11));
  // Force tapers at high cadence. The bike can roll faster than the legs.
  const top = b.sprinting ? 12.5 : 8;
  const push = Math.max(0,go)*Math.min(1,Math.max(0,(top+.9-v)/1.8));
  // Less mechanical advantage in high gear, with a short unload as the hub engages.
  const leverage = (gear===1 ? 1.09 : gear===2 ? 1 : .91) * (1-1.6*b.shift);
  return {push, air, leverage, drag:Math.max(.16,resistance+air)};
}
