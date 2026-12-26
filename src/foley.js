// The two quietest nearby sources can otherwise vanish under the motor bed.
// Track contact by animation phase, independent of display frame rate.
export function contact(q,pose) {
  let sound=-1;
  if(pose<0) {
    // At phases .16 and .66 the heel is on the ground. Reserve ~90 ms for
    // the audio tick and the recorded lead-in. Skip spawn and teleport gaps.
    const phase=Math.floor((q.ph-.06)*2);
    if(phase===q.lastHeel+1) sound=phase%8;
    q.lastHeel=phase;
  } else {
    q.lastHeel=undefined;
    if(q.sits && !q.guard && q.lastPose>6.36 && pose>=6 && pose<=6.36)
      sound=8+((q.face||0)+(q.cups=(q.cups||0)+1))%4;
    if(q.shop?.type===5 && !q.visit && q.collect>.75 && q.lastCollect<=.75)
      sound=8+q.shop.seed%4;
    q.lastCollect=q.collect||0;
  }
  q.lastPose=pose;
  return sound;
}
