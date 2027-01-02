// The page itself: game screens, camera loop, lining up, buttons.
import { N, RR, name, rad, remap, say, scoreAt, wireGap, DR } from './board.js';
import { replay, route } from './rules.js';
import { isGuest, pack, played, same, stats, unpack } from './stats.js';
import { REF, WL, ap, bareAt, barer, changed, dartArea, dartShaped, dartsGone, findBoard, findDart, homog, match, mul, outward, refine, spin, trace, NUM } from './vision.js';

const $=i=>document.getElementById(i);
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
/* ---------- drawn board (rings widened so they can be tapped) ---------- */
function boardSVG(){
  const P=(r,a)=>(r*Math.sin(rad(a))).toFixed(2)+' '+(-r*Math.cos(rad(a))).toFixed(2);
  const seg=(r0,r1,a)=>`M${P(r0,a-9)}L${P(r1,a-9)}A${r1} ${r1} 0 0 1 ${P(r1,a+9)}L${P(r0,a+9)}A${r0} ${r0} 0 0 0 ${P(r0,a-9)}Z`;
  let o='<circle r="200" fill="#14110c"/>';
  N.forEach((n,i)=>{const a=i*18,k=i%2,bed=k?'#f1e3bf':'#1d1914',hot=k?'#1c8a55':'#d5302f';
    [[2,3,bed],[3,4,hot],[4,5,bed],[5,6,hot]].forEach(([p,q,f])=>o+=`<path d="${seg(DR[p],DR[q],a)}" fill="${f}" stroke="#a9a79f" stroke-width=".8"/>`);
    const[x,y]=P(185,a).split(' ');o+=`<text x="${x}" y="${y}" fill="#f7efdc" font-size="20" font-weight="700" font-family="Barlow Condensed,sans-serif" text-anchor="middle" dominant-baseline="central">${n}</text>`});
  return `<svg viewBox="-200 -200 400 400" role="img" aria-label="Dartboard. Tap to score a dart.">${o}<circle r="${DR[2]}" fill="#1c8a55" stroke="#a9a79f"/><circle r="${DR[1]}" fill="#d5302f" stroke="#a9a79f"/><g class="hits"></g></svg>`;
}
$('hero').innerHTML=boardSVG();$('bd').innerHTML=boardSVG();
const bsvg=$('bd').firstChild;

/* ---------- saved state ---------- */
const KEY='darts-v1';
let S={cfg:{mode:'x01',start:501,dout:true,din:false,cbull:true,cskip:false,names:['Player 1','Player 2'],voice:true},game:null,view:'setup',calib:null,people:[],past:[]};
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}};
try{const o=JSON.parse(localStorage.getItem(KEY));if(o&&o.cfg)S={...S,...o,cfg:{...S.cfg,...o.cfg}}}catch(e){}
function tidy(){ // saves from before there were player profiles: the names typed in then become the first profiles
  S.people=Array.isArray(S.people)?S.people:[];S.past=Array.isArray(S.past)?S.past:[];
  S.cfg.names=S.cfg.names.map((n,i)=>n.trim()||'Player '+(i+1));
  for(const n of[...S.cfg.names,...(S.game?S.game.names:[])])meet(n);
}
function meet(n){n=n.trim();if(n&&!isGuest(n)&&!S.people.some(p=>same(p,n)))S.people.push(n)}
tidy();

/* ---------- playing ---------- */
let fix=null; // the dart being corrected: {t: turn, i: dart, m: ring}
const G=()=>S.game,cur=()=>G().turns[G().turns.length-1];
function speak(t){if(!S.cfg.voice)return;try{const u=new SpeechSynthesisUtterance(t);u.lang='en-GB';speechSynthesis.speak(u)}catch(e){}}
function putDart(d){
  if(!G())return false;
  const t=cur();
  {
    if(replay(G()).last.done)return false;
    t.darts.push(d);const r=replay(G()).last;
    speak(say(d)+(r.won?`. Game shot, ${G().names[t.p]}`:r.bust?'. Bust':r.done&&G().cfg.mode=='x01'?r.total==180?'. One hundred and eighty!':`. ${r.total} scored`:''));
    if(r.won)cheer(G().names[t.p],'wins the game!',60);
    else if(r.done&&!r.bust&&G().cfg.mode=='x01'&&r.total>=100)cheer(r.total,r.total==180?'Maximum!':r.total>=140?'Brilliant darts':'Ton up',r.total==180?60:24);
    else if(d.s==25&&d.m==2)cheer('Bull','Right in the middle',12);
  }
  save();draw();return true;
}
function nextTurn(){
  const g=G(),t=cur(),l=replay(g).last;if(l.won)return;
  while(t.darts.length<3&&!l.bust)t.darts.push({s:0,m:0,auto:1});
  const p=(t.p+1)%g.names.length;g.turns.push({p,darts:[]});
  const q=replay(g).P[p];
  speak(`${g.names[p]}, ${g.cfg.mode=='x01'?q.left+' left':'aim for '+(q.target==21?'bull':q.target)}`);
  save();draw();
}
function undo(){
  const g=G();
  if(cur().darts.length)cur().darts.pop();
  else if(g.turns.length>1){g.turns.pop();const t=cur();while(t.darts.length&&t.darts[t.darts.length-1].auto)t.darts.pop();t.darts.pop()}
  save();draw();
}
/* Keep a game for the statistics once it is left. The oldest go first if there are ever more than 1000. */
function file(){const g=S.game;if(g&&played(g)){S.past.push(pack(g,Date.now()));S.past=S.past.slice(-1000)}S.game=null}
function newGame(names,cfg){
  file();names.forEach(meet);
  S.game={cfg:{...cfg},names,turns:[{p:0,darts:[]}]};S.view='play';save();show();
}

/* ---------- drawing the page ---------- */
function show(){
  const p=S.view=='play'&&S.game,s=S.view=='stats';$('setup').hidden=!!p||s;$('play').hidden=!p;$('stats').hidden=!s;p?draw():s?drawStats():drawSetup();scrollTo(0,0);
}
function drawSetup(){
  const c=S.cfg;
  for(const b of $('modes').children)b.setAttribute('aria-pressed',b.dataset.mode==c.mode);
  $('optX').hidden=c.mode!='x01';$('optC').hidden=c.mode!='clock';
  $('starts').innerHTML=[1,2,3,4,5,6,7,8,9].map(i=>`<button id="s${i}" data-s="${i}01" aria-pressed="${c.start==i*100+1}">${i}01</button>`).join('');
  for(const k of['dout','din','cbull','cskip'])$(k).checked=c[k];
  $('players').innerHTML=c.names.map((n,i)=>`<div class="pl"><span class="face" style="--c:${tint(n)}" aria-hidden="true">${isGuest(n)?i+1:esc(n.trim()[0].toUpperCase())}</span><select id="pn${i}" data-i="${i}" aria-label="Player ${i+1}">${
    (isGuest(n)?'':`<option value="${guest(i)}">Guest (no stats)</option>`)+(isGuest(n)?`<option selected value="${esc(n)}">${esc(n)}, a guest</option>`:'')
    +S.people.map(p=>`<option value="${esc(p)}"${same(p,n)?' selected':c.names.some(q=>same(p,q))?' disabled':''}>${esc(p)}</option>`).join('')}<option value="+">Add a new player…</option></select>${c.names.length>1?`<button data-rm="${i}" aria-label="Remove ${esc(n)}">Remove</button>`:''}</div>`).join('');
  $('addP').hidden=c.names.length>=8;$('resume').hidden=!S.game;
}
const guest=i=>{let k=i+1;while(S.cfg.names.some((n,j)=>j!=i&&same(n,'Player '+k)))k++;return'Player '+k};
const tint=n=>`hsl(${[...n.trim().toLowerCase()].reduce((t,c)=>(t*31+c.charCodeAt(0))%360,7)} 55% 72%)`;

