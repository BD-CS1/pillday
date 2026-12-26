'use strict'
// This routine is embedded verbatim in the portable viewer. It uses the local
// Web Crypto API and has no network or PillDay runtime dependencies.
function portableCare(){
 function b64(u){
  let out=''
  for(let i=0;i<u.length;i+=16384)out+=String.fromCharCode(...u.subarray(i,i+16384))
  return btoa(out)
 }
 const bytes=x=>Uint8Array.from(atob(x),c=>c.charCodeAt(0))
 async function derive(pass,salt){
  const raw=await crypto.subtle.importKey('raw',new TextEncoder().encode(pass),'PBKDF2',false,['deriveKey'])
  return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:600000},raw,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
 }
 async function seal(card,pass){
  if(!pass||pass.length<10)throw Error('請使用至少 10 個字元的密碼')
  const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12))
  const data=new TextEncoder().encode(JSON.stringify(card))
  const box=await crypto.subtle.encrypt({name:'AES-GCM',iv},await derive(pass,salt),data)
  const packet=b64(salt)+'.'+b64(iv)+'.'+b64(new Uint8Array(box))
  if(packet.length>4000000)throw Error('內容過多，請減少分享項目')
  return packet
 }
 function check(c){
  const valid=t=>Number.isSafeInteger(t)&&t>0&&t<8640000000000000
  if(!c||c.type!=='PillDay.care1'||!/^[a-f0-9]{20}$/.test(c.id)||typeof c.demo!=='boolean'||!valid(c.made)||typeof c.alias!=='string'||!c.alias.trim()||c.alias.length>24||
  !Array.isArray(c.rows)||c.rows.length>12000||!c.rows.every(r=>Array.isArray(r)&&r.length===2&&r.every(x=>typeof x==='string'&&x.length<=4000))||
  !Array.isArray(c.times)||c.times.length>750||!c.times.every((t,i)=>valid(t)&&t>c.made&&t<=c.made+8*86400000&&(!i||c.times[i-1]<t)))throw Error('無法讀取這張照護卡')
  return c
 }
 async function open(packet,pass){
  if(!/^[a-z0-9+/=]{24}\.[a-z0-9+/=]{16}\.[a-z0-9+/=]+$/i.test(packet)||packet.length>4000000)throw Error('請選擇藥時光照護卡')
  const [salt,iv,data]=packet.split('.').map(bytes)
  const raw=await crypto.subtle.decrypt({name:'AES-GCM',iv},await derive(pass,salt),data)
  return check(JSON.parse(new TextDecoder().decode(raw)))
 }
 function calendar(c,now){
  const z=t=>new Date(t).toISOString().replace(/[-:]/g,'').split('.')[0]+'Z'
  const events=c.times.filter(t=>t>now)
  if(c.demo||!events.length)throw Error('沒有可匯出的未來時段')
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//PillDay//Family//ZH','CALSCALE:GREGORIAN']
  for(const t of events)lines.push('BEGIN:VEVENT','UID:care-'+c.id+'-'+t+'@pillday.local','DTSTAMP:'+z(now),'DTSTART:'+z(t),'DTEND:'+z(t+300000),'SUMMARY:藥時光 · 家人關懷','TRANSP:TRANSPARENT','BEGIN:VALARM','TRIGGER:PT0M','ACTION:DISPLAY','DESCRIPTION:請聯絡家人確認近況','END:VALARM','END:VEVENT')
  return [...lines,'END:VCALENDAR',''].join('\r\n')
 }
 const local=t=>new Date(t).toLocaleString('zh-TW',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false})
 return {seal,open,check,calendar,local}
}
function startPortable(){
 const ui=id=>document.getElementById(id),lib=portableCare()
 const write=(type,s)=>{const el=document.createElement(type);el.textContent=s;ui('view').appendChild(el)}
 let card
 ui('lock').onclick=()=>{card=null;ui('view').replaceChildren();ui('save').hidden=true;ui('lock').hidden=true;ui('form').hidden=false}
 ui('form').onsubmit=async e=>{
  e.preventDefault();ui('message').textContent='正在解鎖…'
  try{
   card=await lib.open(ui('pillday-care').textContent,ui('key').value)
   ui('form').hidden=true;ui('view').replaceChildren()
   write('h2',card.alias+(card.demo?'（示範）':''))
   write('p','製表時間　'+lib.local(card.made)+' · 請向家人確認最新狀況，未記錄不代表未服用。')
   for(const [title,value] of card.rows){write('h3',title);write('p',value)}
   const future=card.times.filter(t=>t>Date.now())
   write('h3','關懷提醒 · 接收裝置時間')
   write('p',card.demo?'示範檔不排程':future.length?future.map(lib.local).join('、'):'沒有未來提醒')
   write('p','匯入行事曆後請確認提醒設定。這些提醒不會隨服藥紀錄自動取消，重新匯入前請先移除舊事件。')
   ui('lock').hidden=false;ui('save').hidden=card.demo||!future.length
   ui('message').textContent=''
  }catch{ui('message').textContent='無法解鎖，請核對密碼、檔案，或使用藥時光的「開啟照護卡」。'}
  finally{ui('key').value=''}
 }
 ui('save').onclick=()=>{
  try{
   const a=document.createElement('a')
   a.href=URL.createObjectURL(new Blob([lib.calendar(card,Date.now())],{type:'text/calendar;charset=utf-8'}))
   a.download='PillDay-Family.ics';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  }catch{ui('message').textContent='目前沒有可匯出的關懷時段。'}
 }
}
const FamilyCard=((C,S)=>{
 const lib=portableCare()
 function build(p,options,made){
  const day=C.ymd(new Date(made)),start=C.day(day,-6),rows=[],times=new Set(),delay=Number(options.delay)||0
  const fmt=r=>r.s+' '+r.t
  if(![0,15,30,60].includes(delay))throw Error('請核對關懷時間')
  const label=e=>options.names?' · '+[e.name,e.strength].filter(Boolean).join(' '):''
  const counts={taken:'已服',skip:'略過',unknown:'不確定',open:'未記錄'}
  const zone=Intl.DateTimeFormat().resolvedOptions().timeZone
  rows.push(['分享範圍','紀錄時間依分享裝置（'+zone+'）。以下為製表當時的資料，沒有即時連線。'])
  if(options.records){
   for(let i=0;i<7;i++){
    const s=C.day(day,-i),events=C.entries(p,s).filter(e=>e.at<=made||e.status!=='open')
    if(events.length)rows.push([s+' · 服藥紀錄',events.map(e=>(e.actual||e.time)+label(e)+' · '+counts[e.status]+(e.manual?'（手動）':'')).join('\n')])
   }
  }
  if(options.plan){
   for(let i=0;i<7;i++){
    const s=C.day(day,i),events=C.entries(p,s).filter(e=>e.status==='open'&&!e.manual&&e.at>made)
    if(events.length)rows.push([s+' · 預定用藥',events.map(e=>e.time+label(e)).join('\n')])
    for(const e of events)times.add(e.at+delay*60000)
   }
   rows.push(['關懷安排','從製表當天起共 7 個日曆日，依未來固定排程'+(delay?'延後 '+delay+' 分鐘':'原訂時間')+'提醒。相同時間合併，請先聯絡本人核對。'])
  }
  for(const r of S.range(p,start,day)){
   if(r.kind==='reaction'){
    if(options.reactions)rows.push([fmt(r)+' · 自述反應（原因未確認）',r.symptom+' · '+r.context+(r.resolved?' · 已緩解':' · 仍有反應')+(options.names?' · 關聯 '+r.dose.name:'')])
   }else if(options.health)rows.push([fmt(r)+' · '+S.types[r.kind].title,S.showValue(r)+' · '+r.context])
  }
  if(!options.records&&!options.plan&&!options.health&&!options.reactions)throw Error('請至少勾選一項資料')
  if(rows.length===1)throw Error('所選範圍目前沒有紀錄')
  return lib.check({type:'PillDay.care1',id:p.id==='demo'?C.uid():p.id,demo:p.id==='demo',alias:options.alias.trim(),made,rows,times:[...times].sort((a,b)=>a-b)})
 }
 async function html(card,pass){
  const packet=await lib.seal(lib.check(card),pass)
  return `<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; form-action 'none'; base-uri 'none'"><title>藥時光 · 家人照護卡</title>
  <style>*{box-sizing:border-box}body{margin:auto;padding:24px;max-width:650px;font:17px/1.65 system-ui,sans-serif;color:#183f36;background:#f5f9f6}h1{font-size:1.45rem}h2,h3{color:#087965}h3{font-size:1rem;border-top:1px solid #dce7de;margin:18px 0 5px;padding-top:16px}p{white-space:pre-line;margin:0 0 8px;overflow-wrap:anywhere}main{padding:22px;background:white;border-radius:20px}input,button{font:inherit;border:1px solid #bfd5ce;padding:11px;border-radius:12px;width:100%;margin-top:12px}button{color:white;background:#087965;cursor:pointer}#lock{background:#335c68}#message{color:#a14b10}</style></head>
  <body><h1>藥時光　家人照護卡</h1><main><form id="form"><p>請向分享者取得密碼。檔案可在支援本機解密的瀏覽器開啟，或從藥時光的「家人照護」讀取。</p><label>照護卡密碼<input type="password" id="key" autocomplete="off" required></label><button>解鎖照護卡</button></form>
  <p role="status" id="message"></p><button hidden id="lock">鎖定並清除畫面</button><div id="view"></div><button hidden id="save">下載匿名關懷提醒（ICS）</button></main>
  <script id="pillday-care" type="application/octet-stream">${packet}</script><script>${portableCare.toString()}\n(${startPortable.toString()})();</script></body></html>`
 }
 function packet(raw){
  const m=raw.match(/<script id="pillday-care" type="application\/octet-stream">([A-Za-z0-9+/.=]+)<\/script>/)
  if(!m)throw Error('請選擇藥時光加密照護卡 HTML')
  return m[1]
 }
 return {...lib,html,build,packet}
})(typeof module==='object'&&module.exports?require('./core.js'):Core,typeof module==='object'&&module.exports?require('./smart-core.js'):SmartCare)
if(typeof module==='object'&&module.exports)module.exports=FamilyCard
