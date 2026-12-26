'use strict'
const SmartCare=(C=>{
 const types={
  bp:{title:'血壓',icon:'HeartPulse',unit:'mmHg',labels:['收縮壓','舒張壓','脈搏（選填）'],units:['mmHg','mmHg','次／分'],contexts:['未指定','晨起','白天','睡前','其他']},
  sugar:{title:'血糖',icon:'Droplet',unit:'mg/dL',labels:['血糖'],units:['mg/dL'],contexts:['未指定','空腹','餐前','餐後','睡前','其他']},
  weight:{title:'體重',icon:'ChartNoAxesCombined',unit:'kg',labels:['體重'],units:['kg'],contexts:['未指定','晨起','白天','睡前','其他']},
  reaction:{title:'服藥後反應',icon:'NotebookTabs',contexts:['未分級','輕微','中等','明顯']}
 }
 const id=k=>typeof k==='string'&&/^[0-9a-f]{20}$/.test(k)
 const text=(x,n)=>typeof x==='string'&&x.length<=n
 const validDay=d=>typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d)&&d>='1900-01-01'&&d<='2200-12-31'&&C.ymd(C.date(d))===d
 const validTime=t=>typeof t==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(t)
 const good=(ok,msg)=>{if(!ok)throw Error(msg)}
 const link=e=>({key:e.key,mid:e.id,name:[e.name,e.strength].filter(Boolean).join(' '),s:e.s,t:e.actual,qty:(e.amount??e.dose)+' '+e.unit})
 const sameDose=(p,r)=>{const e=p.logs[r.dose.key];return e?.status==='taken'&&Object.entries(link(e)).every(([k,v])=>r.dose[k]===v)}
 const showValue=r=>r.kind==='reaction'?r.symptom:r.kind==='bp'?r.values.slice(0,2).join(' / ')+' mmHg'+(r.values[2]?' · 脈搏 '+r.values[2]+' 次／分':''):r.values[0]+' '+types[r.kind].unit
 const stamp=r=>C.stamp(r.s,r.t)
 const newest=(a,b)=>stamp(b)-stamp(a)
 const list=p=>p.health||[]
 const taken=p=>Object.values(p.logs).filter(e=>e.status==='taken').sort((a,b)=>C.stamp(b.s,b.actual)-C.stamp(a.s,a.actual))
 function verify(r){
  good(r&&id(r.id)&&validDay(r.s)&&validTime(r.t)&&Object.hasOwn(types,r.kind)&&text(r.note,500),'請核對記錄日期、時間與備註')
  const def=types[r.kind]
  good(def.contexts.includes(r.context),'請重新選擇記錄情境')
  if(r.kind==='reaction'){
   const d=r.dose
   good(text(r.symptom,120)&&r.symptom.trim()&&typeof r.resolved==='boolean','請填寫身體反應')
   good(d&&id(d.mid)&&text(d.key,128)&&validDay(d.s)&&validTime(d.t)&&d.key.startsWith(d.mid+'_'+d.s+'_')&&text(d.name,500)&&text(d.qty,100),'請選擇一筆已服用紀錄')
   good(stamp(r)>=stamp(d),'反應時間不可早於實際服用時間')
  }else{
   good(Array.isArray(r.values)&&r.values.length===def.labels.length&&r.values.every((n,i)=>i===2&&n===null||Number.isFinite(n)&&n>0&&n<=9999&&(r.kind==='bp'?Number.isInteger(n):Math.round(n*100)/100===n)),'請依量測結果填入正數，血壓與脈搏請填整數，其他最多兩位小數')
   if(r.kind==='bp')good(r.values[0]>r.values[1],'收縮壓應高於舒張壓，請確認兩欄數值及順序')
  }
 }
 function save(p,data,now){
  const old=list(p).find(x=>x.id===data.id)
  good(!data.id||old&&old.kind===data.kind,'這筆紀錄已變更，請重新開啟')
  const r={id:old?.id||C.uid(),kind:data.kind,s:data.s,t:data.t,context:data.context,note:data.note}
  if(r.kind==='reaction'){
   const e=p.logs[data.key]
   if(old&&old.dose.key===data.key&&!data.relink)r.dose=old.dose
   else{good(e?.status==='taken','請選擇已服用紀錄');r.dose=link(e)}
   r.symptom=data.symptom.trim();r.resolved=data.resolved
  }else r.values=data.values
  verify(r)
  good(stamp(r)<=now,'只能記錄現在或過去的時間')
  if(old)Object.assign(old,r)
  else (p.health??=[]).unshift(r)
  return r
 }
 function valid(data){
  try{
   for(const p of data.people){
    if(p.health===undefined)continue
    if(!Array.isArray(p.health))return false
    for(const r of p.health)verify(r)
    if(new Set(p.health.map(x=>x.id)).size!==p.health.length)return false
   }
   const cards=data.familyAlarms===undefined?[]:data.familyAlarms
   return Array.isArray(cards)&&cards.length<=50&&cards.every(validAlarm)&&new Set(cards.map(a=>a.id)).size===cards.length
  }catch{return false}
 }
 const range=(p,from,to,kind='')=>list(p).filter(r=>(!kind||r.kind===kind)&&r.s>=from&&r.s<=to).sort(newest)
 function sections(p,g,q){
  const restricted=q.clinic||q.dept||q.mid
  const ids=new Set(g.plans.flatMap(r=>[...r.items,...r.receipts.flatMap(x=>x.items)].map(i=>i.mid)))
  const rows=range(p,g.span.start,g.end)
  const reactions=rows.filter(r=>r.kind==='reaction'&&(!restricted||(q.mid?r.dose.mid===q.mid:ids.has(r.dose.mid))))
  const result=[]
  if(!restricted)result.push(['期間健康量測',['日期與時間','項目','量測值','情境','備註'],rows.filter(r=>r.kind!=='reaction').map(r=>[r.s+' '+r.t,types[r.kind].title,showValue(r),r.context,r.note])])
  result.push(['服藥後自述反應（未判定原因）',['反應時間','關聯用藥','反應','感受','狀態','備註'],reactions.map(r=>[r.s+' '+r.t,r.dose.s+' '+r.dose.t+' '+r.dose.name+' '+r.dose.qty+(sameDose(p,r)?'':'（原紀錄已異動）'),r.symptom,r.context,r.resolved?'已緩解':'仍有反應',r.note])])
  return result
 }
 function demo(p,s){
  const at=C.stamp(s,'12:30')
  for(let i=8;i>=0;i--){
   const h={s:C.day(s,-i),t:'07:30',note:'',context:'晨起'}
   save(p,{...h,kind:'bp',values:[116+[2,4,1,6,3,7,2,5,1][i],74+i%5,70+i%3]},at)
   save(p,{...h,kind:'sugar',t:'07:34',context:'空腹',values:[93+i%4*2]},at)
   if(i%2===0)save(p,{...h,kind:'weight',t:'07:25',values:[57+i/10]},at)
  }
  const e=taken(p).find(x=>x.s===C.day(s,-1))
  if(e)save(p,{s,t:'07:10',kind:'reaction',context:'輕微',key:e.key,symptom:'有點口乾',resolved:true,note:'示範紀錄，原因未確認'},at)
  return p
 }
 const finiteTime=n=>Number.isSafeInteger(n)&&n>0&&n<8640000000000000
 function validAlarm(a){
  return a&&id(a.id)&&finiteTime(a.made)&&text(a.alias,24)&&a.alias.trim()&&Array.isArray(a.times)&&a.times.length>0&&a.times.length<=750&&a.times.every((t,i)=>finiteTime(t)&&t>a.made&&t<=a.made+8*86400000&&(!i||a.times[i-1]<t))&&(a.last===0||a.times.includes(a.last))
 }
 function subscribe(store,card,alias,now){
  const a={id:card.id,made:card.made,alias:alias.trim(),times:card.times.filter(t=>t>now),last:0}
  good(!card.demo&&validAlarm(a)&&a.made<=now+60000,'請核對稱呼與未來的關懷時段，示範檔不排入提醒')
  const cards=(store.familyAlarms||[]).filter(x=>x.times.at(-1)>now)
  good(!cards.some(x=>x.id===a.id&&x.made>a.made),'裝置已有較新的照護卡')
  const keep=cards.filter(x=>x.id!==a.id)
  good(keep.length<50,'請先移除不需要的關懷提醒')
  store.familyAlarms=[...keep,a]
 }
 function alarms(store,from,to=Infinity){
  const groups=new Map()
  for(const a of store.familyAlarms||[])for(const at of a.times){
   if(at<from||at>to||at<=a.last)continue
   if(!groups.has(at))groups.set(at,{kind:'family',at,items:[]})
   groups.get(at).items.push({key:'family_'+C.ymd(new Date(at))+'_'+a.id+'_'+at,pid:a.id,rid:a.id,person:a.alias,name:'家人關懷',label:'請聯絡家人確認',at})
  }
  return [...groups.values()].sort((x,y)=>x.at-y.at)
 }
 return {types,list,link,taken,sameDose,showValue,stamp,save,valid,range,sections,demo,validDay,subscribe,alarms}
})(typeof module==='object'&&module.exports?require('./core.js'):Core)
if(typeof module==='object'&&module.exports)module.exports=SmartCare
