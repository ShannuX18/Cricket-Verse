(function(){
'use strict';
const $=s=>document.querySelector(s);
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const rand=(a,b)=>a+Math.random()*(b-a);
const D=window.CVD,TEAMS=D.TEAMS;
const PL=D.P.map((a,i)=>({i,n:a[0],c:a[1],role:a[2],b:a[3],r:a[4],team:a[5],rel:!!a[6],price:a[7],unc:!!a[8],auc:!!a[9],set:a[10],img:a[11],st:a[12],os:a[1]!=='IND'}));
const IDX={};PL.forEach(p=>IDX[p.n]=p.i);
const TI={};TEAMS.forEach((t,i)=>TI[t[0]]=i);
const MAXSQ=25,MAXOS=8,MINSQ=23,MEGA_PURSE=12000;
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

/* ---------- persistence ---------- */
const KEY='cv27_save_v1';
function save(){try{if(A){const o=Object.assign({},A);localStorage.setItem(KEY,JSON.stringify(o));}}catch(e){}}
function load(){try{const s=localStorage.getItem(KEY);return s?JSON.parse(s):null;}catch(e){return null;}}
function wipe(){try{localStorage.removeItem(KEY);}catch(e){}}
let A=null;          /* auction state */
let ui={tab:'home',setup:{mode:'real',team:0,speed:1},sq:0,pf:{q:'',role:'ALL',os:'ALL',sort:'r'},lt:'log',hc:null};

function toast(m){const t=$('#toast');t.textContent=m;t.classList.remove('hide');clearTimeout(toast.h);toast.h=setTimeout(()=>t.classList.add('hide'),2200);}
function vib(n){try{navigator.vibrate&&navigator.vibrate(n);}catch(e){}}

/* ---------- auction engine ---------- */
function newAuction(mode,me,speed){
  const mega=mode==='mega';
  const ret=TEAMS.map((_,t)=>mega?AI_PICK[t].slice():SQUAD[t].slice());
  const purse=TEAMS.map((T,t)=>mega?MEGA_PURSE-ret[t].reduce((s,i)=>s+PL[i].price,0):T[4]);
  const taken=new Set(ret.flat());
  let pool=PL.filter(p=>mega?!taken.has(p.i):p.auc);
  if(mega)pool=pool.sort((a,b)=>b.r-a.r).slice(0,170);
  const order=[];
  SET_ORDER.forEach(s=>pool.filter(p=>p.set===s).sort((a,b)=>b.r-a.r||b.b-a.b).forEach(p=>order.push(p.i)));
  return{mode,me,speed,ret,purse,order,i:0,bid:0,lead:-1,passed:[],left:10,phase:'ready',sold:[],uns:[],log:[],last:null,vals:[],botAt:0,v:1};
}
function counts(t){const l=A.ret[t].concat(A.sold.filter(s=>s[1]===t).map(s=>s[0]));return{n:l.length,os:l.filter(i=>PL[i].os).length};}
function purseLeft(t){return A.purse[t]-A.sold.filter(s=>s[1]===t).reduce((s,x)=>s+x[2],0);}
function canTake(t,p,amt){const c=counts(t);return purseLeft(t)>=amt&&c.n<MAXSQ&&(!p.os||c.os<MAXOS);}
function nextBid(){return A.lead<0?PL[A.order[A.i]].b:A.bid+inc(A.bid);}
function roleCount(t,role){return A.ret[t].concat(A.sold.filter(s=>s[1]===t).map(s=>s[0])).filter(i=>PL[i].role===role).length;}
function planBots(){
  const p=PL[A.order[A.i]],M=A.mode==='mega';
  A.vals=TEAMS.map((_,t)=>{
    if(t===A.me)return 0;const c=counts(t);if(c.n>=MAXSQ||(p.os&&c.os>=MAXOS))return 0;
    const left=MAXSQ-c.n;let v=(p.b+Math.max(0,p.r-68)**2*3)*rand(.65,1.3);const rc=roleCount(t,p.role);
    if(M){if(rc>=({BAT:7,WK:3,AR:6,BOWL:9})[p.role])v*=.45;}else if(rc>=({BAT:8,WK:3,AR:7,BOWL:9})[p.role])v*=.6;
    if(p.team===TEAMS[t][0])v*=1.1;if(Math.random()<.2)v=p.b;
    const short=Math.max(0,MINSQ-c.n),lots=A.order.length-A.i;if(short>0&&lots<=short*8)v=Math.max(v,p.b*1.6);
    const need=Math.max(0,left-1),pu=purseLeft(t);
    return Math.max(0,Math.min(v,pu*(left<=1?1:.65),pu-need*30));
  });
}
function startLot(){
  if(A.i>=A.order.length){A.phase='done';A.last=null;save();render();return;}
  A.phase='live';A.bid=0;A.lead=-1;A.passed=[];A.left=10;A.last=null;planBots();A.botAt=Date.now()+rand(500,1400)/A.speed;
  A.log.unshift({k:'lot',p:A.order[A.i]});A.log=A.log.slice(0,40);save();render();
}
function placeBid(t,amt){
  const p=PL[A.order[A.i]];if(A.lead===t||A.passed.includes(t)||!canTake(t,p,amt))return false;
  A.bid=amt;A.lead=t;A.left=Math.max(A.left,6);A.log.unshift({k:'bid',t,a:amt});A.log=A.log.slice(0,40);
  A.botAt=Date.now()+rand(600,1900)/A.speed;return true;
}
function finishLot(){
  const pi=A.order[A.i];
  if(A.lead>=0){A.sold.push([pi,A.lead,A.bid]);A.last={sold:1,p:pi,t:A.lead,a:A.bid};A.log.unshift({k:'sold',p:pi,t:A.lead,a:A.bid});if(A.lead===A.me)vib(60);}
  else{A.uns.push(pi);A.last={sold:0,p:pi};A.log.unshift({k:'uns',p:pi});}
  A.phase='result';A.resultAt=Date.now()+2300/A.speed;save();render();
}
function tick(dt){
  if(!A)return;
  if(A.phase==='result'){if(Date.now()>=A.resultAt){A.i++;startLot();}return;}
  if(A.phase!=='live')return;
  const now=Date.now();
  if(now>=A.botAt){
    const need=nextBid(),p=PL[A.order[A.i]],c=[];
    A.vals.forEach((v,t)=>{if(v>=need&&A.lead!==t&&canTake(t,p,need))c.push(t);});
    if(c.length){placeBid(c[Math.random()*c.length|0],need);render(true);}else A.botAt=now+500;
  }
  A.left-=dt*A.speed/1000;
  /* with no bids, give humans a little time; end early if nobody can ever bid */
  if(A.left<=0)finishLot();else paintTimer();
}
function paintTimer(){const b=$('#tbar');if(b)b.style.width=Math.max(0,A.left/10*100)+'%';const t=$('#ttxt');if(t)t.textContent=Math.ceil(Math.max(0,A.left))+'s';}
let lastT=Date.now();setInterval(()=>{const n=Date.now();tick(n-lastT);lastT=n;},200);

/* ---------- views ---------- */
function rating(p){return `<span class="rate ${rar(p.r)}">${p.r}</span>`;}
function tagsOf(p){return `<span class="tag">${ROLE[p.role]}</span><span class="tag ${p.os?'os':''}">${esc(p.c)}${p.os?' · Overseas':''}</span>${p.unc?'<span class="tag">Uncapped</span>':''}`;}
function logLine(e){
  if(e.k==='lot')return `<div>🔔 <span>Now up: <b>${esc(PL[e.p].n)}</b></span></div>`;
  if(e.k==='bid')return `<div>${logo(e.t,'s')}<span><b>${TEAMS[e.t][0]}</b> bids <b>${money(e.a)}</b></span></div>`;
  if(e.k==='sold')return `<div>🔨 <span><b>${esc(PL[e.p].n)}</b> → ${TEAMS[e.t][0]} for <b>${money(e.a)}</b></span></div>`;
  return `<div>⚪ <span><b>${esc(PL[e.p].n)}</b> unsold</span></div>`;
}
function myStats(t){const c=counts(t);return{c,pu:purseLeft(t)};}

function vHome(){
  const sv=A;const s=ui.setup;
  return `<div class="hero"><div class="k">FAN-MADE IPL AUCTION SIMULATOR</div><h1>CRICKET VERSE<br>2027</h1><div class="sub" style="color:#cdd3e6">Run your own IPL franchise. Outbid 9 AI owners, build a squad, then play it out.</div>
  <div class="chips"><span class="chip">${PL.filter(p=>p.auc).length} players on auction</span><span class="chip">10 franchises</span><span class="chip">Live bidding</span></div></div>
  ${sv&&sv.phase!=='done'?`<div class="card row" style="margin-top:14px"><div class="t sp"><b>Auction in progress</b><div class="sub">${TEAMS[sv.me][1]} · lot ${sv.i+1}/${sv.order.length}</div></div><button class="btn" style="width:110px;height:42px" data-a="goauc">Resume</button></div>`:''}
  <h2>New auction</h2><div class="modes">
   <button class="mode ${s.mode==='real'?'on':''}" data-a="mode" data-v="real"><b>IPL 2027 Auction</b><span>Real squads &amp; purses after 2026. Bid on the official ${PL.filter(p=>p.auc).length}-player list.</span></button>
   <button class="mode ${s.mode==='mega'?'on':''}" data-a="mode" data-v="mega"><b>Mega Auction</b><span>₹120 Cr purse, 6 retentions each, fresh pool of stars.</span></button></div>
  <h2>Choose your franchise</h2><div class="tg">${TEAMS.map((T,t)=>`<button class="${s.team===t?'on':''}" style="--c:${T[2]}" data-a="team" data-v="${t}">${logo(t)}</button>`).join('')}</div>
  <div class="card row" style="margin-top:12px">${logo(s.team,'l')}<div><b>${TEAMS[s.team][1]}</b><div class="sub">Purse: ${s.mode==='real'?money(TEAMS[s.team][4]):'₹120 Cr − retentions'}</div></div></div>
  <h2>Auction speed</h2><div class="seg">${[1,2,4].map(x=>`<button class="${s.speed===x?'on':''}" data-a="speed" data-v="${x}">${x}×</button>`).join('')}</div>
  <div style="height:16px"></div><button class="btn" data-a="start">Start Auction</button>`;
}

function vAuction(){
  if(!A)return `<div class="empty"><div class="big">🔨</div><h3>No live auction</h3><p>Start one from Home.</p><button class="btn" data-a="tab" data-v="home">Go to Home</button></div>`;
  if(A.phase==='done')return vSummary();
  if(A.phase==='ready')return `<div class="empty"><div class="big">🏏</div><h3>${TEAMS[A.me][1]}</h3><p>Squad ${counts(A.me).n} · Purse ${money(purseLeft(A.me))}<br>${A.order.length} lots ahead.</p><button class="btn" data-a="begin">Open the bidding</button></div>`;
  const p=PL[A.order[A.i]],me=A.me,need=nextBid(),mine=A.lead===me,pass=A.passed.includes(me),live=A.phase==='live';
  const ok=live&&!mine&&!pass&&canTake(me,p,need);
  let why='';if(live&&!mine&&!pass&&!ok){const c=counts(me);why=purseLeft(me)<need?'Not enough purse':c.n>=MAXSQ?'Squad full':'Overseas slots full';}
  const col=A.lead>=0?TEAMS[A.lead][2]:'#2a3148';
  const me_=myStats(me);
  return `<div class="lothd"><span class="pill g">${SETS[p.set]}</span><span class="pill">Lot ${A.i+1}/${A.order.length}</span><span class="sp"></span><button class="pill" data-a="speedcyc">${A.speed}×</button></div>
  <div class="pc ${p.r>=90?'leg':''}" style="--c1:${col}"><div class="info">${rating(p)}<div class="nm">${esc(p.n)}</div>${tagsOf(p)}<div class="sub" style="margin-top:8px">Base <b style="color:var(--tx)">${money(p.b)}</b>${p.team&&p.team!=='NEW'?`<br>2026: ${esc(p.team)}`:''}</div></div>
  ${p.img?`<img class="ph" src="img/players/${p.img}" alt="" onerror="this.style.display='none'">`:`<div class="av">${esc(ini(p.n))}</div>`}</div>
  <div class="bidbox"><div class="row"><div><div class="sub">${A.lead<0?'Opening bid':'Current bid'}</div><div class="bigbid">${money(A.lead<0?p.b:A.bid)}</div></div><div class="sp"></div>
   ${A.lead>=0?`<div class="leader">${logo(A.lead)}<div><div class="sub">Leading</div>${TEAMS[A.lead][0]}${mine?' (You)':''}</div></div>`:'<div class="sub">No bids yet</div>'}</div>
   <div class="bar"><i id="tbar" style="width:${Math.max(0,A.left*10)}%"></i></div>
   <div class="row"><span class="sub">Time left <b id="ttxt">${Math.ceil(Math.max(0,A.left))}s</b></span><span class="sp"></span><span class="sub">Purse <b style="color:var(--tx)">${money(me_.pu)}</b> · Squad ${me_.c.n}/${MAXSQ} · OS ${me_.c.os}/${MAXOS}</span></div>
   <div class="row" style="margin-top:12px"><button class="btn" id="bidBtn" data-a="bid" ${ok?'':'disabled'}>${mine?'You lead':pass?'You dropped out':why||'Bid '+money(need)}</button><button class="btn sec" style="width:112px" data-a="pass" ${live&&!mine&&!pass?'':'disabled'}>Pass</button></div></div>
  <div class="seg" style="margin-top:14px"><button class="${ui.lt==='log'?'on':''}" data-a="lt" data-v="log">Hammer log</button><button class="${ui.lt==='purse'?'on':''}" data-a="lt" data-v="purse">Purses</button><button class="${ui.lt==='mine'?'on':''}" data-a="lt" data-v="mine">My buys</button></div>
  ${ui.lt==='log'?`<div class="log">${A.log.slice(0,14).map(logLine).join('')}</div>`:ui.lt==='purse'?`<div style="margin-top:10px">${TEAMS.map((T,t)=>{const s=myStats(t);return `<div class="li" style="cursor:default">${logo(t)}<div class="t"><b>${T[0]}${t===me?' · You':''}</b><span>${s.c.n}/${MAXSQ} players · ${s.c.os} overseas</span></div><span class="num">${money(s.pu)}</span></div>`;}).join('')}</div>`:vMine()}
  ${A.last?vSold():''}`;
}
function vMine(){const l=A.sold.filter(s=>s[1]===A.me).reverse();return `<div style="margin-top:10px">${l.length?l.map(s=>rowP(PL[s[0]],money(s[2]))).join(''):'<div class="empty" style="padding:24px">No purchases yet</div>'}</div>`;}
function vSold(){const l=A.last,p=PL[l.p];return `<div class="sold"><div class="bx">${l.sold?`<div class="st">SOLD!</div>${thumb(p).replace('class="thumb"','class="thumb" style="width:92px;height:92px;margin:14px auto"')}<h2 style="margin:0">${esc(p.n)}</h2><div class="row" style="justify-content:center;margin:12px 0">${logo(l.t,'l')}</div><div class="bigbid" style="color:var(--gold)">${money(l.a)}</div><div class="sub" style="margin-top:6px">${TEAMS[l.t][1]}${l.t===A.me?' — your buy 🎉':''}</div>`:`<div class="st un">UNSOLD</div><h2>${esc(p.n)}</h2><div class="sub">No takers at ${money(p.b)}</div>`}</div></div>`;}

function teamValue(t){const l=A?A.ret[t].concat(A.sold.filter(s=>s[1]===t).map(s=>s[0])):SQUAD[t];return l.map(i=>PL[i].r).sort((a,b)=>b-a).slice(0,11).reduce((s,x)=>s+x,0);}
function vSummary(){
  const rk=TEAMS.map((_,t)=>[t,teamValue(t)]).sort((a,b)=>b[1]-a[1]),pos=rk.findIndex(x=>x[0]===A.me)+1;
  const bought=A.sold.filter(s=>s[1]===A.me),spent=bought.reduce((s,x)=>s+x[2],0),top=bought.slice().sort((a,b)=>b[2]-a[2])[0];
  const best=A.sold.slice().sort((a,b)=>b[2]-a[2])[0];
  return `<div class="hero"><div class="k">AUCTION COMPLETE</div><h1>${TEAMS[A.me][1]}</h1><div class="chips"><span class="chip">Ranked #${pos} of 10</span><span class="chip">${bought.length} signed</span><span class="chip">${money(spent)} spent</span></div></div>
  <div class="grid2" style="margin-top:12px"><div class="stat"><b>${money(purseLeft(A.me))}</b><span>Purse left</span></div><div class="stat"><b>${counts(A.me).n}</b><span>Squad size</span></div>
  <div class="stat"><b>${best?money(best[2]):'-'}</b><span>Costliest: ${best?esc(PL[best[0]].n):''}</span></div><div class="stat"><b>${A.uns.length}</b><span>Unsold lots</span></div></div>
  <h2>Strength ranking</h2>${rk.map((x,k)=>`<div class="li" style="cursor:default"><span class="n" style="width:20px;color:var(--mu);font-weight:800">${k+1}</span>${logo(x[0])}<div class="t"><b>${TEAMS[x[0]][1]}${x[0]===A.me?' · You':''}</b><span>Top-11 rating total</span></div><span class="num">${x[1]}</span></div>`).join('')}
  <div class="row" style="margin-top:14px"><button class="btn sec" data-a="tab" data-v="squads">View squads</button><button class="btn" data-a="tab" data-v="play">Play Hand Cricket</button></div>
  <button class="btn sec" style="margin-top:10px" data-a="newauc">New auction</button>`;
}

function rowP(p,right,extra){return `<button class="li" data-a="pl" data-v="${p.i}">${thumb(p)}<div class="t"><b>${esc(p.n)}</b><span>${ROLE[p.role]} · ${esc(p.c)}${extra||''}</span></div>${right?`<span class="num">${right}</span>`:''}<span class="rt" style="color:${p.r>=90?'var(--gold)':p.r>=84?'#c084fc':p.r>=76?'var(--blu)':'var(--mu)'}">${p.r}</span></button>`;}

function squadOf(t){
  if(!A)return SQUAD[t].map(i=>[i,PL[i].price]);
  return A.ret[t].map(i=>[i,A.mode==='mega'?PL[i].price:PL[i].price]).concat(A.sold.filter(s=>s[1]===t).map(s=>[s[0],s[2]]));
}
function vSquads(){
  const t=ui.sq,l=squadOf(t),os=l.filter(x=>PL[x[0]].os).length,pu=A?purseLeft(t):TEAMS[t][4];
  const grp=['BAT','WK','AR','BOWL'];
  return `<h1>Squads</h1><div class="sub">${A?'Live from your auction':'2026 squads (before the auction)'}</div>
  <div class="hs" style="margin-top:10px">${TEAMS.map((T,k)=>`<button class="${k===t?'on':''}" data-a="sq" data-v="${k}">${logo(k,'s')}${T[0]}</button>`).join('')}</div>
  <div class="card row">${logo(t,'l')}<div class="sp"><b style="font-size:17px">${TEAMS[t][1]}</b><div class="sub">${l.length} players · ${os} overseas</div></div><div style="text-align:right"><div class="num" style="font-size:18px">${money(pu)}</div><div class="sub">purse</div></div></div>
  ${grp.map(g=>{const m=l.filter(x=>PL[x[0]].role===g).sort((a,b)=>PL[b[0]].r-PL[a[0]].r);return m.length?`<h2>${ROLE[g]}s <span class="sub">(${m.length})</span></h2>${m.map(x=>rowP(PL[x[0]],x[1]?money(x[1]):'')).join('')}`:'';}).join('')}`;
}

function filtered(){
  const f=ui.pf,q=f.q.toLowerCase();
  let l=PL.filter(p=>(!q||p.n.toLowerCase().includes(q)||p.c.toLowerCase()===q)&&(f.role==='ALL'||p.role===f.role)&&(f.os==='ALL'||(f.os==='OS')===p.os));
  l.sort(f.sort==='r'?(a,b)=>b.r-a.r:f.sort==='b'?(a,b)=>b.b-a.b||b.r-a.r:(a,b)=>a.n.localeCompare(b.n));
  return l;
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
    const V=bat?[s[2],s[3],s[4],s[5],s[6],s[7],s[8],s[9]]:[s[2],s[3],s[4],s[5],s[6],s[7],s[8],s[9]];
    st=`<h2>IPL career ${bat?'batting':'bowling'}</h2><div class="card">${L.map((x,k)=>`<div class="kv"><span>${x}</span><b>${V[k]==null?'NA':esc(V[k])}</b></div>`).join('')}</div>`;}
  else st='<div class="sub" style="margin-top:14px">No IPL statistics listed for this player.</div>';
  $('#shc').innerHTML=`<div class="row">${thumb(p).replace('class="thumb"','class="thumb" style="width:76px;height:76px"')}<div class="sp"><h1 style="font-size:22px">${esc(p.n)}</h1>${tagsOf(p)}</div>${rating(p)}</div>
  <div class="card" style="margin-top:14px"><div class="kv"><span>Base price</span><b>${money(p.b)}</b></div><div class="kv"><span>2026 team</span><b>${esc(p.team==='NEW'?'New to IPL':p.team)}</b></div>${p.price?`<div class="kv"><span>2026 salary</span><b>${money(p.price)}</b></div>`:''}<div class="kv"><span>In 2027 auction</span><b>${p.auc?'Yes':'No'}</b></div></div>${st}`;
  $('#sheet').classList.remove('hide');
}
function closeSheet(){$('#sheet').classList.add('hide');}

/* ---------- hand cricket ---------- */
function newHC(){
  const myT=A?A.me:0;let opp;do opp=Math.random()*10|0;while(opp===myT);
  return{my:myT,opp,inn:1,runs:0,balls:0,wk:0,target:null,sc:[0,0],last:null,log:[],done:false,over:2,maxW:2};
}
function vPlay(){
  if(!ui.hc)return `<h1>Hand Cricket</h1><div class="sub">Pick a number 1–6 each ball. If it matches the CPU's number, you're out. Otherwise you score what you picked.</div>
   <div class="card" style="margin-top:14px"><div class="kv"><span>Format</span><b>2 overs · 2 wickets</b></div><div class="kv"><span>You play as</span><b>${TEAMS[A?A.me:0][1]}</b></div></div>
   ${A&&A.phase!=='done'?'':''}<div style="height:14px"></div><button class="btn" data-a="hcstart">Start Match</button>`;
  const h=ui.hc,bat=h.inn===1;const tot=h.over*6;
  return `<div class="row"><span class="pill g">${TEAMS[h.my][0]} vs ${TEAMS[h.opp][0]}</span><span class="sp"></span><span class="pill">Innings ${h.inn}</span></div>
  <div class="board" style="margin-top:12px"><div class="sub">${bat?'You are batting':'You are bowling — CPU is batting'}</div><div class="sc">${h.runs}/${h.wk}</div><div class="sub">${Math.floor(h.balls/6)}.${h.balls%6} of ${h.over} overs${h.target!=null?` · Target ${h.target}`:''}${h.target!=null?` · Need ${Math.max(0,h.target-h.runs)} from ${tot-h.balls}`:''}</div>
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
    if(h.inn===1){h.sc[0]=h.runs;h.target=h.runs+1;h.log.unshift('🔁 Innings break · target '+h.target);h.inn=2;h.runs=0;h.balls=0;h.wk=0;
      /* innings 2: user bowls, so numbers are reversed: user picks bowl number; CPU bats */
      h.last=null;}
    else{h.sc[1]=h.runs;h.done=true;h.res=h.runs>=h.target?'CPU wins by '+(h.maxW-h.wk)+' wicket'+(h.maxW-h.wk>1?'s':''):h.runs===h.target-1?'Match tied':'You win by '+(h.target-1-h.runs)+' runs';
      if(h.runs===h.target-1)h.res='Match tied!';}
  }
  render();
}

/* ---------- render / events ---------- */
function view(){switch(ui.tab){case 'home':return vHome();case 'auction':return vAuction();case 'squads':return vSquads();case 'players':return vPlayers();case 'play':return vPlay();}return '';}
let scrollSave={};
function render(soft){
  const v=$('#view');if(!v)return;
  if(soft&&ui.tab==='auction'&&A&&A.phase==='live'&&!document.querySelector('.sold')){const st=v.scrollTop;v.innerHTML=view();v.scrollTop=st;}
  else{const st=v.scrollTop;v.innerHTML=view();if(soft)v.scrollTop=st;}
  document.querySelectorAll('#nav button').forEach(b=>b.classList.toggle('on',b.dataset.t===ui.tab));
  const q=$('#q');if(q){q.oninput=()=>{ui.pf.q=q.value;const l=filtered();$('#plist').innerHTML=l.slice(0,60).map(p=>rowP(p,p.auc?money(p.b):'')).join('')||'<div class="empty">No players match.</div>';};}
}
function go(t){ui.tab=t;closeSheet();render();$('#view').scrollTop=0;}
function startNew(){
  if(A&&A.phase!=='done'&&!confirm('Replace your auction in progress?'))return;
  const s=ui.setup;A=newAuction(s.mode,s.team,s.speed);ui.sq=s.team;ui.hc=null;save();go('auction');
}
document.addEventListener('click',e=>{
  if(e.target.classList.contains('sh-bg')){closeSheet();return;}
  const b=e.target.closest('[data-a]');if(b){
  const a=b.dataset.a,v=b.dataset.v;
  switch(a){
    case 'mode':ui.setup.mode=v;render(true);break;
    case 'team':ui.setup.team=+v;render(true);break;
    case 'speed':ui.setup.speed=+v;render(true);break;
    case 'start':startNew();break;
    case 'goauc':go('auction');break;
    case 'tab':go(v);break;
    case 'begin':startLot();break;
    case 'bid':if(A&&A.phase==='live'&&A.lead!==A.me){const need=nextBid();if(placeBid(A.me,need)){A.vals=A.vals;vib(25);render(true);}}break;
    case 'pass':if(A&&A.phase==='live'&&!A.passed.includes(A.me)){A.passed.push(A.me);toast('You dropped out of this lot');render(true);}break;
    case 'speedcyc':A.speed=A.speed===1?2:A.speed===2?4:1;save();render(true);break;
    case 'lt':ui.lt=v;render(true);break;
    case 'sq':ui.sq=+v;render(true);break;
    case 'pf':ui.pf[b.dataset.k]=v;render(true);break;
    case 'pl':openPlayer(+v);break;
    case 'newauc':if(confirm('Start a fresh auction? Current results will be cleared.')){wipe();A=null;go('home');}break;
    case 'hcstart':ui.hc=newHC();render();break;
    case 'hcball':hcBall(+v);break;
  }}
});
document.querySelectorAll('#nav button').forEach(b=>b.onclick=()=>go(b.dataset.t));

/* ---------- boot ---------- */
(function boot(){
  const sv=load();if(sv&&sv.order){A=sv;if(A.phase==='live'||A.phase==='result'){A.phase='live';A.left=Math.max(A.left,6);A.last=null;planBots();A.botAt=Date.now()+1000;}ui.setup.team=A.me;ui.sq=A.me;}
  render();
  setTimeout(()=>{const s=$('#splash');s.classList.add('out');},1300);
  document.addEventListener('visibilitychange',()=>{lastT=Date.now();});
  try{const c=window.Capacitor;if(c&&c.Plugins&&c.Plugins.App){c.Plugins.App.addListener('backButton',()=>{if(!$('#sheet').classList.contains('hide'))closeSheet();else if(ui.tab!=='home')go('home');else c.Plugins.App.exitApp();});}}catch(e){}
})();
})();
