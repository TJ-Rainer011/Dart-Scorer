// Finding the board and the darts in camera pixels: pure functions, no page code.
import { rad } from './board.js';

/* ---------- camera maths ---------- */
export function solve(A,b){const n=b.length;for(let i=0;i<n;i++){let p=i;for(let j=i+1;j<n;j++)if(Math.abs(A[j][i])>Math.abs(A[p][i]))p=j;[A[i],A[p]]=[A[p],A[i]];[b[i],b[p]]=[b[p],b[i]];
  for(let j=i+1;j<n;j++){const f=A[j][i]/A[i][i];for(let k=i;k<n;k++)A[j][k]-=f*A[i][k];b[j]-=f*b[i]}}
  for(let i=n-1;i>=0;i--){for(let k=i+1;k<n;k++)b[i]-=A[i][k]*b[k];b[i]/=A[i][i]}return b}
export function homog(from,to){const A=[],b=[];from.forEach(([x,y],i)=>{const[u,v]=to[i];A.push([x,y,1,0,0,0,-u*x,-u*y],[0,0,0,x,y,1,-v*x,-v*y]);b.push(u,v)});return[...solve(A,b),1]}
export const ap=(h,x,y)=>{const w=h[6]*x+h[7]*y+h[8];return[(h[0]*x+h[1]*y+h[2])/w,(h[3]*x+h[4]*y+h[5])/w]};
export const REF=[9,99,189,279].map(a=>[170*Math.sin(rad(a)),-170*Math.cos(rad(a))]);
export const WL=['20','6','3','11'],NUM=q=>[[0,-q],[q,0],[0,q],[-q,0]]; // middles of four numbers, q mm out

