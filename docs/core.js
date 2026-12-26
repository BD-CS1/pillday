'use strict';
const Core=(()=>{
const pad=n=>('0'+n).slice(-2),ymd=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate()),hm=d=>pad(d.getHours())+':'+pad(d.getMinutes()),date=s=>new Date(s+'T12:00:00'),diff=(a,b)=>Math.round((date(a)-date(b))/86400000),day=(s,n)=>{let d=date(s);d.setDate(d.getDate()+n);return ymd(d)},stamp=(s,t)=>new Date(s+'T'+t+':00').getTime()
const uid=()=>Array.from(crypto.getRandomValues(new Uint8Array(10)),n=>n.toString(16).padStart(2,'0')).join('')
const modes={daily:'每天',weekly:'指定星期',gap:'每隔幾天',hour:'每隔幾小時',cycle:'服用與休息週期',prn:'需要時使用'}
const colors=['#ffbf58','#56a8ee','#69c6a0','#fe9794','#b99aeb','#f8f9fb','#ca854d','#f28bb7']
const kinds={round:'圓錠',capsule:'膠囊',oval:'橢圓錠',pack:'藥包',bottle:'藥水',drop:'滴劑',tube:'藥膏',other:'其他'}
const units=['錠','粒','包','顆','滴','mL','mg','次','噴','片','克','支','單位']
const ways=['口服','外用','滴眼','滴耳','鼻用','吸入','注射','舌下','其他']
const times=['不限','早餐前','早餐後','午餐前','午餐後','晚餐前','晚餐後','飯前','飯後','空腹','睡前']
const defaults=()=>({on:false,sound:'chime',vibrate:true,private:true,snooze:10,repeat:0,maxRepeat:2,large:false,notify:false,refill:true,refillTime:"09:00",voice:false,sayNames:false,rate:0.9,senior:false})
const newPerson=(name,color=2)=>({id:uid(),name,color,meds:[],logs:{},defer:{},fired:{}})
function newMed(begin){return {id:uid(),name:'',alias:'',kind:'round',color:0,color2:5,photo:'',stock:null,way:'口服',unit:'錠',note:'',sideEffects:'',strength:'',content:'',begin,end:'',mode:'daily',days:[1,3,5],gap:2,hour:8,on:21,off:7,slots:[{t:'08:00',when:'早餐後',dose:1}],alarm:true,paused:false,versions:[]}}
function version(m,s){return m.versions.find(v=>s<v.until)||m}
function change(m,updated,s){
 const {versions,photo,stock,...old}=m
 if(!versions.length||versions.at(-1).until!==s)versions.push({...old,until:s})
 Object.assign(m,updated,{versions})
}
function slotsFor(m,s){
 const n=diff(s,m.begin)
 if(m.paused||n<0||(m.end&&s>m.end)||m.mode==='prn')return []
 if(m.mode==='weekly'&&!m.days.includes(date(s).getDay()))return []
 if(m.mode==='gap'&&n%m.gap!==0)return []
 if(m.mode==='cycle'&&n%(m.on+m.off)>=m.on)return []
 if(m.mode==='hour'){
   let t0=stamp(m.begin,m.slots[0].t),a=stamp(s,'00:00'),z=stamp(day(s,1),'00:00'),step=m.hour*3600000,out=[]
   for(let t=t0+Math.max(0,Math.ceil((a-t0)/step))*step;t<z;t+=step)out.push({...m.slots[0],t:hm(new Date(t)),at:t})
   return out
 }
 return m.slots
}
function eventOf(m,s,slot,manual=false){
 const {name,id,alias,kind,color,color2,way,unit,note,sideEffects='',strength,content,alarm}=m
 const time=slot.t,at=slot.at??stamp(s,time)
 const key=id+'_'+s+'_'+(manual?uid():at)
 return {id,name,alias,kind,color,color2,way,unit,note,sideEffects,strength,content,alarm,manual,key,s,time,at,when:slot.when,dose:slot.dose,status:'open'}
}
function entries(p,s){
 const out=new Map()
 for(const orig of p.meds){
   const m=version(orig,s)
   for(const sl of slotsFor(m,s)){const e=eventOf(m,s,sl);out.set(e.key,e)}
 }
 for(const v of Object.values(p.logs))if(v.s===s)out.set(v.key,v)
 return [...out.values()].sort((a,b)=>a.at-b.at)
}
function summarize(events){
 const list=events.filter(e=>!e.manual)
 const total=list.length,taken=list.filter(e=>e.status==='taken').length, skipped=list.filter(e=>e.status==='skip').length,unknown=list.filter(e=>e.status==='unknown').length
 return {total,taken,skipped,unknown,open:total-skipped-unknown-taken}
}
// Quantities use the current medicine's unit. A new count starts a new reconciliation period.
const roundQty=n=>Math.round(n*1e6)/1e6
const validQty=n=>Number.isFinite(n)&&n>=0&&n<=1e9
function stockLog(stock,type,delta,short=false,m,meta={}){
 stock.history.unshift({at:Date.now(),type,delta:roundQty(delta),left:stock.left,short,...(m?.name?{label:[m.name,m.strength].filter(Boolean).join(' ')}:{}),...meta})
 if(stock.history.length>30)(stock.older??=[]).push(stock.history.pop())
}
function countStock(m,left,limit){
 if(!validQty(left)||!validQty(limit))throw Error('請核對庫存與門檻')
 const prev=m.stock
 m.stock={id:uid(),unit:m.unit,left:roundQty(left),limit:roundQty(limit),history:prev?.unit===m.unit?[...prev.history]:[],older:prev?.unit===m.unit?[...prev.older||[]]:[]}
 stockLog(m.stock,prev?'count':'start',prev?.unit===m.unit?left-prev.left:left,false,m)
 return m.stock
}
function addStock(m,qty,limit=m.stock?.limit){
 const st=m.stock
 if(!st||st.unit!==m.unit||!validQty(qty)||!validQty(st.left+qty)||!validQty(limit))throw Error('請核對入庫數量與單位')
 const old=st.left
 st.limit=roundQty(limit)
 st.left=roundQty(st.left+qty)
 if(qty)stockLog(st,'refill',st.left-old,false,m)
 return st
}
function stockStatus(m,s){
 if(!m.stock||m.stock.unit!==m.unit||m.paused||m.begin>s||(m.end&&s>m.end))return ''
 return m.stock.left===0?'empty':m.stock.left<=m.stock.limit?'low':'ok'
}
function lowMeds(p,s){
 return p.meds.filter(m=>['empty','low'].includes(stockStatus(m,s))).sort((a,b)=>a.stock.left-b.stock.left)
}
function replaceRecord(p,key,next){
 const old=p.logs[key],e=next||old
 if(!e)return null
 const m=p.meds.find(m=>m.id===e.id),st=m?.stock
 let result=null
 if(next){next={...next};delete next.stockUse}
 const was=old?.status==='taken',is=next?.status==='taken'
 // Pre-existing doses are covered by a physical count. Never credit them after a recount.
 if(st&&st.unit===e.unit&&(!was||old.stockUse?.id===st.id)&&(was||is)){
   const wasUsed=was?old.stockUse.used:0,amount=is?next.amount:0
   if(!validQty(amount))throw Error('用量無效')
   const prev=st.left
   const used=is?roundQty(Math.min(amount,prev+wasUsed,was?wasUsed+Math.max(0,amount-old.amount):amount)):0
   st.left=roundQty(prev+wasUsed-used)
   if(is)next.stockUse={id:st.id,used}
   const short=used<roundQty(amount)
   if(was!==is||old?.amount!==amount)stockLog(st,!is?'undo':was?'edit':'take',st.left-prev,short,m,{doseDay:e.s})
   result={left:st.left,unit:st.unit,low:st.left<=st.limit,short}
 }
 if(next)p.logs[key]=next
 else delete p.logs[key]
 return result
}
function validInventory(m){
 const st=m.stock
 if(st==null)return true
 return typeof st.id==='string'&&/^[0-9a-f]{20}$/.test(st.id)&&st.unit===m.unit&&units.includes(st.unit)&&validQty(st.left)&&validQty(st.limit)&&Array.isArray(st.history)&&st.history.length<=30&&(st.older===undefined||Array.isArray(st.older))&&[...st.history,...(st.older||[])].every(x=>x&&(!Object.hasOwn(x,"label")||typeof x.label==="string")&&(!x.receipt||/^[0-9a-f]{20}$/.test(x.receipt))&&(!x.doseDay||/^\d{4}-\d\d-\d\d$/.test(x.doseDay))&&Math.abs(x.at)<8640000000000000&&['refill','count','start','edit','take','undo','rxIn','rxUndo'].includes(x.type)&&Number.isFinite(x.at)&&Number.isFinite(x.delta)&&validQty(x.left))
}
function refillGroups(people,start,days,opts,now){
 if(!opts.refill)return []
 const groups=[]
 for(let i=0;i<days;i++){
   const s=day(start,i),at=stamp(s,opts.refillTime)
   if(at<now)continue
   const items=[]
   for(const p of people){
     for(const m of lowMeds(p,s)){
       const key='refill_'+s+'_'+m.id
       if(!p.fired[key])items.push({at,key,pid:p.id,mid:m.id,person:p.name,name:m.name})
     }
   }
   if(items.length)groups.push({kind:'refill',at,items})
 }
 return groups
}
function voiceText(group,options,test=false){
 if(test)return '這是藥時光的語音測試。請確認您能聽清楚這段提醒。'
 if(group.kind==='family')return '家人關懷提醒。請聯絡家人確認近況。'
 const refill=group.kind==='refill',detail=options.sayNames&&!options.private
 const task={pickup:'慢箋領藥提醒',visit:'回診提醒',renew:'續箋提醒',forecast:'庫存天數提醒'}[group.kind]
 if(task)return task+'。'+(detail?group.items.map(x=>x.person+'的'+x.name+'，'+x.label).join('、').slice(0,135):'請查看'+(group.kind==='forecast'?'庫存總覽':'慢箋資訊'))+'。'
 const intro=refill?'補藥提醒。':'用藥提醒。'
 const items=detail?group.items.map(x=>x.person+'的'+x.name).join('、').slice(0,135):'有'+group.items.length+'項'
 return intro+items+(refill?'庫存偏低，請查看藥盒。':'待確認，請先核對用藥紀錄。')
}
function localVoiceIndex(voices){
 const ranked=voices.map((v,i)=>({i,tag:String(v.lang).replaceAll('_','-').toLowerCase(),local:v.localService}))
   .filter(v=>v.local&&/^(zh|cmn)(-|$)/.test(v.tag)&&!/(hk|yue|mo)(-|$)/.test(v.tag))
 const best=ranked.find(v=>v.tag.includes('tw'))||ranked.find(v=>v.tag.includes('hant'))||ranked[0]
 return best?.i??-1
}


function sample(s){
 const p=newPerson('小晴',0);p.id='demo'
 const make=(name,kind,color,unit,t,when,dose,note='',content='')=>Object.assign(newMed(day(s,-12)),{name,kind,color,unit,note,content,slots:[{t,when,dose}]})
 p.meds=[make('維他命 C','round',0,'錠','08:00','早餐後',1),make('益生菌','capsule',1,'粒','08:00','早餐後',1),make('深海魚油','oval',0,'粒','12:30','午餐後',1),make('午間藥包','pack',2,'包','12:30','午餐後',1,'依藥袋說明使用','示例錠、示例膠囊'),make('鈣片','round',5,'錠','18:30','晚餐後',1),make('晚間膠囊','capsule',4,'粒','21:30','睡前',1)]
 for(const [i,n] of [[0,14],[1,10],[2,4],[3,3],[4,18]])countStock(p.meds[i],n,3)
 for(let j=0;j<=12;j++){
   for(const e of entries(p,day(s,-j))){
     if(!j&&e.time>'08:00')continue
     if([3,8].includes(j)&&e.time==='21:30')continue
     const actual=hm(new Date(e.at+300000))
     p.logs[e.key]={...e,status:'taken',actual,amount:e.dose,comment:'',saved:e.at+300000}
   }
 }
 return p
}
function reminderItems(people,start,days,opts,now){
 const results=[]
 for(const p of people){
  for(let i=-1;i<days;i++){
   let s=day(start,i)
   for(const e of entries(p,s)){
    if(!e.alarm||e.manual||e.status!=='open')continue
    let due=p.defer[e.key]||e.at
    if(i<0&&!p.defer[e.key]&&!opts.repeat)continue
    for(let r=0;r<=(opts.repeat?opts.maxRepeat:0);r++){
     let at=due+r*opts.repeat*60000
     if(at>=now)results.push({at,key:e.key,pid:p.id,person:p.name,name:e.name})
    }
   }
  }
 }
 results.sort((a,b)=>a.at-b.at)
 const groups=[]
 for(const item of results){
   if(groups.at(-1)?.at!==item.at)groups.push({at:item.at,items:[]})
   groups.at(-1).items.push(item)
 }
 return groups
}
function ics(groups){
 const z=t=>new Date(t).toISOString().replace(/[-:]/g,'').split('.')[0]+'Z',dt=z(Date.now())
 let lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//PillDay//Reminders//ZH','CALSCALE:GREGORIAN']
 for(const g of groups){
   lines.push('BEGIN:VEVENT','UID:'+g.items[0].pid+'-'+g.at+'@pillday.local','DTSTAMP:'+dt,'DTSTART:'+z(g.at),'DTEND:'+z(g.at+300000),'SUMMARY:藥時光 · 請確認用藥紀錄','TRANSP:TRANSPARENT','BEGIN:VALARM','TRIGGER:PT0M','ACTION:DISPLAY','DESCRIPTION:請確認用藥紀錄','END:VALARM','END:VEVENT')
 }
 return [...lines,'END:VCALENDAR',''].join('\r\n')
}
return {stockLog,validInventory,roundQty,countStock,addStock,stockStatus,lowMeds,replaceRecord,refillGroups,voiceText,localVoiceIndex,pad,ymd,hm,date,diff,day,stamp,uid,modes,colors,kinds,units,ways,times,defaults,newPerson,newMed,version,change,slotsFor,eventOf,entries,summarize,sample,reminderItems,ics}
})()
if(typeof module!=='undefined')module.exports=Core