/* ---------- statistics ---------- */
let seen=null; // whose page is open, or null for everybody
function drawStats(){
  const games=S.past.map(unpack);if(S.game&&played(S.game))games.push(S.game);
  const all=stats(games,S.people).sort((a,b)=>b.average-a.average||b.wins-a.wins),s=seen&&all.find(p=>same(p.name,seen)),f=v=>v.toFixed(1);
  $('stT').textContent=s?s.name:'Players';$('stBack').textContent=s?'All players':'Back';
  if(!s){
    $('stB').innerHTML=all.length?`<ol id="table">${all.map((p,i)=>`<li><button data-who="${esc(p.name)}"><span class="face" style="--c:${tint(p.name)}" aria-hidden="true">${esc(p.name[0].toUpperCase())}</span><span class="nm">${esc(p.name)}<small>${p.games?`${p.games} game${p.games==1?'':'s'}, ${p.wins} won`:'No games yet'}</small></span><span class="av"><b>${p.darts?f(p.average):'–'}</b><small>average</small></span></button></li>`).join('')}</ol>`
      :'<p class="soft">Nobody here yet. Add a player and their numbers build up as they play.</p>';
    $('stB').innerHTML+='<button id="stAdd">Add a player</button>';return}
  const box=(v,l,big)=>`<div${big?' class="wide"':''}><dt>${l}</dt><dd>${v}</dd></div>`,top=Math.max(...s.recent,1);
  $('stB').innerHTML=s.games?`<dl class="nums">${box(s.darts?f(s.average):'–','Three-dart average',1)}${box(s.s180,'180s',1)}${box(s.t20,'Treble 20s',1)}</dl>
    ${s.recent.length>1?`<h2>Last ${s.recent.length} games</h2><div class="bars" role="img" aria-label="Average in each game, oldest first: ${s.recent.map(f).join(', ')}">${s.recent.map(v=>`<div><span>${Math.round(v)}</span><i style="height:${Math.max(4,v/top*100)}%"></i></div>`).join('')}</div>`:''}
    <h2>Games</h2><dl class="nums">${box(s.games,'Played')}${box(s.wins,'Won')}${box(Math.round(s.wins/s.games*100)+'%','Win rate')}</dl>
    <h2>Scoring</h2><dl class="nums">${box(s.best||'–','Best turn')}${box(s.firstDarts?f(s.firstNine):'–','First 9 average')}${box(s.finish||'–','Highest finish')}${box(s.s100,'100 to 139')}${box(s.s140,'140 to 179')}${box(s.fewest||'–','Fewest darts, 501')}</dl>
    <h2>Darts</h2><dl class="nums">${box(s.trebles,'Trebles')}${box(s.doubles,'Doubles')}${box(s.bulls,'Bulls')}${box(s.outer,'Outer 25s')}${box(s.misses,'Misses')}${box(s.favourite?s.favourite==25?'Bull':s.favourite:'–','Most hit')}</dl>
    ${s.clockWins?`<h2>Round the clock</h2><dl class="nums">${box(s.clockWins,'Won')}${box(s.clockBest,'Fewest darts')}</dl>`:''}`
    :'<p class="soft">No games yet. Pick this player when you start a game and the numbers show up here.</p>';
  $('stB').innerHTML+='<div class="row"><button id="stName">Change name</button><button id="stDel">Delete player</button></div>';
}
/* One small window for adding and renaming: says what is wrong instead of closing */
let asked=null;
function askName(title,was,done){asked={was,done};$('nmT').textContent=title;$('nmI').value=was||'';$('nmE').textContent='';$('nm').showModal();$('nmI').focus()}
$('nmF').onsubmit=e=>{e.preventDefault();const n=$('nmI').value.trim().replace(/\s+/g,' '),{was,done}=asked;
  const bad=!n?'Type a name first.':isGuest(n)||n=='+'?'Pick a real name, that one is for guests.':S.people.some(p=>same(p,n)&&!(was&&same(p,was)))?`${n} is already a player.`:'';
  $('nmE').textContent=bad;if(bad)return;$('nm').close();done(n)};
$('nmX').onclick=()=>{$('nm').close();if(S.view=='setup')drawSetup()};
$('nm').onclose=()=>{if(S.view=='setup')drawSetup()}; // puts the list back to who was chosen
function rename(a,b){
  const f=l=>l.map(n=>same(n,a)?b:n);S.people=f(S.people);S.cfg.names=f(S.cfg.names);S.past.forEach(g=>g.names=f(g.names));if(S.game)S.game.names=f(S.game.names);seen=b;save();show();
}
$('stB').onclick=e=>{const b=e.target.closest('button');if(!b)return;
  if(b.dataset.who){seen=b.dataset.who;show()}
  else if(b.id=='stAdd')askName('New player','',n=>{S.people.push(n);save();show()});
  else if(b.id=='stName')askName('Change name',seen,n=>rename(seen,n));
  else if(b.id=='stDel'){$('delT').textContent=`Delete ${seen}?`;$('del').showModal()}};
$('delN').onclick=()=>$('del').close();
$('delY').onclick=()=>{$('del').close(); // their past games stay, as a guest's, so that other players keep theirs
  const f=l=>l.map((n,i)=>same(n,seen)?'Player '+(i+1):n);S.people=S.people.filter(p=>!same(p,seen));S.cfg.names=S.cfg.names.map((n,i)=>same(n,seen)?guest(i):n);S.past.forEach(g=>g.names=f(g.names));if(S.game)S.game.names=f(S.game.names);seen=null;save();show()};
$('stBack').onclick=()=>{if(seen)seen=null;else S.view='setup';save();show()};
$('toStats').onclick=()=>{seen=null;S.view='stats';save();show()};

/* ---------- a bit of fun ---------- */
let cheering=0;
function cheer(big,small,bits){
  const c=$('cheer');clearTimeout(cheering);
  c.innerHTML=`<div class="say"><b>${esc(big)}</b><span>${esc(small)}</span></div>`+Array.from({length:bits},(_,i)=>`<i style="left:${Math.random()*100}%;--d:${(Math.random()*.5).toFixed(2)}s;--r:${Math.round(Math.random()*720-360)}deg;--x:${Math.round(Math.random()*120-60)}px;background:${['#e5383b','#f1e3bf','#1c8a55','#ffd34d'][i%4]}"></i>`).join('');
  c.hidden=false;cheering=setTimeout(()=>{c.hidden=true;c.innerHTML=''},2600);
}
function draw(){
  const g=G(),c=g.cfg,t=cur(),{P,last}=replay(g),p=P[t.p],x=c.mode=='x01';
  const tgt=q=>q.won?'Won':q.target==21?'Bull':q.target;
  $('gname').textContent=x?c.start:'Round the clock';
  $('voice').textContent=S.cfg.voice?'Voice on':'Voice off';
  $('who').textContent=g.names[t.p];$('big').textContent=x?p.left:tgt(p);
  const togo=3-t.darts.length;let m='';
  if(last.won)m=`Wins the game in ${p.n} darts!`+(x?` Average ${(p.pts/p.n*3).toFixed(1)}`:'');
  else if(last.bust)m='Bust. Score goes back to '+p.left;
  else if(x&&!p.inn)m='Needs a double to start';
  else if(x&&togo>0&&p.left<=170){const r=route(p.left,togo,c.dout);m=r?'Finish: '+r:''}
  if(!m)m=x?(p.n?'Average '+(p.pts/p.n*3).toFixed(1):'First throw'):'Aim for this number';
  $('msg').textContent=m;
  $('others').innerHTML=g.names.map((n,i)=>i==t.p?'':`<div><span>${esc(n)}${x&&P[i].n?` <span class="soft">avg ${(P[i].pts/P[i].n*3).toFixed(1)}</span>`:''}</span><b>${x?P[i].left:tgt(P[i])}</b></div>`).join('');
  $('chips').innerHTML=[0,1,2].map(i=>{const d=t.darts[i];return`<button id="d${i}" data-d="${i}" class="${d?'':'no'}${d&&d.low?' low':''}" ${d?'':'disabled'} aria-label="Dart ${i+1}${d?', '+name(d)+', tap to correct':', not thrown'}">${d?name(d)+(d.low?'?':''):i+1}</button>`}).join('')+`<div class="num" id="tot">${x?last.total:''}</div>`;
  bsvg.querySelector('.hits').innerHTML=t.darts.map((d,i)=>{if(d.x==null)return'';const r=Math.hypot(d.x,d.y)||1,k=Math.min(remap(r,RR,DR),196)/r;return`<g transform="translate(${(d.x*k).toFixed(1)} ${(d.y*k).toFixed(1)})"><circle r="9" fill="#fff" stroke="#14110c" stroke-width="2.5"/><text font-size="13" font-weight="700" text-anchor="middle" dominant-baseline="central" fill="#14110c">${i+1}</text></g>`}).join('');
  $('hint').textContent=t.darts.some(d=>d.low)?'A ? means the camera was not sure. Tap that score to change it.':'Wrong score? Tap it to change it. Tap the board to add a dart by hand.';
  $('play').classList.toggle('won',last.won);$('undo').disabled=!t.darts.length&&g.turns.length<2;
  $('miss').disabled=last.done;
  const b=g.turns[g.turns.length-2];$('prev').hidden=!b;
  if(b)$('prev').innerHTML=`<span>Last turn, ${esc(g.names[b.p])}</span>`+b.darts.map((d,i)=>`<button id="l${i}" data-l="${i}" aria-label="${name(d)}, tap to change">${name(d)}</button>`).join('');
  $('next').textContent=last.won?'Play again':g.names.length>1?'Next player':'Next turn';
  $('next').className=last.done?'go':'';
  if(cam.on)drawStat();
}