/* Changed pixels between two RGBA frames, ignoring exposure drift, 1px shake and soft shadows */
export function changed(a,b,mask,w,h,loose){
  const near=[-1,1,-w,w,-w-1,-w+1,w-1,w+1];if(loose)near.push(-2,2,-2*w,2*w);near.forEach((v,i)=>near[i]=v*4);
  const g=[1,1,1];
  for(let c=0;c<3;c++){const q=[];for(let i=0;i<mask.length;i+=97)if(mask[i]&&a[i*4+c]>25&&a[i*4+c]<235)q.push(b[i*4+c]/a[i*4+c]);if(q.length>50){q.sort((x,y)=>x-y);g[c]=q[q.length>>1]}}
  const out=new Uint8Array(w*h);let n=0;
  const df=(i,j)=>Math.max(Math.abs(a[i]*g[0]-b[j]),Math.abs(a[i+1]*g[1]-b[j+1]),Math.abs(a[i+2]*g[2]-b[j+2]));
  const q=[];for(let i=0;i<mask.length;i+=89)if(mask[i])q.push(df(i*4,i*4));q.sort((x,y)=>x-y);
  const grain=q[q.length>>1]||0,T=Math.max(30,Math.min(64,grain*3.4)); // grainy picture: ask for a bigger difference
  for(let y=2;y<h-2;y++)for(let x=2;x<w-2;x++){
    const k=y*w+x;if(!mask[k])continue;const j=k*4;if(df(j,j)<T)continue;
    if(near.some(o=>df(j+o,j)<T))continue;
    const R=a[j]*g[0],Q=a[j+1]*g[1],B=a[j+2]*g[2];
    const top=Math.max(R,Q,B);
    if(top>70){let hi=0,lo=9;for(const[p,q]of[[R,b[j]],[Q,b[j+1]],[B,b[j+2]]])if(p>top*.45){hi=Math.max(hi,q/p);lo=Math.min(lo,q/p)}
      const low=(R<=top*.45?Math.abs(R*lo-b[j])<16:1)&&(Q<=top*.45?Math.abs(Q*lo-b[j+1])<16:1)&&(B<=top*.45?Math.abs(B*lo-b[j+2])<16:1);
      if(low&&lo>.58&&hi<.97&&hi-lo<.1)continue}
    out[k]=1}
  const o=new Uint8Array(w*h); // drop lone specks
  for(let i=w+1;i<out.length-w-1;i++)if(out[i]&&out[i-1]+out[i+1]+out[i-w]+out[i+w]+out[i-w-1]+out[i-w+1]+out[i+w-1]+out[i+w+1]>2){o[i]=1;n++}
  return{out:o,n,T,grain};
}
/* Find the dart in the changed pixels, and which end of it is the point */
export function findDart(ch,w,h,out3d){
  const C=4,cw=Math.ceil(w/C),chh=Math.ceil(h/C),cell=new Uint8Array(cw*chh),lab=new Int32Array(cw*chh).fill(-1);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(ch[y*w+x])cell[(y>>2)*cw+(x>>2)]++;
  const comps=[];
  for(let i=0;i<cell.length;i++)if(cell[i]>=3&&lab[i]<0){const id=comps.length,st=[i],cs=[];let m=0;lab[i]=id;
    while(st.length){const k=st.pop(),kx=k%cw,ky=(k/cw)|0;cs.push(k);m+=cell[k];
      for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){const X=kx+dx,Y=ky+dy;if(X<0||Y<0||X>=cw||Y>=chh)continue;const q=Y*cw+X;if(cell[q]>=3&&lab[q]<0){lab[q]=id;st.push(q)}}}
    comps.push({id,m,cs})}
  if(!comps.length)return null;
  comps.sort((a,b)=>b.m-a.m);
  const keep=new Set([comps[0].id]);
  const pts=()=>{const o=[];for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(ch[y*w+x]&&keep.has(lab[(y>>2)*cw+(x>>2)]))o.push(x,y);return o};
  const axis=o=>{const n=o.length/2;let mx=0,my=0;for(let i=0;i<o.length;i+=2){mx+=o[i];my+=o[i+1]}mx/=n;my/=n;let a=0,b=0,c=0;for(let i=0;i<o.length;i+=2){const x=o[i]-mx,y=o[i+1]-my;a+=x*x;b+=x*y;c+=y*y}
    const t=.5*Math.atan2(2*b,a-c),ux=Math.cos(t),uy=Math.sin(t);let lo=1e9,hi=-1e9,s=0;for(let i=0;i<o.length;i+=2){const x=o[i]-mx,y=o[i+1]-my,u=x*ux+y*uy,v=-x*uy+y*ux;if(u<lo)lo=u;if(u>hi)hi=u;s+=v*v}
    return{mx,my,ux,uy,lo,hi,sd:Math.sqrt(s/n),n}};
  const o=pts(),A=axis(o),e=out3d(A.mx,A.my),far=Math.hypot(e[0],e[1]),mid=Math.atan2(e[1],e[0]);
  // rejoin pieces near the main one: a thin point often comes apart from the barrel
  for(const c of comps.slice(1,10)){let x=0,y=0;for(const k of c.cs){x+=(k%cw)*C+2;y+=((k/cw)|0)*C+2}
    if(Math.hypot(x/c.cs.length-A.mx,y/c.cs.length-A.my)<Math.max(70,far*.95))keep.add(c.id)}
  const q=keep.size>1?pts():o;
  // try lines in the directions a dart can stick out, and keep the one the dart covers for longest
  const n=q.length/2,gap=Math.max(7,Math.min(30,far*.13+2));let best={s:-1};
  const rows=new Map();
  for(let t=-44;t<=44;t+=2){
    const an=mid+t*Math.PI/180,ux=Math.cos(an),uy=Math.sin(an);rows.clear();
    for(let i=0;i<n;i++){const x=q[i*2]-A.mx,y=q[i*2+1]-A.my,v=Math.round((-x*uy+y*ux)/2),u=Math.round((x*ux+y*uy)/2);
      for(let k=v-1;k<=v+1;k++){let r=rows.get(k);if(!r)rows.set(k,r=new Map());r.set(u,(r.get(u)||0)+1)}}
    for(const[v,r]of rows){if(r.size<8)continue;const us=[...r.keys()].sort((a,b)=>a-b);let a=0,m=0;
      for(let i=0;i<us.length;i++){m+=r.get(us[i]);
        if(i==us.length-1||us[i+1]-us[i]>gap){const c=i-a+1,sc=c+m*.12-Math.abs(t)*.12;if(sc>best.s)best={s:sc,u:us[a],top:us[i],v,ux,uy,c};a=i+1;m=0}}}
  }
  if(best.s<0)return null;
  // centre the point across the line using the pixels nearest the tip
  const tu=best.u*2-1;let sv=0,k=0;
  for(let i=0;i<n;i++){const x=q[i*2]-A.mx,y=q[i*2+1]-A.my,u=x*best.ux+y*best.uy,v=-x*best.uy+y*best.ux;if(u>=tu-1&&u<tu+8&&Math.abs(v-best.v*2)<4){sv+=v;k++}}
  const v=k?sv/k:best.v*2;
  return{x:A.mx+tu*best.ux-v*best.uy+.5,y:A.my+tu*best.uy+v*best.ux+.5,ux:best.ux,uy:best.uy,far,len:(best.top-best.u)*2,pts:q,mass:n};
}
/* ---------- finding the board by itself ----------
   1. mark red and green pixels  2. try each small blob as the bull and look outwards for the two coloured rings
   3. fit an ellipse to the double ring; ellipse + bull give the full perspective  4. turn it to match the beds
   5. nudge it until a model of the board matches the picture best */
