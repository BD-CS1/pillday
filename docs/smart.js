'use strict'
let smartView={pid:null,kind:'bp',days:7,limit:24}
const scDate=r=>r.s.replaceAll('-','/')+' '+r.t
const scMember=()=>`<div class="scMember">${badge()}<b>${esc(profile.name)}</b>${isDemo()?'<small>示範 · 12:30，重開後重設</small>':'<small>保存在這台裝置</small>'}</div>`
const scBack=(name='回智慧照護',cmd='scHub')=>button(cmd,name,'plain')
function smartEntry(){
 const rows=SmartCare.range(profile,'',today()),m=rows.find(x=>x.kind!=='reaction')
 return `<button type="button" class="ltEntry scEntry" data-do="scHub"><span class="scIcon">${ic('HeartPulse',26)}</span><span class="grow"><strong>智慧照護</strong><small>${m?esc(rxMD(m.s)+' · '+SmartCare.types[m.kind].title+' '+SmartCare.showValue(m)):'血壓、血糖、體重與服藥後反應'}</small></span><span class="scLink">開啟</span></button>`
}
function smartGraph(rows,kind){
 if(!rows.length||kind==='reaction')return ''
 const data=rows.slice(0,30).reverse(),bp=kind==='bp',series=bp?2:1,values=data.flatMap(r=>r.values.slice(0,series))
 const max=Math.max(...values),min=Math.min(...values),gap=Math.max(max-min,1)
 const x=i=>data.length===1?145:12+i*266/(data.length-1),y=n=>94-(n-min)*77/gap
 const line=(j,color)=>`<g fill="${color}"><polyline stroke="${color}" fill="none" stroke-width="2.5" stroke-linejoin="round" points="${data.map((r,i)=>x(i)+','+y(r.values[j])).join(' ')}"/>${data.map((r,i)=>`<circle cx="${x(i)}" cy="${y(r.values[j])}" r="3.5"><title>${scDate(r)} · ${r.values[j]}</title></circle>`).join('')}</g>`
 return `<section class="scGraph"><div class="spread wraprow"><b>${SmartCare.types[kind].title}趨勢</b><small>最近 ${data.length} 筆 · ${SmartCare.types[kind].unit}</small></div>
 <strong>${SmartCare.showValue(data.at(-1))}</strong><small>最近量測　${scDate(data.at(-1))}</small>
 <svg viewBox="0 0 290 110" role="img" aria-label="${SmartCare.types[kind].title}趨勢，各次數值請見下方清單"><path d="M10 17H280M10 55H280M10 94H280" stroke="#cfdfdb" stroke-dasharray="4 4"/>${line(0,'#087965')}${bp?line(1,'#436cb3'):''}</svg>
 <div class="spread"><small>${rxMD(data[0].s)}</small>${bp?'<small><b>● 收縮壓</b>　<span>● 舒張壓</span></small>':'<small>依量測時間排列</small>'}<small>${rxMD(data.at(-1).s)}</small></div></section>`
}
function smartRow(r){
 const d=r.dose
 return `<article class="scRow"><div class="spread wraprow"><small>${scDate(r)} · ${esc(r.context)}</small>${button('scEdit:'+r.id,ic('Pencil',16)+'編輯','plain',scDate(r)+' 編輯紀錄')}</div>
 <b>${esc(SmartCare.showValue(r))}${d?(r.resolved?' · 已緩解':' · 仍有反應'):''}</b>
 ${d?`<p>關聯用藥　${esc(d.name)} · ${esc(d.qty)}<br>${scDate(d)} 服用${SmartCare.sameDose(profile,r)?'':' · 原紀錄已異動，請核對'}</p>`:''}
 ${r.note?'<p>'+esc(r.note)+'</p>':''}</article>`
}
function smartHub(kind,days,extend=false){
 const v=smartView
 if(v.pid!==profile.id)Object.assign(v,{pid:profile.id,kind:'bp',days:7})
 if(!extend)v.limit=24
 if(kind)v.kind=kind
 if(days)v.days=Number(days)
 const def=SmartCare.types[v.kind],rows=SmartCare.range(profile,v.days?day(today(),1-v.days):'',today(),v.kind)
 modal('智慧照護',`<div class="stack scHub">${scMember()}
 <div class="scTabs">${Object.entries(SmartCare.types).map(([k,t])=>`<button type="button" data-do="scTab:${k}" aria-pressed="${v.kind===k}">${ic(t.icon,22)}${k==='reaction'?'身體反應':t.title}</button>`).join('')}</div>
 <div class="spread wraprow scControls"><div class="scSeg">${[7,30,90,0].map(n=>`<button data-do="scSpan:${n}" aria-pressed="${v.days===n}">${n?n+' 天':'全部'}</button>`).join('')}</div>
 ${button('scAdd:'+v.kind,ic('Plus',18)+'記錄'+(v.kind==='reaction'?'反應':def.title),'primary')}</div>
 ${smartGraph(rows,v.kind)}
 ${v.kind==='reaction'?'<small>記下服用後的實際感受，時間上的關聯不能用來判定原因。藥袋標示的副作用請填在藥品設定。</small>':''}
 <div class="scTools">${button('scFamily',ic('Users',19)+'家人照護','sub') }${button('rxanalysis',ic('FileText',18)+'回診摘要','sub')}</div>
 <div><div class="spread"><h3>${def.title}紀錄</h3><small>共 ${rows.length} 筆</small></div>
 ${rows.length?rows.slice(0,v.limit).map(smartRow).join(''):`<div class="scBlank">${ic(def.icon,35)}<p>這段期間還沒有${def.title}紀錄</p>${button('scAdd:'+v.kind,'新增一筆','plain')}</div>`}</div>
 ${rows.length>v.limit?button('scMore','顯示更多','sub full'):''}</div>`,'longwide')
}
function smartForm(kind,old,key){
 const def=SmartCare.types[kind],reaction=kind==='reaction',s=old?.s||today(),t=old?.t||hm(new Date(now()))
 let fields=''
 if(reaction){
  const selected=old?.dose.key||key||''
  const doses=SmartCare.taken(profile).map(SmartCare.link)
  if(!doses.length&&!old)return modal('服藥後反應',`<div class="stack">${scMember()}<p>請先確認實際服用紀錄，才能關聯身體反應。</p>${button('go:records','前往服藥紀錄','sub')}${scBack()}</div>`,'compact')
  const changed=old&&!SmartCare.sameDose(profile,old)
  const choices=doses.map(d=>[d.key,scDate(d)+' · '+d.name+' '+d.qty])
  if(changed){
   const current=choices.find(x=>x[0]===selected)
   if(current)current[0]='update'
   choices.unshift([selected,'原紀錄 · '+scDate(old.dose)+' · '+old.dose.name+' '+old.dose.qty])
  }
  fields=`${longSelect('doseKey','關聯已服用紀錄',[['','請選擇實際服用的藥品與時間'],...choices],selected)}
  ${changed?'<small>原紀錄已更正或撤銷，可保留原資料或重新選擇。</small>':''}
  ${field('身體反應',input('symptom',old?.symptom,'required maxlength="120" placeholder="請描述實際感受"'))}
  ${check('resolved','已緩解',!!old?.resolved)}<small>只記錄自述感受，不會調整用量、庫存或提醒。</small>`
 }else{
  fields=`<div class="scValues">${def.labels.map((name,i)=>field(name+' · '+def.units[i],input('v'+i,old?.values[i]??'',`type="number" inputmode="${kind==='bp'?'numeric':'decimal'}" min="0.01" max="9999" step="any" ${i===2?'':'required'}`))).join('')}</div>`
 }
 modal((old?'編輯':'記錄')+def.title,`<form id="scRecord" class="stack" data-id="${old?.id||''}" data-kind="${kind}">${scMember()}
 <div class="fields">${field(reaction?'反應日期':'量測日期',input('s',s,`type="date" min="1900-01-01" max="${today()}" required`))}${field('時間',input('t',t,'type="time" required'))}</div>
 ${fields}${longSelect('context',reaction?'主觀感受':'量測情境',def.contexts.map(x=>[x,x]),old?.context||def.contexts[0])}
 ${field('備註（選填）',`<textarea name="note" rows="2" maxlength="500">${esc(old?.note)}</textarea>`)}
 ${saveBtn(old?'儲存變更':'儲存紀錄')}<div class="spread">${scBack()}${old?button('scRemove:'+old.id,'刪除紀錄','plain red'):''}</div></form>`,'compact')
}
async function smartSave(f){
 const {id,kind}=f.dataset
 const data={id,kind,s:val('s'),t:val('t'),context:val('context'),note:val('note').trim()}
 if(kind==='reaction'){
  const k=val('doseKey')
  Object.assign(data,{key:k==='update'?SmartCare.list(profile).find(r=>r.id===id)?.dose.key:k,relink:k==='update',symptom:val('symptom'),resolved:f.elements.namedItem('resolved').checked})
 }else data.values=SmartCare.types[kind].labels.map((_,i)=>val('v'+i)===''?null:Number(val('v'+i)))
 const r=SmartCare.save(profile,data,now())
 if(await persist(false)){
  render();smartHub(kind,smartView.days&&r.s<day(today(),1-smartView.days)?'0':undefined);toast('已儲存'+SmartCare.types[kind].title+'紀錄')
 }
}
async function smartAct(a,k){
 if($('#modal').open&&modalPerson!==profile.id)return toast('請重新選擇成員')
 const r=SmartCare.list(profile).find(x=>x.id===k)
 switch(a){
  case 'scHub':return smartHub()
  case 'scTab':return smartHub(k)
  case 'scSpan':return smartHub(null,k)
  case 'scMore':{
   const y=$('.inside').scrollTop;smartView.limit+=24;smartHub(null,null,true);$('.inside').scrollTop=y;break
  }
  case 'scAdd':return smartForm(k)
  case 'scDose':return smartForm('reaction',null,k)
  case 'scEdit':if(r)smartForm(r.kind,r);break
  case 'scRemove':if(r)confirmUI('刪除這筆紀錄？',esc(scDate(r)+' · '+SmartCare.showValue(r))+'<br>服藥與庫存紀錄會保留。','scDelete:'+k,'確認刪除',true);break
  case 'scDelete':
   if(!r)return
   profile.health=profile.health.filter(x=>x.id!==k)
   if(await persist(false)){render();smartHub(r.kind);toast('已刪除這筆照護紀錄')}
   break
  default:return familyAction(a,k)
 }
}
