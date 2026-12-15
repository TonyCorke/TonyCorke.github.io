'use strict';
const $=id=>document.getElementById(id), esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const {matches,dayIndex,validate,teamName}=AFLCore;
let data,comp='M',base=[],eligible=[],days=[],years=[],selected=null,page=0,active=false,filters={};
let view={z:1,x:0,y:0},W=900,H=610,L=58,T=30,R=12,B=24,hover=null,kindex=0;
const canvas=$('calendar'),ctx=canvas.getContext('2d'),fmt=new Intl.NumberFormat('en-AU');
const dateText=d=>new Date(d+'T12:00:00Z').toLocaleDateString('en-AU',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
function options(id,values,first){let old=$(id).value;$(id).replaceChildren(new Option(first,''),...values.map(v=>new Option(v,v)));if(values.includes(old))$(id).value=old;}
function competitionTeam(name){const canonical=teamName(name);return comp==='W'?({'Sydney/South Melbourne':'Sydney Swans','W Bulldogs/Footscray':'Western Bulldogs'}[canonical]||canonical):canonical;}
function initCompetition(){
 base=data.games.filter(g=>g.comp===comp).map(g=>({...g,home:competitionTeam(g.home),away:competitionTeam(g.away)}));years=[...new Set(base.map(g=>g.year))].sort((a,b)=>b-a);
 options('season',[...new Set(base.map(g=>g.season))].sort().reverse(),'All seasons');
 const teams=[...new Set(base.flatMap(g=>[g.home,g.away]))].sort();options('team',teams,'Any team');options('opponent',teams,'Any opponent');
 options('venue',[...new Set(base.map(g=>g.venue))].sort(),'Any venue');options('finalType',[...new Set(base.map(g=>g.finalType).filter(Boolean))].sort(),'Any final type');
 for(const [id,fn] of [['winningScore',Math.max],['losingScore',Math.min]])options(id,[...new Set(base.filter(g=>g.hf[2]!==g.af[2]).map(g=>fn(g.hf[2],g.af[2])))].sort((a,b)=>a-b).map(String),'Any score');
 options('weekday',['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'],'Any day');
 $('coverage').textContent=years.length?`${Math.min(...years)}–${Math.max(...years)}`:'—';
 document.body.classList.toggle('women',comp==='W');$('men').setAttribute('aria-pressed',comp==='M');$('women').setAttribute('aria-pressed',comp==='W');
 $('base-key').style.background=comp==='M'?'linear-gradient(90deg,#b7f0cb,#24784a)':'linear-gradient(90deg,#ffe0bb,#9b541c)';
 selected=null;view={z:1,x:0,y:0};apply();
}
function readFilters(){return Object.fromEntries([...$('filters').querySelectorAll('input,select')].map(e=>[e.id,e.value]));}
function apply(){
 filters=readFilters();const err=validate(filters);$('filter-error').textContent=err;
 active=Object.values(filters).some(Boolean);eligible=err?[]:base.filter(g=>matches(g,filters));
 const ids=new Set(eligible.map(g=>g.id)), map=new Map();
 for(const g of base){if(!map.has(g.date))map.set(g.date,{date:g.date,year:g.year,x:dayIndex(g.date),all:[],hits:[]});let d=map.get(g.date);d.all.push(g);if(ids.has(g.id))d.hits.push(g);}
 days=[...map.values()].sort((a,b)=>a.date.localeCompare(b.date));
 $('match-count').textContent=fmt.format(eligible.length);$('day-count').textContent=fmt.format(days.filter(d=>d.hits.length).length);
 $('scale-label').textContent=`1–${Math.max(0,...days.map(d=>d.all.length))} games · light to dark`;
 $('chart-subtitle').textContent=(comp==='M'?'Men’s V/AFL':'AFLW')+' · day/month across · calendar year down';
 $('finalType').disabled=filters.stage==='regular';
 page=0;renderTable();draw();
}
function bounds(){const pw=W-L-R,ph=H-T-B;view.x=Math.min(0,Math.max(pw-pw*view.z,view.x));view.y=Math.min(0,Math.max(ph-ph*view.z,view.y));}
function geom(){return{cw:(W-L-R)/366*view.z,ch:(H-T-B)/Math.max(1,years.length)*view.z};}
function draw(){
 if(!data)return;bounds();const {cw,ch}=geom();ctx.clearRect(0,0,W,H);ctx.fillStyle='#0c171e';ctx.fillRect(0,0,W,H);
 ctx.save();ctx.beginPath();ctx.rect(L,T,W-L-R,H-T-B);ctx.clip();
 for(let i=0;i<years.length;i++){let y=T+view.y+i*ch;ctx.fillStyle=i%2?'#112029':'#0e1b23';ctx.fillRect(L,y,W-L-R,ch);}
 const max=Math.max(1,...days.map(d=>d.all.length));
 for(const d of days){const x=L+view.x+d.x*cw,y=T+view.y+years.indexOf(d.year)*ch;if(x+cw<L||x>W-R||y+ch<T||y>H-B)continue;
  const v=(d.all.length-1)/Math.max(1,max-1);ctx.fillStyle=active&&d.hits.length?'#fb5c64':comp==='M'?`hsl(141,${40+v*9}%,${80-v*51}%)`:`hsl(30,${84-v*12}%,${84-v*51}%)`;
  ctx.fillRect(x,y,Math.max(.8,cw-(cw>4?.6:0)),Math.max(1,ch-(ch>7?1:0)));
  if(d.date===selected||d===hover){ctx.strokeStyle='#fff';ctx.lineWidth=1.5;ctx.strokeRect(x-1,y-1,cw+1,ch+1);}
 }
 ctx.restore();ctx.fillStyle='#a7bac5';ctx.font='12px system-ui';ctx.textBaseline='middle';
 const step=Math.max(1,Math.ceil(20/ch));
 for(let i=0;i<years.length;i++){if(i%step)continue;let y=T+view.y+(i+.5)*ch;if(y<T||y>H-B)continue;ctx.textAlign='right';ctx.fillText(years[i],L-9,y);}
 for(let m=0;m<12;m++){let day=dayIndex(`2000-${String(m+1).padStart(2,'0')}-01`),x=L+view.x+day*cw;if(x<L||x>W-R)continue;ctx.textAlign='left';ctx.fillStyle='#a7bac5';ctx.fillText(['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][m],x+3,15);ctx.strokeStyle='#30434e';ctx.beginPath();ctx.moveTo(x,T);ctx.lineTo(x,H-B);ctx.stroke();}
 if(cw>17){ctx.font='11px system-ui';for(let d=0;d<366;d++){let x=L+view.x+(d+.5)*cw;if(x<L||x>W-R)continue;ctx.textAlign='center';ctx.fillText(new Date(Date.UTC(2000,0,d+1)).getUTCDate(),x,H-10);}}
 $('zoom-label').textContent=Math.round(view.z*100)+'%';
}
function resize(){const box=canvas.getBoundingClientRect(),dpr=window.devicePixelRatio||1;W=box.width;H=box.height;canvas.width=Math.round(W*dpr);canvas.height=Math.round(H*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);draw();}
function zoom(factor,x=(W+L-R)/2,y=(H+T-B)/2){const nz=Math.max(1,Math.min(32,view.z*factor)),ratio=nz/view.z;view.x=(view.x-(x-L))*ratio+x-L;view.y=(view.y-(y-T))*ratio+y-T;view.z=nz;draw();}
function hit(x,y){if(x<L||x>W-R||y<T||y>H-B)return null;const {cw,ch}=geom(),d=Math.floor((x-L-view.x)/cw),year=years[Math.floor((y-T-view.y)/ch)];const played=days.find(g=>g.x===d&&g.year===year);if(played)return played;if(!year||d<0||d>365)return null;const md=new Date(Date.UTC(2000,0,d+1)).toISOString().slice(5,10),date=`${year}-${md}`;if(new Date(date+'T12:00:00Z').toISOString().slice(0,10)!==date)return null;return{date,year,x:d,all:[],hits:[]};}
function showTip(d,x,y){hover=d;const tip=$('tooltip');tip.hidden=!d;if(d){tip.textContent=`${dateText(d.date)} · ${d.all.length} played · ${d.hits.length} matching`;tip.style.left=Math.max(0,Math.min(x+14,W-255))+'px';tip.style.top=Math.max(0,Math.min(y+12,H-75))+'px';}draw();}
const pointers=new Map();let drag=null,pinch=null;
canvas.addEventListener('pointerdown',e=>{canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,[e.offsetX,e.offsetY]);drag={x:e.offsetX,y:e.offsetY,vx:view.x,vy:view.y,moved:false};if(pointers.size===2){const [a,b]=[...pointers.values()];pinch=Math.hypot(a[0]-b[0],a[1]-b[1]);drag.moved=true;}});
canvas.addEventListener('pointermove',e=>{
 if(pointers.has(e.pointerId))pointers.set(e.pointerId,[e.offsetX,e.offsetY]);
 if(pointers.size===2){const [a,b]=[...pointers.values()],dist=Math.hypot(a[0]-b[0],a[1]-b[1]);if(pinch)zoom(dist/pinch,(a[0]+b[0])/2,(a[1]+b[1])/2);pinch=dist;return;}
 if(drag&&pointers.size){let dx=e.offsetX-drag.x,dy=e.offsetY-drag.y;if(Math.abs(dx)+Math.abs(dy)>4)drag.moved=true;view.x=drag.vx+dx;view.y=drag.vy+dy;$('tooltip').hidden=true;draw();}
 else showTip(hit(e.offsetX,e.offsetY),e.offsetX,e.offsetY);
});
canvas.addEventListener('pointerup',e=>{const click=drag&&!drag.moved&&pointers.size===1; pointers.delete(e.pointerId);if(click){let d=hit(e.offsetX,e.offsetY);if(d)selectDay(d.date);}if(pointers.size){const a=[...pointers.values()][0];drag={x:a[0],y:a[1],vx:view.x,vy:view.y,moved:true};}else drag=null;pinch=null;});
canvas.addEventListener('pointercancel',()=>{pointers.clear();drag=null;pinch=null;});
canvas.addEventListener('pointerleave',()=>{hover=null;$('tooltip').hidden=true;draw();});
canvas.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.002),e.offsetX,e.offsetY);},{passive:false});
canvas.addEventListener('keydown',e=>{if(e.key==='+'||e.key==='='){e.preventDefault();zoom(1.5);}if(e.key==='-'){e.preventDefault();zoom(1/1.5);}if(e.key==='Escape'){selected=null;renderTable();draw();}if(['ArrowLeft','ArrowRight','Enter'].includes(e.key)){e.preventDefault();const ds=days.filter(d=>d.hits.length);if(!ds.length)return;kindex=Math.max(0,Math.min(ds.length-1,kindex+(e.key==='ArrowRight'?1:e.key==='ArrowLeft'?-1:0)));const d=ds[kindex];if(e.key==='Enter')selectDay(d.date);else{const {cw,ch}=geom();view.x=(W-L-R)/2-(d.x+.5)*cw;view.y=(H-T-B)/2-(years.indexOf(d.year)+.5)*ch;bounds();showTip(d,L+view.x+d.x*cw,T+view.y+years.indexOf(d.year)*ch);}}});
function selectDay(date){selected=date;page=0;renderTable();draw();$('results-title').scrollIntoView({behavior:'smooth',block:'start'});}
function renderTable(){
 const list=eligible.filter(g=>!selected||g.date===selected).slice().sort((a,b)=>b.date.localeCompare(a.date)||a.id.localeCompare(b.id));const n=Number($('page-size').value),pages=Math.max(1,Math.ceil(list.length/n));page=Math.max(0,Math.min(page,pages-1));
 $('games').innerHTML=list.slice(page*n,(page+1)*n).map(g=>`<tr data-game="${esc(g.id)}"><td>${dateText(g.date)}</td><td>${esc(g.season)}<br><span class="hint">${esc(g.round)}</span></td><td>${esc(g.home)}</td><td class="score">${g.hf[2]} – ${g.af[2]}</td><td>${esc(g.away)}</td><td>${esc(g.venue)}</td><td><button data-game="${esc(g.id)}" aria-label="Details for ${esc(g.home)} versus ${esc(g.away)}, ${esc(g.date)}">Details</button></td></tr>`).join('')||'<tr><td colspan="7" class="empty">No games match these filters'+(selected?' on this date':'')+'. Try widening a margin range or resetting the filters.</td></tr>';
 $('page-info').textContent=list.length?`${fmt.format(page*n+1)}–${fmt.format(Math.min((page+1)*n,list.length))} of ${fmt.format(list.length)} · page ${page+1} of ${pages}`:'0 games';
 $('previous').disabled=page===0;$('next').disabled=page>=pages-1;$('clear-day').hidden=!selected;
 $('results-title').textContent=selected?dateText(selected):'Matching games';$('selection-label').textContent=selected?'Selected: '+dateText(selected):'All matching dates';
 $('results-note').textContent=selected?(active?'Only games matching every active filter are listed.':'All games played on this date are listed.'):'Choose a day in the calendar, or browse every matching game here.';
}
const scoreText=s=>s?`${s[0]}.${s[1]} (${s[2]})`:'Unavailable';
function details(id){const g=base.find(g=>g.id===id);if(!g)return;let periods=Math.max(g.hq.length,g.aq.length);
 const scoreRow=(team,qs,final)=>`<tr><th>${esc(team)}</th>${Array.from({length:periods},(_,i)=>`<td>${scoreText(qs[i])}</td>`).join('')}<td><strong>${scoreText(final)}</strong></td></tr>`;
 const winner=g.hf[2]===g.af[2]?'Draw':(g.hf[2]>g.af[2]?g.home:g.away)+` won by ${g.margins[0]} points`;
 $('game-detail').innerHTML=`<div class="eyebrow">${comp==='M'?'V/AFL':'AFLW'} · ${esc(g.season)} · ${esc(g.round)}</div><h2>${esc(g.home)}<br>v ${esc(g.away)}</h2><p class="meta">${esc(g.weekday)}, ${dateText(g.date)} · ${esc(g.venue)}</p><p class="final-score">${scoreText(g.hf)} – ${scoreText(g.af)}</p><p>${esc(winner)}</p><div class="tags"><span class="tag">${g.finalType?esc(g.finalType):'Home and away'}</span><span class="tag">Scorigami: ${g.scorigami?'Yes':'No'}</span><span class="tag">Winner had fewer shots: ${g.fewerShots===null?'No winner':g.fewerShots?'Yes':'No'}</span></div><h3>Cumulative scores at each break</h3><p class="meta">Goals.behinds (points). Home team listed first. Extra periods, when supplied, follow Q4.</p><div class="table-scroll"><table><thead><tr><th>Team</th>${Array.from({length:periods},(_,i)=>`<th>${i<4?'Q'+(i+1):'ET'+(i-3)}</th>`).join('')}<th>Final</th></tr></thead><tbody>${scoreRow(g.home,g.hq,g.hf)}${scoreRow(g.away,g.aq,g.af)}</tbody></table></div><p class="meta" style="margin-top:18px">Absolute margins · Q1: ${g.margins[1]??'Unavailable'} · Q2: ${g.margins[2]??'Unavailable'} · Q3: ${g.margins[3]??'Unavailable'} · Final: ${g.margins[0]}<br>Scoring shots · ${esc(g.home)}: ${g.hf[0]+g.hf[1]} · ${esc(g.away)}: ${g.af[0]+g.af[1]}</p><a href="${esc(g.source)}" target="_blank" rel="noopener">View source</a>`;
 $('details').showModal();
}
$('games').addEventListener('click',e=>{const b=e.target.closest('[data-game]');if(b)details(b.dataset.game);});
$('close-details').onclick=()=>$('details').close();
$('filters').addEventListener('submit',e=>e.preventDefault());
$('filters').addEventListener('input',e=>{if(e.target.id==='stage'&&e.target.value==='regular')$('finalType').value='';apply();});
$('reset').onclick=()=>{$('filters').reset();selected=null;apply();};
$('men').onclick=()=>{if(data){comp='M';initCompetition();}};$('women').onclick=()=>{if(data){comp='W';initCompetition();}};
$('zoom-in').onclick=()=>zoom(1.5);$('zoom-out').onclick=()=>zoom(1/1.5);$('fit').onclick=()=>{view={z:1,x:0,y:0};draw();};
$('clear-day').onclick=()=>{selected=null;page=0;renderTable();draw();};$('page-size').onchange=()=>{page=0;renderTable();};$('previous').onclick=()=>{page--;renderTable();};$('next').onclick=()=>{page++;renderTable();};
new ResizeObserver(resize).observe(canvas);
function db(){return new Promise((resolve,reject)=>{let r=indexedDB.open('afl-calendar-v1',1);r.onupgradeneeded=()=>r.result.createObjectStore('cache');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
async function cached(){try{let d=await db();return await new Promise((resolve,reject)=>{let r=d.transaction('cache').objectStore('cache').get('latest');r.onsuccess=()=>{d.close();resolve(r.result);};r.onerror=()=>reject(r.error);});}catch{return null;}}
async function saveCache(value){try{let d=await db();await new Promise((resolve,reject)=>{const tx=d.transaction('cache','readwrite');tx.objectStore('cache').put(value,'latest');tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);});d.close();}catch{/* Private browsing or storage limits must not prevent use. */}}
function status(message){$('data-status').textContent=message;}
function accept(payload){if(payload.schema!==1||!Array.isArray(payload.games)||!payload.games.length)throw Error('Invalid dataset');data=payload;initCompetition();resize();}
let version=null;
async function load(check=false){
 $('check-updates').disabled=true;
 try{
  if(location.protocol==='file:'||window.AFL_STANDALONE){
   if(!data){if(!window.AFL_DATA)await new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='data.js';s.onload=resolve;s.onerror=reject;document.head.appendChild(s);});accept(window.AFL_DATA);}
   status(`Local snapshot · ${fmt.format(data.games.length)} games · source check ${new Date(data.checkedAt).toLocaleString('en-AU')}. Run update_data.py to refresh; online checks require hosting.`);return;
  }
  let c=await cached();if(!data&&c){accept(c.data);version=c.version;status('Showing cached data while checking for updates…');}
  const mr=await fetch('manifest.json',{cache:'no-store'});if(!mr.ok)throw Error('Manifest unavailable');const manifest=await mr.json();
  if(version!==manifest.version||!data){const r=await fetch('data.json?v='+encodeURIComponent(manifest.version),{cache:'no-cache'});if(!r.ok)throw Error('Dataset unavailable');const payload=await r.json();accept(payload);version=manifest.version;await saveCache({version,data:payload});}
  status(`${fmt.format(data.games.length)} games · upstream checked ${new Date(manifest.checkedAt).toLocaleString('en-AU')} · published data checked just now.${data.warnings.length?' Some upstream requests failed; cached source data was retained.':''}`);
 }catch(e){status(data?'Update check failed. Showing the last available dataset; try again when connected.':'Could not load the archive. Check your connection and use the update button to retry.');}
 finally{$('check-updates').disabled=false;}
}
$('check-updates').onclick=()=>load(true);load();