export const MODEL=[];
for(let i=0;i<20;i++)for(const d of[-7.6,-4,0,4,7.6]){const a=rad(i*18+d),s=Math.sin(a),c=-Math.cos(a),k=i%2?-1:1;
  for(const q of[101,105,164,168])MODEL.push([q*s,q*c,0,k]);
  for(const q of[95.5,110.5,158.5,173.5])MODEL.push([q*s,q*c,1,k]);
  for(const q of[35,60,85,120,145])MODEL.push([q*s,q*c,2,k])}
export const mul=(A,B)=>[0,1,2].flatMap(i=>[0,1,2].map(j=>A[i*3]*B[j]+A[i*3+1]*B[3+j]+A[i*3+2]*B[6+j]));
export const spin=d=>{const c=Math.cos(rad(d)),s=Math.sin(rad(d));return[c,-s,0,s,c,0,0,0,1]};
export function match(im,w,h,H){
  let ring=0,out=0,nr=0,no=0,sl=0,sq=0,sc=0,nl=0;
  for(const[X,Y,t,k]of MODEL){
    const z=H[6]*X+H[7]*Y+H[8],x=(H[0]*X+H[1]*Y+H[2])/z,y=(H[3]*X+H[4]*Y+H[5])/z;
    if(t==0)nr++;else if(t==1)no++;else nl++;
    if(!(z>0&&x>=0&&y>=0&&x<w-1&&y<h-1))continue;
    const a=x|0,b=y|0,fx=x-a,fy=y-b,j=(b*w+a)*4,e=j+w*4,p=(1-fx)*(1-fy),q=fx*(1-fy),u=(1-fx)*fy,v=fx*fy;
    const R=im[j]*p+im[j+4]*q+im[e]*u+im[e+4]*v,G=im[j+1]*p+im[j+5]*q+im[e+1]*u+im[e+5]*v,B=im[j+2]*p+im[j+6]*q+im[e+2]*u+im[e+6]*v;
    if(t==2){const l=R+G+B;sl+=l;sq+=l*l;sc-=k*l;continue}
    const m=Math.max(R,G,B,40),rd=(R-Math.max(G,B))/m,gn=(G-R)/m;
    if(t==0)ring+=Math.max(-1,Math.min(1,(k>0?rd:gn)/.35));else out+=Math.max(0,Math.min(1,(Math.max(rd,gn)-.12)/.3));
  }
  const sd=Math.sqrt(Math.max(1,sq/nl-(sl/nl)**2));
  return .5*ring/nr-.25*out/no+.5*sc/nl/sd;
}
export function refine(im,w,h,H,steps){
  const p=REF.map(([x,y])=>ap(H,x,y));let best=match(im,w,h,H);
  for(const st of steps)for(let n=0,go=true;go&&n<12;n++){go=false;
    for(let i=0;i<4;i++)for(let k=0;k<2;k++)for(const d of[st,-st]){p[i][k]+=d;const Q=homog(REF,p),v=match(im,w,h,Q);if(v>best+1e-5){best=v;H=Q;go=true;break}p[i][k]-=d}}
  return{H,s:best};
}
export function ellipse(P){ // least squares conic round the seed, as a matrix taking the unit circle to it
  const A=Array.from({length:5},()=>[0,0,0,0,0]),b=[0,0,0,0,0];
  for(const[x,y]of P){const f=[x*x,x*y,y*y,x,y];for(let i=0;i<5;i++){b[i]+=f[i];for(let j=0;j<5;j++)A[i][j]+=f[i]*f[j]}}
  const c=solve(A,b);return c.every(isFinite)&&4*c[0]*c[2]>c[1]*c[1]&&c[0]>0?c:null;
}
export const reach=(c,x,y)=>{const a=c[0]*x*x+c[1]*x*y+c[2]*y*y,b=c[3]*x+c[4]*y;return(-b+Math.sqrt(b*b+4*a))/(2*a)};
export function fromEllipse(c,bx,by){
  const[a,b,d,e,f]=[c[0],c[1]/2,c[2],c[3],c[4]],D=a*d-b*b,x0=-(d*e-b*f)/2/D,y0=-(a*f-b*e)/2/D,k=1+a*x0*x0+2*b*x0*y0+d*y0*y0;
  const t=.5*Math.atan2(2*b,a-d),C=Math.cos(t),Z=Math.sin(t),l1=(a*C*C+2*b*C*Z+d*Z*Z)/k,l2=(a*Z*Z-2*b*C*Z+d*C*C)/k,p=1/Math.sqrt(l1),q=1/Math.sqrt(l2);
  const m=[p*C*C+q*Z*Z,(p-q)*C*Z,p*Z*Z+q*C*C],M=m[0]*m[2]-m[1]*m[1];
  const ux=(m[2]*(bx-x0)-m[1]*(by-y0))/M,uy=(m[0]*(by-y0)-m[1]*(bx-x0))/M,v=Math.hypot(ux,uy);
  if(!(v<.75))return null;const g=1/Math.sqrt(1-v*v),nx=v?ux/v:1,ny=v?uy/v:0; // slide the centre onto the bull, keeping the circle
  const L=[1+(g-1)*nx*nx,(g-1)*nx*ny,g*ux,(g-1)*nx*ny,1+(g-1)*ny*ny,g*uy,g*ux,g*uy,g];
  return mul([m[0],m[1],x0,m[1],m[2],y0,0,0,1],mul(L,[1/170,0,0,0,1/170,0,0,0,1]));
}
export function lens(H,cx,cy,W){const h=[...H];for(let i=0;i<3;i++){h[i]-=cx*h[6+i];h[3+i]-=cy*h[6+i]}
  const a1=h[0]*h[1]+h[3]*h[4],b1=h[6]*h[7],a2=h[0]*h[0]+h[3]*h[3]-h[1]*h[1]-h[4]*h[4],b2=h[6]*h[6]-h[7]*h[7];
  let f=Math.sqrt(-(a1*b1+a2*b2)/(b1*b1+b2*b2));if(!(f>W*.55&&f<W*1.9))f=W*.85;return{h,f}}
