'use strict';
let draft,draftTarget,slotEvent,restoreData,photoBusy=false
const input=(name,value='',extra='')=>`<input name="${name}" value="${esc(value)}" ${extra}>`
const select=(name,options,value,extra='')=>`<select name="${name}" ${extra}>${(Array.isArray(options)?options.map(t=>[t,t]):Object.entries(options)).map(([v,t])=>opt(v,t,value)).join('')}</select>`
const field=(label,el,c='')=>`<label class="field ${c}"><span>${label}</span>${el}</label>`
const check=(name,label,v)=>`<label class="switch"><span>${label}</span><input type="checkbox" name="${name}" ${v?'checked':''}></label>`
const saveBtn=(label='儲存')=>`<div class="savebar"><div class="formerr" role="alert"></div><button class="primary full" type="submit">${label}</button></div>`
const colorPicker=(name,value)=>`<div class="swatches">${colors.map((c,i)=>`<label style="--t:${c}"><input type="radio" name="${name}" aria-label="${['金黃','藍','綠','紅','紫','白','棕','粉紅'][i]}" value="${i}" ${i===value?'checked':''}><i></i></label>`).join('')}</div>`
const val=name=>$('#modal form')?.elements.namedItem(name)?.value
function formError(t){let e=$('.formerr');if(!e)return toast(t);e.textContent=t;e.scrollIntoView({block:'nearest'})}
function family(){
 const members=store.prefs.hideDemo?store.people:[...store.people,demo]
 modal('家庭成員',`<div class="stack"><small>各成員的藥盒和紀錄分開存放在這台裝置。</small>${members.map(p=>`<div class="spread member">${button('switch:'+p.id,badge(p)+esc(p.name)+(p.id==='demo'?'<span class="tag warm">示範</span>':'')+(profile.id===p.id?ic('Check') :''),'person')}${p.id!=='demo'?button('person:'+p.id,ic('Pencil',18),'iconbtn','編輯 '+p.name):button('resetdemo','重設','plain')}</div>`).join('')}${button('person',ic('UserRoundPlus')+'新增家庭成員','sub full')}</div>`,'compact')
}
function personForm(id){
 const p=store.people.find(x=>x.id===id)
 modal(p?'編輯成員':'建立個人藥盒',`<form id="personForm" class="stack" data-id="${p?.id||''}">${field('成員名稱',input('name',p?.name||(!store.people.length?'我':''),'maxlength="12" required placeholder="例如　媽媽"'))}<div>頭像色彩${colorPicker('color',p?.color??2)}</div><small>同一台裝置上的其他使用者也能切換成員，請妥善保管裝置。</small>${saveBtn(p?'儲存變更':'建立藥盒')}${p?button('deleteperson:'+p.id,'刪除此成員與所有紀錄','plain red'):''}</form>`,'compact')
}
function slotHTML(sl,i){
 return `<div class="slotedit"><label class="field st"><span>${draft.mode==='hour'?'起始時間':'時間'}</span>${input('time'+i,sl.t,'type="time" required')}</label>${field('服用時機',select('when'+i,times,sl.when))}${field('每次用量',input('dose'+i,sl.dose,'required type="number" step="any" min="0.001" max="99999" inputmode="decimal"'))}${i>0?button('delslot:'+i,ic('Minus',18),'iconbtn red','刪除這個時段'):''}</div>`
}
function slotSection(){
 const m=draft
 $('#slots').innerHTML=m.slots.map(slotHTML).join('')+(!['prn','hour'].includes(m.mode)?button('addslot',ic('Plus',16)+'增加時段','plain'):'')
}
function readSlots(){return draft.slots.map((sl,i)=>({t:val('time'+i)||sl.t,when:val('when'+i),dose:val('dose'+i)}))}
function modeSection(){
 const mode=val('mode')
 draft.mode=mode;$('#plan').dataset.mode=mode
 for(const node of $$('#plan [data-modeonly]'))node.hidden=node.dataset.modeonly!==mode
 for(const node of $$('#plan [data-modeonly] input'))node.disabled=node.closest('[data-modeonly]').hidden
 if(mode==='hour'||mode==='prn')draft.slots=draft.slots.slice(0,1)
 slotSection()
}
function previewMed(){
 const k=val('kind')
 draft.kind=k;draft.color=Number(val('color'));draft.color2=Number(val('color2'))
 $('#art').innerHTML=art(draft)
 $('#secondColor').hidden=k!=='capsule'
 $('#contents').hidden=k!=='pack'
 $('#rmphoto').hidden=!draft.photo
}
function medForm(id){
 let m=profile.meds.find(x=>x.id===id)
 draftTarget=isDemo()&&!m?(store.people[0]?.id||'create'):profile.id
 draft=structuredClone(m||newMed(today()));m=draft
 const who=draftTarget==='create'?'我':([...store.people,demo].find(p=>p.id===draftTarget)?.name||'我')
 const num=(label,name,max)=>field(label,input(name,m[name],`type="number" min="1" max="${max}" required step="1"`))
 modal(id?'編輯藥物':'新增藥物',`<form class="stack" id="medForm" data-id="${id||''}">
 <div class="hint tint">${ic('UserRound',18)}${draftTarget==='demo'?'正在編輯示範藥物':`儲存至「${esc(who)}」的藥盒${isDemo()?'，與示範資料分開':''}`}</div>
 ${scanPanel('med')}
 <div class="row drugtop"><div id="art"></div>${field('藥品或藥包名稱',input('name',m.name,'required maxlength="60" placeholder="依照藥袋填寫"'),'grow')}</div>
 <div class="fields">${field('外觀／類型',select('kind',kinds,m.kind))}${field('計量單位',select('unit',units,m.unit))}${field('使用方式',select('way',ways,m.way))}${field('藥品規格（選填）',input('strength',m.strength,'maxlength="35" placeholder="如每錠含量"'))}</div>
 ${Rx.owner(profile,m.id)?'<div class="rxtint">慢箋藥品 · '+esc(Rx.owner(profile,m.id).name)+'。改動品名、劑型、規格或單位後，請在慢箋管理重新核對。</div>':field('藥品分類',select('source',{regular:'一般用藥',supplement:'保健食品'},m.source||'regular'))}
 <div id="contents">${field('每包內容（整包只記錄一次）',input('content',m.content,'maxlength="200" placeholder="藥名與數量"'))}</div>
 ${field('副作用（選填）',`<textarea name="sideEffects" rows="2" maxlength="500" placeholder="依藥袋或藥品說明書填寫，可分行記錄">${esc(m.sideEffects)}</textarea>`)}
 <div class="colorline"><span>外觀色彩</span>${colorPicker('color',m.color)}</div><div class="colorline" id="secondColor"><span>膠囊另一端</span>${colorPicker('color2',m.color2)}</div>
 <div class="row wraprow"><label class="sub upload">${ic('Camera',18)}拍照或選取相片<input id="photo" type="file" accept="image/*"></label><span id="rmphoto">${button('rmphoto','移除相片','plain red')}</span></div>
 ${stockFields(m)}
 <div class="sep"></div><h3>服藥計畫</h3>
 <div class="fields">${field('起始日',input('begin',m.begin,'type="date" min="1900-01-01" max="2200-12-31" required'))}${field('結束日（選填）',input('end',m.end,'type="date" min="1900-01-01" max="2200-12-31"'))}</div>
 ${field('重複週期',select('mode',modes,m.mode))}
 <div id="plan"><div data-modeonly="weekly" class="weekpick">${[...week].map((w,i)=>`<label><input name="dow" type="checkbox" value="${i}" ${m.days.includes(i)?'checked':''}><span>${w}</span></label>`).join('')}</div>
 <div data-modeonly="gap">${num('間隔天數（2 天代表隔天一次）','gap',365)}</div><div data-modeonly="hour">${num('每隔幾小時（從起始日與起始時間算起）','hour',720)}</div><div class="fields" data-modeonly="cycle">${num('連續使用天數','on',365)}${num('接著休息天數','off',365)}</div>
 <div id="slots"></div>${check('alarm','加入提醒排程',m.alarm)}<small id="planHint">提醒開關與響鈴方式可在「提醒設定」管理。</small><small data-modeonly="prn">需要時手動記錄，不排定提醒。</small></div>
 ${field('自訂暱稱（選填）',input('alias',m.alias,'maxlength="30"'))}
 ${field('醫囑或備註（選填）',`<textarea name="note" rows="2" maxlength="500" placeholder="請核對藥袋上的用法、用量和時機">${esc(m.note)}</textarea>`)}
 <small>${id?'變更會套用至今天和以後的排程，已記錄項目和先前日期保留。':'請先核對藥袋，圖形與顏色僅供輔助辨識。'}</small>${saveBtn(id?'儲存變更':'加入藥盒')}</form>`)
 editing=true;previewMed();modeSection();updateStockFields()
}
async function photoFile(file){
 if(!file)return
 const target=draft
 photoBusy=true
 try{
  if(file.size>24000000||!file.type.startsWith('image/'))throw Error()
  const url=URL.createObjectURL(file),img=new Image()
  try{img.src=url;await img.decode()}finally{URL.revokeObjectURL(url)}
  const scale=Math.min(1,900/Math.max(img.naturalWidth,img.naturalHeight)),canvas=document.createElement('canvas')
  canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale))
  canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height)
  if(target!==draft||!$('#photo'))return
  target.photo=canvas.toDataURL('image/jpeg',.84);previewMed()
 }catch{toast('無法讀取，請選用 24 MB 以下的 JPG 或 PNG 相片')}finally{photoBusy=false}
}
async function saveMed(f){
 if(photoBusy)return formError('正在處理相片')
 const m=draft,editingId=f.dataset.id
 for(const key of ['name','kind','alias','content','way','strength','sideEffects','note','begin','end','unit','mode'])m[key]=val(key).trim()
 if(val('source'))m.source=val('source')
 if(!m.name)return formError('請輸入藥品名稱')
 if(m.end&&m.end<m.begin)return formError('結束日須晚於或等於起始日')
 if(m.kind!=='pack')m.content=''
 for(const key of ['gap','hour','on','off'])if(!f.elements.namedItem(key).disabled)m[key]=Number(val(key))
 if(m.mode==='weekly'){m.days=$$('[name=dow]:checked').map(c=>Number(c.value));if(!m.days.length)return formError('請選擇至少一天')}
 m.alarm=f.elements.namedItem('alarm').checked&&m.mode!=='prn'
 m.slots=readSlots().map((sl,i)=>({...sl,dose:Number(sl.dose),t:m.mode==='prn'?'00:00':val('time'+i)})).sort((a,b)=>a.t.localeCompare(b.t))
 if(new Set(m.slots.map(x=>x.t)).size!==m.slots.length)return formError('同一藥物的時間不能重複')
 if(m.slots.some(x=>!x.t||!x.dose||x.dose<=0))return formError('請填寫正確的時段和用量')
 const duplicate=[...store.people,demo].find(x=>x.id===draftTarget)?.meds.find(x=>x.id!==m.id&&x.name===m.name&&x.strength===m.strength&&!x.paused)
 if(duplicate)return formError('已有同名、同規格藥物。請編輯原藥物或補上不同規格，以免重複提醒。')
 try{saveStockFields(m,f)}catch(err){return formError(err.message)}
 let first=false
 if(draftTarget==='create'){
   const user=newPerson('我')
   first=addPersonal(user)
   draftTarget=user.id
 }
 const target=draftTarget==='demo'?demo:store.people.find(x=>x.id===draftTarget)
 if(!target)return formError('請再確認一遍家庭成員')
 if(editingId){
   const old=target.meds.find(o=>o.id===m.id)
   if(!old)return formError('找不到舊藥物，請重新開啟藥盒')
   // Editing descriptive fields must not cancel a pending snooze.
   const reschedule=['alarm','begin','end','mode','days','gap','hour','on','off','slots'].some(k=>JSON.stringify(old[k])!==JSON.stringify(m[k]))
   if(old.stock&&(!m.stock||m.unit!==old.unit))Chronic.retire(target,old)
   change(old,m,today())
   if(reschedule)removeDefer(target,m.id)
 }else target.meds.push(m)
 store.active=target.id
 if(await persist()){
  navigate(editingId||m.begin>today()||m.mode==='prn'||!slotsFor(m,today()).length?'box':'home')
  if(first)askAboutDemo()
  else toast(editingId?'已儲存變更':'已加入 '+target.name+' 的藥盒')
 }
}
function removeDefer(p,id){for(const k of Object.keys(p.defer))if(k.startsWith(id+'_'))delete p.defer[k]}
function getEntry(key){const s=key.split('_')[1];return entries(profile,s).find(e=>e.key===key)}
function eventForm(e){
 if(!e)return toast('排程已更新')
 slotEvent=structuredClone(e)
 const time=e.actual||(screenDay===today()?hm(new Date(now())):e.time)
 const future=e.at>now()&&!e.manual
 const old=e.status!=='open'
 const extra=[e.strength,e.alias,e.content,e.note].filter(Boolean)
 const photo=profile.meds.find(m=>m.id===e.id&&m.name===e.name)?.photo
 modal(e.manual?'需要時用藥紀錄':'用藥明細',`<form id="eventForm" class="stack">
 <div class="row">${art(e)}<div class="grow"><h3>${esc(e.name)}</h3><small>${esc(e.way)} · ${e.dose} ${esc(e.unit)} · ${esc(e.when)}</small></div><span class="tag">${esc(profile.name)}</span></div>
 ${photo?`<details><summary>查看原始照片</summary><img src="${esc(photo)}" class="full" alt="藥物照片"></details>`:''}
 ${extra.length?'<div class="note">'+extra.map(esc).join('<br>')+'</div>':''}
 ${sideEffectsInfo(e.sideEffects)}
 ${eventStock(e)}
 ${e.status==='taken'?button('scDose:'+e.key,ic('HeartPulse',19)+'記錄服藥後反應','sub full'):''}
 <div class="spread tint"><span>${e.manual?'紀錄日期':'原訂時間'}</span><b>${e.s} ${e.manual?'':e.time}</b></div>
 ${future?'<p>尚未到排定時間。請核對藥袋與用藥計畫。</p>':`
 <div class="fields">${field('實際服用時間',input('actual',time,'type="time" required'))}${field('實際用量（'+esc(e.unit)+'）',input('amount',e.amount??e.dose,'type="number" min="0.001" max="99999" step="any" required'))}</div>
 ${field('備註',input('comment',e.comment,'placeholder="例如當時的情況" maxlength="250"'))}
 ${e.status==='unknown'?'<p class="note">若無法確認是否已服用，請先向醫師或藥師確認。</p>':''}
 ${saveBtn(e.status==='taken'?'更正已服紀錄':'記為已服用')}
 ${!e.manual?`<div class="fields">${button('unknown','不確定是否已服','sub')}${button('skip','本次已略過','sub')}</div>`:''}
 ${!old&&!e.manual&&e.s===today()&&e.alarm?button('post:'+e.key,ic('AlarmClock')+'稍後提醒','plain'):''}
 ${old?button('undo',ic('Undo2',17)+'撤銷這筆紀錄','plain red'):''}`}</form>`,'compact')
 editing=true
}
async function record(e,kind,quick=false){
 if(!e||e.s>today()||profile.id!==modalPerson&&!quick)return
 if(quick&&(profile.logs[e.key]||e.at>now()))return toast('請先查看原有紀錄')
 const actual=quick?hm(new Date(now())):val('actual'),amount=quick?e.dose:Number(val('amount'))
 if(kind==='taken'&&(!actual||stamp(e.s,actual)>now()||!amount||amount<=0))return formError('請填寫已經過的服用時間與正確用量')
 if(kind==='taken'&&!quick&&simpleMode()){
  const form=$('#eventForm')
  const signature=JSON.stringify([e.key,actual,amount,val('comment')])
  if(form.dataset.review!==signature){
    form.dataset.review=signature
    form.querySelector('button[type="submit"]').textContent='確認已服用'
    formError('請確認 '+profile.name+' 的 '+e.name+'，實際時間 '+actual+'，用量 '+amount+' '+e.unit+'。確認後才會儲存。')
    return
  }
 }
 let saved=null
 if(kind!=='undo'){
  saved={...e,status:kind,comment:quick?'':val('comment').trim(),actual:kind==='taken'?actual:'',amount:kind==='taken'?amount:null,saved:Date.now()}
  if(e.manual){saved.time=actual;saved.at=stamp(e.s,actual)}
 }
 const result=replaceRecord(profile,e.key,saved)
 delete profile.defer[e.key]
 if(await persist()){
   closeModal();render()
   const label=({taken:'已記錄服用時間 '+actual,skip:'已記錄本次略過',unknown:'已標記為不確定，請先核對',undo:'已撤銷紀錄'})[kind]
   toast([label,stockNotice(result)].filter(Boolean).join(' · '))
 }
}
