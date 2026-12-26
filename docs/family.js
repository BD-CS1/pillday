'use strict'
let openedCareCard=null
function familyHome(dueAt=0){
 openedCareCard=null
 const items=(store.familyAlarms||[]).slice().sort((a,b)=>Number(b.times.includes(dueAt))-Number(a.times.includes(dueAt))||b.made-a.made)
 modal('家人照護',`<div class="stack">${scMember()}
 <div class="scIntro">${ic('ShieldCheck',29)}<div><b>用加密照護卡分享近況</b><p>選擇要分享的資料，將檔案和密碼分開交給家人。家人可在另一台裝置檢視，也能設定關懷提醒。</p></div></div>
 <div class="scTools">${button('scShare',ic('LockKeyhole',19)+'建立照護卡','primary')}${button('scRead',ic('FileUp',19)+'開啟照護卡','sub')}</div>
 <small>照護卡可由家人使用瀏覽器離線開啟，不需登入你的帳戶。資料採單次分享，後續異動須重新送出。只開啟信任來源的檔案。</small>
 <div class="spread wraprow"><h3>${ic('CalendarHeart')}這台裝置的關懷提醒</h3>${button('go:alerts',prefs().on?'提醒已開啟':'開啟提醒設定','plain')}</div>
 <small>家人關懷與個人用藥分開處理。裝置上的成員都能看到提醒稱呼與時段。${native?'依手機通知權限與最近 48 則排程送達。':'網頁需在前景才能響鈴。'}</small>
 <div>${items.map(a=>{
  const rest=a.times.filter(t=>t>Math.max(Date.now(),a.last))
  return `<section class="scRow">${a.times.includes(dueAt)?'<strong>本次提醒　'+FamilyCard.local(dueAt)+'</strong>':''}<div class="spread"><b>${esc(a.alias)}</b>${button('scUnlink:'+a.id,'移除提醒','plain red')}</div><p>${rest.length?'下次 '+FamilyCard.local(rest[0])+' · 剩 '+rest.length+' 次':'本次關懷時段已結束'}</p><small>照護卡製表於 ${FamilyCard.local(a.made)}</small></section>`
 }).join('')||'<p class="scBlank">開啟家人分享的照護卡後，可加入關懷提醒。</p>'}</div>
 ${scBack()}</div>`)
}
function familyWrite(){
 modal('建立加密照護卡',`<form class="stack" id="scWrite">${scMember()}
 ${field('分享時的稱呼',input('alias',isDemo()?'小晴':'家人','maxlength="24" required'))}
 <h3>${ic('ListChecks')}這次分享的內容</h3>
 ${check('records','近 7 天的服藥時間與狀態',true)}${check('plan','今天起 7 天的未來固定用藥時段',true)}
 ${longSelect('delay','請家人在何時關懷',[['0','原訂時間'],['15','15 分鐘後'],['30','30 分鐘後'],['60','1 小時後']],'30')}
 ${check('health','近 7 天的健康量測',false)}${check('reactions','近 7 天的反應與狀態',false)}${check('names','在分享內容中顯示藥品名稱及規格',false)}
 <small>只分享目前成員。排除照片、處方、庫存、備註與其他成員。若分享反應，描述會保留原文，請先檢查是否含有藥名或個資。${isDemo()?'小晴的照護卡僅供試讀，不會排入提醒。':'關懷提醒不會跟著新紀錄自動取消。'}</small>
 <div class="fields">${field('照護卡密碼',input('pw','','type="password" required minlength="10" autocomplete="new-password" placeholder="至少 10 個字元"'))}${field('再次輸入密碼',input('again','','type="password" required minlength="10" autocomplete="new-password"'))}</div>
 <small>請另行提供密碼，不要使用帳號密碼。檔案交付後無法遠端撤回。</small>${saveBtn(native?'加密並選擇儲存位置':'下載加密照護卡')}${scBack('回家人照護','scFamily')}</form>`)
}
function familyRead(){
 modal('開啟照護卡',`<form id="scRead" class="stack">
 <div class="scIntro">${ic('ShieldCheck',26)}<p>僅在本機解密和檢視資料。關閉後不儲存內容，除非另行加入關懷時段。</p></div>
 ${field('家人傳來的照護卡（HTML）','<input name="source" type="file" required accept=".html,text/html">')}
 ${field('照護卡密碼',input('pw','','type="password" required autocomplete="off"'))}
 ${saveBtn('解鎖並檢視')}${scBack('回家人照護','scFamily')}</form>`)
}
async function familySubmit(f){
 if(f.dataset.busy)return
 const pass=val('pw'),write=f.id==='scWrite',btn=f.querySelector('button[type=submit]')
 const live=()=>f.isConnected&&modalPerson===profile.id&&$('#modal').open
 btn.disabled=true;f.dataset.busy='1';const prev=btn.textContent;btn.textContent=write?'正在加密…':'正在解鎖…'
 try{
  if(write){
   if(pass!==val('again'))throw Error('兩次密碼不同')
   const opts={alias:val('alias'),delay:val('delay')}
   for(const k of ['records','plan','health','reactions','names'])opts[k]=f.elements.namedItem(k).checked
   const card=FamilyCard.build(profile,opts,now())
   const html=await FamilyCard.html(card,pass)
   if(!live())return
   if(await download(html,'PillDay-Care-'+today()+'.html','text/html;charset=utf-8')&&live())familyHome()
  }else{
   const file=f.elements.namedItem('source').files[0]
   if(!file||file.size>4200000)throw Error('請選擇藥時光加密照護卡 HTML')
   const packet=FamilyCard.packet(await file.text())
   const card=await FamilyCard.open(packet,pass)
   if(live())showFamilyCard(card)
  }
 }catch(e){if(live())formError(write?(e.name==='Error'?e.message:'這台裝置無法建立加密檔。'):'請確認照護卡格式、密碼與檔案是否完整。')}
 finally{delete f.dataset.busy;btn.disabled=false;btn.textContent=prev}
}
function showFamilyCard(c){
 const times=c.times.filter(t=>t>Date.now()),current=store.familyAlarms?.some(x=>x.id===c.id)
 modal('家人照護卡',`<div class="stack">
 <div class="scIntro">${ic('Users',24)}<div><b>${esc(c.alias)}${c.demo?' · 示範':''}</b><p>製表於 ${FamilyCard.local(c.made)}<br>請聯絡本人確認近況，未記錄不代表未服用。</p></div></div>
 <h3>${ic('CalendarHeart')}關懷時段 · 本機時間</h3>
 ${!c.demo&&times.length?`<details><summary>共 ${times.length} 次，首次 ${FamilyCard.local(times[0])}</summary><p>${times.map(FamilyCard.local).join('、')}</p></details>
 <small>只會保留稱呼、識別碼與時段，提醒不會因本人已服藥自動取消。請擇一使用 App 或行事曆，避免重複。重新匯入行事曆前請先處理舊事件。</small>
 <div class="scTools">${button('scSchedule',current?'更新本機關懷提醒':'加入本機關懷提醒','primary')}${button('scICS','下載匿名行事曆','sub')}</div>`:`<small>${c.demo?'示範檔僅供試讀。':'沒有未來的關懷時段。'}</small>`}
 ${c.rows.map(([title,v])=>`<section class="scRow"><b>${esc(title)}</b><p>${esc(v)}</p></section>`).join('')}
 ${scBack('關閉並回家人照護','scFamily')}</div>`)
 openedCareCard=c
}
async function familyAction(a,k){
 switch(a){
  case 'scFamily':return familyHome()
  case 'scShare':return familyWrite()
  case 'scRead':return familyRead()
  case 'scICS':
   try{return download(FamilyCard.calendar(openedCareCard,Date.now()),'PillDay-Family.ics','text/calendar;charset=utf-8')}catch{return toast('沒有可匯出的未來時段')}
  case 'scSchedule':{
   if(!openedCareCard)return
   const card=openedCareCard
   try{SmartCare.subscribe(store,card,card.alias,Date.now())}catch(err){return toast(err.message)}
   if(await persist()){familyHome();toast(prefs().on?'已安排家人關懷提醒':'已保存時段，請在「提醒設定」開啟提醒')}
   break
  }
  case 'scUnlink':return confirmUI('移除本機關懷提醒？','僅移除這張卡在本機的時段。已匯入行事曆的提醒請另行移除。','scForget:'+k,'移除提醒',true)
  case 'scForget':
   store.familyAlarms=(store.familyAlarms||[]).filter(x=>x.id!==k)
   if(await persist())familyHome()
   break
 }
}
