import { atShop, isTrading, trades } from './commerce.js';

// Two customers share a queue on wide footways. Offset each shop's clock so
// neighbours don't all turn, collect a purchase or walk off at the same time.
export function position(t, span) {
  const phase = ((t%36)+36)%36;
  if (phase<3) return [-span+(span-1.08)*phase/3,1.58,1];
  if (phase<5) return [-1.08,1.58,0];
  if (phase<6) return [-1.08*(6-phase),1.58,1];
  if (phase<21) return [0,1.58,0];
  if (phase<24) return [span*(phase-21)/3,1.58,1];
  if (phase<25) return [span,1.58+(phase-24)*.9,0];
  if (phase<31) return [span*(1-(phase-25)/3),2.48,-1];
  return [-span,2.48-Math.min(1,(phase-31)/2)*.9,0];
}

// Alternate the journal and notebook customers at a newsagent. Trades on
// narrow pavements keep their display without placing anyone in the street.
export function staffShops(city,put) {
  for (const shop of city.shops || []) {
    if (!shop.display) continue;
    const span = 3.2+shop.seed%8*.12;
    let fits = true;
    for (let t=-span;t<=span+.1 && fits;t+=.6) for (const depth of [1.58,2.48]) {
      const [x,z]=atShop(shop,t,depth);
      if (city.roof(x,z) || city.clearance(x,z,.4)<.37 || !city.open(x,z,x,z,.2,.3)) {fits=false;break;}
    }
    if (!fits) continue;
    const [x,z]=atShop(shop,0,.26);
    const queued = shop.seed%3!==0;
    const seller = put({x,z,shop,who:shop.type===0 && shop.seed%2===0 ? 2 : [0,3,7][shop.seed%3],yaw:shop.yaw});
    shop.staff = {seller,span,queued,pace:.91+(shop.seed%19)*.01};
    for (let i=0;i<=(queued?1:0);i++) {
      const female = shop.type<3 || (shop.type>=4 && i===1);
      const q=put({x,z,shop,visit:i+1,who:(female?[1,4,6]:[0,3,7])[(shop.seed+i+1)%3],yaw:shop.yaw+Math.PI});
      q.pair=[q,seller];
      q.pair.store=shop;
    }
  }
}

export function errand(q,hour,T,dt) {
  const shop = q.shop, staff=shop.staff;
  q.here = isTrading(trades[shop.type],hour);
  if (!q.here) return;
  if (!q.visit) {
    q.yaw = shop.yaw + .17*Math.sin(T*.82+q.ph);
    return;
  }
  const time = T*staff.pace+shop.seed%36+(q.visit-1)*18;
  const phase=time%36, [side,out,dir] = position(time,staff.span);
  const x = shop.x+shop.dx*side+shop.dz*out, z = shop.z+shop.dz*side-shop.dx*out;
  q.served = phase>=6 && phase<21;
  q.carry = shop.type!==5 && phase>20.6 && phase<34;
  q.available = phase>=6 && phase<10.5;
  const distance = Math.min(.25,Math.hypot(x-q.x,z-q.z));
  const yaw = phase>=24 && phase<25 ? shop.yaw : dir ? shop.yaw+dir*Math.PI/2 : shop.yaw+Math.PI+Math.atan2(side,1.8);
  const d = yaw-q.yaw;
  q.yaw += Math.atan2(Math.sin(d),Math.cos(d))*(1-Math.exp(-dt*7));
  q.walking = distance>.001;
  if (q.walking) q.ph += distance/(1.38*q.size);
  q.x=x; q.z=z;
}
