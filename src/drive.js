// Alternate vehicles still use the bicycle's swept movement and ground contacts.
const follow=(a,b,k,dt)=>a+(b-a)*(1-Math.exp(-dt*k));
export function drive(b,input,dt,grip) {
  const {go}=input, speed=Math.max(0,b.v), board=b.vehicle==='skateboard', cart=b.vehicle==='carrossa';
  const power=Math.max(0,go), boosting=input.sprint && power>0;
  b.throttle=follow(b.throttle,power,cart?3:9,dt);
  b.airSpeed=Math.hypot(speed+(b.breeze||0)*Math.cos(b.yaw),.4*(b.breeze||0));
  b.boosting=boosting;
  let v=b.v;
  if(cart) {
    const target=(boosting?4.6:2.55)*b.throttle;
    v+=Math.max(-2.6,Math.min(1.34,(target-v)*1.95))*dt;
  } else if(board) {
    const cap=boosting?8.2:5.95, cycling=power>0 && speed<cap;
    const before=b.kick;
    b.kickWeight=follow(b.kickWeight,cycling?1:0,10,dt);
    if(cycling || b.kickWeight>.01)b.kick=(before+dt*(boosting?1.54:1.04))%1;
    else b.kick=.12;
    const contact=b.kick>=.14 && b.kick<.51;
    if(contact && before<.14 && cycling)b.kickCount=(b.kickCount||0)+1;
    const thrust=contact ? Math.sin((b.kick-.14)/.37*Math.PI) : 0;
    const roll=.35+.008*speed*speed+(1-grip)*2.1;
    v-=Math.sign(v)*Math.min(Math.abs(v),roll*dt);
    if(cycling)v+=dt*power*thrust*(boosting?12:9)*Math.min(1,(cap-speed)*.94);
  } else {
    const limit=boosting?20.5:15.8;
    v-=Math.sign(v)*Math.min(Math.abs(v),(.58+.006*speed*speed)*dt);
    if(go>0)v+=dt*b.throttle*(5.75-.102*speed)*Math.max(0,Math.min(1,(limit-speed)/3.2))*grip;
    b.rpm=follow(b.rpm||.81,.78+.069*speed+.37*b.throttle,6,dt);
  }
  if(go>=0)b.holdBrake=false;
  if(go<0) {
    if(b.v>0) {
      b.holdBrake=true;
      v=Math.max(0,b.v+go*grip*(cart?3.5:board?4.5:9.1)*dt);
    } else if(!b.holdBrake || input.reverse) v=Math.max(cart?-.72:-1.35,b.v+go*dt*1.6);
    else v=0;
  }
  if(!go && Math.abs(v)<.025)v=0;
  return v;
}

// Approximate the cart, shafts and animal with overlapping circles.
const cartBody=[[-1.02,.76],[-.34,.77],[.32,.68],[1,.46],[1.68,.46],[2.28,.39]];
export function collideCart(b) {
  const dx=Math.sin(b.yaw),dz=-Math.cos(b.yaw);
  let impact=0;
  for(const [offset,width] of cartBody) {
    b.x+=dx*offset;b.z+=dz*offset;
    impact=Math.max(impact,b.collide(width));
    b.x-=dx*offset;b.z-=dz*offset;
  }
  return impact;
}