/* ---------- watching the board ---------- */
const vid=$('vid'),work=document.createElement('canvas'),wx=work.getContext('2d',{willReadFrequently:true});
const cam={on:false,ready:false,timer:0,turn:0};
const big=document.createElement('canvas'),gx=big.getContext('2d',{willReadFrequently:true});
/* Search the whole picture. Locks once two looks in a row agree. Never throws away a good lock for a bad look. */
function search(){
  const W=vid.videoWidth,H=vid.videoHeight;if(!W)return;
  const k=Math.min(1,960/Math.max(W,H)),w=Math.round(W*k),h=Math.round(H*k);big.width=w;big.height=h;gx.drawImage(vid,0,0,w,h);
  const px=gx.getImageData(0,0,w,h).data;cam.dark=gloom(px);const r=findBoard(px,w,h);cam.tries=(cam.tries||0)+1;
  if(!r){cam.last=null;return}
  let Q=mul([1/w,0,0,0,1/h,0,0,0,1],mul(r.H,spin(cam.turn*36))),p=REF.map(([x,y])=>ap(Q,x,y));
  const size=Math.hypot((p[0][0]-p[2][0])*W,(p[0][1]-p[2][1])*H),near=(a,b,t)=>a&&a.every((q,i)=>Math.hypot((q[0]-b[i][0])*W,(q[1]-b[i][1])*H)<size*t);
  const steady=near(cam.last,p,.012);cam.last=p;
  if(!steady)return;
  cam.seek=false;cam.tries=0;
  const was=S.calib,forced=cam.force;cam.force=false;
  if(forced){speak('Board lined up');if(!cam.thrown)cam.ready=false}
  // same place, or no better a fit than the place we have: someone only walked past, and may still cover part of the board
  if(!forced&&cam.ready&&(near(S.calib.p,p,.006)||r.s<match(px,w,h,homog(REF,S.calib.p.map(([x,y])=>[x*w,y*h])))+.03)){cam.odd=0;return}
  const old=cam.ready&&cam.thrown&&cam.empty?{spot:cam.spot,n:cam.was.length,e:cam.empty,inv:cam.inv,w:cam.w,h:cam.h,box:[cam.x0,cam.y0,cam.cw/cam.w,cam.ch/cam.h]}:null;
  S.calib={p,ar:W/H};save();
  if(!setCalib()){cam.seek=true;return}
  polish();
  if(old){ // darts already in: carry the picture of the empty board over to the new view
    const f=grab(),e=new Uint8ClampedArray(f),back=homog(REF.map(([x,y])=>ap(old.o||(old.o=invert(old.inv)),x,y)),REF),mid=q=>ap(homog(REF,q),0,0),m1=mid(was.p),m2=mid(S.calib.p);let to=mul(invert(back),cam.inv);
    // phone has not moved, only the numbers were put right: line the two pictures up directly
    if(Math.hypot((m1[0]-m2[0])*W,(m1[1]-m2[1])*H)<size*.02)to=[cam.cw/cam.w/old.box[2],0,(cam.x0-old.box[0])/old.box[2],0,cam.ch/cam.h/old.box[3],(cam.y0-old.box[1])/old.box[3],0,0,1];
    const spot=new Uint8Array(cam.w*cam.h),stood=Array(old.n).fill(0);
    for(let y=0;y<cam.h;y++)for(let x=0;x<cam.w;x++){const[a,b]=ap(to,x,y),u=Math.round(a),v=Math.round(b),i=y*cam.w+x,j=v*old.w+u;if(u>=0&&v>=0&&u<old.w&&v<old.h){for(let c=0;c<3;c++)e[i*4+c]=old.e[j*4+c];
      if(old.spot&&old.spot[j]){spot[i]=old.spot[j];const q=apart(e,f,i);for(let k=0;k<old.n;k++)if(spot[i]>>k&1)stood[k]+=q}}}
    cam.spot=spot;cam.was=stood;cam.empty=e;cam.ref=f;cam.anchor=f;cam.warp=true}
}
const invert=m=>{const[a,b,c,d,e,f,g,h,i]=m,D=a*(e*i-f*h)-b*(d*i-f*g)+c*(d*h-e*g);return[e*i-f*h,c*h-b*i,b*f-c*e,f*g-d*i,a*i-c*g,c*d-a*f,d*h-e*g,b*g-a*h,a*e-b*d].map(v=>v/D)};
function polish(){ // final fine fit on the sharper close-up
  const r=refine(grab(),cam.w,cam.h,invert(cam.inv),[1,.5,.25]),W=vid.videoWidth,H=vid.videoHeight;
  S.calib.p=REF.map(([x,y])=>{const q=ap(r.H,x,y);return[(q[0]*cam.cw/cam.w+cam.x0)/W,(q[1]*cam.ch/cam.h+cam.y0)/H]});save();setCalib()}