export function findBoard(im,w,h){
  const M=new Uint8Array(w*h),L=new Uint8Array(w*h);
  for(let i=0,j=0;i<M.length;i++,j+=4){const R=im[j],G=im[j+1],B=im[j+2];M[i]=(R>50&&G<R*.62&&B<R*.7)||(G>32&&R<G*.78&&B<G*1.08)?1:0}
  const seeds=[];
  for(let i=0;i<M.length;i++)if(M[i]&&!L[i]){const st=[i];L[i]=1;let n=0,X=0,Y=0,x0=w,x1=0,y0=h,y1=0;
    while(st.length){const k=st.pop(),x=k%w,y=(k/w)|0;n++;X+=x;Y+=y;if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;
      for(let b=-1;b<2;b++)for(let a=-1;a<2;a++){const p=x+a,q=y+b,z=q*w+p;if(p>=0&&q>=0&&p<w&&q<h&&M[z]&&!L[z]){L[z]=1;st.push(z)}}}
    const bw=x1-x0+1,bh=y1-y0+1;if(n>14&&n<w*h*.02&&bw/bh<3.5&&bh/bw<3.5&&n>bw*bh*.35)seeds.push([X/n+.5,Y/n+.5,n])}
  seeds.sort((a,b)=>b[2]-a[2]);
  let best=null,sd=7;const rnd=n=>(sd=(sd*16807)%2147483647)%n;
  for(const[bx,by]of seeds.slice(0,90)){
    const P=[];
    for(let t=0;t<96;t++){const ux=Math.cos(t*Math.PI/48),uy=Math.sin(t*Math.PI/48);let off=0,band=-1,on=false,end=0;
      for(let q=1;q<w;q++){const x=(bx+q*ux)|0,y=(by+q*uy)|0;if(x<0||y<0||x>=w||y>=h)break;
        if(M[y*w+x]){if(!on&&band<0&&off<3){off=0;continue}if(!on){on=true;band++;if(band>1)break}end=q;off=0}
        else{off++;if(on&&off>2){on=false;if(band==1){P.push([ux*(end+.5),uy*(end+.5),end+.5]);break}}else if(band<0&&off==3)band=-.5}
        if(band==-.5&&off>=3)band=-1,off=9}}
    if(P.length<34)continue;
    let top=0,win=null;
    for(let n=0;n<160;n++){const c=ellipse([0,1,2,3,4].map(()=>P[rnd(P.length)]));if(!c)continue;
      const I=P.filter(p=>Math.abs(reach(c,p[0]/p[2],p[1]/p[2])-p[2])<1.2+p[2]*.012);if(I.length>top){top=I.length;win=I}}
    if(top<26)continue;const c=ellipse(win);if(!c)continue;
    let H=fromEllipse(c,0,0);if(!H)continue;H=mul([1,0,bx,0,1,by,0,0,1],H);
    let b={s:-9};for(let a=0;a<36;a+=3){const Q=mul(H,spin(a)),v=match(im,w,h,Q);if(v>b.s)b={s:v,H:Q}}
    if(b.s>.2&&(!best||b.s>best.s))best=b;
    if(best&&best.s>.75)break;
  }
  if(!best)return null;
  best=refine(im,w,h,best.H,[4,2,1,.5]);if(best.s<.5)return null;
  // ten turns fit the colours equally well: take the one with 20 upright, allowing for the camera's angle
  let pick=null;for(let k=0;k<10;k++){const Q=mul(best.H,spin(k*36)),z=lens(Q,w/2,h/2,Math.max(w,h)),e=Math.abs(Math.atan2(z.h[1],z.h[4]));if(!pick||e<pick.e)pick={e,H:Q}}
  return{H:pick.H,s:best.s};
}

