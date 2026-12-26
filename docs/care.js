
// Foreground speech uses a Chinese voice installed on the device. No hosted TTS requests.
let speechRun=0,voiceTimer=0,reading=false
function setSpeaking(active,caption=''){
 reading=active
 for(const b of $$('[data-do="speak"],[data-do="readtoday"],[data-do="readalarm"]')){
  const label={speak:'試聽語音',readtoday:'唸給我聽',readalarm:'重播語音'}[b.dataset.do]
  b.innerHTML=ic(active?'VolumeX':'Volume2',21)+(active?'停止朗讀':label)
 }
 for(const node of $$('.voice-status')){
  node.textContent=caption;node.hidden=!caption
 }
}
function cancelVoice(){
 ++speechRun;clearTimeout(voiceTimer)
 if(reading){
  if(native?.tts)native.tts.stop().catch(()=>{})
  else window.speechSynthesis?.cancel()
 }
 setSpeaking(false)
}
function speechUnavailable(run){
 if(run!==speechRun)return
 cancelVoice()
 setSpeaking(false,'無法播放中文語音，請檢查裝置是否已安裝本機中文語音，或改用提示音。')
}
async function say(text){
 cancelVoice()
 const run=speechRun
 const rate=prefs().rate
 const done=()=>{if(run===speechRun){clearTimeout(voiceTimer);setSpeaking(false)}}
 setSpeaking(true,'朗讀中…')
 try{
  if(native?.tts){
   const voices=(await native.tts.getSupportedVoices()).voices
   if(run!==speechRun)return
   const index=localVoiceIndex(voices)
   if(index<0)throw Error()
   await native.tts.speak({text,rate,voice:index,lang:voices[index].lang,category:'ambient'})
   done()
  }else{
   const engine=window.speechSynthesis
   if(!engine||!window.SpeechSynthesisUtterance)throw Error()
   let voices=engine.getVoices()
   if(!voices.length){await new Promise(ok=>setTimeout(ok,500));voices=engine.getVoices()}
   if(run!==speechRun)return
   const voice=voices[localVoiceIndex(voices)]
   if(!voice)throw Error()
   const speech=new SpeechSynthesisUtterance(text)
   speech.voice=voice;speech.lang=voice.lang;speech.rate=rate
   speech.onend=done;speech.onerror=()=>speechUnavailable(run)
   speech.onstart=()=>{if(run===speechRun)clearTimeout(voiceTimer)}
   voiceTimer=setTimeout(()=>speechUnavailable(run),6500)
   engine.speak(speech)
  }
 }catch{speechUnavailable(run)}
}
function readToday(){
 if(reading)return cancelVoice()
 const items=entries(profile,today()),st=summarize(items)
 const due=items.filter(e=>e.status==='open'&&e.at<=now()),next=items.find(e=>e.at>now()&&e.status==='open')
 const t=next?.time.split(':').map(Number)
 const low=lowMeds(profile,today())
 const rxTasks=Rx.tasks(profile,today(),prefs(),{now:now()})
 let speech=(isDemo()?'示範藥盒。':'')+(st.total?'今天安排了'+st.total+'項，已記錄服用'+st.taken+'項。':'今天沒有固定用藥排程。')
 if(due.length)speech+='尚有'+due.length+'項待確認，請先核對紀錄。'
 if(st.unknown)speech+='有'+st.unknown+'項不確定是否已服用。'
 if(next)speech+='下一個時段是'+t[0]+'點'+(t[1]?t[1]+'分':'整')+'。'
 if(low.length)speech+='有'+low.length+'項庫存偏低，請查看補藥提醒。'
 for(const k of new Set(rxTasks.map(x=>x.kind)))speech+=Rx.titles[k]+'，請查看'+(k==='forecast'?'庫存總覽':'慢箋資訊')+'。'
 say(speech)
}
const voiceStatus=()=>'<p class="voice-status" role="status" aria-live="polite" hidden></p>'
function careSettings(){
 const a=prefs()
 return `<section class="panel padded stack">
 <div class="spread"><h3>${ic('Volume2',22)}語音提醒</h3>${button('speak',ic('Volume2',18)+'試聽語音','sub')}</div>
 ${voiceStatus()}
 ${check('voice','到點自動朗讀',a.voice)}
 ${field('中文語速',select('rate',{'0.75':'慢速','0.9':'舒緩','1':'一般','1.15':'稍快'},String(a.rate)))}
 ${!a.private?check('sayNames','允許朗讀姓名與藥名',a.sayNames):''}
 <small>使用裝置的本機中文語音，優先使用台灣中文語音。${a.private?'隱私模式已隱藏姓名與藥名。':''}語音與提示音分開設定。僅在畫面開啟、留在前景且已啟用用藥提醒時自動朗讀。</small>
 </section>
 <section class="panel padded stack">
 <h3>${ic('PackagePlus',22)}補藥提醒</h3>
 ${check('refill','每日提醒庫存不足的藥品',a.refill)}
 ${a.refill?field('每日補藥提醒時間',input('refillTime',a.refillTime,'type="time" required')):''}
 <small>在藥盒為各項藥品設定門檻。低於或等於門檻會顯示提示，補足後自動解除。${!a.on?'啟用用藥提醒後才會定時通知。':''}</small>
 </section>`
}
const simpleMode=()=>!!prefs().senior
function seniorSwitch(){
 return button('senior',ic(simpleMode()?'LayoutGrid':'Heart',18)+(simpleMode()?'一般模式':'長輩模式'),'senior-switch')
}
async function toggleSenior(){
 cancelVoice()
 prefs().senior=!simpleMode()
 if(await persist())navigate('home')
}
function seniorEntry(e){
 const [type,icon,label]=status(e),canTake=type==='due',open=['due','late','wait'].includes(type)
 const more='event:'+e.key
 const primary=canTake?button('verify:'+e.key,ic('Check',24)+'我已服用','primary','我已服用 '+e.name):''
 const action=canTake?'其他紀錄':open?'核對紀錄':type==='unknown'?'查看及更正':'查看明細'
 return `<article class="panel bigdose ${canTake?'active-dose':''}">
 <div class="spread"><div class="row"><span class="period ${period(e.time)[2]}">${ic(period(e.time)[0],23)}</span><b class="bigtime">${e.time}</b></div>
 <span class="state ${type}">${ic(icon,21)}${label}</span></div>
 <div class="row bigmedicine">${art(e)}<div><h3>${esc(e.name)} ${esc(e.strength)}</h3>
 <div>${esc(e.way)} · <b>${esc(e.amount??e.dose)} ${esc(e.unit)}</b>${e.when==='不限'?'':' · '+esc(e.when)}</div></div></div>
 ${e.note?`<p class="big-note">${esc(e.note)}</p>`:''}
 <div class="bigactions">${primary}${canTake&&e.alarm?button('post:'+e.key,ic('AlarmClock',22)+'稍後提醒','sub'):''}${button(more,action,canTake?'plain':'sub')}</div>
 </article>`
}
function verifyDose(e){
 if(!e||e.status!=='open'||status(e)[0]!=='due')return toast('請重新核對服藥紀錄')
 modal('確認已服用',`<div class="stack">
 <div class="row bigmedicine">${art(e)}<div><h3>${esc(e.name)} ${esc(e.strength)}</h3><div>${esc(e.way)} · ${e.dose} ${esc(e.unit)} · ${esc(e.when)}</div></div></div>
 <p>確認要將 ${esc(profile.name)} 的 ${e.time} 這一筆記為已服用嗎？</p>
 ${button('take:'+e.key,ic('Check')+'確認已服用','primary full')}
 ${button('close','返回，不做紀錄','sub full')}</div>`,'compact')
}
function seniorHome(){
 const list=entries(profile,today()),st=summarize(list)
 const due=list.filter(e=>['due','late','unknown','wait'].includes(status(e)[0]))
 const upcoming=list.filter(e=>status(e)[0]==='later')
 const skipped=list.filter(e=>e.status==='skip')
 const group=(title,items)=>items.length?`<section class="biggroup"><h2>${title} · ${items.length} 項</h2><div class="biggrid">${items.map(seniorEntry).join('')}</div></section>`:''
 const t=new Date(now())
 const clearText=!list.length?'今天沒有固定排程':st.total&&st.taken===st.total?'今天的固定用藥已全部記錄':'目前沒有待確認的項目'
 return `<div class="senior-home">
 <section class="big-banner">
 <div><div class="bigdate"><span class="full-date">${fmt(today())} 星期${week[t.getDay()]}　</span><span class="short-date">${t.getMonth()+1}/${t.getDate()}（${week[t.getDay()]}）</span>${hm(t)}</div>
 <h1>${esc(profile.name)}的<span class="full-date">用藥紀錄</span><span class="short-date">藥盒</span></h1>
 <p>已服用 <b>${st.taken}</b> / ${st.total} 項</p></div>
 <div class="readbox">${button('readtoday',ic('Volume2',26)+'唸給我聽','primary')+voiceStatus()}</div>
 </section>
 ${isDemo()?`<div class="demo-tip">示範藥盒不會響鈴${button('start',store.people.length?'切換成員':'建立我的藥盒','plain')}</div>`:''}
 ${group('現在請先核對',due)}
 ${!due.length?`<div class="panel clear-now">${ic('CircleCheck',28)}${clearText}${!list.length?button('new','新增藥物','sub'):''}</div>`:''}
 ${stockPanel({summaryOnly:true})}${group('接下來',upcoming)}
 ${manualBar()}${group('今天已略過',skipped)}
 </div>`
}