function preview(){
  const c=$('view'),W=vid.videoWidth,H=vid.videoHeight;if(!W)return;const w=c.clientWidth*2||640,h=Math.round(w*H/W);if(c.width!=w||c.height!=h){c.width=w;c.height=h}
  const v=c.getContext('2d');v.drawImage(vid,0,0,w,h);if(!cam.ready||cam.seek)return;
  const Q=homog(REF,S.calib.p.map(([x,y])=>[x*w,y*h]));v.strokeStyle='#fff';v.lineWidth=2;v.beginPath();
  for(const q of[107,170])for(let a=0;a<=360;a+=6){const[x,y]=ap(Q,q*Math.sin(rad(a)),q*Math.cos(rad(a)));a?v.lineTo(x,y):v.moveTo(x,y)}v.stroke();
  const[x,y]=ap(Q,0,-196);v.beginPath();v.arc(x,y,20,0,7);v.fillStyle='#e5383b';v.fill();v.fillStyle='#fff';v.font='700 24px "Barlow Condensed",sans-serif';v.textAlign='center';v.textBaseline='middle';v.fillText('20',x,y);
}
const area=()=>cam.maskN;
function setCalib(){
  const W=vid.videoWidth,H=vid.videoHeight,q=S.calib;cam.ready=false;
  if(!q||!W||Math.abs(q.ar-W/H)>.02)return false;
  const to=q.p.map(([x,y])=>[x*W,y*H]),h=homog(REF,to);
  let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;for(let a=0;a<360;a+=10){const[x,y]=ap(h,235*Math.sin(rad(a)),235*Math.cos(rad(a)));x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)}
  const far=outward(h,W/2,H/2,Math.max(W,H));
  for(let a=0;a<360;a+=10){const u=226*Math.sin(rad(a)),v=226*Math.cos(rad(a)),[x,y]=ap(h,u,v),[p,q]=far(u,v);x0=Math.min(x0,x+p);x1=Math.max(x1,x+p);y0=Math.min(y0,y+q);y1=Math.max(y1,y+q)}
  x0=Math.max(0,x0);y0=Math.max(0,y0);x1=Math.min(W,x1);y1=Math.min(H,y1);
  const k=Math.min(1,860/Math.max(x1-x0,y1-y0));
  Object.assign(cam,{x0,y0,cw:x1-x0,ch:y1-y0,w:Math.round((x1-x0)*k),h:Math.round((y1-y0)*k)});
  if(!(cam.w>60&&cam.h>60))return false;
  work.width=cam.w;work.height=cam.h;
  cam.inv=homog(to.map(([x,y])=>[(x-x0)*k,(y-y0)*k]),REF);
  cam.out=outward(homog(REF,to.map(([x,y])=>[(x-x0)*k,(y-y0)*k])),(W/2-x0)*k,(H/2-y0)*k,Math.max(W,H)*k);
  cam.mask=new Uint8Array(cam.w*cam.h);cam.maskN=0;cam.core=null;const[ox,oy]=cam.out(0,0);
  for(let y=0;y<cam.h;y++)for(let x=0;x<cam.w;x++){const[p,r]=ap(cam.inv,x,y);let on=p*p+r*r<228*228;if(on)cam.maskN++;
    for(let s=.34;!on&&s<1.05;s+=.33){const[u,v]=ap(cam.inv,x-ox*s,y-oy*s);on=u*u+v*v<228*228}if(on)cam.mask[y*cam.w+x]=1}
  resetView();cam.ready=true;return true;
}
function resetView(){Object.assign(cam,{ref:null,empty:null,film:[],blocks:null,base:0,usual:[],anchor:null,marks:null,dx:0,dy:0,guess:null,still:0,pull:false,odd:0,shift:0,prior:null,warp:false,spot:null,was:[],out3:0,unsure:false})}
const apart=(a,b,i)=>{let v=0;for(let c=0;c<3;c++)v+=Math.abs(a[i*4+c]-b[i*4+c]);return v};
function mark(d,f){ // remember where this dart is, to see later that it has gone
  cam.spot=cam.spot||new Uint8Array(cam.w*cam.h);const k=Math.min(7,cam.was.length),bit=1<<k;let v=0;
  for(let i=0;i<d.pts.length;i+=2){const j=d.pts[i+1]*cam.w+d.pts[i];if(!(cam.spot[j]&bit)){cam.spot[j]|=bit;v+=apart(cam.empty,f,j)}}
  cam.was[k]=(cam.was[k]||0)+v;
}
function grab(){
  const pull=(dx,dy)=>{wx.drawImage(vid,cam.x0+dx*cam.cw/cam.w,cam.y0+dy*cam.ch/cam.h,cam.cw,cam.ch,0,0,cam.w,cam.h);return wx.getImageData(0,0,cam.w,cam.h).data};
  let f=pull(cam.dx||0,cam.dy||0);const w=cam.w,h=cam.h;
  if(!cam.anchor)return f;
  if(!cam.marks){ // sharp edges of the board, to hold on to
    const a=cam.anchor,c=[];for(let y=9;y<h-9;y+=3)for(let x=9;x<w-9;x+=3){const k=y*w+x;if(!cam.mask[k])continue;const j=k*4+1,g=Math.abs(a[j+8]-a[j-8])+Math.abs(a[j+w*8]-a[j-w*8]);if(g>70)c.push(k)}
    const st=Math.max(1,c.length/1400);cam.marks=[];for(let i=0;i<c.length;i+=st)cam.marks.push(c[i|0])}
  if(cam.marks.length<150)return f;
  const a=cam.anchor,cost=(x,y)=>{let t=0;for(const k of cam.marks){const d=Math.abs(a[k*4+1]-f[(k+y*w+x)*4+1]);t+=d<45?d:45}return t};
  let bx=0,by=0,b=cost(0,0);
  for(let go=true,n=0;go&&n<7;n++){go=false;for(const[x,y]of[[1,0],[-1,0],[0,1],[0,-1]]){const c=cost(bx+x,by+y);if(c<b){b=c;bx+=x;by+=y;go=true;break}}}
  const part=(m,p)=>{const d=m+p-2*b;return d>0?Math.max(-.5,Math.min(.5,(m-p)/2/d)):0};
  const sx=bx+part(cost(bx-1,by),cost(bx+1,by)),sy=by+part(cost(bx,by-1),cost(bx,by+1));
  if(Math.hypot(sx,sy)>.3){const X=(cam.dx||0)+sx,Y=(cam.dy||0)+sy;if(Math.hypot(X,Y)<9){cam.dx=X;cam.dy=Y;f=pull(X,Y)}}
  return f;
}
/* The picture matches after moving it by dx, dy, so the phone itself has moved. Take that as its new place: grab() only
   follows a few pixels, and small knocks over a long game would otherwise use that up and leave the board unfollowed. */