/* Follow the dart's line on towards the board, picking up faint parts such as a grey barrel on a grey wall */
export function trace(d,a,b,w,h,grain){
  const faint=Math.max(17,grain*2.6);
  const at=(x,y)=>{let t=[0,0,0],n=0;for(let k=-1;k<2;k++){const X=Math.round(x-k*d.uy),Y=Math.round(y+k*d.ux);if(X<0||Y<0||X>=w||Y>=h)return 0;const j=(Y*w+X)*4;for(let c=0;c<3;c++)t[c]+=b[j+c]-a[j+c];n++}
    return Math.max(...t.map(v=>Math.abs(v/n)))};
  const room=d.len>d.far*.88?0:d.far*1.08-d.len; // already whole: going further would only follow its shadow
  let run=0,gap=0,end=0;
  for(let q=2;q<room&&gap<d.far*.14;q++){let m=0;for(const o of[-2,-1,0,1,2])m=Math.max(m,at(d.x-q*d.ux-o*d.uy,d.y-q*d.uy+o*d.ux));
    if(m>faint){run++;if(run>3){end=q;gap=0}}else{run=0;gap++}}
  if(end>3){d.x-=end*d.ux;d.y-=end*d.uy;d.len+=end}
  d.sure=d.far>45&&d.len>d.far*.72&&d.len<d.far*1.35;return d;
}
/* What the bare board should look like at a pixel, worked out from the picture itself: the beds two and four along on either
   side have the same colours, and a dart rarely covers more than one of them. H: board mm -> px. Null off the board. */
const TURNS=[-72,-36,36,72].map(a=>[Math.cos(rad(a)),Math.sin(rad(a))]);
export function bareAt(f,w,h,inv,H,x,y){
  const[X,Y]=ap(inv,x,y);if(X*X+Y*Y>226*226)return null;const s=[];
  for(const[c,z]of TURNS){const[u,v]=ap(H,X*c-Y*z,X*z+Y*c),a=Math.round(u),b=Math.round(v);if(a>=0&&b>=0&&a<w&&b<h)s.push((b*w+a)*4)}
  if(s.length<3)return null;
  return[0,1,2].map(c=>{const q=s.map(j=>f[j+c]).sort((m,n)=>m-n),k=q.length>>1;return q.length%2?q[k]:(q[k-1]+q[k])/2});
}
/* Did the change make the board barer (near 0) or cover more of it (over 1)? Needs no picture of the empty board.
   Null if too little of the change is on the board to tell. */
