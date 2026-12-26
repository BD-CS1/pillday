'use strict'
let boxView='meds',rxArchive=false,stockScope='all',rxDraft,rxPhotoBusy=false
const rxFind=id=>Rx.list(profile).find(r=>r.id===id)
const rxMD=s=>s?Number(s.slice(5,7))+'/'+Number(s.slice(8)):'—'
const rxDate=s=>s?s.replaceAll('-','/'):'未設定'
const rxTitle=m=>esc([m.name,m.strength].filter(Boolean).join(' '))
const rxTag=(t,c='')=>`<span class="rxtag ${c}">${esc(t)}</span>`
const rxIcon=(name,size=24)=>`<span class="rxicon">${ic(name,size)}</span>`
const rxLine=(key,text)=>`<div class="rxline"><small>${key}</small><strong>${text}</strong></div>`
const rxHead=(r)=>`<div class="row rxhead">${rxIcon('ClipboardList')}<div class="grow"><h3>${esc(r.name)}</h3><small>${esc([r.clinic,r.dept,r.doctor].filter(Boolean).join(' · '))||'慢性病連續處方箋'}</small></div></div>`
const rxListName=r=>esc([r.clinic,r.dept].filter(Boolean).join(' · ')||r.name)
const rxTrack=(r,i)=>`<div class="rxtrack" aria-label="已領 ${r.receipts.length} 次，共 ${r.count} 次">${Rx.periods(r).map(t=>`<span class="${t.receipt?'complete':t.index===i?'current':''}"></span>`).join('')}</div>`
function boxTop(){
 const modes=[['meds','Pill','藥品管理'],['rx','ClipboardList','慢箋管理'],['stock','Package','庫存總覽']]
 const main=boxView==='rx'?button('rxnew',ic('Plus')+'新增慢箋','primary rxprimary'):button('new',ic('Plus')+'新增藥物','primary')
 return `<div class="spread pagetitle"><h1>我的藥盒</h1>${main}</div>
 <div class="rxnav" role="group" aria-label="藥盒分頁">${modes.map(([id,icon,label])=>`<button data-do="rxnav:${id}" aria-pressed="${boxView===id}">${ic(icon,20)}${label}</button>`).join('')}</div><div class="scBar">${button('scHub',ic('HeartPulse',19)+'智慧照護','plain')}${button('scFamily',ic('Users',19)+'家人照護','plain')}</div>`
}
function rxLink(m){
 const r=Rx.owner(profile,m.id)
 if(r)return button('rxview:'+r.id,ic('ClipboardList',17)+'慢箋 · '+esc(r.name),'rxlink')
 if(m.paused||m.end&&m.end<today())return ''
 return `<div class="spread rxsmall">${m.source==='supplement'?rxTag('保健食品','green'):'<small>'+(m.mode==='prn'?'需要時使用':'一般用藥')+'</small>'}${button('rxlink:'+m.id,ic('ClipboardPlus',16)+'加入慢箋','plain','加入慢箋 · '+m.name)}</div>`
}
function rxLinkDialog(mid){
 const m=profile.meds.find(m=>m.id===mid)
 const opts=Rx.list(profile).filter(r=>!r.archived)
 if(!opts.length)return rxForm(null,mid)
 modal('加入慢箋',`<div class="stack"><div class="row">${art(m)}<b>${rxTitle(m)}</b></div><p>選擇要加入的慢箋，確認每次領藥數量後儲存。用藥計畫與原有庫存都會保留。</p>${opts.map(r=>button('rxadd:'+r.id+':'+mid,ic('ClipboardList')+esc(r.name),'sub full')).join('')}${button('rxadd:new:'+mid,ic('Plus')+'建立新慢箋','primary rxprimary')}</div>`,'compact')
}
function rxCard(r){
 const {status,ready,next,expired,outside}=Rx.phase(r,today()),n=r.receipts.length
 const meds=r.items.map(i=>Rx.fit(profile,i)),missing=meds.some(m=>!m)
 const estimates=meds.filter(Boolean).map(m=>Rx.forecast(profile,m,today(),now())).filter(f=>f.state==='short').sort((a,b)=>a.days-b.days)
 const first=estimates[0]
 const warn=r.archived?'':outside?'下次預計可領日超過處方有效期限，請向院所或藥局確認。':missing?'藥品資料有異動，請先編輯慢箋核對。':expired&&next?'處方已到期。如有漏登，請依實領日補登。':''
 const nextAction=next&&!r.archived?button('rxget:'+r.id,ic('PackagePlus',19)+(expired?'補登領藥':'確認領藥'),'primary rxprimary','',missing||r.issue>today()):''
 return `<article class="panel rxcard">
 <div class="spread">${rxHead(r)}${rxTag(status,ready?'green':expired&&next?'amber':'')}</div>
 <div class="rxprogress"><div class="spread"><b>領藥進度　${n} / ${r.count} 次</b><small>${r.items.length} 種藥品 · 每次 ${r.days} 天</small></div>${rxTrack(r,ready?n:-1)}</div>
 <div class="rxagenda">
 ${rxLine(next?'第 '+(n+1)+' 次預計可領':'最近領藥',rxDate(next?.open||r.receipts.at(-1)?.date))}
 ${rxLine('處方有效期限',rxDate(Rx.expiry(r)))}
 ${rxLine('預約回診',r.visit?rxDate(r.visit)+' '+esc(r.visitTime):'尚未預約')}
 ${!r.archived&&first?rxLine('最早預估不足',rxDate(first.date)+' · '+(first.days?'約 '+first.days+' 天後':'今天')):''}
 </div>
 ${warn?`<div class="note">${warn}</div>`:''}
 <div class="rxbuttons">${nextAction}${button('rxview:'+r.id,'查看處方','sub rxsub')}${r.archived?'':button('rxedit:'+r.id,ic('Pencil',18)+'編輯','plain','編輯慢箋 · '+r.name)}</div>
 ${rxContinuity(r)}
 </article>`
}
function rxPharmacyChoices(r){
 const items=Rx.pharmacies(profile).map(x=>({name:x.name,suggested:false}))
 if(r?.pharmacy?.trim()){
  const i=items.findIndex(x=>Rx.pharmacyKey(x.name)===Rx.pharmacyKey(r.pharmacy))
  if(i!==-1)items.splice(i,1)
  items.unshift({name:r.pharmacy,suggested:true})
 }
 return items
}
function rxPharmacyField(value='',r=null){
 const choices=rxPharmacyChoices(r)
 const label=r?'本次領藥藥局（選填）':'預設藥局（選填）'
 const known=Rx.savedPharmacy(profile,value)
 const quick=choices.length>4?
  `<select name="quickPlace" aria-label="快速代入藥局"><option value="">從常用藥局代入</option>${choices.map(c=>opt(c.name,(c.suggested?'預設 · ':'')+c.name,'')).join('')}</select>`:
  choices.map(c=>`<button type="button" class="rxchoice" data-do="rxchoose" data-name="${esc(c.name)}" aria-pressed="${Rx.pharmacyKey(c.name)===Rx.pharmacyKey(value)}">${c.suggested?'<span>預設</span>':ic('Bookmark',16)}${esc(c.name)}</button>`).join('')
 return `<div class="rxplace">
 ${field(label,input('pharmacy',value,'maxlength="120" autocomplete="off" placeholder="輸入藥局名稱或分店"'))}
 ${choices.length?`<div class="rxchoices" role="group" aria-label="快速代入藥局">${quick}</div>`:''}
 <label class="rxremember" ${!value.trim()||known?'hidden':''}><input type="checkbox" name="rememberPlace">同時加入常用藥局</label>
 </div>`
}
function rxPlaceUpdate(f,chosen){
 const el=f.elements.namedItem('pharmacy')
 if(!el)return
 if(chosen!==undefined)el.value=chosen
 const key=Rx.pharmacyKey(el.value)
 for(const b of f.querySelectorAll('.rxchoice'))b.setAttribute('aria-pressed',String(key===Rx.pharmacyKey(b.dataset.name)))
 const quick=f.elements.namedItem('quickPlace')
 if(quick)quick.value=''
 const box=f.elements.namedItem('rememberPlace')
 const hidden=!key||!!Rx.savedPharmacy(profile,el.value)
 if(hidden)box.checked=false
 box.closest('label').hidden=hidden
}
const rxRemember=f=>!!f.elements.namedItem('rememberPlace')?.checked
function rxPlaces(id=''){
 const places=Rx.pharmacies(profile),old=places.find(x=>x.id===id)
 modal('常用藥局',`<div class="stack">
 <div class="row">${rxIcon('Bookmark')}<div class="grow"><h3>${esc(profile.name)}的常用藥局</h3><small>${isDemo()?'示範清單重新開啟後重設。':'這份清單只供目前成員使用。'}編輯或移除不會改動慢箋或歷次領藥紀錄。</small></div></div>
 <form class="rxplaceform" id="rxPlaces" data-id="${old?.id||''}">
 ${field(old?'修改藥局名稱':'新增常用藥局',input('placeName',old?.name||'','maxlength="120" required placeholder="藥局名稱，可加上分店"'))}
 <div class="formerr" role="alert"></div>
 <div class="row end">${old?button('rxplaces','取消編輯','plain'):''}<button type="submit" class="primary rxprimary">${old?ic('Check',19)+'儲存名稱':ic('Plus',19)+'加入常用'}</button></div>
 </form>
 <section class="rxplacelist"><h3>已儲存 · ${places.length} 間</h3>
 ${places.map(x=>`<div class="row"><strong class="grow">${esc(x.name)}</strong>${button('rxrename:'+x.id,ic('Pencil',19),'iconbtn','編輯 '+x.name)}${button('rxforget:'+x.id,ic('Trash2',19),'iconbtn red','移除 '+x.name)}</div>`).join('')||'<small>加入常用藥局後，確認領藥時就能直接點選代入。</small>'}</section>
 </div>`,'compact')
 editing=true
 if(old)$('#rxPlaces [name=placeName]').select()
}
async function rxPlaceSave(f){
 const edit=f.dataset.id
 Rx.savePharmacy(profile,val('placeName'),edit)
 if(await persist()){rxPlaces();toast(edit?'已更新常用藥局':'已加入常用藥局')}
}
function rxChangePlace(r,recId,history){
 const i=r?.receipts.findIndex(x=>x.id===recId)
 if(i==null||i<0)return toast('請重新開啟領藥紀錄')
 const rec=r.receipts[i]
 modal(rec.pharmacy?'修改領藥藥局':'補填領藥藥局',`<form class="stack" id="rxPastPlace" data-id="${r.id}" data-rec="${rec.id}" data-back="${history?'history':'detail'}">
 ${rxHead(r)}
 <div class="rxtint">第 ${i+1} 次 · ${rxDate(rec.date)} · ${rec.posted?'已入庫':'僅補登'}</div>
 ${rxPharmacyField(rec.pharmacy||'',r)}
 <small>只更新這次的藥局。清空欄位可移除藥局名稱，庫存和領藥數量都會保留。</small>
 ${saveBtn('儲存藥局')}</form>`,'compact')
 editing=true
}
async function rxPastPlaceSave(f){
 const {id,rec,back}=f.dataset
 Rx.setReceiptPharmacy(profile,id,rec,val('pharmacy'),rxRemember(f))
 if(await persist()){
  closeModal()
  if(back==='history')rxHistory()
  else rxView(rxFind(id))
  toast('已更新這次的領藥藥局，庫存不變')
 }
}