function follow(){
  if(Math.hypot(cam.dx,cam.dy)<1)return;
  const X=cam.dx*cam.cw/cam.w,Y=cam.dy*cam.ch/cam.h;cam.x0+=X;cam.y0+=Y;cam.dx=cam.dy=0;
  S.calib.p=S.calib.p.map(([x,y])=>[x+X/vid.videoWidth,y+Y/vid.videoHeight]);save();
}
function trim(){ // after a knock, a strip along the side may lie outside the camera's picture: do not watch it
  const w=cam.w,h=cam.h,X=cam.x0+cam.dx*cam.cw/w,Y=cam.y0+cam.dy*cam.ch/h,kx=w/cam.cw,ky=h/cam.ch;
  const l=X<-.01?Math.ceil(-X*kx)+1:0,t=Y<-.01?Math.ceil(-Y*ky)+1:0,a=X+cam.cw-vid.videoWidth,b=Y+cam.ch-vid.videoHeight,e=a>.01?w-Math.ceil(a*kx)-1:w,d=b>.01?h-Math.ceil(b*ky)-1:h;
  if(!l&&!t&&e==w&&d==h)return;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(x<l||x>=e||y<t||y>=d)cam.mask[y*w+x]=0;
}
const gloom=(f,m)=>{let t=0,n=0;for(let i=0;i<f.length/4;i+=37)if(!m||m[i]){t+=f[i*4]+f[i*4+1]+f[i*4+2];n++}return t/n/3<42};
/* How much of the picture is moving, judged on small blocks so that grain and lamp flicker cancel out */
function motion(f){
  const w=cam.w,h=cam.h,B=6,bw=(w/B)|0,bh=(h/B)|0,m=new Float32Array(bw*bh);let d=0,n=0,avg=0;
  for(let y=0;y<bh;y++)for(let x=0;x<bw;x++){let t=0;for(let b=0;b<B;b+=2)for(let a=0;a<B;a+=2){const j=((y*B+b)*w+x*B+a)*4;t+=f[j]+f[j+1]*2+f[j+2]}m[y*bw+x]=t/36}
  const p=cam.blocks;cam.blocks=m;if(!p||p.length!=m.length)return 1;
  if(m.every((v,i)=>v==p[i]))return -1; // the camera has not sent a new picture yet

  const on=(x,y)=>cam.mask[(y*B+3)*w+x*B+3];
  let sa=0,sb=0;for(let i=0;i<m.length;i++){sa+=p[i];sb+=m[i]}const g=sb/(sa||1);
  for(let y=0;y<bh;y++)for(let x=0;x<bw;x++)if(on(x,y)){n++;const i=y*bw+x;if(Math.abs(m[i]-p[i]*g)>18)d++}
  return d/(n||1);
}
const mean=a=>{const o=new Uint8ClampedArray(a[0].length),n=a.length;if(n==4){const[p,q,r,t]=a;for(let i=0;i<o.length;i++)o[i]=(p[i]+q[i]+r[i]+t[i]+2)>>2}else for(let i=0;i<o.length;i++){let v=0;for(let k=0;k<n;k++)v+=a[k][i];o[i]=v/n}return o};
function tick(){
  if(!cam.on)return;cam.timer=setTimeout(tick,75);
  const now=performance.now();
  if(document.hidden||S.view!='play'||calOpen){cam.fresh=now;return}
  wake(now);if(vid.readyState<2)return;
  if(now-(cam.shown||0)>220){cam.shown=now;preview()}
  if((!cam.ready||cam.seek)&&!cam.manual&&now-(cam.sought||0)>450){search();cam.sought=performance.now();drawStat()}
  if(!cam.ready)return;
  const f=grab();
  if(!cam.anchor){cam.anchor=f;return}
  const mv=motion(f);if(mv<0)return;cam.mv=mv;cam.fresh=now;
  if(mv>.2&&!cam.unsure){cam.unsure=true;drawStat()} // most of the picture moved: not ready for a dart until it has been checked
  // what counts as still depends on how much this picture normally wobbles
  cam.usual.push(mv);if(cam.usual.length>40)cam.usual.shift();
  cam.base=[...cam.usual].sort((a,b)=>a-b)[cam.usual.length>>1];
  if(mv<Math.max(.004,Math.min(.06,cam.base*2.2+.003)))cam.still++;else{cam.still=0;cam.film=[]}
  cam.film.push(f);if(cam.film.length>4)cam.film.shift();
  if(cam.film.length<4||cam.still<3)return;
  if(!cam.empty){begin(mean(cam.film));drawStat();return}
  if(cam.still%2==0)return;
  look(mean(cam.film));
}
/* The first settled picture after starting the camera, lining up again or reloading the page. There may be darts in it already:
   look where this turn's darts landed. Any still there are covered up with the board's own colours, to get the empty board. */
function begin(f){
  const t=cur(),last=replay(G()).last,w=cam.w,H=invert(cam.inv),e=new Uint8ClampedArray(f),all=[];
  cam.ref=f;cam.thrown=cam.skip=cam.pull=false;cam.spot=null;cam.was=[];
  const known=last.won?[]:t.darts.map(d=>d.at||(d.cam&&[d.x,d.y])).filter(Boolean);
  for(const[X,Y]of known){
    let best=null;
    for(let lean=-28;lean<=28;lean+=4){const pts=[];let v=0,k=0;const a=dartArea(H,cam.out,X,Y,w,cam.h,lean);
    for(let i=0;i<a.length;i+=2){const q=bareAt(f,w,cam.h,cam.inv,H,a[i],a[i+1]),j=(a[i+1]*w+a[i])*4;if(!q)continue;pts.push(a[i],a[i+1],...q);
      const[bx,by]=ap(cam.inv,a[i],a[i+1]);if(bx*bx+by*by>168*168)continue;k++; // the numbers do not repeat, so judge on the beds alone
      v+=Math.abs(f[j]-q[0])+Math.abs(f[j+1]-q[1])+Math.abs(f[j+2]-q[2])}
    if(k>60&&(!best||v/k>best.v))best={pts,v:v/k}}
    if(best)all.push({...best,here:best.v>IN});
  }
  for(const d of all)if(d.here){for(let i=0;i<d.pts.length;i+=5)e.set(d.pts.slice(i+2,i+5),(d.pts[i+1]*w+d.pts[i])*4)}
  cam.empty=e;
  for(const d of all)if(d.here){const p=[];for(let i=0;i<d.pts.length;i+=5)p.push(d.pts[i],d.pts[i+1]);mark({pts:p},f);cam.thrown=true}
  if(all.length&&!cam.thrown)nextTurn(); // they were taken out in the meantime
}
const IN=30; // darts that are in measure 37 to 160, bare board 11 to 23: how far from bare board, in red, green and blue together, before a dart must be there
function isEmpty(f,min){
  if(!cam.warp)return changed(cam.empty,f,cam.mask,cam.w,cam.h,cam.base>.003).n<min;
  // a carried-over picture never lines up perfectly, so compare only the middles of the beds, away from every wire
  if(!cam.core){cam.core=new Uint8Array(cam.mask.length);for(let y=0;y<cam.h;y++)for(let x=0;x<cam.w;x++){const[a,b]=ap(cam.inv,x,y);if(a*a+b*b<166*166&&wireGap(a,b)>4)cam.core[y*cam.w+x]=1}}
  return changed(cam.empty,f,cam.core,cam.w,cam.h,true).n<min*.8;
}
function look(f){
  trim();cam.dark=gloom(f,cam.mask);
  const w=cam.w,h=cam.h,min=area()*.0011,side=Math.hypot(...cam.out(0,0)),max=Math.min(area()*.3,Math.max(area()*.085,side*side*.32)); // a dart seen side-on covers more of the picture
  const g=G(),t=cur(),last=replay(g).last;
  const busy=cam.pull||cam.skip||cam.thrown;
  const clear=busy&&isEmpty(f,min);
  // darts seen to be gone three looks running, even if something else about the picture is no longer the same
  if(busy&&!clear&&cam.spot&&dartsGone(cam.empty,f,cam.spot,cam.was,w)&&changed(cam.ref,f,cam.mask,w,h,cam.base>.003).n<(cam.was.some(v=>v)?min:max*.5)&&(cam.was.every(v=>!v)||changed(cam.empty,f,cam.mask,w,h,true).n<max))cam.out3++;
  else if(cam.was.some(v=>v)||!cam.was.length)cam.out3=0; // once all were seen coming out, a wobble does not start the count again
  if(clear||cam.out3>2){ // darts are all out
    if(!clear){follow();cam.anchor=f;cam.marks=null} // the view has changed for good: hold on to the new one
    const go=cam.thrown&&!cam.skip&&t.darts.length&&!last.won;
    cam.empty=cam.ref=f;cam.prior=cam.spot=null;cam.was=[];cam.out3=0;cam.unsure=false;cam.pull=cam.skip=cam.thrown=cam.warp=false;cam.odd=0;
    if(go)nextTurn();drawStat();return}
  const c=changed(cam.ref,f,cam.mask,w,h,cam.base>.003);
  cam.info=`Board ${Math.round(100*Math.sqrt(cam.maskN/(cam.w*cam.h)*cam.cw*cam.ch/(vid.videoWidth*vid.videoHeight)))}% of the picture, grain ${Math.round(c.grain)}, movement ${(cam.mv*100).toFixed(1)}, change ${c.n} (a dart is ${Math.round(min)} to ${Math.round(max)}).${S.fixes&&S.fixes.length?' Scores you changed: '+S.fixes.join('; ')+'.':''}`;
  if($('info').textContent!=cam.info)$('info').textContent=cam.info;
  if(c.n<min){follow();cam.guess=null;cam.unsure=false;cam.odd=cam.shift=0;cam.ref=f;if(cam.prior&&performance.now()-cam.since>15000)cam.prior=null;if(!busy&&!cam.prior)cam.empty=f;drawStat();return}

  if(c.n>max){ // the phone was moved, someone is in the way, or the light was switched: if it stays like this, carry on from here
    if(back(f,min))return;
    if(++cam.odd>2)cam.seek=true;
    if(cam.odd==1)cam.since=performance.now();if(performance.now()-cam.since>4000)accept(f);
    drawStat();return}
  cam.odd=0;
  if(busy&&pulled(c,f)){cam.pull=true;cam.guess=cam.prior=null;cam.shift=0;cam.ref=f;drawStat();return}
  const bare=barer(cam.ref,f,c.out,c.n,w,h,cam.inv,invert(cam.inv));
  if(bare!=null&&bare<.5){ // a dart came out that the camera never saw go in
    if(busy&&cam.spot){const H=invert(cam.inv),off=(p,i)=>{const q=bareAt(p,w,h,cam.inv,H,i%w,(i/w)|0);return q?Math.abs(p[i*4]-q[0])+Math.abs(p[i*4+1]-q[1])+Math.abs(p[i*4+2]-q[2]):0};
      cam.was.forEach((v,k)=>{let now=0,then=1;for(let i=0;i<cam.spot.length;i++)if(cam.spot[i]>>k&1){now+=off(f,i);then+=off(cam.ref,i)}if(v&&now<then*.6)cam.was[k]=0})}
    cam.guess=cam.prior=null;cam.shift=0;cam.ref=f;if(busy)cam.pull=true;else{cam.empty=f;if(t.darts.length&&!last.won)nextTurn()}
    drawStat();return}
  if(last.done&&(busy||last.won)){if(!busy)cam.ref=cam.empty=f;drawStat();return} // only a finished turn stops the scoring
  const d=findDart(c.out,w,h,(x,y)=>cam.out(...ap(cam.inv,x,y)));
  if(!d)return;
  trace(d,cam.ref,f,w,h,c.grain);
  if(d.mass<c.n*.6)return notDart(f,min); // lines have moved all over the board: the phone was nudged
  if(d.mass<min){cam.ref=f;return}
  if(cam.thrown){ // did something go back to bare board? then a dart was pulled out, not thrown
    let now=0,was=0;for(let i=0;i<d.pts.length;i+=2){const j=(d.pts[i+1]*w+d.pts[i])*4;for(let k=0;k<3;k++){now+=Math.abs(cam.empty[j+k]-f[j+k]);was+=Math.abs(cam.ref[j+k]-f[j+k])}}
    if(now<was*.55&&bared(c.out,f)<.7){cam.pull=true;cam.prior=null;cam.ref=f;drawStat();return}}
  if(!dartShaped(d,area()))return notDart(f,min); // someone in the way, or a knock too big to follow
  cam.prior=null;if(cam.shift){cam.shift=0;drawStat()}
  if(last.done){nextTurn();return} // scored by hand and pulled while the camera was off: this dart is the next player's
  if(!cam.guess||Math.hypot(cam.guess[0]-d.x,cam.guess[1]-d.y)>4){if(!cam.guess)cam.tryN=0;cam.guess=[d.x,d.y];if(++cam.tryN<9)return}
  cam.guess=null;
  const[x,y]=ap(cam.inv,d.x,d.y),low=!d.sure||wireGap(x,y)<3||Math.hypot(x,y)>226;
  mark(d,f);cam.ref=f;cam.unsure=false;cam.thrown=true;cam.skip=cam.pull=false;
  putDart({...scoreAt(x,y),x,y,cam:1,low:low?1:0});drawStat();
}
/* Is the change as a whole towards bare board (near 0) or away from it (over 1)? */
function bared(out,f){let now=0,was=1;for(let i=0;i<out.length;i++)if(out[i]){now+=apart(cam.empty,f,i);was+=apart(cam.empty,cam.ref,i)}return now/was}
/* Which darts have just come out? Forget where those were. The change has to be where darts were, and turn back
   into bare board taken as a whole: a new dart that pushes an old one over also adds a dart, so that is a throw. */
