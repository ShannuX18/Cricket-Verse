(function(){
'use strict';
const $=s=>document.querySelector(s);
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const rand=(a,b)=>a+Math.random()*(b-a);
const D=window.CVD,TEAMS=D.TEAMS;
const PL=D.P.map((a,i)=>({i,n:a[0],c:a[1],role:a[2],b:a[3],r:a[4],team:a[5],rel:!!a[6],price:a[7],unc:!!a[8],auc:!!a[9],set:a[10],img:a[11],st:a[12],os:a[1]!=='IND'}));
const IDX={};PL.forEach(p=>IDX[p.n]=p.i);
const MAXSQ=25,MAXOS=8,MINSQ=23,MEGA_PURSE=12000,MAXRET=6;
const ROLE={BAT:'Batter',BOWL:'Bowler',AR:'All-rounder',WK:'Wicketkeeper'};
const SETS={M:'Marquee',BAT:'Batters',WK:'Wicketkeepers',BOWL:'Bowlers',AR:'All-rounders',UNC:'Uncapped'},SET_ORDER=['M','BAT','WK','BOWL','AR','UNC'];
const money=l=>l>=100?'₹'+(l/100).toFixed(2).replace(/\.?0+$/,'')+' Cr':'₹'+Math.round(l)+' L';
const inc=l=>l<100?5:l<200?10:l<500?20:25;
const rar=r=>r>=90?'leg':r>=84?'epic':r>=76?'rare':'';
const logo=(t,c)=>`<img class="logo ${c||''}" src="img/logos/${TEAMS[t][0]}.svg" alt="${TEAMS[t][0]}">`;
const ini=n=>n.split(' ').map(x=>x[0]).slice(0,2).join('');
const thumb=p=>p.img?`<img class="thumb" src="img/players/${p.img}" loading="lazy" onerror="this.outerHTML='<div class=thumb>${esc(ini(p.n))}</div>'">`:`<div class="thumb">${esc(ini(p.n))}</div>`;
const SQUAD=TEAMS.map(T=>PL.filter(p=>!p.rel&&p.team===T[0]).sort((a,b)=>b.price-a.price||b.r-a.r).map(p=>p.i));
const AI_PICK=TEAMS.map(T=>(D.AI[T[0]]||[]).map(n=>IDX[n]).filter(i=>i!=null));
const THEMES={midnight:['Midnight Gold',{}],synth:['Synthwave',{'--bg':'#0a0412','--s1':'#150a24','--s2':'#1f1135','--s3':'#2b1949','--ln':'#3b2463','--gold':'#ff4fd8','--gold2':'#ff9bea','--mu':'#a493c9'}],amber:['Amber Terminal',{'--bg':'#070503','--s1':'#120d06','--s2':'#1b140a','--s3':'#2a1e0e','--ln':'#3b2b14','--gold':'#ffb000','--gold2':'#ffd26a','--mu':'#a38a5c'}],hazard:['Hazard Concrete',{'--bg':'#121212','--s1':'#1b1b1b','--s2':'#242424','--s3':'#303030','--ln':'#3d3d3d','--gold':'#ffd600','--gold2':'#fff176','--mu':'#9a9a9a'}]};
function setTheme(k){const t=THEMES[k]||THEMES.midnight,r=document.documentElement.style;Object.keys(THEMES.synth[1]).forEach(p=>r.removeProperty(p));Object.keys(t[1]).forEach(p=>r.setProperty(p,t[1][p]));try{localStorage.setItem('cv27_theme',k);}catch(e){}ui.theme=k;}

/* ---------- state ---------- */
const KEY='cv27_save_v2';
const net={role:'solo',pid:'local',name:'',peer:null,conn:null,conns:new Map(),code:''};
let A=null;
let ui={tab:'home',setup:{mode:'real',team:0,speed:1,timer:10,gap:6,ai:6,blind:0},name:'',join:'',sq:0,pf:{q:'',role:'ALL',os:'ALL',sort:'r'},lt:'log',hc:null,flip:false,sel:[],theme:'midnight',busy:false};
try{ui.name=localStorage.getItem('cv27_name')||'';}catch(e){}
function save(){try{if(A&&net.role==='solo')localStorage.setItem(KEY,JSON.stringify(A));}catch(e){}}
function load(){try{const s=localStorage.getItem(KEY);return s?JSON.parse(s):null;}catch(e){return null;}}
function wipe(){try{localStorage.removeItem(KEY);}catch(e){}}
const my=()=>A?A.owners.findIndex(o=>o&&o.pid===net.pid):-1;
const mt=()=>Math.max(0,my());
function toast(m){const t=$('#toast');t.textContent=m;t.classList.remove('hide');clearTimeout(toast.h);toast.h=setTimeout(()=>t.classList.add('hide'),2400);}
function vib(n){try{navigator.vibrate&&navigator.vibrate(n);}catch(e){}}

/* ---------- networking (PeerJS, host is authoritative) ---------- */
const ICE=[{urls:'stun:stun.l.google.com:19302'},{urls:'stun:stun1.l.google.com:19302'},{urls:'stun:stun.cloudflare.com:3478'},{urls:['turn:openrelay.metered.ca:80','turn:openrelay.metered.ca:443','turn:openrelay.metered.ca:443?transport=tcp'],username:'openrelayproject',credential:'openrelayproject'}];
const PFX='cricketverse27-';
const mkCode=()=>{const a='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';let s='';for(let i=0;i<4;i++)s+=a[Math.random()*a.length|0];return s;};
function snap(){return JSON.parse(JSON.stringify(A,(k,v)=>(k==='vals'||k==='botAt'||k==='resultAt')?undefined:v));}
let pushQ=0;
function push(){if(net.role!=='host'||!A)return;const s=snap();net.conns.forEach(c=>{try{c.open&&c.send({k:'S',s});}catch(e){}});}
function sync(){save();push();render(true);}
function people(){A.people=[{pid:net.pid,name:net.name}].concat([...net.conns.entries()].filter(e=>e[1].open).map(e=>({pid:e[0],name:(e[1]._nm||'Guest')})));}
function hostRoom(){
  if(!window.Peer){toast('Networking unavailable');return;}
  if(!ui.name.trim()){toast('Enter your name first');return;}
  net.name=ui.name.trim();ui.busy=true;ui.sel=[];render();
  let tries=0;
  const open=()=>{
    const code=mkCode(),p=new window.Peer(PFX+code,{debug:0,config:{iceServers:ICE}});
    const to=setTimeout(()=>{if(!net.peer){try{p.destroy();}catch(e){}ui.busy=false;toast('Could not reach the network. Check your internet.');render();}},12000);
    p.on('open',()=>{clearTimeout(to);net.peer=p;net.role='host';net.pid='host';net.code=code;ui.busy=false;
      A=newLobby(Object.assign({},ui.setup));A.code=code;A.owners[ui.setup.team]={name:net.name,pid:'host'};people();ui.sq=ui.setup.team;sync();go('auction');});
    p.on('connection',c=>{
      c.on('open',()=>{net.conns.set(c.peer,c);});
      c.on('data',m=>hostMsg(c,m));
      c.on('close',()=>drop(c));c.on('error',()=>drop(c));});
    p.on('error',e=>{if(e.type==='unavailable-id'&&tries++<4){try{p.destroy();}catch(x){}open();}else if(!net.peer){clearTimeout(to);ui.busy=false;toast('Network error: '+e.type);render();}});
  };open();
}
function drop(c){if(!A)return;net.conns.delete(c.peer);const t=A.owners.findIndex(o=>o&&o.pid===c.peer);
  if(t>=0){if(A.phase==='lobby')A.owners[t]=null;else A.owners[t].off=1;}people();sync();}
function hostMsg(c,m){
  if(!m||!A)return;
  if(m.k==='hi'){c._nm=String(m.name||'Guest').slice(0,16);net.conns.set(c.peer,c);
    const t=A.owners.findIndex(o=>o&&o.pid===c.peer);if(t>=0)A.owners[t].off=0;people();sync();return;}
  apply(m,c.peer);
}
function joinRoom(){
  const code=ui.join.trim().toUpperCase();
  if(!ui.name.trim()){toast('Enter your name first');return;}
  if(code.length!==4){toast('Enter the 4-letter room code');return;}
  if(!window.Peer){toast('Networking unavailable');return;}
  net.name=ui.name.trim();ui.busy=true;ui.sel=[];render();
  const p=new window.Peer(undefined,{debug:0,config:{iceServers:ICE}});let got=false;
  const fail=m=>{if(got)return;got=true;ui.busy=false;try{p.destroy();}catch(e){}toast(m);render();};
  const to=setTimeout(()=>fail('Room not found or unreachable'),15000);
  p.on('open',id=>{
    const c=p.connect(PFX+code,{reliable:true});
    c.on('open',()=>c.send({k:'hi',name:net.name}));
    c.on('data',m=>{if(m&&m.k==='S'){const first=!net.peer;if(first){clearTimeout(to);got=true;net.peer=p;net.conn=c;net.role='guest';net.pid=id;net.code=code;ui.busy=false;}
      const oi=A&&A.i,op=A&&A.phase;A=m.s;if(oi!==A.i)ui.flip=false;if(first){ui.sq=Math.max(0,my());go('auction');}else{if(op!=='live'&&A.phase==='live'&&ui.tab!=='auction')go('auction');render(true);}}});
    c.on('close',()=>{if(net.role==='guest'){toast('Disconnected from the host');leave(true);}});
  });
  p.on('error',e=>fail(e.type==='peer-unavailable'?'No room with that code':'Network error: '+e.type));
}
function leave(silent){
  try{net.conns.forEach(c=>c.close());}catch(e){}try{net.peer&&net.peer.destroy();}catch(e){}
  net.role='solo';net.pid='local';net.peer=null;net.conn=null;net.conns=new Map();net.code='';A=null;ui.hc=null;go('home');}
function act(m){if(net.role==='guest'){try{net.conn.send(m);}catch(e){toast('Connection lost');}}else apply(m,net.pid);}

/* ---------- auction engine (runs on host / solo) ---------- */
function newLobby(cfg){
  return{cfg:{mode:cfg.mode,timer:cfg.timer||10,gap:cfg.gap||6,blind:cfg.blind?1:0,ai:cfg.ai,speed:cfg.speed||1},owners:TEAMS.map(()=>null),bots:[],people:[],phase:'lobby',ret:TEAMS.map(()=>[]),purse:TEAMS.map(T=>T[4]),ready:TEAMS.map(()=>0),order:[],i:0,bid:0,lead:-1,passed:[],left:10,sold:[],uns:[],log:[],last:null,vals:[],botAt:0,code:''};
}
const isBot=t=>!A.owners[t]?A.bots.includes(t):!!A.owners[t].off;
const isHuman=t=>!!A.owners[t]&&!A.owners[t].off;
function startSetup(){
  const mega=A.cfg.mode==='mega';
  const free=TEAMS.map((_,t)=>t).filter(t=>!A.owners[t]);
  A.bots=free.slice(0,A.cfg.ai);
  A.ret=TEAMS.map((_,t)=>mega?(isHuman(t)?[]:AI_PICK[t].slice()):SQUAD[t].slice());
  A.purse=TEAMS.map((T,t)=>mega?MEGA_PURSE:T[4]);
  A.ready=TEAMS.map((_,t)=>mega&&isHuman(t)?0:1);
  if(mega){A.phase='retain';A.log=[];}else finishSetup();
  sync();
}
function finishSetup(){
  const mega=A.cfg.mode==='mega';
  if(mega)A.purse=A.purse.map((p,t)=>MEGA_PURSE-A.ret[t].reduce((s,i)=>s+PL[i].price,0));
  const taken=new Set(A.ret.flat());
  let pool=PL.filter(p=>mega?!taken.has(p.i):p.auc);
  if(mega)pool=pool.sort((a,b)=>b.r-a.r).slice(0,170);
  let order=[];
  SET_ORDER.forEach(s=>pool.filter(p=>p.set===s).sort((a,b)=>b.r-a.r||b.b-a.b).forEach(p=>order.push(p.i)));
  if(A.cfg.blind){const sh=a=>{for(let i=a.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]];}return a;};
    order=[...sh(order.filter(i=>PL[i].b>=200)),...sh(order.filter(i=>PL[i].b<200))];}
  A.order=order;A.phase='ready';
}
function counts(t){const l=A.ret[t].concat(A.sold.filter(s=>s[1]===t).map(s=>s[0]));return{n:l.length,os:l.filter(i=>PL[i].os).length,l};}
function purseLeft(t){return A.purse[t]-A.sold.filter(s=>s[1]===t).reduce((s,x)=>s+x[2],0);}
function canTake(t,p,amt){const c=counts(t);return purseLeft(t)>=amt&&c.n<MAXSQ&&(!p.os||c.os<MAXOS);}
function nextBid(){return A.lead<0?PL[A.order[A.i]].b:A.bid+inc(A.bid);}
function planBots(){
  const p=PL[A.order[A.i]],M=A.cfg.mode==='mega';
  A.vals=TEAMS.map((_,t)=>{
    if(!isBot(t)||(!A.owners[t]&&!A.bots.includes(t)))return 0;const c=counts(t);if(c.n>=MAXSQ||(p.os&&c.os>=MAXOS))return 0;
    const left=MAXSQ-c.n;let v=(p.b+Math.max(0,p.r-68)**2*3)*rand(.65,1.3);const rc=c.l.filter(i=>PL[i].role===p.role).length;
    if(M){if(rc>=({BAT:7,WK:3,AR:6,BOWL:9})[p.role])v*=.45;}else if(rc>=({BAT:8,WK:3,AR:7,BOWL:9})[p.role])v*=.6;
    if(p.team===TEAMS[t][0])v*=1.1;if(Math.random()<.2)v=p.b;
    const short=Math.max(0,MINSQ-c.n),lots=A.order.length-A.i;if(short>0&&lots<=short*8)v=Math.max(v,p.b*1.6);
    const need=Math.max(0,left-1),pu=purseLeft(t);
    return Math.max(0,Math.min(v,pu*(left<=1?1:.65),pu-need*30));
  });
}
function startLot(){
  if(A.i>=A.order.length){A.phase='done';A.last=null;sync();return;}
  A.phase='live';A.bid=0;A.lead=-1;A.passed=[];A.left=A.cfg.timer;A.last=null;ui.flip=false;planBots();A.botAt=Date.now()+rand(500,1400)/A.cfg.speed;
  A.log.unshift({k:'lot',p:A.order[A.i]});A.log=A.log.slice(0,40);sync();
}
function placeBid(t,amt){
  const p=PL[A.order[A.i]];if(A.lead===t||A.passed.includes(t)||!canTake(t,p,amt))return false;
  A.bid=amt;A.lead=t;A.left=Math.max(A.left,A.cfg.gap);A.log.unshift({k:'bid',t,a:amt});A.log=A.log.slice(0,40);
  A.botAt=Date.now()+rand(600,1900)/A.cfg.speed;return true;
}
function finishLot(){
  const pi=A.order[A.i];
  if(A.lead>=0){A.sold.push([pi,A.lead,A.bid]);A.last={sold:1,p:pi,t:A.lead,a:A.bid};A.log.unshift({k:'sold',p:pi,t:A.lead,a:A.bid});if(A.lead===my())vib(60);}
  else{A.uns.push(pi);A.last={sold:0,p:pi};A.log.unshift({k:'uns',p:pi});}
  A.phase='result';A.resultAt=Date.now()+2400/A.cfg.speed;sync();
}
function apply(m,pid){
  if(!A||net.role==='guest')return;
  const t=A.owners.findIndex(o=>o&&o.pid===pid);
  switch(m.k){
    case 'claim':if(A.phase!=='lobby'||m.t<0||m.t>9)return;
      if(A.owners[m.t]&&A.owners[m.t].pid!==pid)return;
      A.owners=A.owners.map(o=>o&&o.pid===pid?null:o);
      A.owners[m.t]={name:pid===net.pid?net.name:((net.conns.get(pid)||{})._nm||'Guest'),pid};people();sync();break;
    case 'bid':if(A.phase==='live'&&t>=0&&!A.owners[t].off&&m.amt===nextBid()&&placeBid(t,m.amt)){sync();}break;
    case 'pass':if(A.phase==='live'&&t>=0&&!A.passed.includes(t)){A.passed.push(t);sync();}break;
    case 'ret':if(A.phase!=='retain'||t<0)return;
      {const l=(m.list||[]).filter((x,k,a)=>a.indexOf(x)===k&&SQUAD[t].includes(x));
       if(l.length>MAXRET||l.reduce((s,i)=>s+PL[i].price,0)>MEGA_PURSE||l.filter(i=>PL[i].os).length>MAXOS)return;
       A.ret[t]=l;A.ready[t]=1;sync();}break;
  }
}
function hostStart(){ // from lobby
  if(!A.owners.some(o=>o)){toast('Pick a team first');return;}
  startSetup();
}
function hostBegin(){if(A.phase==='ready')startLot();}
function hostForceRetain(){A.owners.forEach((o,t)=>{if(o&&!A.ready[t]){A.ret[t]=SQUAD[t].filter(i=>PL[i].price).slice(0,0);A.ready[t]=1;}});finishSetup();sync();}
let lastT=Date.now(),lastPush=0;
setInterval(()=>{const n=Date.now(),dt=n-lastT;lastT=n;tick(dt);},200);
function tick(dt){
  if(!A)return;
  if(net.role==='guest'){if(A.phase==='live'){A.left-=dt/1000;paintTimer();}return;}
  if(A.phase==='retain'&&A.owners.every((o,t)=>!o||A.ready[t]||o.off)){finishSetup();sync();return;}
  if(A.phase==='result'){if(Date.now()>=A.resultAt){A.i++;startLot();}return;}
  if(A.phase!=='live')return;
  const now=Date.now();
  if(now>=A.botAt){
    const need=nextBid(),p=PL[A.order[A.i]],c=[];
    A.vals.forEach((v,t)=>{if(v>=need&&A.lead!==t&&canTake(t,p,need))c.push(t);});
    if(c.length){placeBid(c[Math.random()*c.length|0],need);sync();}else A.botAt=now+500;
  }
  A.left-=dt*A.cfg.speed/1000;
  if(A.left<=0)finishLot();else{paintTimer();if(net.role==='host'&&now-lastPush>1000){lastPush=now;push();}}
}
function paintTimer(){const b=$('#tbar');if(b)b.style.width=Math.max(0,A.left/A.cfg.timer*100)+'%';const t=$('#ttxt');if(t)t.textContent=Math.ceil(Math.max(0,A.left))+'s';}