function rxPage(){
 const all=Rx.list(profile)
 const context=rxFilters(),visible=all.filter(r=>Chronic.matches(r,context)),rows=visible.filter(r=>r.archived===rxArchive).sort((a,b)=>(Rx.phase(a,today()).next?.open||'z').localeCompare(Rx.phase(b,today()).next?.open||'z'))
 return `<section>${boxTop()}
 <div class="spread wraprow rxrow"><div class="row tight">${button('rxtab:live','使用中 '+visible.filter(r=>!r.archived).length,'tab '+(!rxArchive?'on':''))}${button('rxtab:old','已封存 '+visible.filter(r=>r.archived).length,'tab '+(rxArchive?'on':''))}</div><div class="row tight rxlinks">${button('rxplaces',ic('Bookmark',18)+'常用藥局','plain')}${button('rxhistory',ic('History',18)+'領藥紀錄','plain')}</div></div>
 ${isDemo()?`<div class="rxdemo">小晴的示範慢箋，重新開啟後重設。${button('start',store.people.length?'切換成員':'建立我的藥盒','plain')}</div>`:''}
 ${rxTools(context,all)}
 ${!rows.length&&(context.clinic||context.dept)?empty("這個篩選範圍沒有慢箋",button("rxclear","清除篩選","sub")):rows.length?`<div class="rxgrid">${rows.map(rxCard).join('')}</div>`:empty(rxArchive?'尚無封存的慢箋':'將藥盒內的藥品加入同一張慢箋',rxArchive?'':button(profile.meds.length?'rxnew':'new',ic('Plus')+(profile.meds.length?'建立第一張慢箋':'先新增藥物'),'primary rxprimary'))}
 <small class="rxfooter">可領日依給藥期程估算，請以處方箋、院所或藥局確認的日期為準。領藥與服藥分開記錄。</small></section>`
}
function rxReceipt(r,rec,i,history=false){
 return `<div class="rxreceipt"><div class="spread wraprow"><b>第 ${i+1} 次 · ${rxDate(rec.date)}</b>${rxTag(rec.posted?'已入庫':'僅補登',rec.posted?'green':'')}</div>
 <div class="rxwhere"><div class="grow"><small>領藥藥局</small><strong>${esc(rec.pharmacy||'未記錄')}</strong></div>${button((history?'rxhistplace:':'rxrecplace:')+r.id+':'+rec.id,ic('Pencil',16)+(rec.pharmacy?'修改':'補填'),'plain',(rec.pharmacy?'修改':'補填')+'第 '+(i+1)+' 次領藥藥局 · '+r.name)}</div>
 ${rec.items.map(t=>rxLine(rxTitle(t),t.qty+' '+esc(t.unit))).join('')}</div>`
}
function rxHistory(){
 const receipts=Rx.list(profile).flatMap(r=>r.receipts.map((rec,i)=>({r,rec,i}))).sort((a,b)=>b.rec.date.localeCompare(a.rec.date))
 modal('領藥紀錄',`<div class="stack"><p>${esc(profile.name)} · 共 ${receipts.length} 筆，含已封存的處方。</p>${receipts.map(({r,rec,i})=>`<section>${button('rxview:'+r.id,ic('ClipboardList')+esc(r.name),'plain rxlink')}${rxReceipt(r,rec,i,true)}</section>`).join('')||'<div class="tint">確認領藥後，實領數量會顯示在這裡。</div>'}</div>`)
}
function rxView(r){
 if(!r)return toast('請重新開啟慢箋')
 const {plan,next,expired}=Rx.phase(r,today()),n=r.receipts.length
 const canPost=!!next&&r.issue<=today()&&!r.archived&&r.items.every(i=>Rx.fit(profile,i))
 modal('慢箋明細',`<div class="stack rxdetail">
 ${rxHead(r)}
 ${rxContinuity(r,true)}
 <div class="rxagenda">
 ${rxLine('開立日期',rxDate(r.issue))}${rxLine('有效期限',rxDate(Rx.expiry(r)))}
 ${rxLine('給藥計畫',r.days+' 天 × '+r.count+' 次，共 '+r.days*r.count+' 天')}
 ${rxLine('預約回診',rxDate(r.visit)+' '+esc(r.visitTime))}
 ${r.pharmacy?rxLine('預設藥局',esc(r.pharmacy)):''}</div>
 ${r.note?`<div class="tint rxnote">${esc(r.note)}</div>`:''}
 ${r.photo?`<details class="rxphoto"><summary>查看處方箋照片</summary><img src="${esc(r.photo)}" alt="處方箋照片"></details>`:''}
 <h3>分次領藥 · 已領 ${n} / ${r.count} 次</h3>
 <div class="rxsteps">${plan.map(t=>`<div class="rxstep ${t.receipt?'rxdone':t===next?'rxnext':''}"><span>${t.receipt?ic('Check',20):t.index+1}</span><div class="grow"><b>第 ${t.index+1} 次 · ${t.receipt?'已領藥':r.archived?'已封存':expired?'已到期':'預計 '+rxDate(t.open)+' 起可領'}</b><small>給藥期間　${rxDate(t.from)} 至 ${rxDate(t.end)}</small>${t.receipt?`<small>實領日期　${rxDate(t.receipt.date)}</small>`:''}</div></div>`).join('')}</div>
 ${canPost?button('rxget:'+r.id,ic('PackagePlus')+(expired?'補登領藥':'確認第 '+(n+1)+' 次領藥'),'primary rxprimary full'):''}
 <h3>藥品與每次預計領取量</h3>
 ${r.items.map(i=>`<div class="rxline"><div class="grow"><strong>${rxTitle(i)}</strong>${i.usage?`<small>${esc(i.usage)}</small>`:""}${!r.archived&&!Rx.fit(profile,i)?'<small class="red">原藥品異動，請編輯慢箋核對。</small>':''}</div><b>${i.qty} ${esc(i.unit)}</b></div>`).join('')}
 ${n?`<h3>領藥紀錄</h3>${r.receipts.map((rec,i)=>rxReceipt(r,rec,i)).reverse().join('')}${r.archived?'':button('rxundo:'+r.id+':'+r.receipts.at(-1).id,'撤銷末次領藥','plain red')}`:''}
 <div class="sep"></div>
 ${!r.archived?button('rxedit:'+r.id,ic('Pencil')+'編輯慢箋','sub rxsub full'):''}
 ${button('rxarchive:'+r.id,r.archived?'恢復慢箋':'封存慢箋','plain full')}
 <small>封存後停止本張慢箋的領藥及回診提醒。既有服藥計畫與庫存會保留，請依醫囑另外核對。</small></div>`)
}
function stockForecastText(f){
 if(f.state==='off')return '未設定庫存'
 if(f.state==='manual')return '按需使用，無固定用罄日'
 if(f.state==='inactive')return '目前沒有使用中排程'
 if(f.state==='enough')return f.empty?'預計 '+rxDate(f.empty)+' 用罄':'預計足夠至排程結束'
 if(f.state==='far')return '未來一年內未見短缺'
 return f.days===0?'今天 '+f.time+' 預估不足':'約 '+f.days+' 天後不足'
}
function inventoryPage(){
 const a=prefs(),s=today()
 const rows=profile.meds.filter(m=>!m.paused&&(!m.end||m.end>=s)).map(m=>{
  const f=Rx.forecast(profile,m,s,now()),level=Rx.severity(f,a.stockLead),low=['low','empty'].includes(stockStatus(m,s))
  const urgent=level!=='ok'||low
  return {m,f,low,level,urgent}
 }).sort((a,b)=>Number(b.urgent)-Number(a.urgent)||(a.f.days??999)-(b.f.days??999))
 const filters={all:['全部',rows],low:['需留意',rows.filter(x=>x.urgent)],off:['未設定',rows.filter(x=>!x.m.stock)]}
 const cards=filters[stockScope][1].map(({m,f,level,low})=>{
  const linked=Rx.owner(profile,m.id)
  const desc=f.state==='short'?(f.empty?'預計用罄　'+rxDate(f.empty):'餘量將不足一次用量')+'<br>首次不足　'+rxDate(f.date)+' '+f.time:''
  return `<article class="panel invcard"><div class="row">${art(m)}<div class="info grow"><strong>${rxTitle(m)}</strong><small>${esc(linked?.name||frequency(m))}</small></div>${m.stock?`<b>${m.stock.left} ${esc(m.unit)}</b>`:''}</div>
 <div class="invstate ${low&&level==='ok'?'soon':level}">${ic(level==='ok'&&!low?'CalendarDays':'TriangleAlert',20)}<div><strong>${stockForecastText(f)}</strong>${desc?`<small>${desc}</small>`:''}${f.uncertain?'<small>有待確認的紀錄，請核對實際餘量。</small>':''}</div></div>
 ${linked?button('rxview:'+linked.id,ic('ClipboardList',18)+'查看慢箋領藥進度','plain rxlink'):''}
 ${stockBlock(m)}</article>`
 }).join('')
 return `<section>${boxTop()}<div class="spread wraprow rxrow"><div class="row wraprow rxscope">${Object.entries(filters).map(([k,[name,set]])=>button('rxscope:'+k,name+' '+set.length,'tab '+(k===stockScope?'on':''))).join('')}</div>${button('rxledger',ic('History',18)+'完整異動歷程','plain')}</div>
 <p class="rxsummary">依目前庫存及未來一年內的排程估算，優先列出快用完的藥品。未確認的當日劑量先納入估算，不會實際扣庫存。</p>
 ${cards?`<div class="meds">${cards}</div>`:empty(stockScope==='low'?'目前沒有庫存警示':stockScope==='off'?'目前沒有未設定的藥物':'尚無使用中的藥物')}</section>`
}


