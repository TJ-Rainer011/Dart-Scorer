// Replaces the camera with a drawn dartboard. __add(x, y) throws a dart at x, y mm from the bull.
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
window.__darts=[];window.__hand=0;window.__gain=1;
const line=(a,b,mm,col)=>{const p=P(...a),q=P(...b);g.strokeStyle=col;g.lineWidth=Math.max(1,mm*F/Math.hypot(...C));g.beginPath();g.moveTo(...p);g.lineTo(...q);g.stroke()};
function draw(){g.fillStyle='#8d8578';g.fillRect(0,0,W,H);g.fillStyle='#a03028';g.fillRect(20,60,130,300);g.fillStyle='#2c7a48';g.fillRect(1120,500,120,260);g.fillStyle='#b07a48';g.fillRect(0,820,W,140);poly(ring(226),'#17140f');
 N.forEach((n,i)=>{const k=i%2;[[15.9,99,0],[99,107,1],[107,162,0],[162,170,1]].forEach(([a,b,h])=>{const o=[];for(let t=-9;t<=9;t+=3)o.push(P(b*Math.sin(R(i*18+t)),-b*Math.cos(R(i*18+t)),0));for(let t=9;t>=-9;t-=3)o.push(P(a*Math.sin(R(i*18+t)),-a*Math.cos(R(i*18+t)),0));poly(o,h?(k?'#1f7a4c':'#b8302c'):(k?'#dccda4':'#211d18'))});
  const p=P(196*Math.sin(R(i*18)),-196*Math.cos(R(i*18)),0);g.fillStyle='#ddd';g.font='bold 40px sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText(n,...p)});
 poly(ring(15.9),'#1f7a4c');poly(ring(6.35),'#b8302c');
 for(const d of __darts){const T=(s)=>[d.x+s*d.lx,d.y+s*d.ly,s];
  g.globalAlpha=.25;line([d.x,d.y,0],[d.x+30,d.y+90,0],12,'#000');g.globalAlpha=1;
  line(T(0),T(30),2.2,'#b9bcc0');line(T(30),T(82),6.5,'#777b82');line(T(82),T(115),4,'#222');
  const a=T(112),b=T(150);poly([P(a[0]-2,a[1],a[2]),P(b[0]-19,b[1],b[2]),P(b[0]+19,b[1],b[2]),P(a[0]+2,a[1],a[2])],d.c);poly([P(a[0],a[1]-2,a[2]),P(b[0],b[1]-19,b[2]),P(b[0],b[1]+19,b[2]),P(a[0],a[1]+2,a[2])],d.c)}
 if(__hand){g.fillStyle='#c89478';g.fillRect(400,350,330,700)}
 const im=g.getImageData(0,0,W,H),D=im.data;for(let i=0;i<D.length;i+=4){const n=(Math.random()-.5)*35;D[i]=D[i]*__gain+n;D[i+1]=D[i+1]*__gain+n;D[i+2]=D[i+2]*__gain+n}g.putImageData(im,0,0)}
draw();setInterval(draw,100);
const st=c.captureStream(15);Object.defineProperty(navigator,'mediaDevices',{value:{getUserMedia:async()=>st}});
window.__add=(x,y)=>__darts.push({x,y,lx:(Math.random()-.5)*.15,ly:-.05-Math.random()*.15,c:['#2f62c9','#e8e8e8','#d8b51c'][__darts.length%3]});
})();