/* ---------- views ---------- */
const rating=p=>`<span class="rate ${rar(p.r)}">${p.r}</span>`;
const tagsOf=p=>`<span class="tag">${ROLE[p.role]}</span><span class="tag ${p.os?'os':''}">${esc(p.c)}${p.os?' · Overseas':''}</span>${p.unc?'<span class="tag">Uncapped</span>':''}`;
const hideNow=()=>A&&A.cfg.blind&&A.phase==='live';
const pname=p=>hideNow()?'? ? ? ? ?':esc(p.n);
function logLine(e){
  if(e.k==='lot')return `<div>🔔 <span>New lot${A.cfg.blind?'':': <b>'+esc(PL[e.p].n)+'</b>'}</span></div>`;
  if(e.k==='bid')return `<div>${logo(e.t,'s')}<span><b>${TEAMS[e.t][0]}</b> bids <b>${money(e.a)}</b></span></div>`;
  if(e.k==='sold')return `<div>🔨 <span><b>${esc(PL[e.p].n)}</b> → ${TEAMS[e.t][0]} for <b>${money(e.a)}</b></span></div>`;
  return `<div>⚪ <span><b>${esc(PL[e.p].n)}</b> unsold</span></div>`;
}
const seg=(key,arr,cur)=>`<div class="seg">${arr.map(([v,l])=>`<button class="${String(cur)===String(v)?'on':''}" data-a="set" data-k="${key}" data-v="${v}">${l}</button>`).join('')}</div>`;
function settingsHTML(s,live){
  const f=live?(k,v)=>`data-a="cfg" data-k="${k}" data-v="${v}"`:null;
  const sg=(k,arr,cur)=>`<div class="seg">${arr.map(([v,l])=>`<button class="${String(cur)===String(v)?'on':''}" ${live?`data-a="cfg" data-k="${k}" data-v="${v}"`:`data-a="set" data-k="${k}" data-v="${v}"`}>${l}</button>`).join('')}</div>`;
  return `<h2>Auction mode</h2>${sg('mode',[['real','IPL 2027'],['mega','Mega (₹120 Cr)']],s.mode)}
  <h2>Bid timer</h2>${sg('timer',[[8,'8s'],[10,'10s'],[15,'15s'],[20,'20s']],s.timer)}
  <h2>Blind bidding</h2>${sg('blind',[[0,'Off'],[1,'On — hide player until sold']],s.blind)}`;
}
function vHome(){
  const s=ui.setup,sv=A&&net.role==='solo'?A:null;
  const thm=`<div class="hs">${Object.keys(THEMES).map(k=>`<button class="${ui.theme===k?'on':''}" data-a="theme" data-v="${k}">${THEMES[k][0]}</button>`).join('')}</div>`;
  return `<div class="hero"><div class="k">FAN-MADE IPL AUCTION SIMULATOR</div><h1>CRICKET VERSE<br>2027</h1><div class="sub" style="color:#cdd3e6">Run an IPL franchise. Bid live against AI owners or your friends, then settle it with hand cricket.</div>
  <div class="chips"><span class="chip">${PL.filter(p=>p.auc).length} players on auction</span><span class="chip">10 franchises</span><span class="chip">Up to 10 friends online</span></div></div>
  ${A&&net.role!=='solo'?`<div class="card row" style="margin-top:14px"><div class="sp"><b>Room ${esc(net.code)}</b><div class="sub">${net.role==='host'?'You are hosting':'Connected to host'}</div></div><button class="btn" style="width:110px;height:42px" data-a="goauc">Open</button></div>`:''}
  ${sv&&sv.phase!=='done'?`<div class="card row" style="margin-top:14px"><div class="sp"><b>Auction in progress</b><div class="sub">${TEAMS[mt()][1]} · lot ${sv.i+1}/${sv.order.length}</div></div><button class="btn" style="width:110px;height:42px" data-a="goauc">Resume</button></div>`:''}
  <h2>Your name</h2><input class="search" id="nm" maxlength="16" placeholder="Enter your name" value="${esc(ui.name)}">
  ${settingsHTML(s,false)}
  <h2>Choose your franchise</h2><div class="tg">${TEAMS.map((T,t)=>`<button class="${s.team===t?'on':''}" style="--c:${T[2]}" data-a="team" data-v="${t}">${logo(t)}</button>`).join('')}</div>
  <div class="card row" style="margin-top:12px">${logo(s.team,'l')}<div><b>${TEAMS[s.team][1]}</b><div class="sub">Purse: ${s.mode==='real'?money(TEAMS[s.team][4]):'₹120 Cr, after retentions'}</div></div></div>
  <div style="height:14px"></div><button class="btn" data-a="start">Play solo vs AI</button>
  <h2>Play with friends online</h2><div class="card">
   <div class="sub" style="margin-bottom:10px">Create a room, share the 4-letter code, and up to 10 friends can join on any phone. Empty teams are filled by AI.</div>
   <div class="sub" style="margin-bottom:6px">AI-owned teams</div>${seg('ai',[[0,'None'],[3,'3'],[6,'6'],[9,'9']],s.ai)}
   <button class="btn" style="margin-top:12px" data-a="host" ${ui.busy?'disabled':''}>${ui.busy?'Connecting…':'Create room'}</button>
   <div class="row" style="margin-top:12px"><input class="search" id="jc" maxlength="4" style="margin:0;text-transform:uppercase;letter-spacing:.3em;text-align:center;font-weight:800" placeholder="CODE" value="${esc(ui.join)}"><button class="btn sec" style="width:120px" data-a="join" ${ui.busy?'disabled':''}>Join</button></div></div>
  <h2>Theme</h2>${thm}`;
}
function vLobby(){
  const host=net.role==='host'||net.role==='solo',me=my();
  const ppl=A.people||[];
  return `<div class="hero"><div class="k">${net.role==='solo'?'GET READY':'ROOM CODE'}</div>${net.role!=='solo'?`<h1 style="font-size:46px;letter-spacing:.25em">${esc(A.code)}</h1><button class="btn sec" style="height:40px;margin-top:6px" data-a="share">Share code</button>`:`<h1>${TEAMS[mt()][1]}</h1>`}
   <div class="chips"><span class="chip">${A.cfg.mode==='mega'?'Mega auction':'IPL 2027 auction'}</span><span class="chip">${ppl.length} connected</span></div></div>
  <h2>Pick your team</h2><div class="tg">${TEAMS.map((T,t)=>{const o=A.owners[t];return `<button class="${me===t?'on':''}" style="--c:${T[2]};${o&&me!==t?'opacity:.45':''}" data-a="claim" data-v="${t}">${logo(t)}</button>`;}).join('')}</div>
  <div class="card" style="margin-top:12px">${TEAMS.map((T,t)=>A.owners[t]?`<div class="kv"><span>${T[0]}</span><b>${esc(A.owners[t].name)}${A.owners[t].pid===net.pid?' (You)':''}</b></div>`:'').join('')||'<div class="sub">No teams claimed yet. Tap a logo.</div>'}</div>
  ${host?`<div class="sub" style="margin-top:12px">Host settings</div>
   ${(()=>{const c=A.cfg,sg=(k,arr,cur)=>`<div class="seg" style="margin-top:8px">${arr.map(([v,l])=>`<button class="${String(cur)===String(v)?'on':''}" data-a="cfg" data-k="${k}" data-v="${v}">${l}</button>`).join('')}</div>`;
    return sg('mode',[['real','IPL 2027'],['mega','Mega']],c.mode)+sg('timer',[[8,'8s'],[10,'10s'],[15,'15s'],[20,'20s']],c.timer)+sg('blind',[[0,'Normal'],[1,'Blind']],c.blind)+(net.role==='solo'?'':sg('ai',[[0,'No AI'],[3,'3 AI'],[6,'6 AI'],[9,'9 AI']],c.ai));})()}
   <div style="height:14px"></div><button class="btn" data-a="startgo">Start auction</button>`
  :`<div class="empty" style="padding:24px">Waiting for the host to start…</div>`}
  <button class="btn sec" style="margin-top:10px" data-a="leave">Leave room</button>`;
}
function vRetain(){
  const t=my();
  if(t<0)return `<div class="empty"><div class="big">👀</div><h3>Teams are choosing retentions</h3></div>`;
  const done=A.ready[t],sel=done?A.ret[t]:ui.sel,tot=sel.reduce((s,i)=>s+PL[i].price,0),os=sel.filter(i=>PL[i].os).length;
  const rdy=A.owners.filter((o,k)=>o&&(A.ready[k]||o.off)).length,all=A.owners.filter(Boolean).length;
  return `<h1>Retentions</h1><div class="sub">Keep up to ${MAXRET} players from your 2026 squad. Their salaries come off your ₹120 Cr purse.</div>
  <div class="card row" style="margin:12px 0">${logo(t,'l')}<div class="sp"><b>${sel.length}/${MAXRET} retained · ${os} overseas</b><div class="sub">Cost ${money(tot)}</div></div><div style="text-align:right"><div class="num" style="font-size:18px">${money(MEGA_PURSE-tot)}</div><div class="sub">purse left</div></div></div>
  ${SQUAD[t].map(i=>{const p=PL[i],on=sel.includes(i);return `<button class="li" ${done?'':`data-a="rsel" data-v="${i}"`} style="${on?'border-color:var(--gold)':''}">${thumb(p)}<div class="t"><b>${esc(p.n)}</b><span>${ROLE[p.role]} · ${esc(p.c)} · ${p.r}</span></div><span class="num">${money(p.price)}</span><span style="font-size:20px">${on?'✅':'⬜'}</span></button>`;}).join('')}
  ${done?`<div class="empty" style="padding:18px">Locked in. Waiting for others (${rdy}/${all})…</div>`:`<button class="btn" data-a="rok">Lock in retentions</button>`}
  ${net.role!=='guest'?`<button class="btn sec" style="margin-top:10px" data-a="rforce">Skip waiting &amp; continue</button>`:''}`;
}
function vAuction(){
  if(!A)return `<div class="empty"><div class="big">🔨</div><h3>No live auction</h3><p>Start one from Home.</p><button class="btn" data-a="tab" data-v="home">Go to Home</button></div>`;
  if(A.phase==='lobby')return vLobby();
  if(A.phase==='retain')return vRetain();
  if(A.phase==='done')return vSummary();
  const me=my(),spec=me<0;
  if(A.phase==='ready')return `<div class="empty"><div class="big">🏏</div><h3>${spec?'Spectating':TEAMS[me][1]}</h3><p>${spec?'':`Squad ${counts(me).n} · Purse ${money(purseLeft(me))}<br>`}${A.order.length} lots ahead.</p>${net.role==='guest'?'<p>Waiting for the host to open the bidding…</p>':'<button class="btn" data-a="begin">Open the bidding</button>'}</div>`;
  const p=PL[A.order[A.i]],need=nextBid(),mine=A.lead===me,pass=spec||A.passed.includes(me),live=A.phase==='live',hide=hideNow();
  const ok=live&&!spec&&!mine&&!A.passed.includes(me)&&canTake(me,p,need);
  let why='';if(live&&!spec&&!mine&&!pass&&!ok){const c=counts(me);why=purseLeft(me)<need?'Not enough purse':c.n>=MAXSQ?'Squad full':'Overseas slots full';}
  const col=A.lead>=0?TEAMS[A.lead][2]:'#2a3148';
  const s=p.st;let back='';
  if(s){const bat=s[0]==='b',L=bat?['IPL matches','Runs','Highest','Average','Strike rate','Fours','Sixes','Centuries']:['IPL matches','Wickets','Best figures','Economy','Average','Strike rate','4-wkt hauls','5-wkt hauls'];
    back=L.map((x,k)=>`<div class="kv" style="padding:5px 0"><span>${x}</span><b>${s[k+2]==null?'NA':esc(s[k+2])}</b></div>`).join('');}
  else back='<div class="sub">No IPL statistics listed.</div>';
  const me_=spec?null:{c:counts(me),pu:purseLeft(me)};
  return `<div class="lothd"><span class="pill g">${SETS[p.set]}</span><span class="pill">Lot ${A.i+1}/${A.order.length}</span>${net.role!=='solo'?`<span class="pill">Room ${esc(net.code)}</span>`:''}<span class="sp"></span>${net.role==='solo'?`<button class="pill" data-a="speedcyc">${A.cfg.speed}×</button>`:''}</div>
  <div class="pc ${p.r>=90&&!hide?'leg':''}" data-a="flip" style="--c1:${col}">${ui.flip&&!hide?`<div class="kv" style="padding-top:0"><b>${esc(p.n)}</b><span>Tap to flip ↻</span></div>${back}`:`<div class="info">${hide?'<span class="rate">?</span>':rating(p)}<div class="nm">${pname(p)}</div>${tagsOf(p)}<div class="sub" style="margin-top:8px">Base <b style="color:var(--tx)">${money(p.b)}</b>${!hide&&p.team&&p.team!=='NEW'?`<br>2026: ${esc(p.team)}`:''}</div>${hide?'':'<div class="sub" style="margin-top:6px;font-size:11px">Tap card for stats</div>'}</div>
  ${p.img&&!hide?`<img class="ph" src="img/players/${p.img}" alt="" onerror="this.style.display='none'">`:`<div class="av">${hide?'?':esc(ini(p.n))}</div>`}`}</div>
  <div class="bidbox"><div class="row"><div><div class="sub">${A.lead<0?'Opening bid':'Current bid'}</div><div class="bigbid">${money(A.lead<0?p.b:A.bid)}</div></div><div class="sp"></div>
   ${A.lead>=0?`<div class="leader">${logo(A.lead)}<div><div class="sub">Leading</div>${TEAMS[A.lead][0]}${mine?' (You)':''}</div></div>`:'<div class="sub">No bids yet</div>'}</div>
   <div class="bar"><i id="tbar" style="width:${Math.max(0,A.left/A.cfg.timer*100)}%"></i></div>
   <div class="row"><span class="sub">Time left <b id="ttxt">${Math.ceil(Math.max(0,A.left))}s</b></span><span class="sp"></span>${me_?`<span class="sub">Purse <b style="color:var(--tx)">${money(me_.pu)}</b> · ${me_.c.n}/${MAXSQ} · OS ${me_.c.os}/${MAXOS}</span>`:'<span class="sub">Spectating</span>'}</div>
   <div class="row" style="margin-top:12px"><button class="btn" id="bidBtn" data-a="bid" ${ok?'':'disabled'}>${spec?'Spectating':mine?'You lead':A.passed.includes(me)?'You dropped out':why||'Bid '+money(need)}</button><button class="btn sec" style="width:112px" data-a="pass" ${live&&!spec&&!mine&&!pass?'':'disabled'}>Pass</button></div></div>
  <div class="seg" style="margin-top:14px"><button class="${ui.lt==='log'?'on':''}" data-a="lt" data-v="log">Hammer log</button><button class="${ui.lt==='purse'?'on':''}" data-a="lt" data-v="purse">Purses</button><button class="${ui.lt==='mine'?'on':''}" data-a="lt" data-v="mine">My buys</button></div>
  ${ui.lt==='log'?`<div class="log">${A.log.slice(0,14).map(logLine).join('')}</div>`:ui.lt==='purse'?`<div style="margin-top:10px">${TEAMS.map((T,t)=>{const c=counts(t),o=A.owners[t];return `<div class="li" style="cursor:default">${logo(t)}<div class="t"><b>${T[0]}${t===me?' · You':''}</b><span>${o?esc(o.name)+(o.off?' (offline)':''):A.bots.includes(t)?'AI':'Unmanaged'} · ${c.n}/${MAXSQ} · ${c.os} OS</span></div><span class="num">${money(purseLeft(t))}</span></div>`;}).join('')}</div>`:vMine()}
  ${A.last?vSold():''}`;
}
function vMine(){const l=A.sold.filter(s=>s[1]===my()).reverse();return `<div style="margin-top:10px">${l.length?l.map(s=>rowP(PL[s[0]],money(s[2]))).join(''):'<div class="empty" style="padding:24px">No purchases yet</div>'}</div>`;}
function vSold(){const l=A.last,p=PL[l.p];return `<div class="sold"><div class="bx">${l.sold?`<div class="st">SOLD!</div>${thumb(p).replace('class="thumb"','class="thumb" style="width:92px;height:92px;margin:14px auto"')}<h2 style="margin:0">${esc(p.n)}</h2><div class="row" style="justify-content:center;margin:12px 0">${logo(l.t,'l')}</div><div class="bigbid" style="color:var(--gold)">${money(l.a)}</div><div class="sub" style="margin-top:6px">${TEAMS[l.t][1]}${l.t===my()?' — your buy 🎉':''}</div>`:`<div class="st un">UNSOLD</div><h2>${esc(p.n)}</h2><div class="sub">No takers at ${money(p.b)}</div>`}</div></div>`;}
function teamValue(t){const l=A?counts(t).l:SQUAD[t];return l.map(i=>PL[i].r).sort((a,b)=>b-a).slice(0,11).reduce((s,x)=>s+x,0);}
function vSummary(){
  const me=mt(),rk=TEAMS.map((_,t)=>[t,teamValue(t)]).sort((a,b)=>b[1]-a[1]),pos=rk.findIndex(x=>x[0]===me)+1;
  const bought=A.sold.filter(s=>s[1]===me),spent=bought.reduce((s,x)=>s+x[2],0),best=A.sold.slice().sort((a,b)=>b[2]-a[2])[0];
  return `<div class="hero"><div class="k">AUCTION COMPLETE</div><h1>${TEAMS[me][1]}</h1><div class="chips"><span class="chip">Ranked #${pos} of 10</span><span class="chip">${bought.length} signed</span><span class="chip">${money(spent)} spent</span></div></div>
  <div class="grid2" style="margin-top:12px"><div class="stat"><b>${money(purseLeft(me))}</b><span>Purse left</span></div><div class="stat"><b>${counts(me).n}</b><span>Squad size</span></div>
  <div class="stat"><b>${best?money(best[2]):'-'}</b><span>Costliest: ${best?esc(PL[best[0]].n):''}</span></div><div class="stat"><b>${A.uns.length}</b><span>Unsold lots</span></div></div>
  <h2>Strength ranking</h2>${rk.map((x,k)=>`<div class="li" style="cursor:default"><span style="width:20px;color:var(--mu);font-weight:800">${k+1}</span>${logo(x[0])}<div class="t"><b>${TEAMS[x[0]][1]}${x[0]===me?' · You':''}</b><span>${A.owners[x[0]]?esc(A.owners[x[0]].name):'AI'} · Top-11 rating</span></div><span class="num">${x[1]}</span></div>`).join('')}
  <div class="row" style="margin-top:14px"><button class="btn sec" data-a="tab" data-v="squads">View squads</button><button class="btn" data-a="tab" data-v="play">Hand Cricket</button></div>
  <button class="btn sec" style="margin-top:10px" data-a="${net.role==='solo'?'newauc':'leave'}">${net.role==='solo'?'New auction':'Leave room'}</button>`;
}
function rowP(p,right,extra){return `<button class="li" data-a="pl" data-v="${p.i}">${thumb(p)}<div class="t"><b>${esc(p.n)}</b><span>${ROLE[p.role]} · ${esc(p.c)}${extra||''}</span></div>${right?`<span class="num">${right}</span>`:''}<span class="rt" style="color:${p.r>=90?'var(--gold)':p.r>=84?'#c084fc':p.r>=76?'var(--blu)':'var(--mu)'}">${p.r}</span></button>`;}
function squadOf(t){
  if(!A||A.phase==='lobby'||A.phase==='retain')return SQUAD[t].map(i=>[i,PL[i].price]);
  return A.ret[t].map(i=>[i,PL[i].price]).concat(A.sold.filter(s=>s[1]===t).map(s=>[s[0],s[2]]));
}
function vSquads(){
  const t=ui.sq,l=squadOf(t),os=l.filter(x=>PL[x[0]].os).length,live=A&&A.phase!=='lobby'&&A.phase!=='retain',pu=live?purseLeft(t):TEAMS[t][4];
  return `<h1>Squads</h1><div class="sub">${live?'Live from the auction':'2026 squads (before the auction)'}</div>
  <div class="hs" style="margin-top:10px">${TEAMS.map((T,k)=>`<button class="${k===t?'on':''}" data-a="sq" data-v="${k}">${logo(k,'s')}${T[0]}</button>`).join('')}</div>
  <div class="card row">${logo(t,'l')}<div class="sp"><b style="font-size:17px">${TEAMS[t][1]}</b><div class="sub">${l.length} players · ${os} overseas</div></div><div style="text-align:right"><div class="num" style="font-size:18px">${money(pu)}</div><div class="sub">purse</div></div></div>
  ${['BAT','WK','AR','BOWL'].map(g=>{const m=l.filter(x=>PL[x[0]].role===g).sort((a,b)=>PL[b[0]].r-PL[a[0]].r);return m.length?`<h2>${ROLE[g]}s <span class="sub">(${m.length})</span></h2>${m.map(x=>rowP(PL[x[0]],x[1]?money(x[1]):'')).join('')}`:'';}).join('')}`;
}
function filtered(){
  const f=ui.pf,q=f.q.toLowerCase();
  let l=PL.filter(p=>(!q||p.n.toLowerCase().includes(q)||p.c.toLowerCase()===q)&&(f.role==='ALL'||p.role===f.role)&&(f.os==='ALL'||(f.os==='OS')===p.os));
  l.sort(f.sort==='r'?(a,b)=>b.r-a.r:f.sort==='b'?(a,b)=>b.b-a.b||b.r-a.r:(a,b)=>a.n.localeCompare(b.n));return l;
}
function vPlayers(){
  const f=ui.pf,l=filtered();
  const ch=(k,arr)=>`<div class="hs">${arr.map(([v,lb])=>`<button class="${f[k]===v?'on':''}" data-a="pf" data-k="${k}" data-v="${v}">${lb}</button>`).join('')}</div>`;
  return `<h1>Players</h1><div class="sub">${PL.length} players · ratings out of 100</div><input class="search" id="q" placeholder="Search name or country code" value="${esc(f.q)}" style="margin-top:10px">
  ${ch('role',[['ALL','All'],['BAT','Batters'],['BOWL','Bowlers'],['AR','All-rounders'],['WK','Keepers']])}${ch('os',[['ALL','Any origin'],['IND','Indian'],['OS','Overseas']])}${ch('sort',[['r','Top rated'],['b','Base price'],['n','A–Z']])}
  <div id="plist">${l.slice(0,60).map(p=>rowP(p,p.auc?money(p.b):'')).join('')}${l.length>60?`<div class="sub" style="text-align:center;padding:8px">Showing 60 of ${l.length}. Refine the search.</div>`:''}${l.length?'':'<div class="empty">No players match.</div>'}</div>`;
}
function openPlayer(i){
  const p=PL[i],s=p.st;let st='';
  if(s){const bat=s[0]==='b',L=bat?['IPL matches','Runs','Highest','Average','Strike rate','Fours','Sixes','Centuries']:['IPL matches','Wickets','Best figures','Economy','Average','Strike rate','4-wkt hauls','5-wkt hauls'];
    st=`<h2>IPL career ${bat?'batting':'bowling'}</h2><div class="card">${L.map((x,k)=>`<div class="kv"><span>${x}</span><b>${s[k+2]==null?'NA':esc(s[k+2])}</b></div>`).join('')}</div>`;}
  else st='<div class="sub" style="margin-top:14px">No IPL statistics listed for this player.</div>';
  $('#shc').innerHTML=`<div class="row">${thumb(p).replace('class="thumb"','class="thumb" style="width:76px;height:76px"')}<div class="sp"><h1 style="font-size:22px">${esc(p.n)}</h1>${tagsOf(p)}</div>${rating(p)}</div>
  <div class="card" style="margin-top:14px"><div class="kv"><span>Base price</span><b>${money(p.b)}</b></div><div class="kv"><span>2026 team</span><b>${esc(p.team==='NEW'?'New to IPL':p.team)}</b></div>${p.price?`<div class="kv"><span>2026 salary</span><b>${money(p.price)}</b></div>`:''}<div class="kv"><span>In 2027 auction</span><b>${p.auc?'Yes':'No'}</b></div></div>${st}`;
  $('#sheet').classList.remove('hide');
}
function closeSheet(){$('#sheet').classList.add('hide');}