function rxForm(id,mid,source){
 const old=rxFind(id),r=source?Chronic.copy(profile,source.id,today()):structuredClone(old||Rx.newPlan(today()))
 const locked=!!r.receipts.length
 if(r.archived)return toast('請先恢復這張慢箋')
 const meds=profile.meds.filter(m=>!m.paused&&(!m.end||m.end>=today()||r.items.some(i=>i.mid===m.id)))
 if(!meds.length&&!old)return modal('新增慢箋',`<div class="stack"><p>請先在這位成員的藥盒新增藥品與服用時間，再把藥品加入慢箋。</p>${button('new',ic('Plus')+'新增藥物','primary')}</div>`,'compact')
 rxDraft=r;rxPhotoBusy=false
 const textField=(label,k,place='')=>field(label,input(k,r[k],`maxlength="${k==='name'?60:120}" placeholder="${place}" ${k==='name'?'required':''}`))
 const dateField=(label,k,more='')=>field(label,input(k,r[k],`type="date" min="1900-01-01" max="2200-12-31" ${more}`))
 const medlist=meds.map(m=>{
  const i=r.items.find(i=>i.mid===m.id),other=Rx.owner(profile,m.id,source?.id||r.id)
  const changed=i&&!Rx.fit(profile,i),on=!other&&(i||mid===m.id)
  const usage=i&&!changed?(i.usage??(source?Chronic.usage(m):'')):Chronic.usage(m)
  return `<div class="rxpick"><label class="row"><input type="checkbox" name="pick" value="${m.id}" ${on?'checked':''} ${other?'disabled':''}>${art(m)}<div class="grow"><strong>${rxTitle(m)}</strong><small>${other?'已加入 '+esc(other.name):frequency(m)+' · '+esc(m.unit)}</small></div></label>
  <div class="rxqty" ${on?'':'hidden'}>${field('每次領取（'+esc(m.unit)+'）',input('qty'+m.id,changed?'':i?.qty??'','required type="number" min="0.000001" max="1000000000" step="0.000001" inputmode="decimal" placeholder="請核對藥袋" '+(on?'':'disabled')))}</div>
 <div class="usagefield" ${on?'':'hidden'}>${field('處方用法與用量（供比對）',input('usage'+m.id,usage,'maxlength="2000" '+(on?'':'disabled')))}<small>目前藥盒　${esc(Chronic.usage(m))}${m.end?' · 排程至 '+rxDate(m.end):''}</small></div></div>`
 }).join('')
 modal(source?'續開慢箋':old?'編輯慢箋':'新增慢箋',`<form id="rxForm" class="stack rxform" data-id="${r.id}" data-source="${source?.id||''}">
 ${source?`<div class="longhint">${ic('ClipboardList')}<div><b>沿用 ${rxDate(source.issue)} 的處方</b><br>請依新箋核對用量、領取量與開立日。領藥、回診、照片與備註需另外登記。</div></div>`:''}
 <div class="rxtint">${isDemo()?'正在編輯小晴的示範資料，重開即重設。':'成員 · '+esc(profile.name)+'　儲存在這台裝置。'}關聯藥品不會改動服藥計畫或重複建立提醒。</div>
 ${scanPanel('rx')}
 ${textField('慢箋名稱','name','例如　心臟內科長期用藥')}
 <div class="fields">${textField('醫療院所','clinic')}${textField('科別','dept')}</div>
 ${textField('醫師（選填）','doctor')}
 ${rxPharmacyField(r.pharmacy)}
 <h3>${ic('CalendarClock')}給藥期程</h3>
 ${dateField('開立日期','issue','required '+(locked?'readonly':''))}
 <div class="fields">${field('每次給藥天數',input('days',r.days,'type="number" min="1" max="30" required '+(locked?'readonly':'')))}${field('領藥次數',input('count',r.count,'type="number" min="1" max="90" required '+(locked?'readonly':'')))}</div>
 <div class="rxtint" id="rxPreview" aria-live="polite"></div>
 <small>一般依前期給藥末日前 10 天估算可領日。提前領藥不提早下期，延後領取會順延後續估算，原有效期限不變。實際以處方箋、院所或藥局通知為準，特殊情況可手動校正。${locked?'已領藥的慢箋保留原期程。':''}</small>
 <details class="rxcustom"><summary>校正可領日期與有效期限</summary>
 <small>留空使用推算日期，手動填入後會優先採用。</small>
 ${dateField('處方有效期限','until')}<div id="rxDates" class="fields"></div></details>
 <h3>${ic('Pill')}關聯藥盒中的藥品</h3>
 <small>勾選同張處方的藥品，填入每次預計領取的總數量。用法預填藥盒排程或上次處方，供比對用。調整每日提醒請到「藥品管理」。</small>
 ${r.items.some(i=>!Rx.fit(profile,i))?'<div class="note">原藥品異動或已停用。請核對名稱、規格與單位，再選擇下一期藥品。過去的領藥紀錄會保留。</div>':''}
 <div class="rxpicks">${medlist||'請先在藥盒中建立藥品。'}</div>
 <h3>${ic('Stethoscope')}回診與備註</h3>
 <div class="fields">${dateField('預約回診日期','visit')}${field('回診時間',input('visitTime',r.visitTime,'type="time"'))}</div>
 ${field('備註（選填）',`<textarea name="note" maxlength="600" rows="2">${esc(r.note)}</textarea>`)}
 <div class="row wraprow"><label class="sub upload">${ic('Camera',18)}拍照或選取處方箋<input type="file" id="rxPicture" accept="image/*"></label><span id="rxRemove" ${!r.photo?'hidden':''}>${button('rxphoto','移除照片','plain red')}</span></div>
 <small id="rxPhotoState" role="status">照片只保存在裝置與匯出的加密備份中。</small><img id="rxImage" class="rximage" alt="慢箋照片預覽" ${r.photo?'src="'+esc(r.photo)+'"':'hidden'}>
 ${saveBtn(source?'下一步 · 比對新舊處方':old?'儲存慢箋':'建立慢箋')}</form>`)
 editing=true;rxPreview()
}
function rxPreview(){
 const r=rxDraft,dates=$('#rxDates')
 const old=Array.from(dates.querySelectorAll('input'),el=>el.value)
 const config={...r,issue:val('issue'),days:Number(val('days')),count:Number(val('count')),opens:[],until:''}
 const plan=Rx.periods(config)
 if(!plan.length){$('#rxPreview').textContent='請核對日期、天數及次數，總計最多 90 天。';return}
 if(dates.children.length!==plan.length)dates.innerHTML=plan.map((t,i)=>field('第 '+(i+1)+' 次可領日',input('open'+i,old[i]??r.opens[i]??'','type="date" min="1900-01-01" max="2200-12-31"'))).join('')
 $('#rxPreview').innerHTML=`<b>共 ${config.days*config.count} 天 · 有效至 ${rxDate(val('until')||Rx.expiry(config))}</b>${plan.map((t,i)=>rxLine('第 '+(i+1)+' 次預計可領',rxDate(val('open'+i)||t.open))).join('')}`
}
async function rxImageFile(file){
 if(!file)return
 const draft=rxDraft
 rxPhotoBusy=true;$('#rxPhotoState').textContent='正在處理照片…'
 try{
  if(file.size>24000000||!file.type.startsWith('image/'))throw Error()
  const image=new Image(),url=URL.createObjectURL(file)
  try{image.src=url;await image.decode()}finally{URL.revokeObjectURL(url)}
  if(draft!==rxDraft||!$('#rxImage'))return
  const canvas=document.createElement('canvas'),scale=Math.min(1,1900/Math.max(image.naturalWidth,image.naturalHeight))
  canvas.width=Math.round(image.naturalWidth*scale);canvas.height=Math.round(image.naturalHeight*scale)
  canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height)
  const data=canvas.toDataURL('image/jpeg',.87)
  if(data.length>6500000)throw Error()
  draft.photo=data;$('#rxImage').src=data;$('#rxImage').hidden=$('#rxRemove').hidden=false
  $('#rxPhotoState').textContent='已加入照片，儲存後可從慢箋明細查看。'
 }catch{if(draft===rxDraft&&$('#rxPhotoState'))$('#rxPhotoState').textContent='無法讀取照片，請選用 24 MB 以下的 JPG 或 PNG。'}
 finally{if(draft===rxDraft)rxPhotoBusy=false}
}
async function rxSave(f){
 if(rxPhotoBusy)return formError('請稍候，正在處理照片。')
 const r={...rxDraft}
 for(const k of ['name','clinic','dept','doctor','pharmacy','issue','visit','visitTime','note','until'])r[k]=val(k).trim()
 r.days=Number(val('days'));r.count=Number(val('count'))
 r.opens=Array.from(f.querySelectorAll('#rxDates input'),i=>i.value)
 r.items=Array.from(f.querySelectorAll('[name=pick]:checked'),el=>{
  const m=profile.meds.find(m=>m.id===el.value)
  if(!m)throw Error('藥品已異動，請重新開啟表單。')
  return {...Rx.identity(m),qty:Number(val('qty'+m.id)),usage:val('usage'+m.id).trim()}
 })
 if(f.dataset.source)return rxReview(f,r)
 Rx.save(profile,r,{remember:rxRemember(f)})
 if(await persist()){rxDraft=null;rxArchive=false;resetRxFilters();rxNavigate('rx');toast('慢箋已儲存，服藥計畫與庫存維持原設定。')}
}
function rxGet(r){
 const {next,expired}=Rx.phase(r,today())
 if(!r)return toast('請重新開啟慢箋')
 if(r.issue>today())return toast('開立日尚未到，請先核對處方日期')
 if(r.items.some(i=>!Rx.fit(profile,i)))return toast('請先編輯慢箋核對藥品')
 if(!next||r.archived)return toast('沒有尚待確認的批次')
 const rows=r.items.map((i,k)=>{
  const m=Rx.fit(profile,i)
  if(!m)return '<p>藥品資料有異動，請先編輯慢箋。</p>'
  return `<div class="rxreceive">
   <div class="row">${art(m)}<div class="grow"><b>${rxTitle(m)}</b><small>${m.stock?'現有 '+m.stock.left+' '+esc(i.unit):'尚未設定庫存'}</small></div></div>
   <div class="fields">${field('實領數量（'+esc(i.unit)+'）',stockInput('actual'+k,i.qty))}
   ${!m.stock?`<div class="rxbefore">${field('領藥前庫存（'+esc(i.unit)+'）',stockInput('prior'+k,''))}</div>`:''}</div>
   <small class="rxafter"></small></div>`
 }).join('')
 modal('確認第 '+(next.index+1)+' 次領藥',`<form id="rxGet" class="stack" data-id="${r.id}" data-index="${next.index}">
 ${rxHead(r)}<div class="rxtint">預計 ${rxDate(next.open)} 起可領 · 原訂給藥 ${rxDate(next.from)} 至 ${rxDate(next.end)}。請按實際狀況登記，這裡不會寫入服藥紀錄。</div>
 ${field('實際領藥日期',input('picked',expired?'':today(),`type="date" required min="${r.receipts.at(-1)?.date||r.issue}" max="${expired?Rx.expiry(r):today()}"`))}
 <div class="note" id="rxEarly">${check('early','日期早於預計可領日，我已核對並實際領藥',false)}</div>
 ${rxPharmacyField('',r)}
 ${check('only','已計入庫存，這次只補登領藥紀錄',false)}
 <small>請核對每項數量，沒有領到可填 0。確認後會完成整個批次。${r.items.some(i=>!Rx.fit(profile,i).stock)?'尚未追蹤的藥品請填寫領藥前庫存，無餘量請填 0。':''}</small>
 ${rows}
 <div id="rxShift" class="note" hidden></div>
 <div id="rxPostNote" class="rxtint"></div>${saveBtn('確認領藥並入庫')}</form>`)
 editing=true;rxPostPreview($('#rxGet'))
}
function rxPostPreview(f){
 const r=rxFind(f.dataset.id),only=f.elements.namedItem('only').checked
 if(!r)return
 const next=Rx.periods(r)[+f.dataset.index]
 const picked=val('picked'),shift=$('#rxShift')
 shift.hidden=!picked||picked<=next.from||picked>today()||picked>Rx.expiry(r)
 if(!shift.hidden){
  const future=Rx.periods({...r,receipts:[...r.receipts,{date:picked}]})[next.index+1]
  shift.textContent='實際領藥較晚，這期給藥起日按 '+rxDate(picked)+' 估算。'+(future?(future.open>Rx.expiry(r)?'下次預計可領日超過有效期限，請向院所或藥局確認。':'下次預計 '+rxDate(future.open)+' 起可領。'):'')+'處方有效期限不變。'
 }
 $('#rxEarly').hidden=!val('picked')||val('picked')>=next.open
 f.elements.namedItem('early').required=!$('#rxEarly').hidden
 let total=0
 r.items.forEach((i,k)=>{
  const m=Rx.fit(profile,i),qty=Number(val('actual'+k)),prior=f.elements.namedItem('prior'+k)
  if(!m)return
  if(prior){prior.disabled=only||!qty;prior.closest('.rxbefore').hidden=prior.disabled}
  const left=m.stock?.left??(prior&&prior.value!==''?Number(prior.value):null)
  if(qty>0)total++
  const output=f.elements.namedItem('actual'+k).closest('.rxreceive').querySelector('.rxafter')
  output.textContent=only||!qty?'庫存不變':left==null?'請填寫入庫前數量':'入庫後 '+roundQty(left+qty)+' '+i.unit
 })
 $('#rxPostNote').textContent=only?'僅補登，不會增加任何庫存。':'將更新 '+total+' 項庫存，保留原有餘量與排程。'
 f.querySelector('[type=submit]').textContent=only?'確認只補登紀錄':'確認領藥並入庫'
}
async function rxPost(f){
 const r=rxFind(f.dataset.id),prior={}
 const amounts=r.items.map((i,k)=>{
  if(val('prior'+k)!==undefined&&val('prior'+k)!=='')prior[i.mid]=Number(val('prior'+k))
  return Number(val('actual'+k))
 })
 const rec=Rx.receive(profile,r.id,+f.dataset.index,val('picked'),amounts,today(),{pharmacy:val('pharmacy'),remember:rxRemember(f),posted:!f.elements.namedItem('only').checked,prior,early:f.elements.namedItem('early').checked})
 const complete=r.receipts.length===r.count
 if(await persist()){
  rxNavigate('rx')
  toast((rec.posted?'已完成批次入庫':'已補登，庫存未變更')+(complete?' · 本張已領完，請確認下次回診':''))
 }
}


