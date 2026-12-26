'use strict'
// A prescription references the member's existing medicines. Receipts store snapshots.
const Rx=(({uid,day,diff,date,ymd,stamp,slotsFor,roundQty,countStock,addStock,units,stockLog,validInventory})=>{
 const isDate=s=>typeof s==='string'&&/^\d{4}-\d\d-\d\d$/.test(s)&&ymd(date(s))===s
 const isTime=t=>typeof t==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(t)
 const isId=x=>typeof x==='string'&&/^[0-9a-f]{20}$/.test(x)
 const num=x=>Number.isFinite(x)&&x>=0&&x<=1e9&&x===roundQty(x)
 const txt=(x,n=120)=>typeof x==='string'&&x.length<=n
 const ensure=(ok,msg)=>{if(!ok)throw Error(msg)}
 const identity=m=>({mid:m.id,name:m.name,unit:m.unit,strength:m.strength||'',kind:m.kind})
 const presets={rxPickup:true,rxVisit:true,rxStock:true,rxLead:3,visitLead:7,stockLead:7,rxTime:'09:00'}
 const titles={pickup:'慢箋領藥提醒',visit:'回診提醒',renew:'續箋提醒',forecast:'庫存天數提醒'}
 const newPlan=s=>({id:uid(),name:'',clinic:'',dept:'',doctor:'',pharmacy:'',note:'',photo:'',issue:s,days:28,count:3,until:'',opens:[],visit:'',visitTime:'',items:[],receipts:[],archived:false})
 const list=p=>p.rx||[]
 // A pharmacy saved on a receipt is an independent snapshot, never a live reference.
 const pharmacies=p=>p.pharmacies||[]
 const pharmacyKey=name=>name.normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase()
 function pharmacyName(raw){
  ensure(typeof raw==='string'&&txt(raw.trim())&&!/[\r\n]/.test(raw),'藥局名稱請使用單行文字，最多 120 字')
  return raw.trim()
 }
 function savedPharmacy(p,name){
  const key=pharmacyKey(name)
  return pharmacies(p).find(x=>pharmacyKey(x.name)===key)
 }
 function savePharmacy(p,raw,id=''){
  const name=pharmacyName(raw),other=savedPharmacy(p,name)
  ensure(name,'請輸入藥局名稱')
  ensure(!other||other.id===id,'這間藥局已在常用清單中')
  if(id){
   const entry=pharmacies(p).find(x=>x.id===id)
   ensure(entry,'找不到這間常用藥局，請重新開啟清單')
   entry.name=name
   return entry
  }
  const entry={id:uid(),name}
  ;(p.pharmacies??=[]).push(entry)
  return entry
 }
 function removePharmacy(p,id){
  ensure(pharmacies(p).some(x=>x.id===id),'找不到這間常用藥局')
  p.pharmacies=p.pharmacies.filter(x=>x.id!==id)
 }
 function rememberPharmacy(p,name,remember){
  if(remember&&name&&!savedPharmacy(p,name))savePharmacy(p,name)
 }
 function setReceiptPharmacy(p,id,recId,raw,remember=false){
  const rec=list(p).find(r=>r.id===id)?.receipts.find(x=>x.id===recId)
  ensure(rec,'找不到這次領藥紀錄，請重新開啟')
  const name=pharmacyName(raw)
  rememberPharmacy(p,name,remember)
  rec.pharmacy=name
 }
 const owner=(p,mid,except)=>list(p).find(r=>!r.archived&&r.id!==except&&r.items.some(i=>i.mid===mid))
 const expiry=r=>r.until||day(r.issue,r.count*r.days-1)
 function periods(r){
  if(!isDate(r.issue)||!Number.isInteger(r.days)||r.days<1||r.days>30||!Number.isInteger(r.count)||r.count<1||r.count*r.days>90)return []
  // Early collection does not advance coverage. A late pickup delays
  // the next period without extending the original prescription deadline.
  let start=r.issue
  return Array.from({length:r.count},(_,i)=>{
   const receipt=r.receipts[i],suggested=i?day(start,-11):r.issue
   const from=receipt?.date>start&&isDate(receipt.date)?receipt.date:start
   const end=day(from,r.days-1)
   start=day(end,1)
   return {index:i,from,end,open:r.opens[i]||(suggested<r.issue?r.issue:suggested),receipt}
  })
 }
 function phase(r,s){
  const plan=periods(r),next=plan[r.receipts.length],expired=s>expiry(r)
  const outside=!!next&&next.open>expiry(r)
  const status=r.archived?'已封存':!next?'已領完':expired?'已到期':outside?'請核對日期':s>=next.open?'預計可領藥':'尚未開放'
  return {plan,next,expired,outside,status,ready:!r.archived&&!expired&&!!next&&s>=next.open}
 }
 function validRow(i,allowZero=false){
  return i&&isId(i.mid)&&txt(i.name)&&i.name.trim()&&txt(i.strength)&&(i.usage===undefined||txt(i.usage,2000))&&txt(i.kind)&&units.includes(i.unit)&&num(i.qty)&&(allowZero||i.qty>0)
 }
 function validate(r){
  ensure(r&&isId(r.id)&&typeof r.archived==='boolean'&&txt(r.name,60)&&r.name.trim(),'請輸入慢箋名稱')
  ensure(['clinic','dept','doctor','pharmacy'].every(k=>txt(r[k]))&&txt(r.note,600),'請核對慢箋資料')
  ensure(txt(r.photo,6500000)&&(!r.photo||/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(r.photo)),'請重新選擇處方箋照片')
  ensure(Array.isArray(r.opens)&&Array.isArray(r.receipts)&&r.receipts.length<=r.count,'領藥次數不得少於已領批次')
  const plan=periods(r)
  ensure(r.opens.every(d=>d===''||isDate(d)),'請核對可領日期')
  ensure(plan.length&&r.opens.length<=r.count,'請檢查日期、每次天數與次數。每次最多 30 天，總計最多 90 天。')
  ensure((r.until===''||isDate(r.until))&&expiry(r)>=r.issue,'請核對處方有效期限')
  ensure((!r.visit&&r.visit===''||isDate(r.visit))&&(r.visitTime===''||isTime(r.visitTime)&&r.visit),'請填寫正確的回診日期與時間')
  plan.forEach(({open},i)=>{
   const delayed=!r.opens[i]&&i>0&&plan[i-1].end>day(r.issue,i*r.days-1)
   ensure(isDate(open)&&open>=r.issue&&(open<=expiry(r)||delayed)&&(!i||open>=plan[i-1].open||!!plan[i-1].receipt&&plan[i-1].receipt.date<=open),'第 '+(i+1)+' 次可領日必須依序落在處方期限內')
  })
  ensure(Array.isArray(r.items)&&r.items.length&&r.items.every(i=>validRow(i))&&new Set(r.items.map(i=>i.mid)).size===r.items.length,'請勾選藥品並核對每次預計領取的數量')
  ensure(new Set(r.receipts.map(rec=>rec?.id)).size===r.receipts.length,'領藥紀錄重複')
  ensure(r.previousId===undefined||isId(r.previousId)&&r.previousId!==r.id,'請核對上次慢箋')
  ensure(r.voids===undefined||Array.isArray(r.voids)&&r.voids.every(v=>v&&isId(v.id)&&isDate(v.date)&&Number.isInteger(v.index)&&v.index>=0&&v.index<90&&Number.isFinite(v.voidAt)&&Math.abs(v.voidAt)<8640000000000000&&typeof v.posted==='boolean'&&(v.pharmacy===undefined||txt(v.pharmacy))&&Array.isArray(v.items)&&v.items.length&&v.items.every(i=>validRow(i,true))),'請核對撤銷的領藥紀錄')
  let last=r.issue
  for(const rec of r.receipts){
   ensure(rec&&(rec.pharmacy===undefined||txt(rec.pharmacy)&&!/[\r\n]/.test(rec.pharmacy)),'請核對實際領藥藥局')
   ensure(rec&&isDate(rec.date)&&rec.date>=last&&rec.date<=expiry(r)&&typeof rec.posted==='boolean'&&isId(rec.id)&&Array.isArray(rec.items)&&rec.items.length&&new Set(rec.items.map(i=>i.mid)).size===rec.items.length&&rec.items.some(i=>i.qty>0)&&rec.items.every(i=>validRow(i,true)&&(!rec.posted||!i.qty||isId(i.epoch))),'請核對歷次領藥日期與數量')
   last=rec.date
  }
  return true
 }
 function fit(p,i){
  const m=p.meds.find(m=>m.id===i.mid)
  return m&&!m.paused&&m.unit===i.unit&&m.name===i.name&&(m.strength||'')===i.strength&&m.kind===i.kind?m:null
 }
 function save(p,r,{remember=false}={}){
  validate(r)
  const old=list(p).find(x=>x.id===r.id)
  if(old)ensure(old.previousId===r.previousId,'前箋關聯不能變更')
  if(r.previousId){
   const parent=list(p).find(x=>x.id===r.previousId)
   ensure(parent&&parent.issue<=r.issue,'開立日期不可早於前箋')
   ensure(!list(p).some(x=>x.previousId===r.previousId&&x.id!==r.id),'原慢箋已續開')
  }
  ensure(!list(p).some(x=>x.previousId===r.id&&x.issue<r.issue),'開立日期不可晚於續箋')
  if(old?.receipts.length)ensure(['issue','days','count'].every(k=>old[k]===r[k])&&JSON.stringify(r.receipts)===JSON.stringify(old.receipts),'已領藥的慢箋請保留原期程及紀錄')
  if(!r.archived)for(const i of r.items){
   ensure(fit(p,i),'藥品資料已變更，請重新選擇')
   ensure(!owner(p,i.mid,r.id),i.name+' 已在另一張使用中的慢箋，請先核對或封存舊箋。')
  }
  if(remember)rememberPharmacy(p,pharmacyName(r.pharmacy),true)
  if(old)Object.assign(old,r)
  else (p.rx??=[]).push(r)
 }
 function validFamily(data){
  const a=data.prefs
  for(const [k,v] of Object.entries(presets)){
   if(a[k]===undefined)continue
   if(typeof v==='boolean'?typeof a[k]!=='boolean':k==='rxTime'?!isTime(a[k]):!Number.isInteger(a[k])||a[k]<0||a[k]>30)return false
  }
  return data.people.every(p=>{
   if(!p)return false
   if(p.pharmacies!==undefined){
    const entries=p.pharmacies
    if(!Array.isArray(entries)||!entries.every(x=>x&&isId(x.id)&&txt(x.name)&&x.name.trim()&&!/[\r\n]/.test(x.name)))return false
    if(new Set(entries.map(x=>x.id)).size!==entries.length||new Set(entries.map(x=>pharmacyKey(x.name))).size!==entries.length)return false
   }
   if(p.pastStock!==undefined&&(!Array.isArray(p.pastStock)||!p.pastStock.every(x=>x&&isId(x.mid)&&txt(x.name,500)&&x.stock&&validInventory(x)&&Number.isFinite(x.closed)&&Math.abs(x.closed)<8640000000000000)))return false
   if(p.rx===undefined)return true
   if(!Array.isArray(p.rx))return false
   try{
    const active=new Set(),ids=new Map(),linked=new Set(),batches=new Set()
    // Parents are appended before children. Reject cycles and forked renewals.
    for(const r of p.rx){
     validate(r)
     if(ids.has(r.id))return false
     if(r.previousId){
      if(!ids.has(r.previousId)||ids.get(r.previousId)>r.issue||linked.has(r.previousId))return false
      linked.add(r.previousId)
     }
     ids.set(r.id,r.issue)
     for(const batch of [...r.receipts,...r.voids||[]]){
      if(batches.has(batch.id))return false
      batches.add(batch.id)
     }
     if(!r.archived)for(const i of r.items){
      if(active.has(i.mid))return false
      active.add(i.mid)
     }
    }
    return true
   }catch{return false}
  })
 }
 // Stage each change first. The caller persists the receipt and all balances together.
 function receive(p,id,index,when,amounts,s,{posted=true,prior={},early=false,pharmacy='',remember=false}={}){
  const r=list(p).find(x=>x.id===id)
  ensure(r&&!r.archived&&index===r.receipts.length&&index<r.count,'這一批已處理或慢箋狀態已變更，請重新查看')
  const next=periods(r)[index]
  ensure(isDate(when)&&when>=(r.receipts.at(-1)?.date||r.issue)&&when<=s&&when<=expiry(r),'實領日期須在處方期限內，不可晚於今天或早於上次領藥')
  ensure(when>=next.open||early,'實領日期早於預計可領日，請確認實際已領藥')
  ensure(Array.isArray(amounts)&&amounts.length===r.items.length&&amounts.every(num)&&amounts.some(n=>n>0),'請填寫實領數量，至少一項大於零')
  const staged=[]
  const rec={id:uid(),date:when,posted,pharmacy:pharmacyName(pharmacy),items:r.items.map((i,k)=>{
   const qty=amounts[k],line={...i,qty}
   if(!posted||!qty)return line
   const m=fit(p,i)
   ensure(m,i.name+' 的規格、單位或狀態已變更，請先編輯慢箋並重新確認關聯')
   const copy={name:m.name,strength:m.strength,unit:m.unit,stock:m.stock?structuredClone(m.stock):null}
   if(!copy.stock){
    ensure(num(prior[m.id]),'請填寫 '+m.name+' 領藥前的實際庫存')
    countStock(copy,prior[m.id],3)
   }
   addStock(copy,qty)
   copy.stock.history[0].type='rxIn'
   line.epoch=copy.stock.id
   staged.push([m,copy.stock])
   return line
  })}
  validate({...r,receipts:[...r.receipts,rec]})
  rememberPharmacy(p,rec.pharmacy,remember)
  for(const [m,st] of staged){st.history[0].receipt=rec.id;m.stock=st}
  r.receipts.push(rec)
  return rec
 }
 function undo(p,id,recId){
  const r=list(p).find(x=>x.id===id),rec=r?.receipts.at(-1)
  ensure(r&&!r.archived&&rec&&rec.id===recId,'請重新核對末次領藥紀錄')
  const changes=[]
  if(rec.posted)for(const i of rec.items.filter(i=>i.qty)){
   const m=fit(p,i),st=m?.stock
   ensure(st&&st.id===i.epoch&&st.left>=i.qty,'已盤點、藥品異動或餘量不足，無法直接撤回。請以實際數量盤點。')
   changes.push([st,i.qty,m])
  }
  for(const [st,n,m] of changes){
   st.left=roundQty(st.left-n)
   stockLog(st,'rxUndo',-n,false,m,{receipt:rec.id})
  }
  const voided={...rec,index:r.receipts.length-1,voidAt:Date.now()}
  ;(r.voids??=[]).push(voided)
  r.receipts.pop()
 }
 function forecast(p,m,s,now,horizon=366){
  if(!m.stock||m.stock.unit!==m.unit)return {state:'off'}
  if(m.paused||m.end&&m.end<s)return {state:'inactive'}
  if(m.mode==='prn')return {state:'manual'}
  let left=m.stock.left,uncertain=false,last='',next=null,empty=''
  // A dose logged as taken already affected the balance. Past unresolved doses are never auto-debited.
  for(let i=0;i<horizon;i++){
   const d=day(s,i)
   if(m.end&&d>m.end)return {state:'enough',uncertain,last,next,empty}
   const slots=slotsFor(m,d).slice().sort((a,b)=>a.t.localeCompare(b.t))
   for(const sl of slots){
    const at=sl.at??stamp(d,sl.t),key=m.id+'_'+d+'_'+at,log=p.logs[key]
    if(log?.status==='taken'||log?.status==='skip')continue
    if(log?.status==='unknown'||at<now)uncertain=true
    next??={date:d,time:sl.t,qty:sl.dose}
    if(roundQty(left-sl.dose)<0)return {state:'short',days:i,date:d,time:sl.t,next,empty,last,uncertain}
    left=roundQty(left-sl.dose);last=d
    if(!left&&!empty)empty=d
   }
  }
  return {state:'far',last,next,empty,uncertain}
 }
 function severity(f,lead=7){
  if(f.state!=='short')return 'ok'
  return !f.last?'empty':f.days<=3?'urgent':f.days<=lead?'soon':'ok'
 }
 // Each task is keyed separately from dose and stock alerts, per member, day and phase.
 function tasks(p,s,a,{stock=true,now=Date.now()}={}){
  const out=[]
  const add=(kind,d,r,index,label)=>out.push({kind,date:d,rid:r.id,index,label,name:r.name,person:p.name,pid:p.id})
  for(const r of list(p)){
   if(r.archived)continue
   const {next,expired,outside}=phase(r,s),n=r.receipts.length
   if(a.rxPickup&&next&&!expired&&!outside){
    const days=diff(next.open,s)
    if(days===a.rxLead&&days>0)add('pickup',s,r,n,days+' 天後預計可領第 '+(n+1)+' 次')
    if(days<=0)add('pickup',s,r,n,'第 '+(n+1)+' 次預計已可領取')
   }
   if(a.rxVisit&&r.visit){
    const days=diff(r.visit,s)
    if(days>=0&&[a.visitLead,1,0].includes(days))add('visit',s,r,n,(days===0?'今天':days===1?'明天':days+' 天後')+'回診'+(r.visitTime?' '+r.visitTime:''))
   }
   if(a.rxVisit&&!r.visit&&r.receipts.length&&(!next||expired||outside)){
    const start=next&&!outside?day(expiry(r),1):r.receipts.at(-1).date
    if(s>=start&&s<=day(expiry(r),7))add('renew',s,r,n,'請確認下一次回診日期')
   }
  }
  if(stock&&a.rxStock)for(const m of p.meds){
   if(!m.stock||m.begin>s||a.refill&&m.stock.left<=m.stock.limit)continue
   const f=forecast(p,m,s,now,Math.max(a.stockLead,3)+2)
   if(f.state==='short'&&f.days<=a.stockLead){
    add('forecast',s,m,0,'預估 '+f.date+' '+f.time+' 用量不足')
    out.at(-1).shortDay=f.date
   }
  }
  return out
 }
 function alerts(people,start,days,opts,from){
  const a={...presets,...opts},out=[]
  for(const p of people){
   const estimates=tasks(p,start,a,{stock:true,now:from}).filter(t=>t.kind==='forecast')
   // Future reminders follow the plan; confirmed receipts or edits trigger a full re-schedule.
   if(a.rxStock&&days>1)for(const m of p.meds){
    if(!m.stock||a.refill&&m.stock.left<=m.stock.limit||estimates.some(t=>t.rid===m.id))continue
    const f=forecast(p,m,start,from,days+a.stockLead+1)
    if(f.state==='short')estimates.push({kind:'forecast',date:day(f.date,-a.stockLead),shortDay:f.date,rid:m.id,index:0,label:'預估 '+f.date+' '+f.time+' 用量不足',name:m.name,person:p.name,pid:p.id})
   }
   for(let i=0;i<days;i++){
    const d=day(start,i)
    const items=tasks(p,d,a,{stock:false})
    for(const est of estimates)if(est.date<=d&&d<=est.shortDay){
     const med=p.meds.find(m=>m.id===est.rid)
     if(med&&med.begin<=d&&(!med.end||med.end>=d))items.push(est)
    }
    for(const t of items){
     const r=list(p).find(x=>x.id===t.rid)
     const when=t.kind==='visit'&&r.visit===d&&r.visitTime&&r.visitTime<a.rxTime?r.visitTime:a.rxTime
     const at=stamp(d,when),key='rx_'+d+'_'+t.rid+'_'+t.kind+'_'+t.index
     if(at<from||p.fired[key])continue
     if(t.kind==='renew'&&d!==r.receipts.at(-1)?.date&&d!==expiry(r)&&d!==day(expiry(r),1))continue
     out.push({kind:t.kind,at,items:[{...t,date:d,key,at}]})
    }
   }
  }
  return out.sort((x,y)=>x.at-y.at)
 }
 function demo(p,s){
  const r={...newPlan(day(s,-20)),name:'內科慢箋',clinic:'日和診所',dept:'家庭醫學科',pharmacy:'晴天藥局',visit:day(s,59),visitTime:'09:30',items:p.meds.slice(0,2).map(m=>({...identity(m),qty:28}))}
  const last={...newPlan(day(s,-110)),name:'內科慢箋',clinic:'日和診所',dept:'家庭醫學科',days:30,archived:true,items:[{...identity(p.meds[0]),qty:30,usage:'口服 · 每天 · 08:00 早餐後 1 錠'}]}
  save(p,last)
  r.previousId=last.id
  for(const item of r.items)item.usage='口服 · 每天 · 08:00 早餐後 1 '+item.unit
  const bone={...newPlan(day(s,-8)),name:'骨科慢箋',clinic:'青禾醫院',dept:'骨科',visit:day(s,42),items:[{...identity(p.meds[4]),qty:28,usage:'口服 · 每天 · 18:30 晚餐後 1 錠'}]}
  savePharmacy(p,'晴天藥局')
  savePharmacy(p,'日和藥局')
  save(p,r);receive(p,r.id,0,r.issue,[28,28],s,{posted:false,pharmacy:'晴天藥局'})
  save(p,bone);receive(p,bone.id,0,bone.issue,[28],s,{posted:false,pharmacy:'日和藥局'})
  return p
 }
 return {presets,titles,pharmacies,pharmacyKey,savedPharmacy,savePharmacy,removePharmacy,setReceiptPharmacy,newPlan,list,owner,identity,expiry,periods,phase,save,fit,validFamily,receive,undo,forecast,severity,tasks,alerts,demo}
})(typeof module==='object'&&module.exports?require('./core.js'):Core)
if(typeof module==='object'&&module.exports)module.exports=Rx