/* ---------- hand cricket ---------- */
function newHC(){const myT=A?mt():0;let opp;do opp=Math.random()*10|0;while(opp===myT);return{my:myT,opp,inn:1,runs:0,balls:0,wk:0,target:null,sc:[0,0],last:null,log:[],done:false,over:2,maxW:2};}
function vPlay(){
  if(!ui.hc)return `<h1>Hand Cricket</h1><div class="sub">Pick a number 1–6 each ball. If it matches the CPU's number, you're out. Otherwise you score what you picked. Then you bowl and defend.</div>
   <div class="card" style="margin-top:14px"><div class="kv"><span>Format</span><b>2 overs · 2 wickets</b></div><div class="kv"><span>You play as</span><b>${TEAMS[A?mt():0][1]}</b></div></div><div style="height:14px"></div><button class="btn" data-a="hcstart">Start Match</button>`;
  const h=ui.hc,bat=h.inn===1,tot=h.over*6;
  return `<div class="row"><span class="pill g">${TEAMS[h.my][0]} vs ${TEAMS[h.opp][0]}</span><span class="sp"></span><span class="pill">Innings ${h.inn}</span></div>
  <div class="board" style="margin-top:12px"><div class="sub">${bat?'You are batting':'You are bowling — CPU is batting'}</div><div class="sc">${h.runs}/${h.wk}</div><div class="sub">${Math.floor(h.balls/6)}.${h.balls%6} of ${h.over} overs${h.target!=null?` · Target ${h.target} · Need ${Math.max(0,h.target-h.runs)} from ${tot-h.balls}`:''}</div>
  ${h.last?`<div class="faceoff"><div>${h.last[0]}</div><div>${h.last[1]}</div></div><div class="sub" style="margin-top:8px">You ${h.last[0]} · CPU ${h.last[1]} — <b style="color:var(--tx)">${h.last[2]}</b></div>`:''}</div>
  ${h.done?`<div class="card" style="margin-top:12px;text-align:center"><h2 style="margin:0 0 6px">${h.res}</h2><button class="btn" data-a="hcstart">Play again</button></div>`:`<div class="pad">${[1,2,3,4,5,6].map(n=>`<button data-a="hcball" data-v="${n}">${n}</button>`).join('')}</div>`}
  <div class="log" style="margin-top:12px">${h.log.slice(0,6).map(x=>`<div>${x}</div>`).join('')}</div>`;
}
function hcBall(n){
  const h=ui.hc;if(!h||h.done)return;
  const c=1+(Math.random()*6|0);h.balls++;let msg;
  if(c===n){h.wk++;msg='OUT!';h.log.unshift('☝️ '+(h.inn===1?'You':'CPU')+' out · '+h.runs+'/'+h.wk);vib(40);}
  else{const r=h.inn===1?n:c;h.runs+=r;msg=r+' run'+(r>1?'s':'');if(r>=4)h.log.unshift((r===6?'💥 SIX':'🏏 FOUR')+' · '+h.runs+'/'+h.wk);}
  h.last=[n,c,msg];
  const end=h.wk>=h.maxW||h.balls>=h.over*6||(h.target!=null&&h.runs>=h.target);
  if(end){
    if(h.inn===1){h.sc[0]=h.runs;h.target=h.runs+1;h.log.unshift('🔁 Innings break · target '+h.target);h.inn=2;h.runs=0;h.balls=0;h.wk=0;h.last=null;}
    else{h.sc[1]=h.runs;h.done=true;h.res=h.runs>=h.target?'CPU wins by '+(h.maxW-h.wk)+' wicket'+(h.maxW-h.wk>1?'s':''):h.runs===h.target-1?'Match tied!':'You win by '+(h.target-1-h.runs)+' runs';}
  }
  render();
}

