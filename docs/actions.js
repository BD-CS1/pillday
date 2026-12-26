'use strict';
function openDb(){return new Promise((ok,no)=>{
 const dbreq=indexedDB.open('PillDay-v1',1)
 dbreq.onupgradeneeded=()=>dbreq.result.createObjectStore('local')
 dbreq.onsuccess=()=>ok(dbreq.result);dbreq.onerror=()=>no(dbreq.error)
})}
// The demo is an in-memory sample. Only its visibility and a return member are stored.
function demoReturn(data=store){
 return data.people.find(p=>p.id===data.demoReturnId)||data.people[0]
}
function normalizeMembers(data){
 if(!data.people.length){
  data.active='demo'
  data.prefs.hideDemo=false
 }else{
  data.prefs.demoChoiceOffered=true
  if(!data.people.some(p=>p.id===data.active)&&(data.active!=='demo'||data.prefs.hideDemo===true))
   data.active=demoReturn(data).id
 }
 if(data.active!=='demo'||!data.people.some(p=>p.id===data.demoReturnId))delete data.demoReturnId
 return data
}
function addPersonal(person){
 const first=!store.people.length&&!store.prefs.demoChoiceOffered
 store.people.push(person)
 store.active=person.id
 store.prefs.demoChoiceOffered=true
 return first
}
function askAboutDemo(){
 modal('個人藥盒已建立',`<div class="stack pd-sheet">
  <div class="row tint">${ic('CircleCheck',24)}<div class="grow">已切換至「${esc(profile.name)}」的個人藥盒。</div></div>
  <h3>要隱藏小晴的示範藥盒嗎？</h3>
  <p>隱藏後，家庭成員清單只會顯示個人藥盒。日後可以在「設定與資料備份 → 示範藥盒管理」復原。</p>
  ${button('hidedemo',ic('EyeOff',20)+'隱藏示範藥盒','primary full')}
  ${button('close',ic('Eye',20)+'保留示範藥盒','sub full')}
 </div>`,'compact')
}
function manageDemo(){
 const hidden=store.prefs.hideDemo===true,person=demoReturn()
 const hint=!person?'請先建立個人藥盒，再選擇是否隱藏小晴。':hidden?'復原後，小晴會重新出現在「家庭成員」。目前的個人藥盒會保持開啟。':isDemo()?'隱藏後會自動切換至「'+esc(person.name)+'」的個人藥盒。':'隱藏後，家庭成員清單只會顯示個人藥盒。'
 modal('示範藥盒管理',`<div class="stack pd-sheet">
  <div class="pd-rows"><div class="pd-line"><span>${ic('Sparkles',21)}</span><div class="grow"><strong>小晴的示範藥盒</strong><small>模擬時間 12:30，沒有定時通知</small></div></div></div>
  <div class="row">${ic(hidden?'EyeOff':'Eye',21)}<b>${hidden?'已隱藏':'顯示於家庭成員清單'}</b></div>
  <p>${hint}</p>
  ${!person?button('person',ic('UserRoundPlus')+'建立個人藥盒','primary full'):hidden?button('showdemo',ic('Eye')+'復原示範藥盒','primary full'):button('hidedemo',ic('EyeOff')+'隱藏示範藥盒','primary full')}
  <div class="sep"></div>
  <h3>示範資料</h3>
  <small>小晴的練習紀錄會在重新開啟時重設。也可以現在恢復範例內容，個人資料與顯示設定都會保留。</small>
  ${button('resetdemo',ic('RotateCcw',19)+'重設示範資料','sub full')}
  ${button('settings','返回設定與資料備份','plain full')}
 </div>`,'compact')
}
async function setDemoHidden(hidden){
 if(!store.people.length)return manageDemo()
 const switching=hidden&&isDemo()
 store.prefs.hideDemo=hidden
 if(switching)store.active=demoReturn().id
 if(!await persist(false))return
 if(switching)navigate('home')
 else{closeModal();render()}
 if(hidden)toast(switching?'已隱藏小晴，切換至「'+profile.name+'」':'已隱藏小晴的示範藥盒')
 else family()
}
function resetSample(){
 const s=today()
 demo=SmartCare.demo(Rx.demo(sample(s),s),s)
}
function readDb(){return new Promise((ok,no)=>{
 const r=db.transaction('local').objectStore('local').get('family')
 r.onsuccess=()=>{const data=r.result;if(data)data.prefs={...defaults(),...Rx.presets,...data.prefs};ok(data?normalizeMembers(data):data)};r.onerror=()=>no(r.error)
})}
function writeDb(data){return new Promise((ok,no)=>{
 const tx=db.transaction('local','readwrite'),st=tx.objectStore('local'),check=st.get('family')
 let conflict=false
 check.onsuccess=()=>{
   if((check.result?.rev||0)!==data.rev){conflict=true;tx.abort();return}
   data.rev++;st.put(data,'family')
 }
 tx.oncomplete=()=>ok();tx.onabort=()=>no(Error(conflict?'conflict':'failed'))
})}
async function persist(sync=true){
 if(saving)return false
 saving=true
 try{
   if(volatile)throw Error('no db')
   const data=normalizeMembers(structuredClone(store))
   for(const p of data.people){
     for(const map of [p.fired,p.defer])for(const key of Object.keys(map))if(map[key]<Date.now()-2*86400000)delete map[key]
   }
   await writeDb(data);store=data;profile=current()
   channel?.postMessage(store.rev)
   if(sync)syncMobile()
   return true
 }catch(e){
   if(db)store=await readDb().catch(()=>null)||fresh()
   closeModal();render()
   warn(e.message==='conflict'?'另一個分頁更新了資料。已重新載入，請確認後重試。':'此裝置無法保存資料，請檢查瀏覽器權限與可用空間。變更未儲存。')
   return false
 }finally{saving=false}
}
function fresh(){return {rev:0,format:'PillDay-1',people:[],prefs:{...defaults(),...Rx.presets},active:'demo'}}
function settings(){
 modal('設定與資料備份',`<div class="stack">${button('senior',ic('Heart')+(simpleMode()?'切回一般模式':'開啟長輩模式'),'sub full')}
 <small>長輩模式會放大按鈕、依時段整理用藥，並在記為已服用前再次確認。此模式套用於整台裝置。</small>
 ${simpleMode()?'':check('large','放大文字',prefs().large)}
 ${button('family',ic('Users')+'管理家庭成員','sub full')}${button('demoManage',ic('Sparkles')+'示範藥盒管理','sub full')}
 ${button('scFamily',ic('CalendarHeart')+'家人照護與跨裝置分享','sub full')}<div class="sep"></div>
 <h3>${ic('HardDriveDownload')}裝置備份</h3>
 ${Mobile.backupLine()}
 <p>用藥、健康紀錄、相片與關懷提醒保存在此裝置。照護卡需手動分享，不會自動同步。清除網站資料或移除 App 前請先備份。</p>
 <small>備份含所有正式成員、相片與紀錄。設定密碼後以密碼加密，請自行保管密碼。</small>
 ${button('export',ic('Download')+'匯出備份','primary full','',!store.people.length)}
 ${button('import',ic('Upload')+'匯入備份','sub full')}
 <div class="sep"></div><small>藥時光 PillDay 2.3.1 · 個人用藥紀錄工具<br>請以藥袋與醫囑為準，不確定時請向醫師或藥師確認。未確認不代表未服用。</small></div>`,'compact')
}
async function download(content,name,type){
 try{
  if(native){await native.share(content,name);return true}
  const file=new Blob([content],{type}),a=document.createElement('a')
  a.href=URL.createObjectURL(file);a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000);return true
 }catch{toast('未匯出檔案，請檢查下載或分享權限')}
}
function passForm(mode){
 modal(mode==='export'?'匯出加密備份':'解鎖備份',`<form class="stack" id="passForm" data-action="${mode}">${field('備份密碼',input('pass','','type="password" required minlength="8" autocomplete="off" placeholder="至少 8 個字元"'))}${mode==='export'?field('再次輸入密碼',input('repeatPass','','type="password" required autocomplete="off"'))+'<small>密碼遺失後無法還原。個人藥盒在這台裝置上仍可直接開啟。</small>':''}${saveBtn(mode==='export'?'加密並匯出':'解鎖')}</form>`,'compact')
}
const decode=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0))
function encode(arr){let s='';for(let i=0;i<arr.length;i+=24576)s+=btoa(String.fromCharCode(...arr.slice(i,i+24576)));return s}
async function unlockBackup(mode){
 const out=mode==='export',pass=val('pass')
 if(out&&val('repeatPass')!==pass)return formError('兩次輸入的密碼不同')
 try{
  const salt=out?crypto.getRandomValues(new Uint8Array(16)):decode(restoreData.salt)
  const iv=out?crypto.getRandomValues(new Uint8Array(12)):decode(restoreData.iv)
  const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(pass),'PBKDF2',false,['deriveKey'])
  const dk=await crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:600000},key,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
  if(out){
   const raw=new TextEncoder().encode(JSON.stringify(store))
   const sealed=await crypto.subtle.encrypt({name:'AES-GCM',iv},dk,raw)
   const requested=await download(JSON.stringify({format:'PillDay.enc1',salt:encode(salt),iv:encode(iv),data:encode(new Uint8Array(sealed))}),'PillDay-'+today()+'.json','application/json')
   if(requested)Mobile.confirmBackup();else formError('未匯出，請檢查下載或分享權限')
  }else{
   const data=JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv},dk,decode(restoreData.data))))
   if(!valid(data))return formError('備份內容不完整')
   restoreData=data
   confirmUI('確認還原？','這份備份有 '+data.people.length+' 位成員。還原將取代現有所有成員、設定與紀錄，並關閉提醒。建議先匯出目前的資料。','restore','取代並還原',true)
  }
 }catch{formError(out?'無法建立備份，請確認瀏覽器支援加密。':'密碼不符或備份已損毀')}
}
function valid(data){
 const id=s=>typeof s==='string'&&/^[0-9a-f]{20}$/.test(s),time=s=>/^([01]\d|2[0-3]):[0-5]\d$/.test(s),dt=s=>/^\d{4}-\d\d-\d\d$/.test(s)&&ymd(date(s))===s
 const pos=n=>Number.isInteger(n)&&n>0&&n<=720
 const effectsOK=m=>m.sideEffects===undefined||(typeof m.sideEffects==='string'&&m.sideEffects.length<=500)
 const med=m=>validInventory(m)&&effectsOK(m)&&id(m.id)&&typeof m.name==='string'&&Object.hasOwn(kinds,m.kind)&&Object.hasOwn(modes,m.mode)&&dt(m.begin)&&(!m.end||dt(m.end))&&[m.hour,m.gap,m.on,m.off].every(pos)&&Array.isArray(m.days)&&m.slots.length&&m.slots.every(sl=>time(sl.t)&&Number.isFinite(sl.dose)&&sl.dose>0&&times.includes(sl.when))
 if(data?.format!=='PillDay-1'||!Array.isArray(data.people)||!data.people.length||!data.prefs)return false
 if(['on','vibrate','private','large','notify'].some(k=>typeof data.prefs[k]!=='boolean')||!['chime','silent','beep'].includes(data.prefs.sound))return false
 if(['refill','voice','sayNames','senior','hideDemo','demoChoiceOffered'].some(k=>data.prefs[k]!==undefined&&typeof data.prefs[k]!=='boolean'))return false
 if(data.prefs.rate!==undefined&&![0.75,0.9,1,1.15].includes(data.prefs.rate))return false
 if(data.prefs.refillTime!==undefined&&!time(data.prefs.refillTime))return false
 const debitOK=e=>!e.stockUse||(e.status==='taken'&&Number.isFinite(e.amount)&&e.amount>0&&id(e.stockUse.id)&&Number.isFinite(e.stockUse.used)&&e.stockUse.used>=0&&e.stockUse.used<=roundQty(e.amount))
 if(![0,5,10,15,30].includes(data.prefs.repeat)||![1,2,3].includes(data.prefs.maxRepeat)||![5,10,15,30].includes(data.prefs.snooze))return false
 if(!Rx.validFamily(data))return false
 if((data.familyAlarms!==undefined||data.people.some(p=>p.health!==undefined))&&!SmartCare.valid(data))return false
 return data.people.every(p=>id(p.id)&&typeof p.name==='string'&&p.name.length>0&&Array.isArray(p.meds)&&p.logs&&typeof p.logs==='object'&&p.meds.every(m=>med(m)&&(!m.photo||/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(m.photo))&&m.versions.every(v=>med(v)&&dt(v.until)))&&Object.values(p.logs).every(e=>debitOK(e)&&effectsOK(e)&&typeof e.name==='string'&&Number.isFinite(e.dose)&&e.dose>0&&dt(e.s)&&time(e.time)&&['taken','skip','unknown'].includes(e.status)&&id(e.id)&&e.key.startsWith(e.id+'_'+e.s+'_')&&Number.isFinite(e.at)&&(e.status!=='taken'||time(e.actual))))
}
async function importBackup(f){
 if(!f)return
 try{
  if(f.size>240000000)throw Error()
  const json=JSON.parse(await f.text())
  if(json.format!=='PillDay.enc1'||!json.data||!json.salt||!json.iv)throw Error()
  restoreData=json;passForm('import')
 }catch{toast('請選取 240 MB 以下的藥時光備份檔')}
}
async function act(cmd){
 if(saving)return
 const [a,k,x]=cmd.split(':'),med=()=>profile.meds.find(m=>m.id===k)
 if(a==='mobile')return Mobile.act(k,x)
 if(a.startsWith('scan'))return scanAction(a)
 if(a.startsWith('sc'))return smartAct(a,k)
 if(a.startsWith('rx'))return rxAct(a,k,x)
 switch(a){
 case 'go':navigate(k);break
 case 'senior':await toggleSenior();break
 case 'verify':verifyDose(getEntry(k));break
 case 'stock':case 'count':stockForm(k,a==='count'?'count':'refill');break
 case 'low':replenishList();break
 case 'lowperson':if(store.people.some(p=>p.id===k)){
   store.active=k;if(await persist()){navigate('box');replenishList(true)}
 }break
 case 'speak':reading?cancelVoice():say(voiceText(null,prefs(),true));break
 case 'readtoday':readToday();break
 case 'readalarm':if(runningAlert)reading?cancelVoice():say(voiceText(runningAlert,prefs(),testing));break
 case 'close':closeModal();break
 case 'settings':settings();break
 case 'family':family();break
 case 'start':store.people.length?family():personForm();break
 case 'person':personForm(k);break
 case 'switch':{
  if(k==='demo'){
   if(store.prefs.hideDemo)return family()
   if(!isDemo())store.demoReturnId=profile.id
  }else if(!store.people.some(p=>p.id===k))return family()
  store.active=k
  if(await persist())navigate('home')
  break
 }
 case 'demoManage':return manageDemo()
 case 'hidedemo':return setDemoHidden(true)
 case 'showdemo':return setDemoHidden(false)
 case 'resetdemo':return confirmUI('重設小晴的示範資料？','小晴的練習內容將恢復為原始範例。個人藥盒、提醒與顯示設定都不會改變。','resetSample','確認重設')
 case 'resetSample':{
  resetSample()
  if(isDemo())navigate('home')
  else{closeModal();render()}
  toast('已重設小晴的示範資料')
  break
 }
 case 'deleteperson':confirmUI('刪除家庭成員？','將刪除「'+esc(store.people.find(p=>p.id===k)?.name)+'」的全部藥物與服藥紀錄。刪除後只能從舊備份還原。'+(store.people.length===1?'這是最後一個個人藥盒，刪除後會重新顯示小晴的示範藥盒。':''),'delperson:'+k,'確認刪除',true);break
 case 'delperson':{
  if(!store.people.some(p=>p.id===k))return
  store.people=store.people.filter(p=>p.id!==k)
  if(await persist()){
   if(!store.people.length)resetSample()
   navigate('home')
  }
  break
 }
 case 'date':screenDay=k;month=k.slice(0,7);filter='all';render();if(innerWidth<=800&&page==='records')$('.left').scrollIntoView({block:'start'});break
 case 'today':screenDay=today();month=screenDay.slice(0,7);filter='all';render();break
 case 'chooseDay':modal('選擇日期',`<form id="dayForm" class="stack">${field('日期',input('date',screenDay,'type="date" min="1900-01-01" max="2200-12-31" required'))}${saveBtn('查看時程')}</form>`,'compact');break
 case 'next':case 'prev':{const d=date(month+'-01');d.setMonth(d.getMonth()+(a==='next'?1:-1));month=ymd(d).slice(0,7);render();break}
 case 'resetfilter':filter='all';render();break
 case 'range':range=range===7?30:7;render();break
 case 'active':case 'archive':boxTab=a;render();break
 case 'new':medForm();break
 case 'edit':medForm(k);break
 case 'rmphoto':draft.photo='';$('#photo').value='';previewMed();break
 case 'addslot':case 'delslot':{
  const sl=readSlots()
  if(a==='addslot'){if(sl.length>=24)return toast('最多可設定 24 個時段')
   const t=['08:00','12:30','18:30','21:30',...Array.from({length:24},(_,i)=>pad(i)+':00')].find(t=>!sl.some(q=>q.t===t))
   sl.push({t,dose:1,when:({'08:00':'早餐後','12:30':'午餐後','18:30':'晚餐後','21:30':'睡前'})[t]||'不限'})
  }else sl.splice(+k,1)
  draft.slots=sl;slotSection();break
 }
 case 'pause':confirmUI(med().paused?'恢復用藥計畫？':'停用藥物？',esc(med().name)+' 的過去紀錄會保留。請依照醫囑變更服藥計畫。'+(!med().paused&&Rx.owner(profile,k)?'停用後，請在慢箋管理重新核對這項藥品。':''),'toggle:'+k,med().paused?'恢復':'停用');break
 case 'toggle':change(med(),{paused:!med().paused},today());removeDefer(profile,k);boxTab=med().paused?'archive':'active';if(await persist()){closeModal();render()}break
 case 'remove':confirmUI('刪除藥物？','將刪除藥物、相片和未填寫的排程，已完成的歷史紀錄會保留。'+(Rx.owner(profile,k)?'這項藥品仍在使用中的慢箋內。刪除後，需編輯慢箋重新關聯才能入庫。':''),'drop:'+k,'刪除藥物',true);break
 case 'drop':Chronic.retire(profile,med());profile.meds=profile.meds.filter(m=>m.id!==k);if(await persist()){closeModal();render()}break
 case 'event':eventForm(getEntry(k));break
 case 'take':await record(getEntry(k),'taken',true);break
 case 'prn':eventForm(eventOf(med(),screenDay,{...med().slots[0],t:screenDay===today()?hm(new Date(now())):'12:00'},true));break
 case 'unknown':case 'skip':case 'undo':await record(slotEvent,a);break
 case 'post':postpone([k]);break
 case 'postgroup':{const t=k+':'+x;const keys=entries(profile,screenDay).filter(e=>e.time===t&&e.alarm&&['due','late'].includes(status(e)[0])).map(e=>e.key);keys.length?postpone(keys):toast('此時段未加入提醒排程');break}
 case 'later':await deferItems(x.split(',').map(key=>({pid:profile.id,key})),+k);break
 case 'test':unlock();showAlarm({items:[]},true);break
 case 'mute':stopRing();break
 case 'review':{const item=runningAlert.items[0],dueAt=runningAlert.at,kind=runningAlert.kind,refill=kind==='refill';stopRing();if(kind==='family')return familyHome(dueAt);store.active=item.pid;if(await persist()){if(Rx.titles[kind])return rxOpenAlert({...item,kind});navigate(refill?'box':'home',item.key.split('_')[1]);if(refill)replenishList(true)}break}
 case 'ringdefer':{const items=runningAlert.items;stopRing();await deferItems(items,prefs().snooze);break}
 case 'install':if(installEvent){await installEvent.prompt();installEvent=null;render()}break
 case 'exact':await native.exact();syncMobile();break
 case 'ics':return Mobile.act('calendar')
 case 'export':passForm('export');break
 case 'import':$('#import').value='';$('#import').click();break
 case 'restore':{
  const freshData=restoreData;if(!valid(freshData))return
  freshData.rev=store.rev;freshData.active=freshData.people[0].id
  freshData.prefs={...defaults(),...Rx.presets,...freshData.prefs,on:false,notify:false}
  for(const p of freshData.people){p.fired={};p.defer={}}
  store=freshData;restoreData=null;if(await persist()){Mobile.afterRestore();navigate('home');toast('已還原，請重新設定提醒')}break
 }
 }
}
document.addEventListener('click',ev=>{
 const b=ev.target.closest('button[data-do]');if(!b||b.disabled)return
 if(prefs().on)unlock()
 if(b.dataset.do==='rxchoose')return rxPlaceUpdate(b.form,b.dataset.name)
 act(b.dataset.do).catch(err=>{console.error(err);toast('操作未完成，請重新確認設定')})
})
document.addEventListener('input',ev=>{if(ev.target.closest('#stockForm'))stockPreview()
 const f=ev.target.closest('#eventForm')
 if(f?.dataset.review){
  delete f.dataset.review
  f.querySelector('button[type="submit"]').textContent=slotEvent.status==='taken'?'更正已服紀錄':'記為已服用'
  f.querySelector('.formerr').textContent=''
 }})
