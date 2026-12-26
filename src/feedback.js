// Pulses are deliberately sparse. A kerb or a crash can interrupt road texture.
const cues = {
  drive: [1, 8, .14], touch: [1, 7, .12], sprint: [2, [10, 32, 13], .27],
  iron: [2, 12, .28], ironRear: [2, 9, .22], seam: [1, 10, .19],
  gravel: [1, 8, .14], stone: [1, [7, 24, 6], .17],
  brake: [2, 15, .31], skid: [3, [19, 26, 13], .42],
  kerb: [3, [18, 68, 11], .45], bell: [3, [10, 47, 8], .25],
  reward: [4, [12, 42, 18, 58, 25], .43], hit: [5, [42, 40, 16], .7],
  crash: [6, [66, 54, 25], .98]
};

export class Feedback {
  constructor(settings) {
    this.settings = settings;
    this.until = 0;
    this.nextStone = 0;
  }
  get available() {
    return typeof navigator.vibrate === 'function' || !!this.pad;
  }
  stop() {
    if (this.phone) {
      try { navigator.vibrate(0); } catch { /* permissions can change */ }
    }
    try { this.pad?.reset?.()?.catch(() => {}); } catch { /* disconnected */ }
    this.phone = false;
    this.until = 0;
    this.active = false;
  }
  pulse(name, power=1, side=0) {
    const mode = this.settings.haptics;
    if (mode === 'off' || document.hidden || !this.available) return;
    const [priority, pattern, strength] = cues[name];
    const now = performance.now();
    if ((mode === 'light' && priority === 1) || (now < this.until && priority <= this.priority)) return;
    const impact=priority>=5;
    const gain=impact ? .19+.81*saturate(power) : 1;
    const sequence=impact && power<.42 ? [pattern[0]] : [pattern].flat();
    const parts=sequence.map((n,i)=>i%2?n:Math.ceil(n*gain*(mode==='light'?.55:1)));
    const length = parts.reduce((s, n) => s + n, 0);
    this.priority = priority;
    this.until = now + Math.max(priority >= 5 ? 420 : name === 'iron' || name === 'seam' ? 63 : 85, length + 40);
    try {
      if (this.pad?.playEffect) {
        const force = strength * gain * (mode === 'light' ? .5 : 1);
        // Dual-rumble exposes two masses. Bias the low thump on a left
        // contact and the sharper buzz on a right contact.
        const bias=impact ? Math.max(-1,Math.min(1,side)) : 0;
        this.pad.playEffect('dual-rumble', { duration: Math.min(220, length + 20), startDelay: 0,
          strongMagnitude: force * force*(1+.46*Math.min(0,bias)), weakMagnitude: force*(1-.46*Math.max(0,bias)) })?.catch(() => {});
      } else if (navigator.vibrate) this.phone = navigator.vibrate(parts);
    } catch { /* A denied vibration must never interrupt steering. */ }
  }
  ride(b) {
    if (this.settings.haptics === 'off' || !this.available) return;
    if (this.active) {
      if (b.skid && !this.skid) this.pulse('skid');
      else if (b.brake > .45 && this.brake <= .45 && b.v > 1) this.pulse('brake');
      else if (b.sprinting && !this.sprint) this.pulse('sprint');
      else if (b.vehicle==='skateboard' && b.kickCount && b.kickCount!==this.lastPush) this.pulse('drive');
      else if (b.vehicle==='motorbike' && b.throttle>.55 && !(this.gas>.55)) this.pulse('sprint');
      else if (b.vehicle==='carrossa' && b.v>1 && b.dist>(this.nextHoof||0)) {
        this.pulse('drive');
        this.nextHoof=b.dist+(b.v>2.7?2.1:1.19);
      }
      else if (b.pedal && !this.driving && b.v > .6 && b.v < 5) this.pulse('drive');
    }
    this.gas=b.throttle; this.lastPush=b.kickCount;
    this.driving = b.pedal && b.v > .6;
    this.active = true;
    this.skid = b.skid;
    this.brake = b.brake;
    this.sprint = b.sprinting;
    if (b.v < 2 || b.dist < this.nextStone) return;
    if (b.surface === 'setts' || b.surface === 'dirt') {
      this.nextStone = b.dist + Math.max(3, b.v * .5) + Math.random() * 2;
      this.pulse(b.surface === 'setts' ? 'stone' : 'gravel');
    }
  }
}