/* ---------- render / events ---------- */
function view(){switch(ui.tab){case 'home':return vHome();case 'auction':return vAuction();case 'squads':return vSquads();case 'players':return vPlayers();case 'play':return vPlay();}return '';}
function render(soft){
  const v=$('#view');if(!v)return;
  const ae=document.activeElement;if(ae&&(ae.id==='nm'||ae.id==='jc')&&soft)return;
  const st=v.scrollTop;v.innerHTML=view();if(soft)v.scrollTop=st;
  document.querySelectorAll('#nav button').forEach(b=>b.classList.toggle('on',b.dataset.t===ui.tab));
  const q=$('#q');if(q)q.oninput=()=>{ui.pf.q=q.value;const l=filtered();$('#plist').innerHTML=l.slice(0,60).map(p=>rowP(p,p.auc?money(p.b):'')).join('')||'<div class="empty">No players match.</div>';};
  const nm=$('#nm');if(nm)nm.oninput=()=>{ui.name=nm.value;try{localStorage.setItem('cv27_name',ui.name);}catch(e){}};
  const jc=$('#jc');if(jc)jc.oninput=()=>{jc.value=jc.value.toUpperCase();ui.join=jc.value;};
}
function go(t){ui.tab=t;closeSheet();render();$('#view').scrollTop=0;}
function startSolo(){
  if(!ui.name.trim())ui.name='You';
  if(A&&net.role==='solo'&&A.phase!=='done'&&A.phase!=='lobby'&&!confirm('Replace your auction in progress?'))return;
  net.role='solo';net.pid='local';net.name=ui.name.trim()||'You';
  const s=ui.setup;A=newLobby({mode:s.mode,timer:s.timer,gap:s.gap,blind:s.blind,ai:9,speed:s.speed});A.owners[s.team]={name:net.name,pid:'local'};
  ui.sq=s.team;ui.hc=null;ui.sel=[];startSetup();go('auction');
}
document.addEventListener('click',e=>{
  if(e.target.classList.contains('sh-bg')){closeSheet();return;}
  const b=e.target.closest('[data-a]');if(!b)return;
  const a=b.dataset.a,v=b.dataset.v,k=b.dataset.k;
  switch(a){
    case 'set':ui.setup[k]=k==='mode'?v:+v;render(true);break;
    case 'cfg':if(A&&net.role!=='guest'&&A.phase==='lobby'){if(k==='mode')A.cfg.mode=v;else A.cfg[k]=+v;sync();}break;
    case 'team':ui.setup.team=+v;render(true);break;
    case 'theme':setTheme(v);render(true);break;
    case 'start':startSolo();break;
    case 'host':hostRoom();break;
    case 'join':joinRoom();break;
    case 'goauc':go('auction');break;
    case 'tab':go(v);break;
    case 'claim':act({k:'claim',t:+v});break;
    case 'startgo':hostStart();break;
    case 'share':{const m='Join my Cricket Verse 2027 auction! Room code: '+net.code;try{if(navigator.share)navigator.share({text:m});else{navigator.clipboard.writeText(net.code);toast('Code copied');}}catch(x){toast('Code: '+net.code);}}break;
    case 'leave':if(confirm('Leave this room?'))leave();break;
    case 'rsel':{const i=+v,s=ui.sel;const x=s.indexOf(i);if(x>=0)s.splice(x,1);else{const p=PL[i];if(s.length>=MAXRET){toast('Max '+MAXRET+' retentions');break;}if(s.reduce((q,j)=>q+PL[j].price,0)+p.price>MEGA_PURSE){toast('Over the ₹120 Cr purse');break;}if(p.os&&s.filter(j=>PL[j].os).length>=MAXOS){toast('Overseas limit reached');break;}s.push(i);}render(true);}break;
    case 'rok':act({k:'ret',list:ui.sel.slice()});break;
    case 'rforce':if(net.role!=='guest')hostForceRetain();break;
    case 'begin':hostBegin();break;
    case 'bid':if(A&&A.phase==='live'&&my()>=0&&A.lead!==my()){act({k:'bid',amt:nextBid()});vib(25);}break;
    case 'pass':if(A&&A.phase==='live'){act({k:'pass'});toast('You dropped out of this lot');}break;
    case 'flip':if(!hideNow()){ui.flip=!ui.flip;render(true);}break;
    case 'speedcyc':A.cfg.speed=A.cfg.speed===1?2:A.cfg.speed===2?4:1;save();render(true);break;
    case 'lt':ui.lt=v;render(true);break;
    case 'sq':ui.sq=+v;render(true);break;
    case 'pf':ui.pf[k]=v;render(true);break;
    case 'pl':openPlayer(+v);break;
    case 'newauc':if(confirm('Start a fresh auction? Current results will be cleared.')){wipe();A=null;go('home');}break;
    case 'hcstart':ui.hc=newHC();render();break;
    case 'hcball':hcBall(+v);break;
  }
});
document.querySelectorAll('#nav button').forEach(b=>b.onclick=()=>go(b.dataset.t));

/* ---------- boot ---------- */
(function boot(){
  try{setTheme(localStorage.getItem('cv27_theme')||'midnight');}catch(e){}
  const sv=load();
  if(sv&&sv.order&&sv.owners){A=sv;net.role='solo';net.pid='local';if(A.phase==='live'||A.phase==='result'){A.phase='live';A.left=Math.max(A.left,A.cfg.gap);A.last=null;planBots();A.botAt=Date.now()+1000;}
    const t=A.owners.findIndex(o=>o&&o.pid==='local');if(t>=0){ui.setup.team=t;ui.sq=t;}}
  render();
  setTimeout(()=>{$('#splash').classList.add('out');},1300);
  document.addEventListener('visibilitychange',()=>{lastT=Date.now();});
  try{const c=window.Capacitor;if(c&&c.Plugins&&c.Plugins.App){c.Plugins.App.addListener('backButton',()=>{if(!$('#sheet').classList.contains('hide'))closeSheet();else if(ui.tab!=='home')go('home');else c.Plugins.App.exitApp();});}}catch(e){}
})();
})();