function rxNavigate(view){
 navigate('box',today(),view)
}
function rxHome(){
 const tasks=Rx.tasks(profile,today(),prefs(),{now:now()})
 if(!tasks.length)return ''
 const rows=[]
 for(const kind of ['visit','pickup','renew','forecast']){
  const items=tasks.filter(t=>t.kind===kind)
  if(!items.length)continue
  for(const t of items.slice(0,kind==='forecast'?1:items.length)){
   const stock=kind==='forecast',r=rxFind(t.rid)
   const message=stock?items.length+' 項藥品預計快用完':t.label
   const action=stock?'rxnav:stock':'rxview:'+t.rid
   rows.push(`<div class="rxhome ${stock?'rxwarm':''}">${rxIcon(stock?'Package':kind==='pickup'?'ClipboardList':'CalendarHeart',21)}<div class="grow"><b>${Rx.titles[kind]}</b><div>${r&&!simpleMode()?rxListName(r)+' · ':''}${esc(message)}</div></div>${button(action,stock?'查看庫存':kind==='pickup'?'查看領藥資訊':'查看回診資訊','sub rxsub')}</div>`)
  }
 }
 return `<div class="rxtasks">${rows.join('')}</div>`
}
function rxSettings(){
 const a=prefs()
 const opts=arr=>Object.fromEntries(arr.map(n=>[n,n?n+' 天':'當天']))
 return `<div class="sep"></div><h3>${ic('CalendarClock',22)}慢箋與庫存預測</h3>
 ${check('rxPickup','領藥提醒',a.rxPickup)}
 ${check('rxVisit','回診與續箋提醒',a.rxVisit)}
 ${check('rxStock','預估庫存不足提醒',a.rxStock)}
 <div class="fields">
 ${field('領藥提前提醒',select('rxLead',opts([0,1,3,5,7,10]),String(a.rxLead)))}
 ${field('回診提前提醒',select('visitLead',opts([0,1,3,5,7,14]),String(a.visitLead)))}
 ${field('預估不足前提醒',select('stockLead',opts([1,3,5,7,10,14]),String(a.stockLead)))}
 ${field('慢箋與預測提醒時間',input('rxTime',a.rxTime,'type="time" required'))}</div>
 <small>預計可領藥後每天提示至登記或到期，回診另於前一天和當日提醒。估算依用藥排程，若已觸發數量門檻，優先使用補藥提醒。${!a.on?'目前未開啟用藥提醒，只在首頁顯示提示。':''}</small>`
}
function rxOpenAlert(info){
 if(info.kind==='forecast')return rxNavigate('stock')
 rxNavigate('rx')
 const r=rxFind(info.rid)
 if(r)rxView(r)
}
async function rxAct(a,k,x){
 const r=rxFind(k)
 switch(a){
 case 'rxnav':resetRxFilters();rxNavigate(k);break
 case 'rxtab':rxArchive=k==='old';render();break
 case 'rxscope':stockScope=k;render();break
 case 'rxnew':rxForm();break
 case 'rxview':rxView(r);break
 case 'rxlink':rxLinkDialog(k);break
 case 'rxedit':rxForm(k);break
 case 'rxadd':rxForm(k==='new'?null:k,x);break
 case 'rxget':rxGet(r);break
 case 'rxhistory':rxHistory();break
 case 'rxplaces':rxPlaces();break
 case 'rxrename':rxPlaces(k);break
 case 'rxforget':{
  const entry=Rx.pharmacies(profile).find(t=>t.id===k)
  if(!entry)return toast('請重新開啟清單')
  modal('移除常用藥局？',`<div class="stack"><p>從常用清單移除「${esc(entry.name)}」？慢箋與過去的領藥紀錄會保留。</p><div class="row end">${button('rxplaces','取消','sub')}${button('rxdeleteplace:'+k,'確認移除','danger')}</div></div>`,'compact')
  break
 }
 case 'rxdeleteplace':
  if(profile.id!==modalPerson)return toast('請重新選擇成員')
  Rx.removePharmacy(profile,k)
  if(await persist()){rxPlaces();toast('已從常用藥局移除')}
  break
 case 'rxhistplace':case 'rxrecplace':rxChangePlace(r,x,a==='rxhistplace');break
 case 'rxphoto':rxDraft.photo='';$('#rxPicture').value='';$('#rxImage').hidden=$('#rxRemove').hidden=true;$('#rxPhotoState').textContent='已移除，儲存後生效。';break
 case 'rxarchive':
  confirmUI(r.archived?'恢復慢箋？':'封存慢箋？',esc(r.name)+(r.archived?' 將重新納入領藥與回診管理。':' 將停止慢箋提醒。服藥排程、歷史紀錄與庫存均會保留。'),'rxflip:'+k,r.archived?'恢復':'確認封存');break
 case 'rxflip':{
  const archived=!r.archived
  try{Rx.save(profile,{...r,archived})}catch(err){closeModal();return toast(err.message)}
  if(await persist()){rxNavigate('rx');rxArchive=archived;render();toast(archived?'已封存，原服藥計畫未變更':'已恢復慢箋')}
  break
 }
 case 'rxundo':{
  const rec=r.receipts.at(-1)
  confirmUI('撤銷末次領藥？',esc(r.name)+' · '+rxDate(rec.date)+'。'+(rec.posted?'將從現有庫存扣回本次入庫的數量。':'這是補登紀錄，不會扣回庫存。')+'服藥紀錄不會變動。','rxreverse:'+k+':'+x,'確認撤銷',true)
  break
 }
 case 'rxreverse':
  try{Rx.undo(profile,k,x)}catch(err){return modal('無法撤銷',`<div class="stack"><p>${esc(err.message)}</p>${button('close','關閉','sub')}</div>`,'compact')}
  if(await persist()){rxNavigate('rx');toast('已撤銷末次領藥')}
  break
 default:return longAction(a,k)
 }
}
document.addEventListener('change',ev=>{
 const t=ev.target
 if(t.name==='quickPlace'&&t.value)rxPlaceUpdate(t.form,t.value)
 if(t.id==='rxPicture')rxImageFile(t.files[0])
 if(t.closest('#rxForm')&&t.name==='pick'){
  const box=t.closest('.rxpick').querySelector('.rxqty')
  box.hidden=!t.checked;box.querySelector('input').disabled=!t.checked
  const detail=t.closest('.rxpick').querySelector('.usagefield')
  detail.hidden=!t.checked;detail.querySelector('input').disabled=!t.checked
 }
})
document.addEventListener('input',ev=>{
 const t=ev.target
 if(t.name==='pharmacy'&&t.form)rxPlaceUpdate(t.form)
 if(t.closest('#rxForm')&&(/^(issue|count|days|until|open\d+)$/.test(t.name)))rxPreview()
 if(t.closest('#rxGet'))rxPostPreview(t.closest('#rxGet'))
})