// The chassis receives the impulse in impact.js. The rider's mass lags
// behind, then the elbows and knees absorb the rebound. Time is simulation
// time, so pausing also pauses the recovery.
const saturate=x=>Math.max(0,Math.min(1,x));
const ease=x=>{ const t=saturate(x); return t*t*(3-2*t); };
export function startReaction(b,e) {
  const v=Math.max(0,e.v||0);
  const power=saturate(v/9.5)*(e.glancing ? .76 : 1);
  if(!power || (b.impact?.age<.22 && power<=b.impact.power)) return false;
  const side=Math.max(-1,Math.min(1,e.side??-(e.pan||0)));
  const fore=Math.max(-1,Math.min(1,e.fore??-Math.sqrt(1-side*side)));
  // A hard sideways shove tips the frame away from the bumper. Commit
  // to a support leg once, so steering can never swap feet halfway down.
  const twoWheels=b.vehicle==='bicycle'||b.vehicle==='motorbike';
  const force=twoWheels ? ease((Math.abs(side)*power-.21)/.47) : 0;
  const from=b.supportFoot||-1;
  const support=force>.48 ? Math.sign(side) : from;
  b.impact={age:0,power,side,fore,kind:e.kind,vehicle:b.vehicle,force,
    support,from,wasDown:b.plant||0,stagger:0,bank:0,recover:0,
    brace:0,sway:0,pitch:0,catch:0,roll:0,nod:0};
  return true;
}

export function advanceReaction(b,dt) {
  const h=b.impact;
  if(!h) {
    if(b.supportFoot && !(b.plant>.01)) b.supportFoot=0;
    return;
  }
  const t=h.age+=dt;
  if(t>=1.4 || b.vehicle!==h.vehicle) { b.impact=null; return; }
  const board=b.vehicle==='skateboard', cart=b.vehicle==='carrossa', moto=b.vehicle==='motorbike';
  const scale=h.power*(cart?.81:moto?.88:1);
  const load=ease(t/.125)*(1-ease((t-.155)/.265));
  const settle=ease((t-.19)/.23)*(1-ease((t-.44)/.55));
  const follow=ease((t-.04)/.15)*(1-ease((t-.21)/.4));
  const recoil=load-.42*settle;
  // Positive sway is local right. Negative pitch folds the torso forward.
  h.sway=-h.side*scale*recoil;
  h.pitch=h.fore*scale*recoil;
  h.brace=scale*(board?.97:1)*(.68*load+.32*follow+.26*settle);
  // A low-speed foot dab keeps the rider upright. At speed keep both feet
  // on the machine. A rider on a board has more room to step out.
  h.catch=ease((t-.075)/.2)*(1-ease((t-.57)/.54))*
    ease((h.power-.19)/.48)*(1-ease((Math.abs(b.v)-.7)/(board?3.7:1.55)));
  if(h.force>0) {
    // The frame tips, the outside shoe catches the weight and the rider
    // straightens before drawing that leg back in. This is a visual lean
    // only: steering remains responsive and the camera keeps its horizon.
    const slow=1-ease((Math.abs(b.v)-.9)/1.55);
    const fall=ease((t-.046)/.21)*(1-ease((t-.33)/.44));
    h.stagger=h.force*fall;
    h.bank=Math.sign(h.side)*h.stagger*(moto?.135:.19)*(.56+.44*slow);
    h.recover=ease((t-.435)/.23);
    h.catch=Math.max(h.catch,ease(h.force*2)*slow*ease((t-.045)/.205)*(1-ease((t-.48)/.42)));
    if(h.catch>.93) b.supportFoot=h.support;
  }
  h.roll=-h.side*scale*(.64*recoil+.36*follow-.18*settle);
  h.nod=scale*(h.fore*(.78*follow-.24*settle)-.22*load);
}
