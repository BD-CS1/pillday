'use strict'
const VisitReport=((L,R)=>{
 const escape=v=>String(v??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]))
 const pct=t=>L.rate(t)==null?'—':L.rate(t)+'%'
 const caption=r=>[r.name,r.clinic,r.dept,r.doctor].filter(Boolean).join(' · ')
 function sections(p,g,q,scope,memo,demo,extra=[]){
  const t=g.totals
  const lines=[
   ['回診用藥摘要',['成員','統計區間','範圍','製表日'],[[p.name+(demo?'（示範）':''),g.span.start+' 至 '+g.end,scope,g.s]]],
   ['固定排程紀錄',['已服 / 排程','已服紀錄率','略過','不確定','未記錄','手動已服'],[[t.taken+' / '+t.total,pct(t),t.skip,t.unknown,t.open,t.manual]]],
   ['分藥品紀錄',['藥品','已服 / 排程','略過','不確定','未記錄','手動已服','記錄總用量¹'],g.meds.map(m=>[m.name,m.taken+' / '+m.total,m.skip,m.unknown,m.open,m.manual,m.amount+' '+m.unit])],
   ['目前用藥計畫 · '+g.s,['藥品','藥盒用法與用量','結束日','現有庫存','副作用欄位²'],g.current.map(m=>[L.label(m),L.usage(m),m.end||'未設定',m.stock?m.stock.left+' '+m.unit:'未追蹤',m.sideEffects||'—'])],
   ['使用中慢箋與回診',['處方及院所','已領次數','下次預計可領','有效期限','回診'],g.plans.filter(r=>!r.archived).map(r=>{
    const v=R.phase(r,g.s)
    return [caption(r),r.receipts.length+' / '+r.count,v.expired||v.outside||!v.next?v.status:v.next.open,R.expiry(r),r.visit?[r.visit,r.visitTime].filter(Boolean).join(' '):'未預約']
   })],
   ['期間領藥明細',['實領日','慢箋','批次','藥局','實領品項','登記方式'],g.pickups.map(({r,rec,n})=>[rec.date,caption(r),n,rec.pharmacy||'未記錄',rec.items.filter(i=>!q.mid||q.mid===i.mid).map(i=>L.label(i)+' '+i.qty+' '+i.unit).join('、'),rec.posted?'入庫':'僅補登'])],
   ['期間待核對紀錄',['日期','略過','不確定','未記錄'],g.days.filter(x=>x.total!==x.taken).map(x=>[x.date,x.skip,x.unknown,x.open])]
  ]
  lines.push(...extra)
  if(memo.trim())lines.splice(1,0,['回診事項',['本次備註'],[[memo.trim()]]])
  return lines
 }
 const help='依已到時或已記錄的固定排程計算。未記錄不代表未服用。按院所或科別篩選時，統計其關聯藥品於期間內的全部排程。¹ 總用量含手動已服。² 副作用欄位是藥品說明筆記，並非本人發生的症狀。用藥請依醫囑核對。'
 function content(...args){
  return sections(...args).map(([title,head,rows])=>`<section><h3>${escape(title)}</h3>${rows.length?`<table><thead><tr>${head.map(x=>'<th>'+escape(x)+'</th>').join('')}</tr></thead><tbody>${rows.map(row=>'<tr>'+row.map(v=>'<td>'+escape(v)+'</td>').join('')+'</tr>').join('')}</tbody></table>`:'<p>無符合的資料</p>'}</section>`).join('')+'<p>'+help+'</p>'
 }
 function cell(v){
  let s=String(v??'')
  if(/^[\s\u0000-\u001f]*[=+@-]/.test(s))s="'"+s
  return '"'+s.replaceAll('"','""')+'"'
 }
 function file(type,...args){
  if(type==='csv')return '\uFEFF'+[...sections(...args).flatMap(([title,head,rows])=>[[title],head,...rows,[]]),[help]].map(row=>row.map(cell).join(',')).join('\r\n')
  return `<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none';style-src 'unsafe-inline'"><title>藥時光 · 回診用藥摘要</title><style>
  *{box-sizing:border-box}body{font:16px/1.55 "Noto Sans TC","Microsoft JhengHei",sans-serif;color:#203f3b;margin:auto;max-width:990px;padding:4%}header{color:#087965;font-weight:bold;letter-spacing:.1em;border-bottom:3px solid;padding:.6em 0}h3{font-size:1.08em;color:#185b6b;margin:1.2em 0 .5em;break-after:avoid}section:first-of-type h3{font-size:1.5em;margin-top:.6em}p{font-size:.9em;color:#526764}section{overflow-x:auto}table{border-collapse:collapse;width:100%;font-size:.94em}thead{background:#e6f4f1}th,td{padding:.45em .6em;border:1px solid #cfdfdc;text-align:left;vertical-align:top;white-space:pre-wrap;overflow-wrap:anywhere}tr{break-inside:avoid}
  @media screen and (max-width:650px){table{min-width:550px}}@page{size:A4;margin:13mm}@media print{body{padding:0;font-size:10pt}section{overflow:visible}thead{display:table-header-group}*{print-color-adjust:exact}}
  </style><header>藥時光　PillDay　｜　個人紀錄</header>${content(...args)}</html>`
 }
 return {file,content}
})(typeof module==='object'&&module.exports?require('./long-core.js'):Chronic,typeof module==='object'&&module.exports?require('./rx-core.js'):Rx)
if(typeof module==='object'&&module.exports)module.exports=VisitReport