function pulled({out,n},f){
  if(!cam.spot)return false;let any=false,on=0;
  const s=cam.spot,w=cam.w,near=[0,4,-4,4*w,-4*w,3*w+3,3*w-3,3-3*w,-3*w-3]; // finding the board again leaves these places a little off
  for(let i=0;i<out.length;i++)if(out[i]&&near.some(o=>s[i+o]))on++;
  if(on<n*.5||bared(out,f)>.6)return false;
  cam.was.forEach((v,k)=>{let n=0,hit=0,now=0,then=0;
    for(let i=0;i<cam.spot.length;i++)if(cam.spot[i]>>k&1){n++;if(out[i])hit++;now+=apart(cam.empty,f,i);then+=apart(cam.empty,cam.ref,i)}
    // the average of 4 frames can catch a dart half gone: the rest of the change belongs to the same pull
    if(v?hit>n*.4&&now<then*.6:hit>n*.2&&now<then){cam.was[k]=0;any=true}});
  return any;
}
function back(f,min){ // is it the picture from before someone stood in the way?
  if(!cam.prior||changed(cam.prior,f,cam.mask,cam.w,cam.h,cam.base>.003).n>=min)return false;
  cam.ref=f;cam.anchor=cam.hold;cam.marks=null;cam.prior=null;cam.shift=cam.odd=0;drawStat();return true;
}
/* Something changed that is no dart. Check where the board is, and give people about 3 seconds to move on before
   taking the new picture as normal. The old one is kept, for when they leave after that. */
function notDart(f,min){
  cam.guess=null;if(back(f,min))return;
  if(++cam.shift%10==1)cam.seek=!cam.manual;
  if(cam.shift==1)cam.since=performance.now();if(performance.now()-cam.since>3000)accept(f);drawStat();
}
function accept(f){ // hold on to the new view as well: steadying a twisted picture against the old one never comes to rest
  cam.shift=cam.odd=0;if(!cam.prior){cam.prior=cam.ref;cam.hold=cam.anchor}
  cam.ref=cam.anchor=f;cam.marks=null;cam.since=performance.now();
}
function drawStat(){
  const g=G();if(!g)return;const l=replay(g).last,one=g.names.length<2;let m;
  if(cam.stuck)m='The camera has stopped. Starting it again.';
  else if(!cam.ready)m=(cam.tries||0)>12?'Still looking. Get the whole board in the picture, with more light if you can.':'Looking for the board. Get all of it in the picture, from the side is fine.';
  else if(cam.seek&&(cam.force||cam.odd>2||cam.tries>1))m=cam.tries>12?'Cannot find the board. Try more light, or tap Line up by hand.':'Finding the board again.';
  else if(!cam.empty)m='Found the board. Waiting for the picture to settle, keep clear of the board.';
  else if(l.won)m='Game over.';
  else if(cam.unsure||cam.odd||cam.shift)m='Wait a moment. Something has changed, getting a clear view of the board.';
  else if(l.done)m=one?'Pull your darts out to carry on.':'Pull your darts out for the next player.';
  else if(cam.skip||cam.pull)m='Throw dart '+(cur().darts.length+1)+(cam.skip?'. Darts still in the board are not counted again.':', or pull the rest out to end the turn.');
  else m='Watching. Throw dart '+(cur().darts.length+1)+'.';
  if(cam.dark&&!l.won)m+=' It is too dark to score well, so put more light on the board.';
  $('stat').textContent=m;
}
let lock;
const stay=async()=>{try{lock=await navigator.wakeLock.request('screen')}catch(e){}};
const openLens=()=>navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1080}}});
/* A phone may pause the camera after a call, a locked screen or another app. A live picture always has some grain, so the
   very same picture for 2 seconds means it has stopped: play it again, and if that does not help, open the camera again. */
