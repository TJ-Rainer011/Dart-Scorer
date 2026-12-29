/* ---------- board geometry, in mm from the bull ---------- */
export const N=[20,1,18,4,13,6,10,15,2,17,3,19,7,16,8,11,14,9,12,5];
export const RR=[0,6.35,15.9,99,107,162,170],DR=[0,13,28,84,104,146,170];
export const rad=d=>d*Math.PI/180;
export function scoreAt(x,y){
  const r=Math.hypot(x,y),a=(Math.atan2(x,-y)*180/Math.PI+369)%360,s=N[Math.floor(a/18)%20];
  if(r<=RR[1])return{s:25,m:2};if(r<=RR[2])return{s:25,m:1};if(r>RR[6])return{s:0,m:0};
  return{s,m:r>RR[5]?2:r>RR[3]&&r<=RR[4]?3:1};
}
export function wireGap(x,y){ // distance to the nearest scoring wire
  const r=Math.hypot(x,y);let g=Math.min(...RR.slice(1).map(q=>Math.abs(q-r)));
  if(r>RR[2]&&r<RR[6]){const a=(Math.atan2(x,-y)*180/Math.PI+369)%18;g=Math.min(g,r*Math.sin(rad(Math.min(a,18-a))))}
  return g;
}
export const remap=(r,A,B)=>{for(let i=1;i<A.length;i++)if(r<=A[i])return B[i-1]+(r-A[i-1])/(A[i]-A[i-1])*(B[i]-B[i-1]);return r};
export const val=d=>d.s*d.m;
export const name=d=>!d.m?'Miss':d.s==25?(d.m==2?'Bull':'25'):['','','D','T'][d.m]+d.s;
export const say=d=>!d.m?'miss':d.s==25?(d.m==2?'bull':'twenty five'):['','','double ','treble '][d.m]+d.s;
