// Replaces the camera with a drawn dartboard. __add(x, y) throws a dart at x, y mm from the bull.
// Things that go on during a real game, all off until asked for:
//   __light = {warm, side}   lamp colour and light from one side (__gain is the overall brightness)
//   __knock(x, y, roll)      leaves the phone pointing x, y pixels and roll degrees away from where it was
//   __nudge = mm             a dart landing within 45 mm pushes the others over by about this much at the flight
//   __walk({ms, stop, wait}) someone crosses in front, perhaps stopping at stop (0 to 1 across) for wait ms
(()=>{const W=1280,H=960,c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d');
const N=[20,1,18,4,13,6,10,15,2,17,3,19,7,16,8,11,14,9,12,5],R=d=>d*Math.PI/180;
// camera at (cx,cy,cz) mm, looking at bull; board plane z=0, y down
const C=[750,100,900],F=1700;const nrm=v=>{const l=Math.hypot(...v);return v.map(a=>a/l)},cr=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const AIM=[0,0,0],f=nrm(C.map((v,i)=>AIM[i]-v)),r=nrm(cr([0,1,0],f)),u=cr(f,r);
// make +x go right on screen
const sgn=r[0]<0?-1:1;
const P=(x,y,z)=>{const d=[x-C[0],y-C[1],z-C[2]],w=dot(d,f);let yy=dot(d,u);if(u[1]<0)yy=-yy;return[W/2+F*sgn*dot(d,r)/w,H/2+F*yy/w]};
window.__P=(x,y)=>{const p=P(x,y,0);return[p[0]/W,p[1]/H]};
const poly=(a,col)=>{g.fillStyle=col;g.beginPath();a.forEach((p,i)=>i?g.lineTo(...p):g.moveTo(...p));g.closePath();g.fill()};
const ring=(q)=>{const o=[];for(let a=0;a<360;a+=4)o.push(P(q*Math.sin(R(a)),-q*Math.cos(R(a)),0));return o};
window.__darts=[];window.__hand=0;window.__gain=1;window.__light={warm:0,side:0};window.__view={x:0,y:0,roll:0};window.__nudge=0;
let seed=11;const rnd=()=>(seed=seed*16807%2147483647)/2147483647;
let people=[];
window.__walk=({ms=1800,stop=null,wait=0,left=false}={})=>{people.push({t:performance.now(),ms,stop,wait,left});return ms+wait};
window.__knock=(x,y,roll=0)=>{const v=__view;v.x+=x;v.y+=y;v.roll+=roll};
function person(p){ // where they are now, 0 to 1 across the picture, or null once gone
  let t=performance.now()-p.t;if(p.stop!=null){const s=p.stop*p.ms;t=t<s?t:t<s+p.wait?s:t-p.wait}
  const q=t/p.ms;return q>1?null:p.left?1-q:q}

const line=(a,b,mm,col)=>{const p=P(...a),q=P(...b);g.strokeStyle=col;g.lineWidth=Math.max(1,mm*F/Math.hypot(...C));g.beginPath();g.moveTo(...p);g.lineTo(...q);g.stroke()};
function draw(){g.setTransform(1,0,0,1,W/2+__view.x,H/2+__view.y);g.rotate(R(__view.roll));g.translate(-W/2,-H/2);
 g.fillStyle='#8d8578';g.fillRect(-200,-200,W+400,H+400);g.fillStyle='#a03028';g.fillRect(20,60,130,300);g.fillStyle='#2c7a48';g.fillRect(1120,500,120,260);g.fillStyle='#b07a48';g.fillRect(-200,820,W+400,340);poly(ring(226),'#17140f');
 N.forEach((n,i)=>{const k=i%2;[[15.9,99,0],[99,107,1],[107,162,0],[162,170,1]].forEach(([a,b,h])=>{const o=[];for(let t=-9;t<=9;t+=3)o.push(P(b*Math.sin(R(i*18+t)),-b*Math.cos(R(i*18+t)),0));for(let t=9;t>=-9;t-=3)o.push(P(a*Math.sin(R(i*18+t)),-a*Math.cos(R(i*18+t)),0));poly(o,h?(k?'#1f7a4c':'#b8302c'):(k?'#dccda4':'#211d18'))});
  const p=P(196*Math.sin(R(i*18)),-196*Math.cos(R(i*18)),0);g.fillStyle='#ddd';g.font='bold 40px sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText(n,...p)});
 poly(ring(15.9),'#1f7a4c');poly(ring(6.35),'#b8302c');
 for(const d of __darts){const T=(s)=>[d.x+s*d.lx,d.y+s*d.ly,s];
  g.globalAlpha=.25;line([d.x,d.y,0],[d.x+30,d.y+90,0],12,'#000');g.globalAlpha=1;
  line(T(0),T(30),2.2,'#b9bcc0');line(T(30),T(82),6.5,'#777b82');line(T(82),T(115),4,'#222');
  const a=T(112),b=T(150);poly([P(a[0]-2,a[1],a[2]),P(b[0]-19,b[1],b[2]),P(b[0]+19,b[1],b[2]),P(a[0]+2,a[1],a[2])],d.c);poly([P(a[0],a[1]-2,a[2]),P(b[0],b[1]-19,b[2]),P(b[0],b[1]+19,b[2]),P(a[0],a[1]+2,a[2])],d.c)}
 if(__hand){g.fillStyle='#c89478';g.fillRect(400,350,330,700)}
 people=people.filter(p=>person(p)!=null);
 for(const p of people){const x=-260+person(p)*(W+520);g.fillStyle='#34405a';g.beginPath();g.roundRect(x-190,330,380,900,90);g.fill();g.fillStyle='#c89478';g.beginPath();g.ellipse(x,200,95,130,0,0,7);g.fill()}
 g.setTransform(1,0,0,1,0,0);
 const im=g.getImageData(0,0,W,H),D=im.data;const{warm,side}=__light;for(let i=0;i<D.length;i+=4){const n=(Math.random()-.5)*35,k=__gain*(1+side*((i/4%W)/W-.5));D[i]=D[i]*k*(1+warm)+n;D[i+1]=D[i+1]*k+n;D[i+2]=D[i+2]*k*(1-warm)+n}g.putImageData(im,0,0)}
draw();setInterval(draw,100);
const st=c.captureStream(15);Object.defineProperty(navigator,'mediaDevices',{value:{getUserMedia:async()=>st}});
window.__add=(x,y)=>{
 if(__nudge)for(const d of __darts)if(Math.hypot(d.x-x,d.y-y)<45){const a=rnd()*7,k=__nudge/150*(.6+.8*rnd());d.lx+=k*Math.cos(a);d.ly+=k*Math.sin(a)}
 return __darts.push({x,y,lx:(rnd()-.5)*.15,ly:-.05-rnd()*.15,c:['#2f62c9','#e8e8e8','#d8b51c'][__darts.length%3]})};
})();