function wake(now){
  if(!cam.ready&&!vid.paused&&vid.readyState>1)cam.fresh=now;
  const old=now-(cam.fresh||now);if(!cam.fresh)cam.fresh=now;
  if((old>2000)!=!!cam.stuck){cam.stuck=old>2000;drawStat()}
  if(!cam.stuck||now-(cam.woken||0)<2000)return;cam.woken=now;
  vid.play().catch(()=>{});if(old>5000)reopen();
}
async function reopen(){
  if(cam.opening)return;cam.opening=true;const was=cam.stream;
  try{was.getTracks().forEach(t=>{t.onended=null;t.stop()});const st=await openLens();if(!cam.on||cam.stream!=was)st.getTracks().forEach(t=>t.stop());
    else{cam.stream=st;st.getVideoTracks()[0].onended=stopCam;vid.srcObject=st;await vid.play();cam.woken=performance.now()+3000}}catch(e){}
  cam.opening=false;
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&cam.on){stay();vid.play().catch(()=>{})}});
async function startCam(){
  $('camGo').disabled=true;
  try{
    if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia)throw{name:'NotAllowedError'};
    const st=await openLens();
    cam.stream=st;vid.srcObject=st;await vid.play();
    st.getVideoTracks()[0].onended=stopCam;
    cam.on=true;cam.force=false;cam.thrown=cam.skip=cam.manual=cam.ready=false;cam.last=null;cam.tries=0;cam.seek=true;$('camOff').hidden=true;$('camOn').hidden=false;
    stay();cam.fresh=0;cam.stuck=false;
    clearTimeout(cam.timer);tick();drawStat();
  }catch(e){
    $('camMsg').textContent=e.name=='NotFoundError'?'No camera was found on this device. You can still score by tapping the board.'
      :e.name=='NotReadableError'?'Another app is using the camera. Close it and try again.'
      :'The camera is not available here. If you just tapped Allow, press Start camera again. The Claude app blocks it, so open this page in Safari or Chrome instead. Scoring by tapping still works.';
  }
  $('camGo').disabled=false;
}
function stopCam(){
  cam.on=cam.ready=false;$('stat').textContent='';clearTimeout(cam.timer);if(cam.stream)cam.stream.getTracks().forEach(t=>t.stop());vid.srcObject=null;
  try{lock&&lock.release()}catch(e){}closeCal();$('camOff').hidden=false;$('camOn').hidden=true;
}
vid.addEventListener('resize',()=>{if(cam.on){cam.ready=false;cam.manual=false;cam.last=null;cam.seek=true;drawGrid()}});

/* ---------- lining up ---------- */
let calOpen=false,cp=null,drag=null;
const box=()=>{const r=$('calV').getBoundingClientRect(),W=vid.videoWidth||16,H=vid.videoHeight||9,k=Math.min(r.width/W,r.height/H);return{l:r.left,t:r.top,x:(r.width-W*k)/2,y:(r.height-H*k)/2,w:W*k,h:H*k}};
let snapped=null;
function openCal(){
  const W=vid.videoWidth,H=vid.videoHeight,ok=S.calib&&Math.abs(S.calib.ar-W/H)<.02,R=.36*Math.min(W,H);
  const Q=ok&&homog(REF,S.calib.p);cp=ok?NUM(197).map(([x,y])=>ap(Q,x,y)):[[.5,.5-R/H],[.5+R/W,.5],[.5,.5+R/H],[.5-R/W,.5]];
  if(!cp.every(([x,y])=>x>0&&x<1&&y>0&&y<1))cp=[[.5,.5-R/H],[.5+R/W,.5],[.5,.5+R/H],[.5-R/W,.5]];
  snapped=null;calOpen=true;$('cal').style.cssText='';$('calM').textContent='';snap();
}
/* The rings only need to be roughly on the numbers. Numbers sit at slightly different distances on
   different boards, so try a few and let the wires and colours pull it into place. */
function snap(){
  const W=vid.videoWidth,H=vid.videoHeight;if(!W)return;const k=Math.min(1,960/Math.max(W,H)),w=Math.round(W*k),h=Math.round(H*k);
  big.width=w;big.height=h;gx.drawImage(vid,0,0,w,h);const im=gx.getImageData(0,0,w,h).data,to=cp.map(([x,y])=>[x*w,y*h]);
  const c=[];for(let q=182;q<=212;q+=3)for(const t of[-6,-3,0,3,6]){const Q=mul(homog(NUM(q),to),spin(t));c.push({H:Q,s:match(im,w,h,Q)})}
  c.sort((a,b)=>b.s-a.s);let best=null;for(const x of c.slice(0,4)){const b=refine(im,w,h,x.H,[5,2.5,1.2,.6,.3]);if(!best||b.s>best.s)best=b}
  const good=best&&best.s>.45;snapped=(good?REF.map(([x,y])=>ap(best.H,x,y)):REF.map(([x,y])=>ap(homog(NUM(197),to),x,y))).map(([x,y])=>[x/w,y/h]);
  $('calM').textContent=good?'Got it. The green lines have locked on to the board.':'Not locked on yet. Move each ring nearer the middle of its number.';snapped.good=good;drawGrid();
}
function closeCal(){calOpen=false;$('cal').style.cssText='visibility:hidden;pointer-events:none'}
function drawGrid(){
  if(!calOpen)return;const b=box(),on=([x,y])=>[b.x+x*b.w,b.y+y*b.h],pt=cp.map(on),h=!drag&&snapped?homog(REF,snapped.map(on)):homog(NUM(197),pt),col=!drag&&snapped&&snapped.good?'#4dff9a':'#fff';
  const f=(x,y)=>ap(h,x,y).map(v=>v.toFixed(1)).join(' ');let p='';
  for(const r of RR.slice(1)){for(let a=0;a<=360;a+=6)p+=(a?'L':'M')+f(r*Math.sin(rad(a)),r*Math.cos(rad(a)))}
  for(let i=0;i<20;i++){const a=rad(i*18+9),s=Math.sin(a),c=Math.cos(a);p+=`M${f(16*s,16*c)}L${f(170*s,170*c)}`}
  $('grid').innerHTML=`<path d="${p}" fill="none" stroke="${col}" stroke-width="1.5" opacity=".9"/>`+pt.map(([x,y],i)=>{const dx=x-(pt[0][0]+pt[2][0])/2,dy=y-(pt[0][1]+pt[2][1])/2,l=Math.hypot(dx,dy)||1,tx=x+dx/l*36,ty=y+dy/l*36;return`<circle cx="${x}" cy="${y}" r="17" fill="none" stroke="#ff4a4d" stroke-width="4"/><text x="${Math.max(18,Math.min(b.w+b.x*2-18,tx))}" y="${Math.max(16,ty)}" text-anchor="middle" dominant-baseline="central" fill="#fff" stroke="#000" stroke-width="5" paint-order="stroke" font-size="24" font-weight="700" font-family="Barlow,sans-serif">${WL[i]}</text>`}).join('');
}
function loupe(){
  if(drag==null)return;const c=$('loupe'),x=c.getContext('2d'),W=vid.videoWidth,H=vid.videoHeight,b=box(),s=44/b.w*W,[u,v]=cp[drag.i];
  x.fillStyle='#000';x.fillRect(0,0,264,264);x.drawImage(vid,u*W-s/2,v*H-s/2,s,s,0,0,264,264);
  x.strokeStyle='#ff4a4d';x.lineWidth=3;x.beginPath();x.moveTo(132,60);x.lineTo(132,204);x.moveTo(60,132);x.lineTo(204,132);x.stroke();
  c.style.left=u<.5&&v<.4?'auto':'10px';c.style.right=u<.5&&v<.4?'10px':'auto';requestAnimationFrame(loupe);
}
$('calV').addEventListener('pointerdown',e=>{
  const b=box(),x=(e.clientX-b.l-b.x)/b.w,y=(e.clientY-b.t-b.y)/b.h;let i=0,m=1e9;
  cp.forEach((p,k)=>{const d=Math.hypot((p[0]-x)*b.w,(p[1]-y)*b.h);if(d<m){m=d;i=k}});
  drag={i,dx:cp[i][0]-x,dy:cp[i][1]-y};$('calV').setPointerCapture(e.pointerId);$('loupe').hidden=false;loupe();e.preventDefault()});
