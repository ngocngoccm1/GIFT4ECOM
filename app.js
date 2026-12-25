'use strict';
const PRIZES = [
 [1,'Lon nước ngọt','🥤'],[2,'Gói snack','🍟'],[3,'Quả táo','🍎'],[4,'Móc khóa','🔑'],
 [5,'Đôi tất Noel','🧦'],[6,'Gói mì','🍜'],[7,'Thanh chocolate','🍫'],[8,'Cây bút','🖊️'],
 [9,'Hộp sữa','🥛'],[10,'Gói rong biển','🌿'],[11,'Hộp kẹo bạc hà','🍬'],[12,'Gương mini','🪞'],
 [13,'Gói khăn giấy','🧻'],[14,'Cục xà phòng','🧼'],[15,'Gói hạt hướng dương','🌻'],[16,'Cây sen đá mini','🪴'],
 [17,'Miếng dán giữ nhiệt','🌡️'],[18,'Túi thơm','💐'],[19,'Vịt cao su mini','🐤'],[20,'Kẹo mút','🍭'],
 [21,'Hộp đất nặn','🎨'],[22,'Bộ sticker','⭐'],[23,'Gói cà phê','☕'],[24,'Quả trứng gà','🥚'],
 [25,'Củ khoai lang','🍠'],[26,'Cuộn giấy vệ sinh','🧻'],[27,'Khẩu trang hình thú','😷'],[28,'Dây buộc tóc','🎀'],
 [29,'Nến thơm mini','🕯️'],[30,'Phong bao lì xì','🧧']
].map(([id,name,emoji])=>({id,name,emoji}));
const config=window.GIFT_CONFIG||{};
const live=!!(config.url&&config.key)&&!new URLSearchParams(location.search).has('demo');
const STORAGE='secret-gift-2026-demo-winners-v1';
const PENDING='secret-gift-2026-pending-v1';
const $=id=>document.getElementById(id);
let winners=[],busy=false,ready=false,photoReady=false,extraPhotoReady=false,updateToken=0;
let currentWin=null,replaying=false,replayFocus=null,fireworksRun=0;
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const gift=id=>PRIZES.find(p=>p.id===Number(id))||{id:0,name:'Quà bất ngờ',emoji:'🎁'};
const normalize=s=>String(s).trim().replace(/\s+/g,' ');
const same=(a,b)=>normalize(a).toLocaleLowerCase('vi')===normalize(b).toLocaleLowerCase('vi');
const getDemo=()=>{try{const result=JSON.parse(localStorage.getItem(STORAGE)||'[]');return Array.isArray(result)?result:[]}catch{return []}};
const sortRows=rows=>[...rows].sort((a,b)=>new Date(b.created_at)-new Date(a.created_at));
const formatTime=ts=>new Intl.DateTimeFormat('vi-VN',{hour:'2-digit',minute:'2-digit',day:'2-digit',month:'2-digit',timeZone:'Asia/Ho_Chi_Minh'}).format(new Date(ts));
function setStatus(label,connected){$('connection-label').textContent=label;$('status-dot').classList.toggle('live',connected)}
function hint(msg,error=false){$('hint').textContent=msg;$('hint').classList.toggle('error',error)}
function setPicture(el,p){
 el.replaceChildren();const span=document.createElement('span');span.textContent=p.emoji;el.append(span);
 const extra=p.id>20,hasPhoto=p.id>0&&(extra?extraPhotoReady:photoReady);
 el.classList.toggle('photo',hasPhoto);el.classList.toggle('photo-extra',hasPhoto&&extra);
 if(p.id>0){const n=extra?p.id-21:p.id-1;
   el.style.backgroundPosition=extra?((n%5)*25+'% '+Math.floor(n/5)*100+'%'):((n%4)*100/3+'% '+Math.floor(n/4)*25+'%');
 }else el.style.backgroundPosition='';
 el.setAttribute('title',p.name);
}
function onPhotoLoaded(){render();if($('win-dialog').open&&currentWin)setPicture($('win-image'),gift(currentWin.prize_id));}
const img=new Image();img.onload=()=>{photoReady=true;onPhotoLoaded()};img.src='gifts.png';
const extraImg=new Image();extraImg.onload=()=>{extraPhotoReady=true;onPhotoLoaded()};extraImg.src='gifts-extra.webp';
function picture(p){const el=document.createElement('div');el.className='gift-image';setPicture(el,p);return el}
function el(tag,cls,text){const node=document.createElement(tag);if(cls)node.className=cls;if(text!==undefined)node.textContent=text;return node}
function render(){
 const count=winners.length,remaining=Math.max(0,PRIZES.length-count);
 $('winner-count').textContent=count;
 $('metric-winners').textContent=count;
 $('draw-button').disabled=busy||!ready||remaining===0;$('player-name').disabled=busy||remaining===0;
 const list=$('winner-list');list.replaceChildren();
 if(!count){const box=el('div','empty-winners');box.append(el('div','empty-icon','✧'),el('b','','Chưa có người trúng quà'),el('p','','Bạn có thể là người đầu tiên!'));list.append(box)}
 for(const row of winners){
   const p=gift(row.prize_id),item=el('button','winner-row'),info=el('div','winner-info');item.type='button';item.disabled=busy;item.setAttribute('aria-label','Xem lại kết quả của '+row.player_name);item.dataset.replayId=row.request_id;item.addEventListener('click',()=>showWin(row,true,item));info.append(el('b','',row.player_name),el('small','',p.name));item.append(picture(p),info,el('time','win-time',formatTime(row.created_at).split(' ')[0]),el('span','replay-icon','↗'));list.append(item)
 }
 renderTable();
 if(!remaining&&!busy)hint('Đã kết thúc lượt quay. Bạn có thể xem lại kết quả.',false);
}
function filteredRows(){const q=normalize($('search').value).toLocaleLowerCase('vi');return winners.filter(w=>(w.player_name+' '+gift(w.prize_id).name).toLocaleLowerCase('vi').includes(q))}
function renderTable(){const tbody=$('result-rows');tbody.replaceChildren();const filtered=filteredRows();$('empty-table').hidden=filtered.length>0;
 filtered.forEach(row=>{const tr=el('tr','result-row'),p=gift(row.prize_id),prize=el('td'),wrap=el('div','prize-cell'),action=el('td'),button=el('button','replay-button','Xem lại');button.type='button';button.disabled=busy;button.dataset.replayId=row.request_id;button.setAttribute('aria-label','Xem lại kết quả của '+row.player_name);button.addEventListener('click',e=>{e.stopPropagation();showWin(row,true,button)});tr.addEventListener('click',()=>showWin(row,true,button));wrap.append(picture(p),el('span','',p.name));prize.append(wrap);action.append(button);tr.append(el('td','',String(winners.indexOf(row)+1)),el('td','',row.player_name),prize,el('td','',formatTime(row.created_at)),action);tbody.append(tr)});
 $('export').disabled=!winners.length;
}
async function api(path,opts={}){
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),20000);
 try{const response=await fetch(config.url.replace(/\/$/,'')+'/rest/v1/'+path,{...opts,signal:controller.signal,headers:{apikey:config.key,'Content-Type':'application/json',...(config.key.startsWith('eyJ')?{Authorization:'Bearer '+config.key}:{}),...opts.headers}});
 const data=await response.json().catch(()=>null);if(!response.ok)throw Object.assign(new Error(data?.message||'Không kết nối được máy chủ'),{code:data?.code,status:response.status});return data;
 }finally{clearTimeout(timeout)}
}
async function refresh(){
 const token=++updateToken;
 try{const rows=live?await api(config.table+'?select=request_id,player_name,prize_id,created_at&order=created_at.desc&limit='+PRIZES.length):getDemo();if(token!==updateToken)return;const next=sortRows(rows),changed=JSON.stringify(next)!==JSON.stringify(winners),wasReady=ready;winners=next;ready=true;setStatus(live?'Đã kết nối Supabase':'Chế độ demo',live);if(changed||!wasReady)render();if(!busy&&$('hint').dataset.connError){delete $('hint').dataset.connError;hint('Mỗi người một lượt, mỗi món quà chỉ trúng một lần.')}}catch(err){if(token!==updateToken)return;ready=false;setStatus('Mất kết nối',false);render();if(!busy){hint('Không kết nối được dữ liệu. Đang thử lại...',true);$('hint').dataset.connError='1'}}}
