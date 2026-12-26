import { Shape, Scatter, paint } from './kit.js';
import { trades, isTrading } from './commerce.js';

// Each counter is built just once. The stock is a separate instanced mesh
// so a whole trade can pack up when its shutters come down.
const wood = '#8d552f', gold = '#c99e52', dark = '#3a3028', cream = '#fff0cc';
const inks = ['#1a5857','#993932','#edb955','#3c5180','#eadac2','#552d49'];
function stock(type) {
  const s = new Shape();
  const box = (w,h,d,x,y,z,color,angle=0) => s.box(w,h,d,{at:[x,y,z],color,rot:[angle,0,0]});
  const cylinder = (r,h,x,y,z,color) => s.cyl(r,r,h,8,{at:[x,y,z],color});
  if (type===0) {
    // Coloured glass and mineral water bottles, crates of oranges.
    for(let i=0;i<7;i++) {
      const x=-.77+i*.122, c=i%2?'#477e67':'#5e939d';
      cylinder(.052,.24,x,1.01,-.79,c);
      cylinder(.026,.092,x,1.17,-.79,c);
      cylinder(.054,.078,x,1.02,-.79,i%2?cream:'#b84129');
      cylinder(.03,.022,x,1.226,-.79,gold);
    }
    for(let i=0;i<16;i++) s.ball(.091,{at:[.145+i%4*.18,1.01+.045*(i%2),-.78+Math.floor(i/4)*.154],
      color:i%2?'#ec8b20':'#d86612'},6);
    box(.87,.15,.035,.43,.98,-.9,wood);
  } else if(type===1) {
    for(let j=0;j<4;j++) for(let i=0;i<3+j%2;i++) {
      const x=-.63+j*.42, y=.93+.079*i;
      s.cyl(.187,.2,.08,12,{at:[x,y,-.61],color:i%2?'#ce8139':'#efb661'});
      box(.163,.006,.02,x,y+.04,-.61,'#93501f');
    }
    for(let i=0;i<5;i++) box(.25,.035,.19,-.65+i*.31,.926,-.824,'#e1ac55',-.19);
  } else if(type===2) {
    for(let i=0;i<9;i++){
      const x=-.77+i*.19, h=Math.abs(x)<.31?.22:.64+.15*(i%3);
      cylinder(.092,h,x,.9+h/2,-.48,inks[i%6]);
      cylinder(.095,.035,x,.98,-.48,gold);
      cylinder(.05,.024,x,.91+h,-.48,cream);
      box(.185,.5,.06,x,.7,-.925,inks[(i+2)%6]);
      box(.186,.036,.065,x,.52,-.93,gold);
    }
  } else if(type===3) {
    box(1.59,.63,.08,0,1.2,-.41,dark);
    for(let i=0;i<12;i++) {
      const x=-.66+i%6*.26, y=1.04+Math.floor(i/6)*.27;
      box(.139,.225,.043,x,y,-.47,inks[(i+Math.floor(i/6))%6]);
      box(.044,.045,.02,x+.036,y+.074,-.5,dark);
      box(.072,.027,.02,x,y-.044,-.5,cream);
    }
  } else if(type===4) {
    for(let j=0;j<2;j++) {
      const z=-.85+j*.18, y=1.02+j*.27;
      box(1.68,.22,.075,0,y,z+.03,wood);
      for(let i=0;i<5;i++) {
        const x=-.64+i*.32;
        box(.3,.39,.044,x,y+.08,z,cream,.19);
        box(.257,.06,.02,x,y+.22,z-.011,inks[(i+j)%6],.19);
        box(.16,.132,.02,x+.04,y+.099,z-.044,inks[(i+j+3)%6],.19);
      }
    }
  } else {
    // Ribbed brass kettle, glasses, a tray and a small stack of saucers.
    cylinder(.29,.023,-.4,.916,-.64,gold);
    s.ball(.156,{at:[-.4,1.077,-.64],color:'#ced2c3'},9);
    cylinder(.105,.029,-.4,1.226,-.64,gold);
    cylinder(.03,.058,-.4,1.269,-.64,dark);
    s.tube([[-.29,1.04,-.64],[-.184,1.075,-.64],[-.133,1.2,-.64]],.024,{color:gold},6);
    s.torus(.106,.02,{at:[-.56,1.08,-.64],color:dark},5,10);
    for(let i=0;i<4;i++) {
      cylinder(.048,.15,-.039+i*.128,.982,-.76,'#b87735');
      cylinder(.049,.024,-.039+i*.128,1.045,-.76,cream);
      cylinder(.14,.02,.61,.931+i*.028,-.6,cream);
    }
  }
  return s.build();
}

export function displays(scene, stores) {
  const mat = paint(), board = new Shape();
  board.box(1.78,.74,.57,{at:[0,.48,-.6],color:wood})
    .box(1.86,.075,.64,{at:[0,.856,-.6],color:'#c08c57'});
  for(const x of [-.8,.8]) board.box(.08,.84,.59,{at:[x,.44,-.61],color:dark});
  for(let i=0;i<4;i++) board.box(1.69,.13,.033,{at:[0,.23+i*.16,-.898],color:'#b77e45'});
  const opts={max:46,cap:36,shadow:true,step:5};
  const items = stores.filter(q=>q.display);
  // Keep the low-poly counter under the seller as far as the crowd renders.
  const counters = new Scatter(scene,items,board.build(),mat,{...opts,max:130,cap:128,cast:28});
  counters.floorRange = 101;
  const wares = trades.map((t,i)=>new Scatter(scene,items.filter(q=>q.type===i),stock(i),mat,opts));
  return {list:[counters,...wares], hours(h,flags) {
    for (let i=0;i<wares.length;i++) {
      const open = isTrading(trades[i],h);
      flags[i] = +open;
      wares[i].hidden = !open;
      wares[i].mesh.visible = open && wares[i].mesh.count>0;
    }
  }};
}