$('calV').addEventListener('pointermove',e=>{if(!drag)return;const b=box();
  cp[drag.i]=[Math.max(0,Math.min(1,(e.clientX-b.l-b.x)/b.w+drag.dx)),Math.max(0,Math.min(1,(e.clientY-b.t-b.y)/b.h+drag.dy))];drawGrid()});
for(const n of['pointerup','pointercancel'])$('calV').addEventListener(n,()=>{if(!drag)return;drag=null;$('loupe').hidden=true;snap()});
addEventListener('resize',drawGrid);
$('calOk').onclick=()=>{S.calib={p:snapped.map(q=>[...q]),ar:vid.videoWidth/vid.videoHeight};save();closeCal();cam.thrown=false;cam.manual=true;cam.seek=false;setCalib();drawStat()};
$('turn').onclick=()=>{cam.turn=(cam.turn+1)%10;if(cam.ready){const Q=mul(homog(REF,S.calib.p),spin(36)),o=cam.out;S.calib.p=REF.map(([x,y])=>ap(Q,x,y));save();
  cam.inv=mul(spin(-36),cam.inv);cam.out=(x,y)=>o(...ap(spin(36),x,y));cam.core=null;preview()}};
$('calX').onclick=()=>{closeCal();drawStat()};

/* ---------- buttons ---------- */
$('camGo').onclick=startCam;$('camStop').onclick=stopCam;$('align').onclick=openCal;
$('recal').onclick=()=>{cam.manual=false;cam.turn=0;cam.last=null;cam.tries=0;cam.sought=0;cam.seek=cam.force=true;if(!cam.thrown)cam.ready=false;drawStat()};
$('reset').onclick=()=>{const t=cur(),go=t.darts.length&&cam.thrown&&!cam.skip&&!replay(G()).last.won;resetView();cam.thrown=cam.skip=false;if(go)nextTurn();drawStat()};
bsvg.addEventListener('click',e=>{const m=bsvg.getScreenCTM().inverse(),x=m.a*e.clientX+m.e,y=m.d*e.clientY+m.f,r=Math.hypot(x,y)||1,k=remap(r,DR,RR)/r;putDart({...scoreAt(x*k,y*k),x:x*k,y:y*k})});
$('miss').onclick=()=>putDart({s:0,m:0});$('undo').onclick=undo;
$('next').onclick=()=>{
  if(cam.on&&cam.thrown)cam.skip=true;
  if(replay(G()).last.won){const g=G();newGame([...g.names.slice(1),g.names[0]],g.cfg)}else nextTurn();if(cam.on)drawStat()};
/* change a score: tap it, tap the right one */
const bed=(s,m)=>{if(!m)return{s:0,m:0};if(s==25)return{s,m,x:m==2?0:11,y:0};const a=rad(N.indexOf(s)*18),q=[0,134,166,103][m];return{s,m,x:q*Math.sin(a),y:-q*Math.cos(a)}};
function openFix(t,i){const d=G().turns[t]&&G().turns[t].darts[i];if(!d)return;fix={t,i,m:1};drawFix();if(!$('fix').open)$('fix').showModal()}
function drawFix(){
  const d=G().turns[fix.t].darts[fix.i],k=N.indexOf(d.s),b=(s,m)=>`<button data-s="${s}" data-m="${m}">${name({s,m})}</button>`;
  $('fixT').textContent=`Dart ${fix.i+1} says ${name(d)}. What was it?`;
  $('fixQ').hidden=k<0;
  if(k>=0)$('fixQ').innerHTML=[1,2,3].filter(m=>m!=d.m).map(m=>b(d.s,m)).join('')+b(N[(k+19)%20],d.m)+b(N[(k+1)%20],d.m);
  for(const x of $('fixM').children)x.setAttribute('aria-pressed',x.dataset.r==fix.m);
  $('fixG').innerHTML=Array.from({length:20},(_,i)=>b(i+1,fix.m)).join('');
}
function setFix(d){
  const g=G(),t=g.turns[fix.t],o=t&&t.darts[fix.i];$('fix').close();if(!o)return;
  if(d){const at=o.at||(o.cam&&[o.x,o.y]);if(at)d.at=at;if(o.cam)S.fixes=[...(S.fixes||[]),`${name(o)} to ${name(d)} at ${Math.round(o.x)},${Math.round(o.y)}`].slice(-8);t.darts[fix.i]=d}else t.darts.splice(fix.i,1);
  // a corrected dart can win the game on an earlier turn: anything after it no longer counts
  const w=replay({...g,turns:g.turns.slice(0,fix.t+1)}).last;if(w.won)g.turns.length=fix.t+1;
  const p=replay(g).P[t.p];speak(d?say(d)+(g.cfg.mode=='x01'?`, ${p.left} left`:''):'dart removed');fix=null;save();draw();
}
$('chips').onclick=e=>{const b=e.target.closest('[data-d]');if(b)openFix(G().turns.length-1,+b.dataset.d)};
$('prev').onclick=e=>{const b=e.target.closest('[data-l]');if(b)openFix(G().turns.length-2,+b.dataset.l)};
$('fix').onclick=e=>{if(e.target==$('fix'))return $('fix').close();const b=e.target.closest('button');if(!b)return;
  if(b.dataset.r){fix.m=+b.dataset.r;drawFix()}else if(b.dataset.m)setFix(bed(+b.dataset.s,+b.dataset.m));else if(b.id=='fixR')setFix(null);else $('fix').close()};
$('voice').onclick=()=>{S.cfg.voice=!S.cfg.voice;if(!S.cfg.voice)try{speechSynthesis.cancel()}catch(e){}save();draw();speak('Voice on')};
$('newG').onclick=()=>{S.view='setup';save();show()};
$('resume').onclick=()=>{S.view='play';save();show()};
$('modes').onclick=e=>{const b=e.target.closest('button');if(b){S.cfg.mode=b.dataset.mode;save();drawSetup()}};
$('starts').onclick=e=>{const b=e.target.closest('button');if(b){S.cfg.start=+b.dataset.s;save();drawSetup()}};
for(const k of['dout','din','cbull','cskip'])$(k).onchange=e=>{S.cfg[k]=e.target.checked;save()};
$('players').onchange=e=>{const i=+e.target.dataset.i,v=e.target.value,set=n=>{S.cfg.names[i]=n;save();drawSetup()};
  if(v=='+')askName('New player','',n=>{S.people.push(n);set(n)});else set(v)};
$('players').onclick=e=>{const b=e.target.closest('[data-rm]');if(b){S.cfg.names.splice(b.dataset.rm,1);save();drawSetup()}};
$('addP').onclick=()=>{let k=S.cfg.names.length+1;while(S.cfg.names.some(n=>same(n,'Player '+k)))k++;S.cfg.names.push('Player '+k);save();drawSetup()};
$('start').onclick=()=>{if(cam.on&&cam.thrown)cam.skip=true;newGame(S.cfg.names.map((n,i)=>n.trim()||'Player '+(i+1)),S.cfg)};

const hot=window.claude&&window.claude.hot;
if(hot&&hot.snapshot)hot.snapshot(()=>S);
const boot=d=>{if(d&&d.cfg){S=d;tidy()}show()};
hot&&hot.ready?hot.ready(boot):boot(hot&&hot.data);