function localDraw(name,id){
 const rows=getDemo();const prior=rows.find(w=>w.request_id===id);if(prior)return prior;
 if(rows.some(w=>same(w.player_name,name)))throw new Error('ALREADY_PLAYED');
 const remaining=PRIZES.filter(p=>!rows.some(w=>Number(w.prize_id)===p.id));
 if(!remaining.length)throw new Error('SOLD_OUT');
 const n=crypto.getRandomValues(new Uint32Array(1))[0];const row={request_id:id,player_name:name,prize_id:remaining[n%remaining.length].id,created_at:new Date().toISOString()};localStorage.setItem(STORAGE,JSON.stringify([row,...rows]));return row;
}
async function draw(name,id){
 if(!live)return localDraw(name,id);
 try{const rows=await api(config.table+'?select=request_id,player_name,prize_id,created_at',{method:'POST',headers:{Prefer:'return=representation'},body:JSON.stringify({request_id:id,player_name:name})});if(!rows?.[0])throw new Error('Không nhận được kết quả');return rows[0]}
 catch(err){try{const rows=await api(config.table+'?request_id=eq.'+encodeURIComponent(id)+'&select=request_id,player_name,prize_id,created_at');if(rows?.[0])return rows[0]}catch{}throw err}
}
function pendingFor(name){
 try{const old=JSON.parse(sessionStorage.getItem(PENDING)||'null');if(old?.live===live&&same(old?.name,name)&&old?.id)return old.id}catch{}
 const id=crypto.randomUUID();sessionStorage.setItem(PENDING,JSON.stringify({id,name,live}));return id;
}
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function animate(promise){
 const start=performance.now(),duration=reduced?800:3100;const stage=$('stage');stage.classList.add('rolling');$('gift-box').classList.add('hidden');$('rolling-image').classList.remove('hidden');$('stage-title').textContent='Đang quay…';$('stage-text').textContent='Bí mật sắp được bật mí!';$('progress').hidden=false;
 const available=PRIZES.filter(p=>!winners.some(w=>Number(w.prize_id)===p.id));let n=0;
 const tick=()=>{setPicture($('rolling-image'),(available.length?available:PRIZES)[n++%(available.length||PRIZES.length)]);$('bar').style.width=Math.min(95,(performance.now()-start)/duration*100)+'%'};
 tick();const timer=setInterval(tick,reduced?400:70);
 try{const outcome=await promise;await delay(Math.max(0,duration-(performance.now()-start)));clearInterval(timer);setPicture($('rolling-image'),gift(outcome.prize_id));$('bar').style.width='100%';stage.classList.remove('rolling');$('stage-title').textContent=gift(outcome.prize_id).name;$('stage-text').textContent='Món quà đã được mở!';await delay(reduced?0:380);return outcome}
 catch(err){resetStage();throw err}
 finally{clearInterval(timer);$('progress').hidden=true}
}
function resetStage(){$('stage').classList.remove('rolling');$('rolling-image').classList.add('hidden');$('gift-box').classList.remove('hidden');$('stage-title').textContent='Hộp quà bí mật';$('stage-text').textContent='Một món quà đang chờ bạn!';$('bar').style.width='0';$('progress').hidden=true}
$('draw-form').addEventListener('submit',async e=>{
 e.preventDefault();if(busy||!ready)return;
 const name=normalize($('player-name').value);if(!name){hint('Bạn chưa nhập tên.',true);$('player-name').focus();return}
 if(name.length>60){hint('Tên không được dài hơn 60 ký tự.',true);return}
 busy=true;hint('Đang mở quà cho '+name+'…');$('draw-button').textContent='Đang quay…';render();
 try{const id=pendingFor(name);const result=await animate(draw(name,id));if(!winners.some(w=>w.request_id===result.request_id))winners=sortRows([result,...winners]);sessionStorage.removeItem(PENDING);showWin(result);hint('Đã lưu kết quả thành công!');}
 catch(err){const message=String(err.message);if(message.includes('ALREADY_PLAYED')||err.code==='23505'){hint('Tên này đã quay quà rồi. Vui lòng nhập tên người khác.',true);sessionStorage.removeItem(PENDING)}else if(message.includes('SOLD_OUT')){hint('Tất cả quà đã được mở!',true);sessionStorage.removeItem(PENDING)}else if(message.includes('INVALID_PLAYER')){hint('Tên chưa hợp lệ.',true);sessionStorage.removeItem(PENDING)}else{hint('Chưa xác nhận được kết quả. Thử lại với cùng tên để không bị mất lượt.',true)}}
 finally{busy=false;$('draw-button').replaceChildren(el('span','','✦'),document.createTextNode(' Quay quà ngay'));render();refresh()}
});
function showWin(row,replay=false,source=null){
 if($('win-dialog').open||(replay&&busy))return;
 currentWin=row;replaying=replay;replayFocus=source;
 $('winner-name').textContent=row.player_name;$('winner-prize').textContent=gift(row.prize_id).name;setPicture($('win-image'),gift(row.prize_id));
 $('next-player').textContent=replay?'Đóng kết quả':'Tiếp tục quay';$('win-dialog').showModal();if(!reduced)fireworks();
}
function nextPlayer(){if($('win-dialog').open)$('win-dialog').close()}
$('next-player').addEventListener('click',nextPlayer);$('close-dialog').addEventListener('click',nextPlayer);
$('win-dialog').addEventListener('close',()=>{
 const wasReplay=replaying,source=replayFocus,id=currentWin?.request_id;
 currentWin=null;replaying=false;replayFocus=null;fireworksRun++;$('confetti').style.display='none';
 if(wasReplay){
   const replacement=source?.isConnected?source:[...document.querySelectorAll('[data-replay-id]')].find(n=>n.dataset.replayId===id&&n.getClientRects().length);
   replacement?.focus();return;
 }
 $('player-name').value='';resetStage();hint('Mỗi người một lượt, mỗi món quà chỉ trúng một lần.');render();if(!$('player-name').disabled)$('player-name').focus()
});
function route(){const results=location.hash==='#results';$('play').hidden=results;$('results').hidden=!results;document.querySelectorAll('.nav-link').forEach(a=>{const active=a.hash===(results?'#results':'#play');a.classList.toggle('active',active);if(active)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});if(results)renderTable()}
window.addEventListener('hashchange',route);$('search').addEventListener('input',renderTable);
$('export').addEventListener('click',()=>{const quote=s=>{s=String(s);if(/^[=+\-@\t\r\n]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'};const csv=[['STT','Người trúng','Món quà','Thời gian'],...winners.map((w,i)=>[i+1,w.player_name,gift(w.prize_id).name,formatTime(w.created_at)])].map(r=>r.map(quote).join(',')).join('\r\n');const blob=new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'});const url=URL.createObjectURL(blob);const a=el('a');a.href=url;a.download='secret-gift-ket-qua.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)});
function fireworks(){const run=++fireworksRun,canvas=$('confetti'),ctx=canvas.getContext('2d'),dpr=Math.min(devicePixelRatio||1,2);if(!ctx)return;canvas.style.display='block';canvas.width=innerWidth*dpr;canvas.height=innerHeight*dpr;ctx.scale(dpr,dpr);const colors=['#e54e4a','#f1c45e','#62b78d','#fff7d8','#fa9565'];const particles=[];const started=performance.now();let lastBurst=-250;
 function burst(x,y){for(let i=0;i<58;i++){const a=Math.random()*Math.PI*2,s=2+Math.random()*7;particles.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s-2,life:55+Math.random()*35,color:colors[i%colors.length],size:2+Math.random()*4,rot:Math.random()*6})}}
 function frame(now){if(run!==fireworksRun)return;const elapsed=now-started;ctx.clearRect(0,0,innerWidth,innerHeight);if(elapsed-lastBurst>220&&elapsed<1750){burst(innerWidth*(.08+.2*Math.random()),innerHeight*(.15+.55*Math.random()));burst(innerWidth*(.72+.2*Math.random()),innerHeight*(.15+.55*Math.random()));lastBurst=elapsed}for(let i=particles.length-1;i>=0;i--){const p=particles[i];p.life--;if(p.life<0){particles.splice(i,1);continue}p.x+=p.vx;p.y+=p.vy;p.vy+=.081;p.vx*=.993;p.rot+=.08;ctx.save();ctx.globalAlpha=Math.min(1,p.life/24);ctx.translate(p.x,p.y);ctx.rotate(p.rot);ctx.fillStyle=p.color;ctx.fillRect(-p.size/2,-p.size/2,p.size,p.size*1.5);ctx.restore()}if(elapsed<4400&&$('win-dialog').open)requestAnimationFrame(frame);else{ctx.clearRect(0,0,innerWidth,innerHeight);canvas.style.display='none'}}
 requestAnimationFrame(frame);
}
window.addEventListener('storage',e=>{if(!live&&e.key===STORAGE)refresh()});
route();render();refresh();setInterval(()=>{if(!busy)refresh()},live?4000:1500);