document.addEventListener('change',ev=>{
 const t=ev.target
 if(t.id==='filter'){filter=t.value;render()}
 if(t.id==='import')importBackup(t.files[0])
 if(t.id==='photo')photoFile(t.files[0])
 if(t.closest('#medForm')){
  if(t.name==='mode'){draft.slots=readSlots();modeSection()}
  if(t.name==='kind'){
   const u={pack:'包',round:'錠',capsule:'粒',drop:'滴',bottle:'mL',oval:'錠',tube:'次'}
   if(u[t.value])$('#medForm [name=unit]').value=u[t.value]
   if(['tube','drop'].includes(t.value))$('#medForm [name=way]').value=t.value==='tube'?'外用':'滴眼'
  }
  if(['kind','color','color2'].includes(t.name))previewMed()
  if(['trackStock','unit','kind'].includes(t.name))updateStockFields()
 }else if(t.name==='large'||(page==='alerts'&&t.closest('main')&&t.name))changePref(t)
})
document.addEventListener('submit',async ev=>{
 ev.preventDefault();let f=ev.target
 if(saving)return
 const rxSubmit={scRecord:smartSave,scWrite:familySubmit,scRead:familySubmit,rxForm:rxSave,rxGet:rxPost,rxPlaces:rxPlaceSave,rxPastPlace:rxPastPlaceSave}
 if(Object.hasOwn(rxSubmit,f.id)){
  if(profile.id!==modalPerson)return formError('成員已變更，請重新開啟。')
  try{await rxSubmit[f.id](f)}catch(err){formError(err.message)}
  return
 }
 if(f.id==='stockForm')return saveStockForm(f)
 if(f.id==='medForm')return saveMed(f)
 if(f.id==='eventForm')return record(slotEvent,'taken')
 if(f.id==='passForm')return unlockBackup(f.dataset.action)
 if(f.id==='dayForm'){screenDay=val('date');month=screenDay.slice(0,7);closeModal();render();return}
 if(f.id==='personForm'){
  const name=val('name').trim(),color=+val('color'),old=store.people.find(p=>p.id===f.dataset.id)
  if(!name||store.people.some(p=>p.name===name&&p!==old))return formError('請輸入不重複的成員名稱')
  const first=!old&&addPersonal(newPerson(name,color))
  if(old)Object.assign(old,{name,color})
  if(await persist()){
   navigate('home')
   if(first)askAboutDemo()
   else toast(old?'已更新成員':'已建立 '+name+' 的藥盒')
  }
 }
})
$('#modal').addEventListener('cancel',e=>{e.preventDefault();closeModal()})
$('#alarm').addEventListener('cancel',e=>{e.preventDefault();stopRing()})
let openedFromAlert
function openNotification(info){
 if(!info?.pid)return
 if(!profile||saving){openedFromAlert=info;return}
 if(info.kind==='family'){if(!$('#modal').open)familyHome(Number(info.at));return}
 const person=store.people.find(p=>p.id===info.pid)
 if(!person||$('#modal').open)return
 store.active=person.id
 if(Rx.titles[info.kind])return rxOpenAlert(info)
 if(info.refill){navigate('box');if(store.people.some(p=>lowMeds(p,today()).length))replenishList(true);return}
 navigate('home',/^\d{4}-\d{2}-\d{2}$/.test(info.day)?info.day:today())
}
window.addEventListener('pillday-open',ev=>openNotification(ev.detail))
async function boot(){
 resetSample()
 try{
  db=await openDb();store=await readDb()||fresh()
 }catch{volatile=true;store=fresh();warn('無法使用本機儲存，請開啟瀏覽器的網站資料權限。此時請勿輸入個人資料。')}
 if('BroadcastChannel' in window){
  channel=new BroadcastChannel('pillday-events')
  channel.onmessage=async ev=>{
   if(ev.data<=store.rev||saving||!db)return
   const data=await readDb();if(data.rev<=store.rev)return
   if($('#modal').open){if(JSON.stringify(data.familyAlarms)!==JSON.stringify(store.familyAlarms)||data.active!==store.active||data.prefs.hideDemo!==store.prefs.hideDemo||JSON.stringify(data.people.map(p=>[p.id,p.name,p.logs,p.meds,p.rx,p.pharmacies,p.pastStock,p.health]))!==JSON.stringify(store.people.map(p=>[p.id,p.name,p.logs,p.meds,p.rx,p.pharmacies,p.pastStock,p.health]))){warn('其他分頁已變更紀錄。請關閉此視窗並重新整理，避免覆蓋。');return}}
   store=data;render()
  }
 }
 profile=current();render();if(openedFromAlert)openNotification(openedFromAlert);setupOffline();syncMobile();tick();setInterval(tick,8000)
}
boot().catch(()=>warn('開啟藥盒失敗，請重新整理。'))

