'use strict';
const config=window.GIFT_CONFIG||{};
const prefix=config.prefix||'secret_gift_game';
const demo=new URLSearchParams(location.search).has('demo');
const namespace='secret-gift-party-v3:'+prefix+(demo?':demo':':live');
const $=id=>document.getElementById(id);
const POWERS={
  swap:{name:'Quyền đổi quà',icon:'🔄',desc:'Chọn một người đã nhận quà để đổi hai món cho nhau.',target:true},
  reroll_self:{name:'Quay lại cho bản thân',icon:'🎲',desc:'Nhận một món ngẫu nhiên khác. Nếu mọi quà đã được mở, đổi với một người ngẫu nhiên.',target:false},
  reroll_other:{name:'Quay lại cho người khác',icon:'🎯',desc:'Chọn một người để thay quà của họ bằng một món ngẫu nhiên khác.',target:true},
  surprise_swap:{name:'Đổi quà bí mật',icon:'🌀',desc:'Đổi món quà của bạn với một người ngẫu nhiên đã trúng.',target:false}
};
const EVENT_NAMES={draw:'Mở quà',swap:'Đổi quà',reroll_self:'Quay lại cho mình',reroll_other:'Quay lại cho người khác',surprise_swap:'Đổi bí mật'};
const powerFor=code=>POWERS[code]||null;
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const normalize=s=>String(s??'').trim().replace(/\s+/g,' ');
const comparable=s=>normalize(s).toLocaleLowerCase('vi');
const now=()=>new Date().toISOString();
const formatTime=ts=>new Intl.DateTimeFormat('vi-VN',{hour:'2-digit',minute:'2-digit',day:'2-digit',month:'2-digit',timeZone:'Asia/Ho_Chi_Minh'}).format(new Date(ts));
const el=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n};
const random=(list)=>list?.length?list[crypto.getRandomValues(new Uint32Array(1))[0]%list.length]:null;
const token=()=>[...crypto.getRandomValues(new Uint8Array(32))].map(n=>n.toString(16).padStart(2,'0')).join('');
function load(key,fallback){try{const data=localStorage.getItem(namespace+':'+key);return data===null?fallback:JSON.parse(data)}catch{return fallback}}
function save(key,value){localStorage.setItem(namespace+':'+key,JSON.stringify(value))}
let sessions=load('sessions',[]);if(!Array.isArray(sessions))sessions=[];
let activeId=load('active',null),players=[],prizes=[],events=[],ready=false,busy=false,powerBusy=false,updateSeq=0,viewedId=null,fireworksSeq=0,photoReady=false,extraReady=false;
let pendingAction=load('pending-action',null);
const gift=id=>prizes.find(p=>Number(p.id)===Number(id))||{id:Number(id),name:'Quà bất ngờ',emoji:'🎁',is_special:false};
const ownedSession=()=>sessions.find(s=>s.id===activeId);
const me=()=>players.find(p=>p.id===activeId&&ownedSession());
const sortedPlayers=rows=>[...rows].sort((a,b)=>new Date(b.created_at)-new Date(a.created_at)||a.id.localeCompare(b.id));
const sortedEvents=rows=>[...rows].sort((a,b)=>Number(b.id)-Number(a.id));
const delay=t=>new Promise(r=>setTimeout(r,t));
const activePrizes=()=>prizes.filter(p=>p.is_active);
function setPicture(node,p){
 node.replaceChildren(el('span','',p.emoji||'🎁'));node.title=p.name;node.setAttribute('aria-label',p.name);
 node.classList.remove('photo','photo-extra','custom-photo');node.style.backgroundImage='';node.style.backgroundPosition='';
 if(p.image_url){try{const url=new URL(p.image_url);if(url.protocol==='https:'){node.style.backgroundImage='url('+JSON.stringify(url.href)+')';node.classList.add('custom-photo');return}}catch{}}
 const extra=p.image_set==='extra',index=Number(p.image_index);
 if(Number.isFinite(index)&&(extra?extraReady:photoReady)){
  node.classList.add('photo');if(extra)node.classList.add('photo-extra');
  node.style.backgroundPosition=extra?((index%5)*25+'% '+Math.floor(index/5)*100+'%'):((index%4)*100/3+'% '+Math.floor(index/4)*25+'%');
 }
}
function picture(p){const box=el('div','gift-image');setPicture(box,p);return box}
function onPhotoLoaded(){render();if($('win-dialog').open)paintWin()}
const original=new Image(),extra=new Image();original.onload=()=>{photoReady=true;onPhotoLoaded()};extra.onload=()=>{extraReady=true;onPhotoLoaded()};original.src='gifts.png';extra.src='gifts-extra.webp';
async function api(path,body){
 if(!config.url||!config.key)throw new Error('MISSING_CONFIG');
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),22000);
 try{
  const response=await fetch(config.url.replace(/\/$/,'')+'/rest/v1/'+path,{method:body?'POST':'GET',headers:{apikey:config.key,'Content-Type':'application/json',...(config.key.startsWith('eyJ')?{Authorization:'Bearer '+config.key}:{})},body:body?JSON.stringify(body):undefined,signal:ctrl.signal});
  const result=await response.json().catch(()=>null);
  if(!response.ok)throw Object.assign(new Error(result?.message||'HTTP '+response.status),{code:result?.code,status:response.status});
  return result;
 }finally{clearTimeout(timer)}
}
const rpc=(name,data)=>api('rpc/'+prefix+'_'+name,data);
function setStatus(text,connected){$('connection-label').textContent=text;$('status-dot').classList.toggle('live',connected)}
function hint(text,error=false){$('hint').textContent=text;$('hint').classList.toggle('error',error)}
function actionHint(text,error=false){$('action-hint').textContent=text;$('action-hint').classList.toggle('error',error)}
function errText(e){
 const msg=String(e?.message||e);
 if(msg.includes('ALREADY_PLAYED'))return 'Tên này đã có lượt quay. Hãy xem trong danh sách kết quả hoặc dùng đúng thiết bị ban đầu.';
 if(msg.includes('SOLD_OUT'))return 'Cuộc quay đã kết thúc. Bạn vẫn có thể xem và sử dụng quyền năng đã nhận.';
 if(msg.includes('NO_POWER'))return 'Quyền năng này đã được sử dụng hoặc không khả dụng.';
 if(msg.includes('NO_TARGET')||msg.includes('INVALID_TARGET'))return 'Chưa có người chơi phù hợp. Hãy thử lại khi có thêm người trúng.';
 if(msg.includes('NOT_OWNER'))return 'Không thể xác minh quyền năng. Dùng thiết bị và trình duyệt đã quay quà.';
 if(msg.includes('INVALID_NAME'))return 'Tên người chơi không hợp lệ.';
 if(msg.includes('MISSING_CONFIG'))return 'Chưa cấu hình kết nối Supabase.';
 return 'Chưa xác nhận được thao tác. Hãy thử lại; yêu cầu cũ sẽ không bị tính thêm lượt.';
}
function showToast(text){$('toast-text').textContent=text;$('toast').hidden=false}
$('toast-close').addEventListener('click',()=>$('toast').hidden=true);
$('toast-view').addEventListener('click',()=>{const p=me();if(p)showWin(p);$('toast').hidden=true});
function demoState(){const v=load('data',{players:[],events:[]});return {players:Array.isArray(v?.players)?v.players:[],events:Array.isArray(v?.events)?v.events:[]}}
function change(p,to){return {player_id:p.id,player_name:p.player_name,from_prize_id:p.prize_id??null,to_prize_id:to,from_name:p.prize_id?gift(p.prize_id).name:null,to_name:gift(to).name}}
function demoDraw(s){
 const state=demoState(),prior=state.players.find(p=>p.id===s.id);if(prior)return prior;
 if(state.players.some(p=>comparable(p.player_name)===comparable(s.name)))throw new Error('ALREADY_PLAYED');
 const p=random(activePrizes().filter(p=>!state.players.some(w=>Number(w.prize_id)===Number(p.id))));if(!p)throw new Error('SOLD_OUT');
 const deck=['swap','swap','swap','swap','reroll_self','reroll_self','reroll_self','reroll_other','reroll_other','reroll_other','surprise_swap','surprise_swap',...Array(18).fill(null)];
 for(const row of state.players){const i=deck.indexOf(row.power);if(i!==-1)deck.splice(i,1)}
 const row={id:s.id,player_name:s.name,prize_id:p.id,power:random(deck),power_used_at:null,created_at:now(),updated_at:now()};
 state.players.push(row);state.events.push({id:state.events.length+1,event_type:'draw',actor_id:row.id,actor_name:row.player_name,power:row.power,changes:[change({...row,prize_id:null},p.id)],created_at:now()});save('data',state);return row;
}
function demoPower(s,requestId,target){
 const state=demoState(),old=state.events.find(e=>e.request_id===requestId&&e.actor_id===s.id),actor=state.players.find(p=>p.id===s.id);
 if(old)return {event_id:old.id,event_type:old.event_type,changes:old.changes,player:actor};
 if(!actor||!actor.power||actor.power_used_at)throw new Error('NO_POWER');
 let subject=actor,partner=null,chosen=null;
 if(actor.power==='swap'||actor.power==='reroll_other'){partner=state.players.find(p=>p.id===target&&p.id!==actor.id);if(!partner)throw new Error('INVALID_TARGET');if(actor.power==='reroll_other'){subject=partner;partner=null}}
 if(actor.power==='surprise_swap'){partner=random(state.players.filter(p=>p.id!==actor.id));if(!partner)throw new Error('NO_TARGET')}
 if(actor.power==='reroll_self'||actor.power==='reroll_other'){chosen=random(activePrizes().filter(p=>!state.players.some(w=>Number(w.prize_id)===Number(p.id))));if(!chosen){partner=random(state.players.filter(p=>p.id!==subject.id));if(!partner)throw new Error('NO_TARGET')}}
 const changes=partner?[change(subject,partner.prize_id),change(partner,subject.prize_id)]:[change(subject,chosen.id)];
 for(const ch of changes){const row=state.players.find(p=>p.id===ch.player_id);row.prize_id=ch.to_prize_id;row.updated_at=now()}
 actor.power_used_at=now();const event={id:state.events.length+1,event_type:actor.power,actor_id:actor.id,actor_name:actor.player_name,power:actor.power,changes,created_at:now(),request_id:requestId};state.events.push(event);save('data',state);
 return {event_id:event.id,event_type:event.event_type,changes,player:actor}
}
async function refresh(){
 const seq=++updateSeq;
 try{
   const catalog=await api(prefix+'_prizes?select=*&order=id.asc&limit=100');
   const data=demo?demoState():{players:[],events:[]};
   if(!demo){[data.players,data.events]=await Promise.all([api(prefix+'_players?select=*&order=created_at.desc&limit=100'),api(prefix+'_events?select=*&order=id.desc&limit=200')])}
   if(seq!==updateSeq)return;
   const oldMe=me(),oldPrize=oldMe?.prize_id;
   const nextPlayers=sortedPlayers(data.players),nextEvents=sortedEvents(data.events);
   const changed=JSON.stringify([catalog,nextPlayers,nextEvents])!==JSON.stringify([prizes,players,events]);
   const wasReady=ready;prizes=catalog;players=nextPlayers;events=nextEvents;ready=true;setStatus(demo?'Chế độ demo':'Đã kết nối Supabase',!demo);
   const current=me();
   if(oldMe&&!current&&!busy&&!powerBusy){
     for(const id of ['win-dialog','action-dialog','action-result'])if($(id).open)$(id).close();
     $('toast').hidden=true;resetStage();hint('Nhập tên và nhấn quay quà.');
   }
   if(oldPrize&&current&&current.prize_id!==oldPrize&&!busy&&!powerBusy){
     showToast('Quà của bạn đã thay đổi thành '+gift(current.prize_id).name+'!');
     if($('win-dialog').open&&viewedId===current.id){paintWin();fireworks(gift(current.prize_id).is_special)}
   }
   if(changed||!wasReady){render();if($('win-dialog').open)paintWin()}
 }catch(e){if(seq!==updateSeq)return;ready=false;setStatus('Mất kết nối',false);render();if(!busy)hint('Mất kết nối với database. Đang thử lại...',true)}
}
function fillPower(prefixId,p){
 const code=powerFor(p?.power);$(prefixId+'-power').hidden=!code;
 if(!code)return;$(prefixId+'-power-icon').textContent=code.icon;$(prefixId+'-power-name').textContent=code.name;$(prefixId+'-power-state').textContent=p.power_used_at?'ĐÃ SỬ DỤNG':'✦ QUYỀN NĂNG ĐẶC BIỆT';$(prefixId+'-power-desc').textContent=code.desc;
}
function render(){
 const m=me(),count=players.length; $('winner-count').textContent=count;$('metric-winners').textContent=count;
 $('draw-form').hidden=!!m;$('my-card').hidden=!m;
 $('draw-button').disabled=busy||!ready;$('player-name').disabled=busy;
 $('draw-button').textContent=busy?'Đang quay…':'✦ Quay quà ngay';
 if(m){const p=gift(m.prize_id);$('my-name').textContent=m.player_name;$('my-prize').textContent=p.name;setPicture($('my-image'),p);$('my-special').hidden=!p.is_special;fillPower('my',m);$('use-my-power').hidden=!m.power||!!m.power_used_at;$('use-my-power').disabled=powerBusy||!ready;$('my-feedback').textContent=m.power_used_at?'Quyền năng đã được dùng.':''}
 const list=$('winner-list');list.replaceChildren();
 if(!count){const b=el('div','empty-winners');b.append(el('div','empty-icon','✧'),el('b','','Chưa có người trúng quà'),el('p','','Bạn có thể là người đầu tiên!'));list.append(b)}
 for(const w of players){const p=gift(w.prize_id),button=el('button','winner-row'),info=el('div','winner-info');button.type='button';button.setAttribute('aria-label','Xem quà của '+w.player_name);button.disabled=busy||powerBusy;info.append(el('b','',w.player_name),el('small',p.is_special?'prize-special':'',p.name));button.append(picture(p),info,el('span','replay-icon','↗'));button.addEventListener('click',()=>showWin(w));list.append(button)}
 renderResults();renderHistory();
 if($('action-dialog').open&&!powerBusy)updateTargets();
}
function renderResults(){
 const q=comparable($('search').value),found=players.filter(p=>comparable(p.player_name+' '+gift(p.prize_id).name).includes(q));
 const tbody=$('result-rows');tbody.replaceChildren();$('empty-table').hidden=found.length>0;
 for(const w of found){
  const p=gift(w.prize_id),row=el('tr','result-row'),td=el('td'),wrap=el('div','prize-cell'),power=el('td'),act=el('td'),button=el('button','replay-button','Xem lại');wrap.append(picture(p),el('span','',p.name));td.append(wrap);
  if(w.power){const text=powerFor(w.power)?.name||w.power;power.append(el('span','power-pill'+(w.power_used_at?' used':''),text+(w.power_used_at?' · Đã dùng':'')))}else power.textContent='—';
  button.type='button';button.disabled=busy||powerBusy;button.setAttribute('aria-label','Xem lại kết quả của '+w.player_name);button.addEventListener('click',e=>{e.stopPropagation();showWin(w)});act.append(button);row.addEventListener('click',()=>showWin(w));
  row.append(el('td','',String(players.indexOf(w)+1)),el('td','',w.player_name),td,power,el('td','',formatTime(w.created_at)),act);tbody.append(row)
 }
 $('export').disabled=!players.length;
}
function renderHistory(){
 const filter=$('history-filter').value,list=$('history-list');list.replaceChildren();
 const found=events.filter(e=>filter==='all'||(filter==='draw'?e.event_type==='draw':e.event_type!=='draw'));$('empty-history').hidden=found.length>0;
 for(const event of found){
  const special=event.event_type!=='draw'||event.power||event.changes?.some(c=>gift(c.to_prize_id).is_special);
  const card=el('article','history-entry'+(special?' special':'')),head=el('div','history-head'),left=el('div'),detail=el('div','history-detail');left.append(el('strong','',event.actor_name),el('span','history-label',EVENT_NAMES[event.event_type]||event.event_type));if(event.event_type==='draw'&&event.power)left.append(el('span','power-pill',powerFor(event.power)?.name||event.power));head.append(left,el('time','',formatTime(event.created_at)));
  for(const c of event.changes||[]){const line=el('div','history-line');line.append(el('b','',c.player_name+':'));if(c.from_prize_id!==null){line.append(el('span','history-from',c.from_name||gift(c.from_prize_id).name),el('span','history-arrow','→'))}line.append(el('span','history-to',(c.to_name||gift(c.to_prize_id).name)+(gift(c.to_prize_id).is_special?' ✦':'')));detail.append(line)}
  card.append(head,detail);list.append(card)
 }
}
function resetStage(){
 $('stage').classList.remove('rolling');$('gift-box').classList.remove('hidden');$('rolling-image').classList.add('hidden');$('progress').hidden=true;$('bar').style.width='0';$('stage-title').textContent='Hộp quà bí mật';$('stage-text').textContent='Nhập tên để mở món quà của bạn.';
}
async function animate(drawPromise){
 const start=performance.now(),duration=reduced?500:3100;
 $('stage').classList.add('rolling');$('gift-box').classList.add('hidden');$('rolling-image').classList.remove('hidden');$('progress').hidden=false;$('stage-title').textContent='Đang quay…';$('stage-text').textContent='Bí mật sắp được bật mí!';
 let i=0;const pool=activePrizes();const tick=()=>{if(pool.length)setPicture($('rolling-image'),pool[i++%pool.length]);$('bar').style.width=Math.min(95,(performance.now()-start)/duration*100)+'%'};tick();const timer=setInterval(tick,reduced?450:65);
 try{const row=await drawPromise;await delay(Math.max(0,duration-(performance.now()-start)));clearInterval(timer);setPicture($('rolling-image'),gift(row.prize_id));$('stage').classList.remove('rolling');$('stage-title').textContent=gift(row.prize_id).name;$('stage-text').textContent=row.power?'Bạn đã nhận thêm quyền năng!':'Món quà đã được mở!';$('bar').style.width='100%';await delay(reduced?0:300);return row}
 catch(e){resetStage();throw e}finally{clearInterval(timer);$('progress').hidden=true}
}
function sessionFor(name){
 let session=sessions.find(s=>comparable(s.name)===comparable(name));
 if(!session){session={id:crypto.randomUUID(),name,token:token()};const next=[...sessions,session];save('sessions',next);sessions=next}
 return session;
}
function activate(s){activeId=s.id;save('active',activeId)}
$('draw-form').addEventListener('submit',async event=>{
 event.preventDefault();if(busy||!ready)return;const name=normalize($('player-name').value);if(!name||name.length>60){hint('Vui lòng nhập tên hợp lệ.',true);return}
 busy=true;hint('Đang mở quà cho '+name+'…');render();
 try{
  const s=sessionFor(name);const known=players.find(p=>p.id===s.id);
  const row=known?await (demo?Promise.resolve(known):rpc('resume',{p_id:s.id,p_token:s.token})):await animate(demo?Promise.resolve().then(()=>demoDraw(s)):rpc('draw',{p_id:s.id,p_name:name,p_token:s.token}));
  if(!players.some(p=>p.id===row.id))players=sortedPlayers([row,...players]);else players=players.map(p=>p.id===row.id?row:p);activate(s);$('player-name').value='';showWin(row);hint('Kết quả đã được lưu.');
 }catch(error){hint(errText(error),true)}finally{busy=false;render();refresh();resetStage()}
});
$('switch-player').addEventListener('click',()=>{activeId=null;save('active',null);resetStage();render();$('player-name').value='';$('player-name').focus();hint('Nhập tên người khác hoặc tên đã quay trên thiết bị này.')});
$('replay-my').addEventListener('click',()=>{const m=me();if(m)showWin(m)});
function paintWin(){
 const row=players.find(p=>p.id===viewedId);if(!row){if($('win-dialog').open)$('win-dialog').close();return}const p=gift(row.prize_id);
 $('win-dialog').classList.toggle('jackpot',!!p.is_special);$('win-title').textContent=p.is_special?'Trúng quà đặc biệt!':row.power?'Quà + quyền năng!':'Chúc mừng!';
 $('win-kicker').textContent=p.is_special?'★  JACKPOT  ★':'✦  SECRET GIFT  ✦';$('winner-name').textContent=row.player_name;$('winner-prize').textContent=p.name;setPicture($('win-image'),p);$('win-jackpot').hidden=!p.is_special;fillPower('win',row);
 $('win-use').hidden=row.id!==me()?.id||!row.power||!!row.power_used_at;$('win-use').disabled=powerBusy||!ready;
}
function showWin(row){if(!row||powerBusy||$('action-dialog').open||$('action-result').open)return;viewedId=row.id;paintWin();if(!$('win-dialog').open)$('win-dialog').showModal();if(!reduced)fireworks(gift(row.prize_id).is_special)}
$('win-dialog').addEventListener('close',()=>{viewedId=null;fireworksSeq++;$('confetti').style.display='none'});
document.querySelectorAll('[data-close]').forEach(b=>b.addEventListener('click',()=>{const d=$(b.dataset.close);if(d.id==='action-dialog'&&powerBusy)return;d.close()}));
function updateTargets(){
 const actor=me();if(!actor)return;const def=powerFor(actor.power),select=$('target-select'),old=select.value,others=players.filter(p=>p.id!==actor.id);
 $('target-label').hidden=!def?.target;select.hidden=!def?.target;select.required=!!def?.target;
 if(def?.target){select.replaceChildren(new Option('Chọn người muốn tác động…',''));for(const w of others)select.append(new Option(w.player_name+' — '+gift(w.prize_id).name,w.id));if(others.some(w=>w.id===old))select.value=old;renderTargetPreview()}
 else $('target-preview').hidden=true;
 const available=def?.target?others.length>0:actor.power!=='surprise_swap'||others.length>0;
 $('action-confirm').disabled=!available||powerBusy||!ready;if(!available)actionHint('Cần ít nhất một người chơi khác đã nhận quà.');
}
function renderTargetPreview(){const target=players.find(w=>w.id===$('target-select').value),box=$('target-preview');box.hidden=!target;box.replaceChildren();if(target){const part=el('div');part.append(el('strong','',target.player_name),el('p','',gift(target.prize_id).name));box.append(picture(gift(target.prize_id)),part)}}
$('target-select').addEventListener('change',renderTargetPreview);
function openPower(){
 const actor=me(),def=powerFor(actor?.power);if(!def||actor.power_used_at||powerBusy)return;
 if($('win-dialog').open)$('win-dialog').close();$('action-title').textContent=def.icon+' '+def.name;$('action-desc').textContent=def.desc+' Quyền năng chỉ dùng một lần, kết quả được cập nhật ngay.';actionHint('');updateTargets();$('action-dialog').showModal();
}
$('use-my-power').addEventListener('click',openPower);$('win-use').addEventListener('click',openPower);$('action-dialog').addEventListener('cancel',e=>{if(powerBusy)e.preventDefault()});
function actionRequest(s,target){if(pendingAction?.player_id===s.id&&pendingAction.target===target)return pendingAction;pendingAction={player_id:s.id,target,request_id:crypto.randomUUID()};save('pending-action',pendingAction);return pendingAction}
function clearPending(){pendingAction=null;save('pending-action',null)}
function changesView(changes,container){container.replaceChildren();for(const c of changes||[]){const card=el('div','change-item'),flow=el('div','change-flow');card.append(el('strong','',c.player_name));for(const [id,name] of [[c.from_prize_id,c.from_name],[c.to_prize_id,c.to_name]]){if(flow.childNodes.length)flow.append(el('span','change-arrow','→'));const col=el('div','change-prize');if(id)col.append(picture(gift(id)));col.append(el('span','',name||gift(id).name));if(gift(id).is_special)col.append(el('span','special-badge','JACKPOT'));flow.append(col)}card.append(flow);container.append(card)}}
$('action-form').addEventListener('submit',async e=>{
 e.preventDefault();const s=ownedSession(),actor=me();if(powerBusy||!s||!actor||!actor.power||actor.power_used_at||!ready)return;
 const def=powerFor(actor.power),target=def.target?$('target-select').value:null;if(def.target&&!target){actionHint('Hãy chọn người chơi.',true);return}
 powerBusy=true;$('action-confirm').disabled=true;$('action-confirm').textContent='Đang kích hoạt…';$('target-select').disabled=true;actionHint('Đang xử lý quyền năng…');render();
 try{
  const req=actionRequest(s,target);const result=await (demo?Promise.resolve().then(()=>demoPower(s,req.request_id,target)):rpc('use_power',{p_id:s.id,p_token:s.token,p_request_id:req.request_id,p_target:target}));
  for(const c of result.changes||[]){const row=players.find(p=>p.id===c.player_id);if(row)row.prize_id=c.to_prize_id}players=players.map(p=>p.id===result.player.id?result.player:p);clearPending();$('action-dialog').close();changesView(result.changes,$('action-changes'));$('action-result-title').textContent=result.changes?.some(c=>gift(c.to_prize_id).is_special)?'Quà đặc biệt đã đổi chủ!':'Biến hóa thành công!';$('action-result').showModal();
 }catch(error){if(error.status&&error.status<500)clearPending();actionHint(errText(error),true)}
 finally{powerBusy=false;$('target-select').disabled=false;$('action-confirm').textContent='Kích hoạt quyền năng';render();refresh()}
});
function route(){const hash=location.hash.slice(1),page=['play','results','history'].includes(hash)?hash:'play';for(const id of ['play','results','history'])$(id).hidden=id!==page;document.querySelectorAll('.nav-link').forEach(a=>{const yes=a.hash==='#'+page;a.classList.toggle('active',yes);if(yes)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});if(page==='results')renderResults();if(page==='history')renderHistory()}
window.addEventListener('hashchange',route);$('search').addEventListener('input',renderResults);$('history-filter').addEventListener('change',renderHistory);
$('export').addEventListener('click',()=>{const quote=value=>{let s=String(value??'');if(/^[=+\-@\t\r\n]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'};const csv=[['STT','Người chơi','Quà hiện tại','Quyền năng','Đã dùng','Thời gian'],...players.map((p,i)=>[i+1,p.player_name,gift(p.prize_id).name,powerFor(p.power)?.name||'',p.power_used_at?'Có':'Không',formatTime(p.created_at)])].map(r=>r.map(quote).join(',')).join('\r\n');const url=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}));const a=el('a');a.href=url;a.download='secret-gift-party-ket-qua.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)});
function fireworks(special=false){
 const run=++fireworksSeq,canvas=$('confetti'),ctx=canvas.getContext('2d'),dpr=Math.min(devicePixelRatio||1,2);if(!ctx)return;
 canvas.width=innerWidth*dpr;canvas.height=innerHeight*dpr;canvas.style.display='block';ctx.scale(dpr,dpr);const colors=special?['#f8e7a1','#f5c950','#ffdd7a','#fff7d8','#c99a39']:['#e54e4a','#f1c45e','#62b78d','#fff7d8','#fa9565'];const ps=[],start=performance.now();let last=-300;
 function burst(x,y){for(let i=0;i<(special?76:45);i++){const a=Math.random()*Math.PI*2,s=2+Math.random()*7;ps.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s-2,life:55+Math.random()*35,color:colors[i%colors.length],size:2+Math.random()*4,rot:Math.random()*6})}}
 function frame(t){if(run!==fireworksSeq)return;const elapsed=t-start;ctx.clearRect(0,0,innerWidth,innerHeight);if(elapsed-last>220&&elapsed<(special?2400:1600)){burst(innerWidth*(.07+.2*Math.random()),innerHeight*(.15+.55*Math.random()));burst(innerWidth*(.73+.2*Math.random()),innerHeight*(.15+.55*Math.random()));last=elapsed}for(let i=ps.length-1;i>=0;i--){const p=ps[i];if(--p.life<0){ps.splice(i,1);continue}p.x+=p.vx;p.y+=p.vy;p.vy+=.081;p.vx*=.993;p.rot+=.08;ctx.save();ctx.globalAlpha=Math.min(1,p.life/24);ctx.translate(p.x,p.y);ctx.rotate(p.rot);ctx.fillStyle=p.color;ctx.fillRect(-p.size/2,-p.size/2,p.size,p.size*1.5);ctx.restore()}if(elapsed<4500&&$('win-dialog').open)requestAnimationFrame(frame);else canvas.style.display='none'}
 requestAnimationFrame(frame);
}
window.addEventListener('storage',e=>{if(e.key===namespace+':data'&&demo)refresh()});
route();render();refresh();setInterval(()=>{if(!busy&&!powerBusy)refresh()},3000);