const {validInventory,roundQty,countStock,addStock,stockStatus,lowMeds,replaceRecord,refillGroups,voiceText,localVoiceIndex}=Core
const stockInput=(name,n,min=0)=>input(name,n,`type="number" min="${min}" max="1000000000" step="0.000001" required inputmode="decimal"`)
function stockFields(m){
 return `<section class="stock-config">${check('trackStock','自動扣除庫存',!!m.stock)}
 <div id="stockOptions">
 <div class="fields">${field('現有數量',stockInput('left',m.stock?.left??''))}${field('補藥門檻',stockInput('limit',m.stock?.limit??3))}</div>
 <small id="unitHint"></small></div><small id="stockOff">${m.stock?'儲存後停止追蹤庫存，既有異動保留在完整歷程。':'開啟後可設定現有數量與補藥門檻。'}</small></section>`
}
function updateStockFields(){
 const on=$('#medForm [name=trackStock]').checked,u=val('unit'),el=$('#stockOptions'),switched=draft.stock&&u!==draft.stock.unit
 el.hidden=!on;$('#stockOff').hidden=on
 for(const i of $$('#stockOptions input'))i.disabled=!on
 if(el.dataset.unit&&el.dataset.unit!==u&&draft.stock){
  for(const name of ['left','limit'])$('#stockOptions [name='+name+']').value=switched?'':draft.stock[name]
 }
 el.dataset.unit=u
 $('#unitHint').textContent='單位為「'+u+'」。'+(switched?'單位已變更，請重新盤點並設定門檻。原單位的異動保留在完整歷程。':draft.stock?'修改現有數量會重新盤點。平時領藥請使用「補藥入庫」。':'從這次盤點開始，記為已服用才會扣量。舊紀錄不重扣。')+' 剩餘數量等於或低於門檻時提醒。'
}
function saveStockFields(m,f){
 if(!f.elements.namedItem('trackStock').checked){m.stock=null;return}
 if(val('left')===''||val('limit')==='')throw Error('請填寫現有數量與門檻')
 const n=Number(val('left')),limit=Number(val('limit'))
 if(!m.stock||m.stock.unit!==m.unit||n!==m.stock.left)countStock(m,n,limit)
 else addStock(m,0,limit)
}
function stockNotice(result){
 if(!result)return ''
 return (result.short?'庫存不足，請盤點':'剩 '+result.left+' '+result.unit)+(result.low?' · 需補藥':'')
}
function eventStock(e){
 const m=profile.meds.find(m=>m.id===e.id)
 if(!m?.stock)return ''
 const st=m.stock
 const counted=st.unit!==e.unit||(e.status==='taken'&&e.stockUse?.id!==st.id)
 return `<div class="detailstock">${ic('Package',19)}<div>目前庫存 ${st.left} ${esc(st.unit)}<small>${counted?'這筆已由盤點涵蓋或單位不同，更正不影響目前庫存。':e.status==='taken'?'此筆已扣 '+e.stockUse.used+' '+esc(st.unit)+'，更正時會回算。':'記為已服用後，依實際用量扣除庫存。'}</small></div></div>`
}
function stockBlock(m){
 const st=m.stock,low=['low','empty'].includes(stockStatus(m,today()))
 if(!st)return button('count:'+m.id,ic('PackagePlus',18)+'設定庫存','sub full','設定庫存 · '+m.name)
 return `<section class="stockblock ${low?'low':''}"><div class="spread"><span class="row tight">${ic('Package',19)}${low?(st.left?'需補藥':'已用完'):'庫存'}</span><b>${st.left} ${esc(st.unit)}</b></div>
 <div class="spread"><small>門檻 ${st.limit} ${esc(st.unit)}</small><div class="row tight">${button('count:'+m.id,'盤點','plain','盤點 · '+m.name)}${button('stock:'+m.id,ic('Plus',16)+'補藥入庫','plain','補藥入庫 · '+m.name)}</div></div></section>`
}
function stockSummary(){
 const count=profile.meds.filter(m=>m.stock&&!m.paused&&(!m.end||m.end>=today())).length
 const low=lowMeds(profile,today())
 if(!count)return ''
 return `<div class="inventorybar ${low.length?'low':''}"><span class="row tight">${ic(low.length?'PackagePlus':'PackageCheck',22)}追蹤 ${count} 項庫存</span>${low.length?button('low',low.length+' 項需補藥'+ic('ChevronRight',18),'plain'):'<small>目前無補藥提醒</small>'}</div>`
}
function stockLine(m){
 return `<div class="refill-line">${art(m)}<div class="info grow"><strong>${esc(m.name)} ${esc(m.strength)}</strong><small>剩 ${m.stock.left} ${esc(m.unit)} · 門檻 ${m.stock.limit}</small></div>${button('stock:'+m.id,'補藥入庫','sub','補藥入庫 · '+m.name)}</div>`
}
function stockPanel({summaryOnly=false}={}){
 const low=lowMeds(profile,today())
 if(!low.length)return ''
 return `<section class="panel refill-panel"><div class="spread"><h3>${ic('PackagePlus',22)}補藥提醒 · ${low.length} 項</h3>${button('low','查看清單'+ic('ChevronRight',17),'plain')}</div>${summaryOnly?'':low.slice(0,2).map(stockLine).join('')}</section>`
}
function replenishList(family=false){
 const low=lowMeds(profile,today())
 const others=family?store.people.filter(p=>p.id!==profile.id&&lowMeds(p,today()).length):[]
 const links=others.map(p=>button('lowperson:'+p.id,'查看 '+esc(p.name)+' 的補藥清單（'+lowMeds(p,today()).length+' 項）','sub full')).join('')
 modal('補藥清單',`<p>${esc(profile.name)} · ${low.length} 項需補藥</p>${low.map(stockLine).join('')}${links}`,'compact')
}
function stockForm(id,mode){
 const m=profile.meds.find(x=>x.id===id)
 if(!m)return toast('找不到這項藥品')
 const st=m.stock,refill=!!st&&mode==='refill',unit=esc(m.unit)
 const plan=Rx.owner(profile,m.id)
 const desc={start:'初始盤點',refill:'補藥入庫',rxIn:'慢箋入庫',rxUndo:'撤銷入庫',count:'盤點校正',edit:'更正用量',undo:'撤回扣量',take:'服用扣除'}
 const hist=st?.history.map(x=>{
  const d=new Date(x.at)
  return `<div class="spread"><small>${d.getMonth()+1}/${d.getDate()} ${hm(d)}</small><span>${desc[x.type]}${x.short?'（不足）':''}</span><b>${x.delta>0?'+':''}${x.delta}</b><span>餘 ${x.left}</span></div>`
 }).join('')
 modal(!st?'設定庫存':refill?'補藥入庫':'盤點校正',`<form class="stack" id="stockForm" data-id="${id}" data-mode="${refill?'refill':'count'}">
 <div class="row">${art(m)}<div class="grow"><h3>${esc(m.name)} ${esc(m.strength)}</h3><small>${esc(profile.name)} · ${st?'現有 '+st.left+' '+unit:'尚未設定庫存'}</small></div></div>
 ${plan&&mode==='refill'?`<div class="rxtint">這項藥品已加入「${esc(plan.name)}」。本次若是慢箋領藥，請到慢箋明細登記，避免重複入庫。${button('rxview:'+plan.id,'查看慢箋','plain')}</div>`:''}
 <div class="fields">${field((refill?'入庫數量':'現有數量')+'（'+unit+'）',stockInput('quantity',refill?'':st?.left??'',refill?0.000001:0))}${field('補藥門檻（'+unit+'）',stockInput('threshold',st?.limit??3))}</div>
 <div id="stockPreview" class="detailstock" aria-live="polite"></div>
 <small>${refill?'只填本次新增的數量，系統會加到目前庫存。':'請填實際剩餘數量。盤點前已扣除的紀錄，日後更正或撤銷都不再影響餘量。'}低於或等於門檻時會提示補藥。</small>
 ${st?button((refill?'count:':'stock:')+id,refill?'改用盤點校正':'改用補藥入庫','plain'):''}
 ${hist?`<details class="movements"><summary>最近庫存異動（${unit}）</summary>${hist}</details>`:''}
 ${st?button('rxledger:'+id,'查看完整異動歷程','plain full'):''}
 ${saveBtn(!st?'開始追蹤':refill?'確認入庫':'確認盤點')}</form>`,'compact')
 stockPreview()
}
function stockPreview(){
 const f=$('#stockForm'),m=profile.meds.find(x=>x.id===f.dataset.id),qty=val('quantity')
 const total=roundQty((f.dataset.mode==='refill'?m.stock.left:0)+Number(qty))
 $('#stockPreview').textContent=qty&&total>=0&&total<=1e9?'儲存後剩 '+total+' '+m.unit+(total<=Number(val('threshold'))?' · 仍需補藥':''):'請填寫數量以查看餘量'
}
async function saveStockForm(f){
 const m=profile.meds.find(x=>x.id===f.dataset.id),qty=Number(val('quantity')),limit=Number(val('threshold'))
 if(!m||profile.id!==modalPerson)return formError('請再次確認成員及藥品')
 try{
  if(f.dataset.mode==='refill')addStock(m,qty,limit)
  else countStock(m,qty,limit)
 }catch(error){return formError(error.message)}
 const message=m.name+' · '+stockNotice({left:m.stock.left,unit:m.unit,low:m.stock.left<=limit})
 if(await persist()){closeModal();render();toast(message)}
}
