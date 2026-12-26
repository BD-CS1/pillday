'use strict';
const native=window.PillNative
let ctx,ringTimer,lastBeat=Date.now()-61000,runningAlert=null,testing=false,swReg,waitingAlarm=[],syncQueue=Promise.resolve(),nativeState='尚未排程',installEvent
function alertsPage(){
 const a=prefs()
 return `<div class="pagetitle spread"><h1>提醒設定</h1>${button('test',ic('Volume2')+'測試提醒','sub')}</div><div class="layout"><section class="panel padded stack">
 <div class="row"><span class="tile sand">${ic('BellRing',22)}</span><div><h3>用藥提醒</h3><small>這台裝置上的所有成員共用，示範藥盒除外。</small></div></div>
 ${check('on',native?'開啟本機通知':'開啟網頁鬧鐘',a.on)}
 <div class="note">${native?`<strong id="nativeState">${esc(nativeState)}</strong><br>本機通知依裝置權限與音量設定送達。請定期開啟以更新最近 48 則排程。`:'網頁開啟且在前景時可響鈴。鎖定螢幕、切到背景或關閉頁面後可能無法提醒，請另設手機鬧鐘。'}</div>
 ${!native?check('notify','允許瀏覽器通知',a.notify):native.android?button('exact','檢查精確提醒權限','sub'):''}
 ${check('private','鎖定畫面隱藏姓名和藥名',a.private)}
 <div class="sep"></div><h3>響鈴與延後</h3>
 <div class="fields">${field('前景提示音',select('sound',{chime:'輕柔叮咚',beep:'明亮短音',silent:'靜音'},a.sound))}${field('預設延後時間',select('snooze',{'5':'5 分鐘','10':'10 分鐘','15':'15 分鐘','30':'30 分鐘'},String(a.snooze)))}
 ${field('未確認時重複提醒',select('repeat',{'0':'不重複','5':'每 5 分鐘','10':'每 10 分鐘','15':'每 15 分鐘','30':'每 30 分鐘'},String(a.repeat)))}${a.repeat?field('最多追加提醒',select('maxRepeat',{'1':'1 次','2':'2 次','3':'3 次'},String(a.maxRepeat))):''}</div>
 ${check('vibrate','前景震動（支援的裝置）',a.vibrate)}
 <small>設定會自動儲存。略過、已服或不確定的紀錄不會再次響鈴。延後不會改動用藥計畫。</small>
 ${rxSettings()}<div class="sep"></div>${button('scFamily',ic('CalendarHeart')+'家人關懷提醒','sub full')}<small>可開啟家人分享的加密照護卡，加入或移除關懷提醒。</small></section><aside>${careSettings()}<section class="panel padded stack"><h3>${ic('CalendarPlus')}匯出行事曆提醒</h3>
 <p>將未來 30 天的排程加入手機或電腦行事曆，以「請確認用藥紀錄」顯示，不含姓名及藥名。</p>
 <div class="hint">${ic('UserRound',17)}${isDemo()?'請先切換到個人藥盒':esc(profile.name)}</div>
 ${isDemo()?button('family','切換成員','sub'):button('ics',ic('Download',17)+'匯出 .ics','primary')}
 <small>需自行匯入並檢查行事曆通知。匯出後不會同步變更，重新匯入前請先移除舊行程。</small></section>
 <section class="panel padded stack"><h3>${ic('Smartphone')}加入主畫面</h3><p>${native?'目前為手機 App 版本。':'在 iPhone 使用 Safari 的分享選單，或在 Android 瀏覽器選單中選擇「加入主畫面」。'}</p>${installEvent?button('install','安裝到裝置','sub'):''}${!native?'<small id="offlinestate">'+(swReg?.active?'離線快取已啟用':'離線快取尚未確認')+'</small>':''}</section></aside></div>`
}
window.addEventListener('pointerdown',()=>{if(store&&prefs().on)unlock()},{passive:true})
function unlock(){
 if(!window.AudioContext&&!window.webkitAudioContext)return
 try{ctx??=new (window.AudioContext||window.webkitAudioContext)();if(ctx.state==='suspended')ctx.resume().catch(()=>{})}catch{}
}
function tone(){
 const a=prefs()
 if(a.vibrate&&navigator.vibrate)navigator.vibrate([180,120,180])
 if(!ctx||a.sound==='silent')return
 const play=(t,hz,len)=>{
   const osc=ctx.createOscillator(),gain=ctx.createGain()
   osc.type='sine';osc.frequency.value=hz
   gain.gain.setValueAtTime(.0001,t);gain.gain.exponentialRampToValueAtTime(.2,t+.02);gain.gain.exponentialRampToValueAtTime(.0001,t+len)
   osc.connect(gain).connect(ctx.destination);osc.start(t);osc.stop(t+len+.03)
 }
 const t=ctx.currentTime
 if(a.sound==='chime'){play(t,780,.68);play(t+.3,620,.85)}else{for(let i=0;i<3;i++)play(t+i*.23,1000,.18)}
}
function stopRing(){
 cancelVoice()
 clearInterval(ringTimer);ringTimer=null
 if(navigator.vibrate)navigator.vibrate(0)
 $('#alarm').close();runningAlert=null;testing=false
 if(waitingAlarm.length)setTimeout(()=>{while(!runningAlert&&waitingAlarm.length)showAlarm(waitingAlarm.shift())},250)
}
function showAlarm(group,test=false){
 if(runningAlert){if(!test)waitingAlarm.push(group);return}
 const family=group.kind==='family',refill=group.kind==='refill',rxTitle=family?'家人關懷提醒':Rx.titles[group.kind]
 if(!test){
  if(family){
   group.items=group.items.filter(x=>store.familyAlarms?.some(a=>a.id===x.pid&&a.times.includes(x.at)))
  }else if(rxTitle){
   group.items=group.items.filter(x=>{
    const p=store.people.find(p=>p.id===x.pid)
    return p&&Rx.tasks(p,today(),prefs()).some(t=>t.kind===group.kind&&t.rid===x.rid&&t.index===x.index)
   })
  }else if(refill){
   if(!prefs().refill)return
   group.items=group.items.filter(x=>{const p=store.people.find(p=>p.id===x.pid);return p&&lowMeds(p,today()).some(m=>m.id===x.mid)})
  }else group.items=group.items.filter(x=>{const p=store.people.find(p=>p.id===x.pid);return p&&!p.logs[x.key]&&(!p.defer[x.key]||p.defer[x.key]<=Date.now())})
  if(!group.items.length||!prefs().on)return
 }
 runningAlert=group;testing=test
 const title=test?'測試提醒':rxTitle?rxTitle:refill?'補藥提醒':'用藥時間到了'
 const msg=test?'這是響鈴測試，不會新增服藥紀錄。':family?'請聯絡家人確認近況，未記錄不代表未服用。':prefs().private?rxTitle?(group.kind==='forecast'?'請查看庫存總覽':'請查看慢箋資訊'):'有 '+group.items.length+(refill?' 項庫存偏低':' 項用藥待確認'):group.items.map(o=>o.person+' · '+o.name+(rxTitle?' · '+o.label:'')).join('、')
 $('#alarm').innerHTML=`<div class="ring"><span class="tile sand">${ic('BellRing',32)}</span><h2 id="alarm-title">${title}</h2><strong>${hm(new Date())}</strong><p>${esc(msg)}</p>${test?'':family?button('review','查看關懷提醒','primary full'):rxTitle?button('review',group.kind==='forecast'?'查看庫存總覽':'查看慢箋資訊','primary rxprimary full'):refill?button('review','查看補藥清單','primary full'):button('review','查看用藥','primary full')+button('ringdefer',prefs().snooze+' 分鐘後再提醒','sub full')}${voiceStatus()}${prefs().voice?button('readalarm',ic('Volume2')+'重播語音','sub'):''}${button('mute',test?'結束測試':refill||rxTitle?'關閉提醒':'關閉鈴聲，不記錄服用','plain')}</div>`
 cancelVoice();$('#alarm').showModal();tone()
 if(prefs().voice)say(voiceText(group,prefs(),test))
 let n=0;ringTimer=setInterval(()=>{if(++n>=(test?2:7))clearInterval(ringTimer);else if(!reading)tone()},3500)
 if(test&&native)native.test().catch(()=>toast('請先允許通知'))
 if(!native&&prefs().notify&&window.Notification?.permission==='granted'){
  const nopts={body:msg,tag:'pillday',icon:'icon-192.png',silent:true}
  try{if(swReg?.active)swReg.showNotification(title,nopts).catch(()=>toast('瀏覽器通知未送出'));else new Notification(title,nopts)}catch{}
 }
}
function syncMobile(){
 if(!native)return
 syncQueue=syncQueue.then(async()=>{
  const o=prefs(),from=Date.now()+1000
  const groups=o.on?[...reminderItems(store.people,today(),60,o,from),...refillGroups(store.people,today(),60,o,from),...Rx.alerts(store.people,today(),60,o,from),...SmartCare.alarms(store,from)].sort((a,b)=>a.at-b.at).slice(0,48):[]
  nativeState=await native.update(groups,o)
 }).catch(()=>{nativeState='通知排程失敗，請檢查權限並另設鬧鐘'}).finally(()=>{if($('#nativeState'))$('#nativeState').textContent=nativeState})
}
async function changePref(target){
 const key=target.name,a=prefs(),value=target.type==='checkbox'?target.checked:['sound','refillTime','rxTime'].includes(key)?target.value:Number(target.value)
 if(['refillTime','rxTime'].includes(key)&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(value)){target.value=a[key];return toast('請填寫提醒時間')}
 if(!Object.hasOwn(a,key))return
 if(key==='notify'&&value){
   try{if(!window.Notification||await Notification.requestPermission()!=='granted')throw Error()}catch{target.checked=false;return toast('目前無通知權限，請檢查瀏覽器設定')}
 }
 if(key==='on'&&value){unlock();lastBeat=Date.now()-60000
  if(native&&!(await native.allow().catch(()=>false))){target.checked=false;return toast('無法啟用，請先允許通知')}
 }
 if(key==='private'&&value)a.sayNames=false
 if(['on','voice','private','rate','sayNames'].includes(key))cancelVoice()
 a[key]=value
 if(key==='on'&&!value){waitingAlarm=[];for(const p of store.people)p.defer={}}
 if(key==='sound')tone()
 if(await persist()){render();toast('已更新設定')}
}
function postpone(keys){
 if(isDemo())return deferChoice(keys)
 if(!prefs().on)return confirmUI('提醒尚未開啟','請先在提醒設定中啟用，再設定延後時間。','go:alerts','前往提醒設定')
 deferChoice(keys)
}
function deferChoice(keys){
 modal('稍後提醒',`<div class="stack"><p>只延後這 ${keys.length} 項的提醒，原訂服用時間不變。</p>${[5,10,15,30].map(i=>button('later:'+i+':'+keys.join(','),i+' 分鐘後 · '+hm(new Date(now()+i*60000)),prefs().snooze===i?'primary':'sub')).join('')}<small>${isDemo()?'示範藥盒只模擬變更，不會響鈴。':native?'請確認本機通知權限已開啟。':'請保持網頁在前景。'}</small></div>`,'compact')
}
async function deferItems(items,minutes){
 for(const it of items){
   const p=it.pid==='demo'?demo:store.people.find(x=>x.id===it.pid)
   if(p&&!p.logs[it.key]){p.defer[it.key]=(it.pid==='demo'?stamp(today(),'12:30'):Date.now())+minutes*60000;delete p.fired[it.key]}
 }
 if(await persist()){closeModal();render();toast((isDemo()?'示範 · ':'')+minutes+' 分鐘後再提醒')}
}
let lastMinute=-1
async function tick(){
 if(!store||saving||!profile)return
 const time=Date.now(),s=today()
 if(s!==clockDay){
  if(screenDay===clockDay){screenDay=s;month=s.slice(0,7)}
  clockDay=s;demo=SmartCare.demo(Rx.demo(sample(s),s),s);syncMobile()
 }
 if(Math.floor(time/60000)!==lastMinute){
  lastMinute=Math.floor(time/60000)
  if(page==='home'||page==='records'||page==='box'&&boxView!=='meds')render()
 }
 if(!prefs().on||volatile||time-lastBeat<0){lastBeat=time;return}
 if(document.hidden)return
 const start=Math.max(lastBeat,time-300000)
 const due=reminderItems(store.people,s,1,prefs(),start).filter(g=>g.at<=time)
 const familyDue=store.familyAlarms?.length?SmartCare.alarms(store,start,time):[]
 for(const g of familyDue)for(const x of g.items)store.familyAlarms.find(a=>a.id===x.pid).last=g.at
 const rxDue=Rx.alerts(store.people,s,1,prefs(),start).filter(g=>g.at<=time)
 for(const g of rxDue)for(const x of g.items)store.people.find(p=>p.id===x.pid).fired[x.key]=g.at
 const restock=refillGroups(store.people,s,1,prefs(),start).find(g=>g.at<=time)
 if(restock)for(const x of restock.items)store.people.find(p=>p.id===x.pid).fired[x.key]=restock.at
 lastBeat=time
 let items=[]
 for(const group of due){
  for(const item of group.items){
   const p=store.people.find(p=>p.id===item.pid)
   if((p.fired[item.key]||0)>=item.at)continue
   p.fired[item.key]=item.at
   if(!items.some(x=>x.key===item.key))items.push(item)
  }
 }
 if((items.length||restock||rxDue.length||familyDue.length)&&await persist(false)){
  if(items.length)showAlarm({items,at:time})
  if(restock)showAlarm(restock)
  for(const g of rxDue)showAlarm(g)
  for(const g of familyDue)showAlarm(g)
 }
}
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEvent=e})
document.addEventListener('visibilitychange',()=>{if(!document.hidden){tick();syncMobile()}else if(reading)cancelVoice()})
async function setupOffline(){
 if(native||!('serviceWorker' in navigator))return
 try{swReg=await navigator.serviceWorker.register('./sw.js');await navigator.serviceWorker.ready;if($('#offlinestate'))$('#offlinestate').textContent='離線快取已啟用'}catch{}
}
