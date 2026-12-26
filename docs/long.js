'use strict'
let clinicFilters={},reviewDraft=null,historyQuery,reportQuery,comparePair
function resetRxFilters(){clinicFilters={pid:profile?.id,clinic:'',dept:''}}
function rxFilters(){if(clinicFilters.pid!==profile.id)resetRxFilters();return clinicFilters}
const uniqueList=arr=>[...new Set(arr.filter(Boolean))].sort((a,b)=>a.localeCompare(b,'zh-Hant'))
const longSelect=(name,label,choices,value)=>field(label,`<select name="${name}">${choices.map(([k,v])=>opt(k,v,value)).join('')}</select>`)
function centerFields(q,prefix){
 const plans=Rx.list(profile)
 const clinics=uniqueList(plans.map(r=>r.clinic))
 const departments=uniqueList(plans.filter(r=>!q.clinic||r.clinic===q.clinic).map(r=>r.dept))
 const choices=(t,a)=>[['','全部'+t],...a.map(x=>[x,x])]
 return longSelect(prefix+'Clinic','醫療院所',choices('院所',clinics),q.clinic)+longSelect(prefix+'Dept','科別',choices('科別',departments),q.dept)
}
function rxTools(q,all){
 return `<div class="ltTools">
 ${all.length?`<div class="ltFilters">${centerFields(q,'list')}${q.clinic||q.dept?button('rxclear','清除','plain'):''}</div>`:''}
 <div class="ltActions">${button('rxanalysis',ic('ChartNoAxesCombined',18)+'長期統計','sub')}${button('rxledger',ic('History',18)+'完整歷程','sub')}${all.length>1?button('rxcompare',ic('ClipboardList',18)+'處方比對','sub rxsub'):''}</div></div>`
}
function rxContinuity(r,detail=false){
 const next=Chronic.successor(profile,r)
 return `<div class="ltCont">${next?button('rxview:'+next.id,ic('ChevronRight',17)+'查看續箋','plain'):button('rxrenew:'+r.id,ic('ClipboardPlus',18)+'續開慢箋','plain','續開慢箋 · '+r.name)}
 ${r.previousId?button('rxcompare:'+r.id,ic('ClipboardList',17)+'比對前箋','plain','比對前箋 · '+r.name):''}
 ${detail&&r.previousId?button('rxview:'+r.previousId,'查看前箋','plain'):''}
 ${detail?button('rxanalysis:'+r.id,'用藥統計','plain'):''}</div>`
}
function rxDiff(a,b){
 const lines=Chronic.compare(a,b)
 const side=(i,title)=>`<div><small>${title}</small>${i?`<b>${rxTitle(i)} · ${esc(kinds[i.kind])}</b><span>每次領 ${i.qty} ${esc(i.unit)}</span><p>${esc(i.usage||'未保存當時用法，請核對原箋')}</p>`:'<span>未列入</span>'}</div>`
 const plan=(r,title)=>`<div><small>${title} · ${rxDate(r.issue)}</small><b>${esc(r.name)}</b><p>${esc([r.clinic,r.dept,r.doctor].filter(Boolean).join(' · '))}</p><span>${r.days} 天 × ${r.count} 次</span></div>`
 return `<div class="ltPair">${plan(a,'原箋')}${plan(b,'新箋')}</div>
 <div class="ltChips">${['新增','未續列','變更','待核對','相同'].map(t=>{const n=lines.filter(x=>x.status===t).length;return n?rxTag(t+' '+n,t==='相同'?'green':t==='新增'?'':'amber'):''}).join('')}</div>
 ${lines.map(o=>`<section class="ltDiff"><div class="row wraprow">${rxTag(o.status,o.status==='相同'?'green':o.status==='新增'?'':'amber')}<strong>${esc(o.edits.join('、')||o.after?.name||o.before.name)}</strong></div><div class="ltPair">${side(o.before,'原箋')}${side(o.after,'新箋')}</div></section>`).join('')}
 <small>按同一藥品的藥盒編號比對。每次領取量與每次服用劑量分開顯示。「未續列」只表示新箋沒有這一項，原服藥提醒仍會繼續。</small>`
}
function rxReview(f,r){
 const source=rxFind(f.dataset.source)
 Chronic.renew(profile,r,today())
 reviewDraft={r,remember:rxRemember(f),pid:profile.id}
 const left=source.count-source.receipts.length
 const different=r.items.filter(i=>i.usage!==Chronic.usage(Rx.fit(profile,i)))
 const div=document.createElement('div')
 div.id='rxReview';div.className='stack'
 div.innerHTML=`${rxDiff(source,r)}
 <div class="note">確認後會建立新箋並封存原箋。${left?'原箋尚有 '+left+' 次未登記，請先核對。':''}原箋的領藥與回診提醒會停止，已登記的庫存和領藥紀錄都會保留。</div>
 ${different.length?`<div class="note">${different.map(rxTitle).join('、')} 的處方用法與藥盒排程不同，請另外核對「藥品管理」。</div>`:''}
 ${check('ackRenew','我已核對新處方，了解每日服藥排程不會自動更改',false)}
 <div class="formerr" role="alert"></div><div class="ltActions">${button('rxback','返回修改','sub')}${button('rxcommit','確認續開並封存原箋','primary rxprimary','',true)}</div>`
 f.hidden=true;f.after(div);$('#modal-title').textContent='核對新舊處方';$('.inside').scrollTop=0
}
async function rxCommit(){
 if(!reviewDraft||reviewDraft.pid!==profile.id||modalPerson!==profile.id||!$('#rxReview [name=ackRenew]')?.checked)return
 const {r,remember}=reviewDraft
 try{Chronic.renew(profile,r,today(),{commit:true,remember})}
 catch(e){$('#rxReview .formerr').textContent=e.message;return}
 reviewDraft=null;rxDraft=null
 if(await persist()){
  resetRxFilters();rxNavigate('rx');rxView(rxFind(r.id));toast('已續開慢箋。庫存與每日用藥排程維持原設定。')
 }
}
function showCompare(id,refresh=false){
 const all=Rx.list(profile).slice().sort((a,b)=>b.issue.localeCompare(a.issue))
 if(all.length<2)return toast('至少需要兩張慢箋才能比對')
 if(!refresh){
  const b=rxFind(id)||all.find(x=>x.previousId&&!x.archived)||all[0]
  comparePair={after:b.id,before:b.previousId||all.find(r=>r!==b).id}
 }
 const {before,after}=comparePair
 const opts=all.map(r=>[r.id,rxDate(r.issue)+' · '+r.name+' · '+rxListText(r)])
 modal('處方比對',`<div class="stack"><div class="ltFilters">${longSelect('pairA','原箋',opts,before)}${longSelect('pairB','新箋',opts,after)}</div>
 ${before===after?'<div class="note">請選擇兩張不同的慢箋。</div>':rxDiff(rxFind(before),rxFind(after))}</div>`,'longwide')
}
const rxListText=r=>[r.clinic,r.dept].filter(Boolean).join(' · ')||'未指定院所'
const longEntry=()=>`<button class="ltEntry" data-do="rxanalysis">${rxIcon('ChartNoAxesCombined')}<span class="grow"><strong>長期統計與回診摘要</strong><small>月、季、年趨勢 · 依院所和藥品查看</small></span>${ic('ChevronRight')}</button>`
function medChoices(q,all=[]){
 const names=new Map(profile.meds.map(m=>[m.id,Chronic.label(m)]))
 const ids=new Set()
 for(const r of Rx.list(profile).filter(r=>Chronic.matches(r,{...q,mid:''}))){
  for(const i of Chronic.linkedItems(r)){ids.add(i.mid);if(!names.has(i.mid))names.set(i.mid,Chronic.label(i))}
 }
 for(const e of Object.values(profile.logs))if(!names.has(e.id))names.set(e.id,Chronic.label(e))
 for(const row of all){
  if(row.rec)for(const i of row.rec.items)if(!names.has(i.mid))names.set(i.mid,Chronic.label(i))
  if(row.name&&!names.has(row.mids[0]))names.set(row.mids[0],row.name)
 }
 return [['','全部藥品'],...[...names].filter(([id])=>!q.clinic&&!q.dept||ids.has(id))]
}
function historyLine(row){
 const {r,rec,e,kind,unit}=row
 if(kind==='stock'||kind==='close'){
  const detail=row.visit
  const more=detail?[detail.r.name,'第 '+detail.n+' 次',detail.rec.pharmacy].filter(Boolean).join(' · '):e?.doseDay?'服藥日 '+rxDate(e.doseDay):''
  return `<article class="ltMovement"><div class="spread wraprow"><b>${esc(row.name)}</b><small>${rxDate(row.date)} ${row.time||''}</small></div>${e?`<div class="spread wraprow">${rxTag(Chronic.actions[e.type],e.delta>0?'green':'')}<strong>${e.delta>0?'+':''}${e.delta} ${esc(unit)} · 餘 ${e.left}</strong></div>${e.short?'<small>當時數量不足，請核對實物</small>':''}`:rxTag('原庫存追蹤結束 · '+unit)}${more?`<small>${esc(more)}</small>`:''}</article>`
 }
 const status=kind==='reversal'?'已撤銷領藥':row.voided?'原紀錄 · 已撤銷':rec.posted?'已入庫':'僅補登'
 return `<article class="ltMovement ltVisit"><div class="spread wraprow"><b>${esc(r.name)} · 第 ${row.n} 次</b><small>${rxDate(row.date)}</small></div><div class="row wraprow">${rxTag(status,row.voided?'amber':'green')}${esc(rec.pharmacy||'藥局未記錄')}</div><span>${rec.items.map(i=>rxTitle(i)+' '+i.qty+' '+esc(i.unit)).join('、')}</span><small>${esc(rxListText(r))} · ${kind==='reversal'?'原領藥日 '+rxDate(rec.date):'領藥日'}</small></article>`
}
function showLedger(mid='',refresh=false){
 if(!refresh)historyQuery={mid,kind:'',limit:30}
 const q=historyQuery,all=Chronic.ledger(profile)
 const rows=all.filter(row=>(!q.mid||row.mids.includes(q.mid))&&(!q.kind||(q.kind==='visit'?row.rec:!row.rec)))
 const html=`<div class="stack"><div class="ltFilters">${longSelect('historyKind','顯示項目',[['','全部異動'],['visit','領藥與撤銷'],['stock','庫存異動']],q.kind)}${longSelect('historyMed','藥品',medChoices(q,all),q.mid)}</div>
 <small>${esc(profile.name)} · 共 ${rows.length} 筆。領藥依實領日，庫存與撤銷依登錄時間。一次領藥可包含多筆庫存異動。升級前僅保留舊版仍有的紀錄。</small>
 <div id="ltRows">${rows.slice(0,q.limit).map(historyLine).join('')||empty('沒有符合的異動紀錄')}</div>
 ${rows.length>q.limit?button('rxmore','再顯示 30 筆','sub full'):''}</div>`
 modal('領藥與庫存歷程',html,'longwide')
}

