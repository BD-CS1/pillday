'use strict'
const Chronic=((C,R)=>{
 const {day,date,ymd,stamp,entries,hm}=C
 const requireState=(ok,msg)=>{if(!ok)throw Error(msg)}
 const label=m=>[m.name,m.strength].filter(Boolean).join(' ')
 function usage(m){
  const pattern={daily:'每天',weekly:'每週'+m.days.map(i=>'日一二三四五六'[i]).join('、'),hour:'每隔 '+m.hour+' 小時',gap:'每隔 '+m.gap+' 天',cycle:'用 '+m.on+' 天，停 '+m.off+' 天',prn:'需要時使用'}[m.mode]
  return [m.way,pattern,...m.slots.map(t=>[m.mode==='prn'?'':t.t,t.when,t.dose+' '+m.unit].filter(Boolean).join(' '))].join(' · ')
 }
 function successor(p,r){return R.list(p).find(x=>x.previousId===r.id)}
 function copy(p,id,s){
  const r=R.list(p).find(x=>x.id===id)
  requireState(r&&!successor(p,r),'這張慢箋已有續箋，請從最新一張開啟')
  const {name,clinic,dept,doctor,pharmacy,days,count}=r
  return {...R.newPlan(s),previousId:id,name,clinic,dept,doctor,pharmacy,days,count,items:structuredClone(r.items)}
 }
 function compare(a,b){
  const rows=[]
  for(const mid of new Set([...a.items,...b.items].map(i=>i.mid))){
   const before=a.items.find(i=>i.mid===mid),after=b.items.find(i=>i.mid===mid)
   const edits=[]
   if(before&&after){
    if(['name','strength','unit','kind'].some(k=>before[k]!==after[k]))edits.push('品項或規格')
    if(before.qty!==after.qty||before.unit!==after.unit)edits.push('每次領取量')
    if(before.usage&&after.usage&&before.usage!==after.usage)edits.push('用法用量')
   }
   const status=!before?'新增':!after?'未續列':edits.length?'變更':!before.usage||!after.usage?'待核對':'相同'
   rows.push({mid,before,after,status,edits})
  }
  return rows
 }
 // Validate the entire replacement before changing the member. A renewal
 // never posts stock or changes medicine schedules or prior receipts.
 function renew(p,r,s,{commit=false,remember=false}={}){
  const source=R.list(p).find(x=>x.id===r.previousId)
  requireState(source&&!successor(p,source)&&!R.list(p).some(x=>x.id===r.id),'原慢箋已變更或已續開，請重新確認')
  requireState(!r.archived&&!r.receipts.length&&!r.voids?.length,'新箋不可沿用領藥紀錄')
  requireState(r.issue>=source.issue&&r.issue<=s,'續開日期須介於原箋開立日和今天之間')
  const next={...p,rx:p.rx.map(x=>x===source?{...x,archived:true}:x),pharmacies:[...R.pharmacies(p)]}
  R.save(next,r,{remember})
  if(commit){p.rx=next.rx;if(remember)p.pharmacies=next.pharmacies}
  return compare(source,r)
 }
 function matches(r,f){
  return (!f.clinic||f.clinic===r.clinic)&&(!f.dept||f.dept===r.dept)&&(!f.mid||r.items.some(i=>i.mid===f.mid))
 }
 // A prescription may be edited after collection. Keep items from saved
 // batches available for filtering even when removed from the current plan.
 const linkedItems=r=>[...r.items,...r.receipts.flatMap(rec=>rec.items.filter(i=>i.qty>0))]
 function period(anchor,kind){
  const d=date(anchor),y=d.getFullYear(),m=d.getMonth(),span={month:1,quarter:3,year:12}[kind]
  const index=Math.floor(m/span)*span,start=ymd(new Date(y,index,1)),end=ymd(new Date(y,index+span,0))
  const title=y+' 年'+(span===12?'':span===3?' 第 '+(index/3+1)+' 季':' '+(m+1)+' 月')
  return {start,end,title,prev:ymd(new Date(y,index-span,1)),next:day(end,1)}
 }
 const blank=()=>({total:0,taken:0,skip:0,unknown:0,open:0,manual:0})
 const rate=t=>t.total?Math.round(t.taken*1000/t.total)/10:null
 function add(t,e){
  if(e.manual){if(e.status==='taken')t.manual++;return}
  t.total++;t[e.status]++
 }
 function summary(p,q,now){
  const span=period(q.anchor,q.kind),s=ymd(new Date(now)),end=span.end<s?span.end:s
  const scoped=!!(q.clinic||q.dept),centers=R.list(p).filter(r=>matches(r,{...q,mid:''}))
  const plans=centers.filter(r=>matches(r,q))
  const linked=new Set(centers.flatMap(r=>linkedItems(r).map(i=>i.mid)))
  const relevant=mid=>(!q.mid||q.mid===mid)&&(!scoped||linked.has(mid))
  const totals=blank(),groups=[],meds=new Map(),days=[],pending=[]
  // Index saved events once, including retained logs for deleted medicines.
  const logs=new Map()
  for(const e of Object.values(p.logs)){
   if(e.s<span.start||e.s>end)continue
   if(!logs.has(e.s))logs.set(e.s,{})
   logs.get(e.s)[e.key]=e
  }
  for(let d=span.start;d<=end;d=day(d,1)){
   const id=q.kind==='month'?d:d.slice(0,7),name=Number(q.kind==='month'?d.slice(8):d.slice(5,7))
   if(groups.at(-1)?.id!==id)groups.push({...blank(),id,name,from:d,to:d})
   const bucket=groups.at(-1);bucket.to=d
   const today={...blank(),date:d}
   for(const e of entries({meds:p.meds,logs:logs.get(d)||{}},d)){
    if(!relevant(e.id)||(e.status==='open'&&e.at>now))continue
    if(e.manual&&e.status!=='taken')continue
    const key=JSON.stringify([e.id,e.name,e.strength||'',e.unit])
    if(!meds.has(key))meds.set(key,{...blank(),id:e.id,name:label(e),unit:e.unit,amount:0})
    const row=meds.get(key)
    for(const target of [totals,bucket,today,row])add(target,e)
    if(e.status==='taken')row.amount=C.roundQty(row.amount+(e.amount??e.dose))
    if(!e.manual&&e.status!=='taken')pending.push(e)
   }
   days.push(today)
  }
  const pickups=centers.flatMap(r=>r.receipts.map((rec,i)=>({r,rec,n:i+1}))).filter(({rec})=>rec.date>=span.start&&rec.date<=end&&(!q.mid||rec.items.some(i=>i.mid===q.mid&&i.qty>0))).sort((a,b)=>b.rec.date.localeCompare(a.rec.date))
  const current=p.meds.filter(m=>relevant(m.id)&&!m.paused&&m.begin<=s&&(!m.end||m.end>=s))
  return {span,end,s,groups,days,totals,meds:[...meds.values()],pending,plans,pickups,current}
 }
 function retire(p,m){
  if(!m?.stock)return
  const st=m.stock
  ;(p.pastStock??=[]).push({mid:m.id,name:label(m),unit:st.unit,stock:st,closed:Date.now()})
 }
 const actions={start:'初始盤點',count:'盤點校正',refill:'補藥入庫',rxIn:'慢箋入庫',rxUndo:'撤銷入庫',take:'服用扣除',undo:'撤回扣量',edit:'更正用量'}
 function ledger(p){
  const rows=[],receipts=new Map()
  for(const r of R.list(p)){
   const visit=(rec,n,voided=false)=>{
    const row={kind:'visit',date:rec.date,at:stamp(rec.date,'12:00'),n,rec,r,voided,mids:rec.items.map(i=>i.mid)}
    receipts.set(rec.id,row);rows.push(row)
    if(voided)rows.push({...row,date:ymd(new Date(rec.voidAt)),at:rec.voidAt,kind:'reversal'})
   }
   r.receipts.forEach((rec,i)=>visit(rec,i+1))
   for(const rec of r.voids||[])visit(rec,rec.index+1,true)
  }
  const live=p.meds.filter(m=>m.stock).map(m=>({mid:m.id,name:label(m),unit:m.unit,stock:m.stock}))
  for(const med of [...live,...p.pastStock||[]]){
   const {stock,mid,name,unit}=med
   if(med.closed)rows.push({kind:'close',at:med.closed,date:ymd(new Date(med.closed)),name,unit,mids:[mid]})
   for(const e of [...stock.history,...(stock.older||[]).slice().reverse()]){
    const t=new Date(e.at)
    rows.push({kind:'stock',date:ymd(t),time:hm(t),at:e.at,mids:[mid],name:e.label||name,unit,e,visit:receipts.get(e.receipt)})
   }
  }
  return rows.sort((a,b)=>b.at-a.at)
 }
 return {copy,compare,renew,successor,usage,period,summary,rate,matches,linkedItems,ledger,retire,actions,label}
})(typeof module==='object'&&module.exports?require('./core.js'):Core,typeof module==='object'&&module.exports?require('./rx-core.js'):Rx)
if(typeof module==='object'&&module.exports)module.exports=Chronic