export function barer(a,b,out,n,w,h,inv,H){
  let now=0,was=1,k=0;const far=(f,i,t)=>Math.abs(f[i]-t[0])+Math.abs(f[i+1]-t[1])+Math.abs(f[i+2]-t[2]);
  for(let i=0;i<out.length;i++)if(out[i]){const x=i%w,y=(i/w)|0,p=bareAt(a,w,h,inv,H,x,y),q=p&&bareAt(b,w,h,inv,H,x,y);if(q){was+=far(a,i*4,p);now+=far(b,i*4,q);k++}}
  return k<n*.3?null:now/was;
}
/* The pixels a dart covers whose point is at board X, Y, as [x, y, x, y, ...]. lean: degrees it droops to either side in the picture */
export function dartArea(H,out,X,Y,w,h,lean=0){
  const[x0,y0]=ap(H,X,Y),[px,py]=out(X,Y),C=Math.cos(rad(lean)),Z=Math.sin(rad(lean)),ox=px*C-py*Z,oy=px*Z+py*C,l=Math.hypot(ox,oy)||1,r=Math.max(3,l*.06),o=[];
  for(let y=Math.floor(Math.min(y0,y0+oy)-r);y<=Math.max(y0,y0+oy)+r;y++)for(let x=Math.floor(Math.min(x0,x0+ox)-r);x<=Math.max(x0,x0+ox)+r;x++){
    if(x<0||y<0||x>=w||y>=h)continue;const u=((x-x0)*ox+(y-y0)*oy)/l,v=((x-x0)*oy-(y-y0)*ox)/l;if(u>l*.1&&u<l*.95&&Math.abs(v)<=r)o.push(x,y)}
  return o;
}
/* Are the scored darts out? Looks only where they were, and allows for the light on the board right beside them, so a turned
   board, a moved lamp or a dart that was never seen does not matter. spot: per pixel, one bit for each dart; was: how much
   each dart stood out from the empty board; w: width of the picture. */
export function dartsGone(empty,f,spot,was,w){
  if(!was.length)return false;const h=spot.length/w;
  return was.every((stood,k)=>{
    if(!stood)return true; // already seen coming out
    let x0=w,x1=0,y0=h,y1=0;for(let i=0;i<spot.length;i++)if(spot[i]>>k&1){const x=i%w,y=(i/w)|0;if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}
    x0=Math.max(0,x0-15);y0=Math.max(0,y0-15);x1=Math.min(w-1,x1+15);y1=Math.min(h-1,y1+15);
    const g=[0,1,2].map(c=>{const q=[];for(let y=y0;y<=y1;y+=3)for(let x=x0;x<=x1;x+=3){const i=y*w+x;if(!spot[i]&&empty[i*4+c]>25)q.push(f[i*4+c]/empty[i*4+c])}q.sort((a,b)=>a-b);return q.length>20?q[q.length>>1]:1});
    let now=0;for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){const i=y*w+x;if(spot[i]>>k&1)for(let c=0;c<3;c++)now+=Math.abs(empty[i*4+c]*g[c]-f[i*4+c])}
    return now<stood*.45});
}
/* Is the change a dart at all? A dart's pixels lie along its own line, for about the length a dart shows from here.
   A person in the way, or a board that has jumped, is the wrong length, too big, or spread too wide. The limits leave room
   for neighbours pushed over by the dart, which add their old and new places. board: pixels the board covers. */
export function dartShaped(d,board){
  const n=d.pts.length/2,long=d.len/d.far;let k=0;
  if(d.far>45&&(long<.5||long>1.6))return false; // nearly face-on a dart is too short to judge by length
  if(n>Math.max(d.far*d.far*.4,board*.035))return false;
  const wide=Math.max(d.far*.2,Math.sqrt(board)*.04);
  for(let i=0;i<d.pts.length;i+=2)if(Math.abs((d.pts[i+1]-d.y)*d.ux-(d.pts[i]-d.x)*d.uy)<wide)k++;
  return k>n*(d.sure?.35:.6);
}
/* Where 150 mm straight out from the board points in the picture, worked out from the lined-up board */
export function outward(H,cx,cy,W){ // H: board mm -> picture px, cx/cy: lens centre in the same px
  const{h,f}=lens(H,cx,cy,W);
  const c=i=>[h[i]/f,h[3+i]/f,h[6+i]],p=c(0),q=c(1),t=c(2),L=Math.sqrt(Math.hypot(...p)*Math.hypot(...q));
  let z=[p[1]*q[2]-p[2]*q[1],p[2]*q[0]-p[0]*q[2],p[0]*q[1]-p[1]*q[0]];const l=Math.hypot(...z)*(z[0]*t[0]+z[1]*t[1]+z[2]*t[2]>0?-1:1);
  z=z.map(v=>v/l*L*150);
  return(x,y)=>{const g=[0,1,2].map(i=>H[i*3]*x+H[i*3+1]*y+H[i*3+2]),k=h[6]*x+h[7]*y+h[8]+z[2],
    X=((g[0]-cx*g[2])+z[0]*f)/k+cx,Y=((g[1]-cy*g[2])+z[1]*f)/k+cy;return[X-g[0]/g[2],Y-g[1]/g[2]]};
}
