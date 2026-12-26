'use strict'
// Device preferences are local to this installation. No health records in the PWA cache.
const Mobile=(()=>{
 const VERSION='2.3.1',key='pillday.device.v1',periods=[0,7,14,30],ranges=[7,14,30]
 const platform=(ua,touch=0)=>/iPhone|iPad|iPod/i.test(ua)||(/Macintosh/i.test(ua)&&touch>1)?'iOS':/Android/i.test(ua)?'Android':'電腦'
 const device=()=>platform(navigator.userAgent,navigator.maxTouchPoints)
 const standalone=()=>!!(native||navigator.standalone||window.matchMedia?.('(display-mode: standalone)').matches)
 const btn=(key,label,cls='sub',disabled=false)=>button('mobile:'+key,label,cls,'',disabled)
 const future=(a,b)=>a.split('.').reduce((n,v,i)=>n||Number(v)-Number(b.split('.')[i]),0)>0
 const dateText=t=>ymd(new Date(t))+' '+hm(new Date(t))
 const validDate=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&ymd(date(v))===v
 function read(){
  try{
   const v=JSON.parse(localStorage.getItem(key)||'{}')
   return {period:periods.includes(v.period)?v.period:0,last:validDate(v.last)?v.last:'',
    snooze:validDate(v.snooze)?v.snooze:'',hide:v.hide===true,
    calendars:v.calendars&&typeof v.calendars==='object'&&!Array.isArray(v.calendars)?v.calendars:{}}
  }catch{return {period:0,calendars:{}}}
 }
 function write(patch){
  try{localStorage.setItem(key,JSON.stringify({...read(),...patch}));return true}
  catch{toast('無法儲存裝置偏好，請檢查網站儲存權限');return false}
 }
 function backupState(v,s){
  const next=v.last&&v.last<=s?day(v.last,v.period):s
  const due=v.period>0&&s>=next
  return {next,due,show:due&&(!v.snooze||s>=v.snooze)}
 }
 function backupLabel(v){
  const state=backupState(v,today())
  if(!v.period)return '未設定週期'
  if(state.show)return '等待備份'
  return '下次 '+(state.due?v.snooze:state.next).slice(5)
 }
 const row=(icon,title,detail,tone='')=>`<div class="pd-line ${tone}"><span>${ic(icon,20)}</span><div><strong>${title}</strong><small>${esc(detail)}</small></div></div>`
 function sheet(title,html){
  modal(title,`<div class="pd-sheet stack">${html}</div>`,'compact')
  if(!$('#modal [data-do="close"].full'))$('.inside').insertAdjacentHTML('beforeend',button('close','完成','pd-done sub full'))
 }
 const selectBar=(id,values,chosen)=>`<div class="pd-options">${values.map(n=>`<button type="button" data-do="mobile:${id}:${n}" aria-pressed="${chosen===n}">${n?n+' 天':'關閉'}</button>`).join('')}</div>`
 let audit=null,working=false,error='',latest='',message='',approved=false,activated=false,hidden=false
 let downloadBusy=false,lastCheck=0
 const offlineLabel=()=>native?'內建應用程式':working?'正在檢查…':error?'請檢查快取':!audit?'尚未確認':audit.app?'尚缺 '+audit.app+' 個檔案':audit.ocr?'介面已備妥':'離線已備妥'
 function hub(){
  const tile=(action,icon,label,sub)=>btn(action,`<span>${ic(icon,23)}</span><div><b>${label}</b><small>${esc(sub)}</small></div>`,'pd-tile')
  return `<section class="pd-hub" aria-label="裝置與提醒">
  ${tile('device','Smartphone',native?'裝置資訊':'安裝與離線',latest?'有新版可用':offlineLabel())}
  ${tile('check','BellRing','提醒自測',prefs().on?(native?'本機通知':'限前景響鈴'):'提醒已關閉')}
  ${tile('calendar','CalendarPlus','行事曆提醒',isDemo()?'需個人藥盒':calendarLabel())}
  ${tile('backup','HardDriveDownload','備份提醒',backupLabel(read()))}</section>`
 }
 function strip(){
  if(!store||!profile)return ''
  const v=read()
  const line=(action,icon,title,label,hide)=>`<div class="pd-strip">${btn(action,ic(icon,21)+`<strong>${title}</strong><span>${label}</span>`,'pd-action')}${hide?button('mobile:'+hide,ic('X',18),'iconbtn','關閉提示'):''}</div>`
  if(latest&&!hidden)return line('device','RotateCcw',latest==='新版本'?'有新版本可用':'可更新至 '+latest,'查看更新','later')
  if(page!=='home'||screenDay!==today())return ''
  if(!isDemo()&&backupState(v,today()).show)return line('backup','HardDriveDownload','藥盒該備份了','查看','snooze')
  if(!simpleMode()&&!standalone()&&!v.hide&&device()!=='電腦')return line('device','Smartphone','把藥時光放到主畫面','看步驟','hide')
  return ''
 }
 function mount(){
  for(const b of $$('#bottom button.selected,#head nav button.selected'))b.setAttribute('aria-current','page')
  const main=$('#main')
  const due=main.querySelector('.slot.current')
  const title=main.querySelector('.sectiontitle')
  if(page==='home'&&screenDay===today()&&due&&title&&!simpleMode()&&due!==main.querySelector('.slot')){
   title.insertAdjacentHTML('afterend',btn('focus',ic('Clock',18)+'跳到待確認時段','pd-jump full sub'))
  }
  main.insertAdjacentHTML('afterbegin','<div id="pdHints">'+strip()+'</div>')
 }
 function refresh(){
  if(!store||!profile)return
  const hints=$('#pdHints'),panel=$('.pd-hub')
  if(hints)hints.innerHTML=strip()
  if(panel)panel.outerHTML=hub()
  const d=$('#pdDevice')
  if(d)d.innerHTML=deviceBody()
 }
 function steps(){
  if(native)return row('Smartphone','手機 App','這個版本已包含離線資源。更新請使用新版安裝檔。')
  if(standalone())return row('CircleCheck','已從主畫面開啟','網頁鬧鐘仍需保持在前景。')
  const how=device()==='iOS'?['用 Safari 開啟目前這個網址。','點「分享」，選「加入主畫面」。','若有「作為網頁 App 開啟」請開啟，再點「加入」。']:
    device()==='Android'?['用 Chrome 開啟目前這個網址。','點右上角選單，選「加到主畫面」或「安裝應用程式」。','確認安裝，再從主畫面開啟。']:
    ['使用支援安裝的瀏覽器。','在網址列或瀏覽器選單選「安裝」。沒有安裝選項時，可先加入書籤。']
  return `<h3>加入主畫面</h3><ol class="pd-steps">${how.map(t=>'<li>'+t+'</li>').join('')}</ol>
  ${installEvent?btn('install',ic('Download')+'安裝藥時光','primary full'):''}
  <small>加入主畫面不會啟用背景鬧鐘。建議先匯出備份，從新圖示開啟後確認成員與紀錄。</small>`
 }
 function deviceBody(){
  const a=audit,pending=!!swReg?.waiting
  const title=pending?'更新已下載':latest&&latest!=='新版本'?'發現新版 '+latest:'版本 '+VERSION
  return `<div class="pd-cover"><div><small>藥時光 · V${VERSION}</small><h3>${device()} · ${native?'手機版':standalone()?'主畫面版':'瀏覽器版'}</h3><small>${navigator.onLine?'裝置已連網':'目前離線'}</small></div><div class="pd-phone" aria-hidden="true"><img src="brand.svg" alt=""><i></i><i></i></div></div>
  ${steps()}${native?'':`<div class="sep"></div><h3>離線與版本</h3>
  <div class="pd-rows" role="status">
  ${row('Database','藥盒與介面',pending?'等待啟用，重新開啟後會再次檢查。':error||(a?(a.app?'缺少 '+a.app+' 個檔案':'介面檔案已齊全'):'尚未完成快取檢查'),!pending&&(error||a?.app)?'warn':'')}
  ${row('Camera','拍照辨識',pending?'啟用後會檢查辨識工具與語言檔。':a?(a.ocr?'還缺 '+a.ocr+' 個檔案，可先手動輸入':'辨識工具與語言檔已備妥'):'需先連網下載辨識工具',!pending&&a?.ocr?'warn':'')}
  ${row('RotateCcw',title,pending?'請先儲存各分頁的編輯內容，再更新並重新開啟。':working?'正在檢查，請稍候…':message||'可連網檢查更新')}
  </div>
  ${latest?btn('update','更新並重新開啟','primary full',working&&!pending):''}
  ${btn('audit','檢查離線與更新','sub full',working)}
  ${!latest&&(error||a?.app||a?.ocr)?btn('repair','補下載缺少的檔案','sub full',working):''}
  <small>離線檢查只涵蓋應用程式檔案。清除網站資料會移除藥盒，請另外保存加密備份。</small>`}`
 }
 function statusOf(v){
  if(volatile)return '無法保存藥盒，請檢查網站資料權限'
  if(!v.on)return '提醒總開關已關閉。仍可測試提示音。'
  return native?nativeState:'保持網頁在前景。切換 App、鎖屏或關閉後無法可靠提醒。'
 }
 function check(){
  const v=prefs(),permission=window.Notification?.permission
  const support=!!(window.AudioContext||window.webkitAudioContext)
  const voice=native?'請用下方按鈕確認本機中文語音':!window.speechSynthesis?'瀏覽器未提供語音功能':localVoiceIndex(window.speechSynthesis.getVoices())>=0?'已找到本機中文語音':'尚未找到本機中文語音，請試聽或安裝語音'
  const notice=!permission?'目前瀏覽器不支援通知':permission==='denied'?'瀏覽器已封鎖，請檢查網站權限':!v.notify?'未開啟瀏覽器通知':permission==='granted'?'已允許通知，仍須保持前景':'尚未允許，請在提醒設定重新開啟'
  sheet('提醒自測',`<p>${isDemo()?'小晴只供示範，沒有定時通知。':''}測試不會寫入服藥紀錄或扣除庫存。</p>
  <div class="pd-rows">${row('BellRing',v.on?'提醒已開啟':'提醒未開啟',statusOf(v),!v.on||volatile?'warn':'')}
  ${row('Volume2','提示音',!support?'裝置不支援網頁提示音':v.sound==='silent'?'目前為靜音，測試只會顯示畫面或播放已啟用的語音':'測試時請確認媒體音量與鈴聲',!support||v.sound==='silent'?'warn':'')}
  ${native?'':row('Bell','瀏覽器通知',notice,permission==='denied'?'warn':'')}
  ${row('Speaker',v.voice?'到點朗讀已開啟':'到點朗讀已關閉',voice)}
  ${row('Vibrate','震動',!navigator.vibrate?'此瀏覽器不提供震動':v.vibrate?'已開啟，請於測試時確認':'已關閉')}</div>
  ${btn('ring',ic('BellRing')+'測試提醒','primary full')}
  ${button('speak',ic('Volume2')+'試聽語音','sub full')}${voiceStatus()}
  <small>請以實際聽到的聲音為準。鎖屏時請另設手機鬧鐘，或匯出行事曆並確認通知。</small>
  ${button('go:alerts','前往提醒設定','plain full')}`)
 }
 function backupLine(){
  const v=read()
  return btn('backup',ic('CalendarCheck',19)+'備份提醒 · '+backupLabel(v),'sub full')
 }
 function backup(){
  const v=read(),state=backupState(v,today())
  sheet('備份提醒',`<div class="pd-rows">${row('ShieldCheck','加密備份',v.last?'上次確認已儲存於 '+v.last:'尚未確認儲存過備份')}
   ${row('CalendarClock','下次提醒',!v.period?'已關閉':state.show?'請在方便時備份':state.due?'暫緩至 '+v.snooze:state.next,state.show?'warn':'')}</div>
   <h3>每隔多久提醒我？</h3>${selectBar('period',periods,v.period)}
   <small>週期只在此裝置保存。到期後會在個人藥盒首頁提示，不會自動上傳或匯出。第一次開啟會立即提示備份。</small>
   ${store.people.length?button('export',ic('LockKeyhole')+'匯出加密備份','primary full'):button('family','建立個人藥盒','primary full')}
   ${state.show?btn('snooze','明天再提醒','sub full'):''}
   ${button('settings','設定與資料備份','plain full')}`)
 }
 function confirmBackup(){
  sheet('備份檔已儲存嗎？',`<p>請到下載資料夾或指定位置，確認加密 JSON 檔案已經保存。密碼請分開保管。</p>
  ${btn('saved','已確認儲存','primary full')}${button('close','尚未確認','sub full')}<small>確認後才會更新備份日期。</small>`)
 }
 function afterRestore(){
  write({last:'',snooze:'',calendars:{}})
 }

 // Keep only export metadata and a change marker. Never store names or event times here.
 function planMark(person){
  let value=0
  for(const ch of JSON.stringify(person.meds.map(m=>[m.id,m.mode,m.alarm,m.paused,m.begin,m.end,m.days,m.on,m.off,m.hour,m.gap,m.slots.map(s=>s.t)])))
   value=(Math.imul(31,value)+ch.charCodeAt(0))|0
  return value
 }
 function recent(){
  const info=read().calendars[profile.id]
  return info&&Number.isFinite(info.at)&&Number.isFinite(info.end)&&ranges.includes(info.days)?info:null
 }
 function calendarLabel(){
  const info=recent()
  if(!info)return '可選 7、14、30 天'
  if(info.end<=Date.now())return '上次匯出已到期'
  return info.mark===planMark(profile)?'上次 '+dateText(info.at).slice(5,10)+' 匯出':'計畫有變動'
 }
 function calendarPanel(){
  return `<section class="panel stack padded"><h3>${ic('CalendarPlus')}匯出行事曆提醒</h3>
   <p>將服藥時段加入手機或電腦行事曆，只顯示「請確認用藥紀錄」。</p>
   ${isDemo()?button('family','切換成員','sub'):btn('calendar',ic('CalendarDays')+'預覽及匯出','primary')}
   <small>需自行匯入並檢查通知。外部事件不會隨藥盒更動。</small></section>`
 }
 function upcoming(person,n,start){
  const local=new Date(start),end=new Date(start)
  end.setDate(end.getDate()+n)
  const events=reminderItems([person],ymd(local),n+1,{...prefs(),repeat:0},start).filter(g=>g.at<+end)
  return {end:+end,events}
 }
 function calendar(n=30){
  if(isDemo())return sheet('行事曆提醒','<p>小晴的示範時段不會加入行事曆，請先切換到個人藥盒。</p>'+button('family','切換成員','primary full'))
  const old=recent(),start=Date.now(),{end,events}=upcoming(profile,n,start)
  const more=events.length>4?'<small>另有 '+(events.length-4)+' 個時段</small>':''
  sheet('匯出行事曆提醒',`<h3>${badge()}${esc(profile.name)}的服藥時段</h3>
   ${selectBar('range',ranges,n)}
   <div class="pd-rows">${row('CalendarClock',events.length+' 個提醒時段',dateText(start)+' 至 '+dateText(end))}
    ${old?row('History',calendarLabel(),dateText(old.at)+' 已要求匯出 '+old.days+' 天。重新匯入前，先移除舊行程。','warn'):''}
   </div>
   ${events.length?`<div class="pd-times">${events.slice(0,4).map(g=>`<div><b>${dateText(g.at)}</b><span>請確認用藥紀錄</span></div>`).join('')}${more}</div>`:'<p>這段期間沒有待提醒的服藥時段。請檢查藥品排程及個別提醒開關。</p>'}
   <small>只列出已開啟個別提醒的未來服藥時段，同時段合併一次。檔案未加密，不含姓名與藥名。匯出後需自行匯入並核對通知，已服、延後或修改計畫都不會更新舊行程。</small>
   ${btn('download:'+n,ic('Download')+'匯出 .ics','primary full',!events.length)}
   ${old?btn('forget','清除本機匯出提示','plain full'):''}`)
 }
 async function exportCalendar(n){
  if(isDemo()||modalPerson!==profile.id||!ranges.includes(n)||downloadBusy)return
  const p=profile,at=Date.now(),{end,events}=upcoming(p,n,at),mark=planMark(p)
  if(!events.length)return calendar(n)
  downloadBusy=true
  try{
   const ok=await download(ics(events),'PillDay-'+today()+'-'+n+'d.ics','text/calendar;charset=utf-8')
   if(!ok)return
   const tracked=write({calendars:{...read().calendars,[p.id]:{at,end,days:n,mark}}})
   refresh()
   if(profile.id===p.id&&$('#modal [data-do="mobile:download:'+n+'"]'))
    sheet('請完成行事曆匯入',`<p>已要求匯出 ${events.length} 個時段。請開啟 .ics 檔案，匯入行事曆並確認通知。</p><small>${tracked?'已記下這次匯出時間，無法判斷是否完成匯入。':'未能保存這次的匯出時間。'}舊事件須在行事曆自行移除。</small>${button('close','知道了','primary full')}`)
  }finally{downloadBusy=false}
 }
 function inspect(worker,repair){
  return new Promise((ok,no)=>{
   const ch=new MessageChannel()
   function done(data){
    clearTimeout(timeout);ch.port1.close()
    if(!data||data.error||data.version!==VERSION||!Number.isInteger(data.app)||!Number.isInteger(data.ocr))no(Error())
    else ok(data)
   }
   const timeout=setTimeout(()=>done(null),repair?45000:5000)
   ch.port1.onmessage=e=>done(e.data)
   try{worker.postMessage({type:repair?'pillday-repair':'pillday-audit'},[ch.port2])}catch{done(null)}
  })
 }
 function waiting(){
  if(swReg?.waiting){
   if(!latest)latest='新版本'
   message='更新已下載。請先儲存各分頁的編輯內容。'
   refresh()
  }
 }
 function track(){
  const sw=swReg?.installing
  if(sw)sw.addEventListener('statechange',()=>{
   if(sw.state==='installed')setTimeout(waiting,0)
   if(sw.state==='activated'&&!working&&!approved)verify(false,false)
   if(sw.state==='redundant'){message='更新下載未完成，請重新檢查';refresh()}
  })
 }
 async function verify(repair=false,online=true){
  if(native||working)return
  working=true;error='';refresh()
  try{
   if(!swReg&&navigator.serviceWorker&&navigator.onLine){
    swReg=await navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'})
    swReg.addEventListener('updatefound',track);track()
   }
   if(!swReg)throw Error()
   if(online){
    lastCheck=Date.now()
    if(!navigator.onLine)message='離線中，連網後再檢查版本。'
    else{
     const ac=new AbortController(),timer=setTimeout(()=>ac.abort(),10000)
     try{
      const r=await fetch('./sw.js',{cache:'no-store',signal:ac.signal})
      const version=r.ok&&(await r.text()).match(/const VERSION=['"](\d+\.\d+\.\d+)['"]/)?.[1]
      if(!version)throw Error()
      if(future(version,VERSION)){
       latest=version
       message='新版已發布，正在準備更新。'
       await swReg.update()
       if(!swReg.waiting&&!swReg.installing)message='請重新開啟以載入新版本。'
      }else message=version===VERSION?'已是最新版本':'網站尚在發布，請稍後再檢查。'
     }catch{message='目前無法確認最新版本，請稍後再試。'}
     finally{clearTimeout(timer)}
    }
   }
   waiting()
   if(swReg.waiting)return
   const worker=swReg.active
   if(!worker||worker.state!=='activated'){
    audit=null;error='正在準備離線檔案，請稍後再檢查。';return
   }
   audit=await inspect(worker,repair&&!latest&&navigator.onLine)
  }catch{
   audit=null
   error=!swReg?'這裡無法啟用離線功能，請使用一般瀏覽器連網開啟。':'尚未確認離線檔案，請連網後重試。'
  }finally{working=false;refresh()}
 }
 function safeToReload(){
  return !saving&&!editing&&!runningAlert&&!downloadBusy&&!$('#modal form')&&!document.hidden
 }
 async function apply(){
  if(!safeToReload()||(working&&!swReg?.waiting)||!latest||approved)return
  if(swReg?.installing){message='更新仍在下載，請稍後再試。';refresh();return}
  if(!swReg?.waiting){
   if(activated){location.reload();return}
   if(!navigator.onLine){message='尚未下載新版，請先連網。';refresh();return}
   if(swReg?.active&&navigator.serviceWorker.controller){
    try{
     const data=await inspect(swReg.active,false)
     if(data.version===VERSION){message='更新尚未備妥，請稍後再檢查。';refresh();return}
    }catch{}
   }
   if(safeToReload())location.reload()
   return
  }
  approved=true
  swReg.waiting.postMessage({type:'pillday-activate'})
  setTimeout(()=>{if(approved){approved=false;message='請關閉其他分頁並重新檢查。';refresh()}},8000)
 }
 async function setup(){
  if(native)return
  window.addEventListener('appinstalled',()=>{installEvent=null;write({hide:true});refresh()})
  window.addEventListener('online',()=>verify())
  window.addEventListener('offline',()=>{message='離線中，連網後再檢查版本。';refresh()})
  window.addEventListener('storage',e=>{if(e.key===key)refresh()})
  document.addEventListener('visibilitychange',()=>{
   if(!document.hidden&&Date.now()-lastCheck>3600000)verify()
  })
  try{
   if(!navigator.serviceWorker)throw Error()
   navigator.serviceWorker.addEventListener('controllerchange',()=>{
    if(approved&&safeToReload())return location.reload()
    approved=false
    if(latest){activated=true;message='版本已切換，請重新開啟。';refresh()}
    else if(!working)verify(false,false)
   })
   swReg=await navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'})
   swReg.addEventListener('updatefound',track);track()
   navigator.serviceWorker.ready.then(()=>{if(!audit&&!working)verify(false,false)})
  }catch{message='無法使用離線服務。'}
  await verify()
 }
 async function act(action,arg){
  const n=Number(arg)
  switch(action){
   case 'focus':{
    const target=$('.slot.current')
    if(target){
     target.tabIndex=-1
     target.focus({preventScroll:true})
     target.scrollIntoView({block:'start'})
    }
    return
   }
   case 'device':hidden=false;sheet('安裝與離線','<div id="pdDevice" class="stack">'+deviceBody()+'</div>');if(!audit&&!working&&!native)verify();break
   case 'audit':case 'repair':return verify(action==='repair')
   case 'update':return apply()
   case 'later':hidden=true;break
   case 'install':{
    const prompt=installEvent
    if(!prompt)return refresh()
    installEvent=null
    try{await prompt.prompt();if((await prompt.userChoice).outcome==='accepted')write({hide:true})}
    catch{message='請改用瀏覽器選單加入主畫面。'}
    break
   }
   case 'hide':write({hide:true});break
   case 'check':return check()
   case 'ring':if(!runningAlert){unlock();showAlarm({items:[]},true)}return
   case 'calendar':return calendar()
   case 'range':if(ranges.includes(n))calendar(n);return
   case 'download':return exportCalendar(n)
   case 'forget':{
    const map=read().calendars;delete map[profile.id]
    write({calendars:map});calendar();break
   }
   case 'backup':return backup()
   case 'period':if(periods.includes(n)){write({period:n,snooze:''});backup()}break
   case 'saved':if(write({last:today(),snooze:''})){closeModal();toast('已記下備份日期')}break
   case 'snooze':if(write({snooze:day(today(),1)})){closeModal();toast('明天再提醒備份')}break
  }
  refresh()
 }
 return {mount,setup,refresh,act,hub,calendarPanel,backupLine,confirmBackup,afterRestore,
  platform,backupState,upcoming,planMark,future,inspect}
})()