const pct=o=>Chronic.rate(o)==null?'—':Chronic.rate(o)+'%'
const longScope=q=>[q.clinic,q.dept,q.mid&&medChoices(q).find(([k])=>k===q.mid)?.[1]].filter(Boolean).join(' · ')||'全部藥品'
function trend(g,q){
 const count=g.groups.length
 if(!count||!g.totals.total)return '<div class="ltBlank">這段期間沒有已到時的固定排程。</div>'
 const monthly=q.kind==='month'
 return `<div class="ltPlot ${monthly?'ltDaily':''}" style="--n:${count}">${g.groups.map((x,i)=>{
  const caption=(monthly?x.name+' 日':x.name+' 月')+' · 已服 '+x.taken+' / '+x.total
  const label=monthly?x.name:x.name+'月'
  return `<button data-do="rxbar:${i}" class="ltBar" aria-label="${caption}" title="${caption}"><span class="ltTrack ${x.total?'':'noData'}"><i style="height:${Chronic.rate(x)||0}%"></i></span><small>${label}</small></button>`
 }).join('')}</div><small>左右滑動並點選${monthly?'日期':'月份'}查看明細。綠色為已服紀錄比例，灰色為無排程。</small>`
}
function longBreakdown(g){
 return g.meds.map(row=>`<div class="ltMed"><div class="spread"><b>${esc(row.name)}</b><strong>${pct(row)}</strong></div><div class="ltMeter"><i style="width:${Chronic.rate(row)||0}%"></i></div><small>已服 ${row.taken} / ${row.total}　略過 ${row.skip}　不確定 ${row.unknown}　未記錄 ${row.open}${row.manual?'　手動已服 '+row.manual:''}</small></div>`).join('')||'<small>此期間沒有符合的用藥。</small>'
}
function reportStart(r){
 const {clinic,dept}=r||rxFilters()
 reportQuery={pid:profile.id,anchor:today(),kind:'month',mid:'',clinic,dept};showAnalysis()
}
function showAnalysis(){
 const q=reportQuery,g=Chronic.summary(profile,q,now()),t=g.totals
 const kinds=[['month','月'],['quarter','季'],['year','年']]
 modal('長期用藥統計',`<div class="stack ltStats">
 <div class="spread wraprow"><strong>${esc(profile.name)}${isDemo()?' · 示範':''}</strong><div class="ltTimes">${kinds.map(([v,name])=>button('rxperiod:'+v,name,'tab '+(q.kind===v?'on':''),'按'+name+'統計')).join('')}</div></div>
 <div class="ltRange">${button('rxstep:prev',ic('ChevronLeft'),'sub','上一期',g.span.prev<'1900-01-01')}<div><b>${g.span.title}</b><small>${rxDate(g.span.start)} 至 ${rxDate(g.end)}</small></div>${button('rxstep:next',ic('ChevronRight'),'sub','下一期',g.span.next>today())}</div>
 <div class="ltFilters">${Rx.list(profile).length?centerFields(q,'stats'):''}${longSelect('statsMed','藥品',medChoices(q),q.mid)}</div>
 <div class="ltResults"><div class="ltTop"><div class="ltDial" style="--p:${Chronic.rate(t)||0}%"><b>${pct(t)}</b></div><div><b>已服紀錄率</b><div>已服 ${t.taken} / ${t.total} 次</div><small>手動已服另計 ${t.manual} 次</small></div></div>
 <div class="ltCounts">${[['略過',t.skip],['不確定',t.unknown],['未記錄',t.open],['領藥',g.pickups.length]].map(([name,n])=>`<div><strong>${n}</strong><small>${name}</small></div>`).join('')}</div></div>
 <small>依已到時或已記錄的固定排程計算，未記錄不代表未服用。${q.clinic||q.dept?'依所選院所與科別歷次慢箋關聯的藥品統計，包含這些藥品在選定期間的全部排程。':''}</small>
 <div class="ltActions">${button('rxreport',ic('FileText')+'回診摘要與匯出','primary')}${button('rxledger:'+q.mid,ic('History',18)+'完整歷程','sub')}</div>
 <section class="ltTrend"><h3>${q.kind==='month'?'每日':'每月'}紀錄趨勢</h3>${trend(g,q)}</section>
 <h3>分藥品統計</h3><div>${longBreakdown(g)}</div>
 ${g.pending.length?`<details><summary>查看未記錄、略過與不確定的日期</summary>${g.days.filter(x=>x.total>x.taken).reverse().map(x=>longDay(x)).join('')}</details>`:''}
 </div>`,'longwide')
 const plot=$('.ltPlot')
 if(plot)plot.scrollLeft=plot.scrollWidth
}
const longDay=d=>button('rxday:'+d.date,`<span>${rxDate(d.date)}</span><small>已服 ${d.taken} / ${d.total} · 未記錄 ${d.open}</small>${ic('ChevronRight',16)}`,'ltDay')
function longBucket(i){
 const g=Chronic.summary(profile,reportQuery,now()),bucket=g.groups[i]
 if(!bucket)return
 modal('期間明細',`<div class="stack">${button('rxresume',ic('ChevronLeft')+'回統計','plain')}<b>${rxDate(bucket.from)} 至 ${rxDate(bucket.to)}</b><p>已服 ${bucket.taken} / ${bucket.total} 次　略過 ${bucket.skip} 次　不確定 ${bucket.unknown} 次　未記錄 ${bucket.open} 次</p><small>點選日期可查看當天所有藥品的服藥紀錄。</small><div>${g.days.filter(d=>d.date>=bucket.from&&d.date<=bucket.to).map(longDay).join('')}</div></div>`)
}
function showReport(){
 const q=reportQuery,g=Chronic.summary(profile,q,now())
 modal('回診用藥摘要',`<div class="stack">
 <div class="spread wraprow">${button('rxresume',ic('ChevronLeft')+'回統計','plain')}<small>${esc(profile.name)} · ${g.span.title}</small></div>
 <div class="note">匯出的檔案含成員姓名與用藥資料，沒有加密。僅包含目前成員和所選範圍，請妥善保存。</div>
 ${SmartCare.list(profile).length?check('includeCare',q.mid||q.clinic||q.dept?'附加範圍內的服藥後反應與備註':'附加健康量測、反應與備註',false):''}
 ${field('回診想詢問的事項（選填，只加入這次報表）','<textarea name="visitMemo" rows="2" maxlength="600" placeholder="可填寫近期觀察與回診問題"></textarea>')}
 <div class="ltActions">${button('rxfile:html',ic('Download',18)+'下載可列印摘要','primary')}${button('rxfile:csv',ic('Download',18)+'匯出 CSV','sub')}</div>
 <small>可列印摘要可離線開啟，亦可用瀏覽器列印或另存 PDF。</small>
 <section class="ltSheet">${VisitReport.content(profile,g,q,longScope(q),'',isDemo())}</section></div>`,'longwide')
}
async function longAction(a,k){
 const r=rxFind(k)
 if(['rxstep','rxperiod','rxresume','rxreport','rxfile','rxbar'].includes(a)&&profile.id!==reportQuery?.pid)return toast('請重新選擇成員')
 switch(a){
  case 'rxrenew':
   try{rxForm(null,null,r)}catch(e){toast(e.message)}break
  case 'rxback':
   $('#rxReview')?.remove();$('#rxForm').hidden=false;$('#modal-title').textContent='續開慢箋';reviewDraft=null;break
  case 'rxcommit':return rxCommit()
  case 'rxcompare':return showCompare(k)
  case 'rxclear':resetRxFilters();render();break
  case 'rxledger':return showLedger(k)
  case 'rxmore':{
   const offset=$('.inside').scrollTop
   historyQuery.limit+=30;showLedger('',true);$('.inside').scrollTop=offset;break
  }
  case 'rxanalysis':return reportStart(r)
  case 'rxperiod':reportQuery.kind=k;showAnalysis();break
  case 'rxstep':reportQuery.anchor=Chronic.period(reportQuery.anchor,reportQuery.kind)[k];showAnalysis();break
  case 'rxbar':return longBucket(+k)
  case 'rxday':navigate('records',k);break
  case 'rxresume':return showAnalysis()
  case 'rxreport':return showReport()
  case 'rxfile':{
   const q=reportQuery,g=Chronic.summary(profile,q,now())
   const body=VisitReport.file(k,profile,g,q,longScope(q),$('#modal [name=visitMemo]').value,isDemo(),$('#modal [name=includeCare]')?.checked?SmartCare.sections(profile,g,q):[])
   return download(body,'PillDay-Visit-'+g.span.start+'_'+g.end+'.'+k,k==='csv'?'text/csv;charset=utf-8':'text/html;charset=utf-8')
  }
 }
}
document.addEventListener('change',event=>{
 const t=event.target,key=t.name
 if(key==='includeCare'){
  const q=reportQuery,g=Chronic.summary(profile,q,now())
  $('.ltSheet').innerHTML=VisitReport.content(profile,g,q,longScope(q),$('#modal [name=visitMemo]').value,isDemo(),t.checked?SmartCare.sections(profile,g,q):[])
 }
 if(key==='ackRenew')$('#rxReview button[data-do=rxcommit]').disabled=!t.checked
 if(key==='listClinic'||key==='listDept'){
  const q=rxFilters()
  if(key==='listClinic'){q.clinic=t.value;q.dept=''}else q.dept=t.value
  render()
 }
 if(['statsClinic','statsDept','statsMed'].includes(key)){
  const q=reportQuery
  if(key==='statsClinic'){q.clinic=t.value;q.dept='';q.mid=''}
  if(key==='statsDept'){q.dept=t.value;q.mid=''}
  if(key==='statsMed')q.mid=t.value
  showAnalysis()
 }
 if(key==='pairA'||key==='pairB'){comparePair[key==='pairA'?'before':'after']=t.value;showCompare('',true)}
 if(key==='historyKind'||key==='historyMed'){
  historyQuery[key==='historyKind'?'kind':'mid']=t.value;historyQuery.limit=30;showLedger('',true)
 }
})
