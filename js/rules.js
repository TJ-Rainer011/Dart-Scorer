// Game rules: pure functions, no page or camera code.
import { name, val } from './board.js';

/* ---------- rules: everything is worked out by replaying the turns ---------- */
export function replay(g){
  const c=g.cfg,P=g.names.map(()=>({left:c.start,inn:!c.din,target:1,n:0,pts:0,won:false}));
  let last=null;
  for(const t of g.turns){
    const p=P[t.p],was={...p};let bust=false,total=0,used=0;
    for(const d of t.darts){
      if(bust||p.won)break;used++;
      if(c.mode=='x01'){
        if(!p.inn){if(d.m!=2)continue;p.inn=true}
        const v=val(d),l=p.left-v;
        if(l<0||(c.dout&&(l==1||(l==0&&d.m!=2)))){bust=true;p.left=was.left;p.inn=was.inn;total=0}
        else{p.left=l;total+=v;if(l==0)p.won=true}
      }else{
        const want=p.target==21?25:p.target,end=c.cbull?21:20;
        if(d.m&&d.s==want){total++;
          if(p.target==end)p.won=true;
          else p.target=Math.min(end,p.target+(c.cskip?d.m:1))}
      }
    }
    p.n+=bust?3:used;p.pts+=total;
    last={bust,total,won:p.won,done:bust||p.won||t.darts.length>=3};
  }
  return{P,last};
}
export const FIN=[20,16,18,12,10,8,14,6,4,2,19,17,15,13,11,9,7,5,3,1].map(s=>({s,m:2}));FIN.splice(10,0,{s:25,m:2});
export const SET=[];for(const m of[1,3])for(let s=20;s;s--)SET.push({s,m});SET.push({s:25,m:1},{s:25,m:2});
export const BIG=[...SET].sort((a,b)=>val(b)-val(a));
export function route(left,n,dout){
  const ends=dout?FIN:[...SET.slice(0,20),{s:25,m:1},...FIN,...SET.slice(20,40)];
  const find=(l,k)=>{
    if(k==1){const e=ends.find(e=>val(e)==l);return e&&[e]}
    if(k==2){for(const e of ends){const q=SET.find(q=>val(q)==l-val(e));if(q)return[q,e]}return}
    for(const q of BIG){const r=l-val(q)>1&&find(l-val(q),2);if(r)return[q,...r]}
  };
  for(let k=1;k<=n;k++){const r=find(left,k);if(r)return r.map(name).join('  ')}
}
