'use strict'
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const root=path.join(__dirname,'../docs')
const C=require(path.join(root,'core.js')),R=require(path.join(root,'rx-core.js')),L=require(path.join(root,'long-core.js')),V=require(path.join(root,'visit.js'))
const s='2026-12-26',now=C.stamp(s,'12:30'),q={anchor:s,kind:'month'},commit={commit:true}
function setup(){
 const p=C.newPerson('測試'),m={...C.newMed(s),name:'A'}
 p.meds=[m];C.countStock(m,10,3)
 const r={...R.newPlan(s),name:'測試處方',clinic:'甲院',dept:'內科',pharmacy:'藥局甲',items:[{...R.identity(m),qty:28,usage:L.usage(m)}]}
 R.save(p,r)
 return {p,m,r}
}
function valid(p){
 const src=fs.readFileSync(path.join(root,'actions.js'),'utf8'),ctx=vm.createContext({Rx:R,...C})
 vm.runInContext(src.slice(src.indexOf('function valid('),src.indexOf('async function importBackup')),ctx)
 return ctx.valid({format:'PillDay-1',prefs:C.defaults(),people:[JSON.parse(JSON.stringify(p))]})
}
test('續開僅帶入基本資料及品項，新編號不沿用領藥、回診、備註、照片與校正日',()=>{
 const {p,r}=setup()
 Object.assign(r,{doctor:'醫師甲',visit:s,visitTime:'14:00',photo:'data:image/jpeg;base64,AA==',note:'上次',opens:[s],until:C.day(s,82)})
 R.receive(p,r.id,0,s,[28],s,{pharmacy:'藥局乙'})
 const next=L.copy(p,r.id,s)
 assert.notEqual(next.id,r.id)
 assert.equal(next.previousId,r.id)
 for(const k of ['doctor','dept','clinic','pharmacy','items','days','count','name'])assert.deepEqual(next[k],r[k])
 for(const k of ['visit','visitTime','photo','note','opens','receipts','until'])assert.deepEqual(next[k],R.newPlan(s)[k])
 next.items[0].qty=30;assert.equal(r.items[0].qty,28)
})
test('預覽不寫入，確認後只建立一張新箋，原領藥與用藥計畫完整保留，不重複入庫或提醒',()=>{
 const {p,r,m}=setup()
 R.receive(p,r.id,0,s,[28],s,{pharmacy:'甲'})
 const e=C.entries(p,s)[0];C.replaceRecord(p,e.key,{...e,actual:'08:01',status:'taken',amount:1})
 const before=structuredClone(p),next=L.copy(p,r.id,s)
 next.items[0].usage='新箋用法'
 assert.equal(L.renew(p,next,s,{remember:true})[0].status,'變更')
 assert.deepEqual(p,before)
 L.renew(p,next,s,{...commit,remember:true})
 assert.deepEqual(p.rx[0],{...before.rx[0],archived:true})
 assert.deepEqual(p.meds,before.meds);assert.deepEqual(p.logs,before.logs)
 assert.equal(p.rx.length,2);assert.equal(R.owner(p,m.id).id,next.id)
 assert.equal(R.tasks(p,s,R.presets).filter(x=>x.kind==='pickup').length,1)
 assert.equal(p.pharmacies.length,1);assert.ok(valid(p))
 assert.throws(()=>L.renew(p,next,s,commit));assert.throws(()=>L.copy(p,r.id,s))
})
test('避免跨成員、日期錯置、已占用品項、攜帶領藥資料或不合規用量的續箋',()=>{
 const p=R.demo(C.sample(s),s),r=p.rx[1],next=L.copy(p,r.id,s),before=structuredClone(p)
 for(const patch of [{issue:C.day(s,1)},{issue:C.day(r.issue,-1)},{items:p.rx[2].items},{receipts:r.receipts},{items:[{...next.items[0],qty:0}]}]){
  assert.throws(()=>L.renew(p,{...next,...patch},s,commit))
 }
 assert.throws(()=>L.renew(setup().p,next,s,commit));assert.deepEqual(p,before)
})
test('舊版處方缺用法只標待核對，區分領取量、規格、用量與增減項目',()=>{
 const {r}=setup(),a=r.items[0],b={...a,mid:C.uid()},c={...a,mid:C.uid()},d={...a,mid:C.uid()}
 const rows=L.compare({items:[a,b,{...c,usage:undefined},d]},{items:[{...a,strength:'新版',qty:30,usage:'調整'},d,c,{...b,mid:C.uid()}]})
 assert.deepEqual(rows.map(x=>x.status),['變更','未續列','待核對','相同','新增'])
 assert.deepEqual(rows[0].edits,['品項或規格','每次領取量','用法用量'])
})
test('舊版備份可還原，拒絕循環、錯置日期、分支與不存在的前箋',()=>{
 const {p,r,m}=setup();delete r.items[0].usage;delete m.stock.older;assert.ok(valid(p))
 const next=L.copy(p,r.id,s);L.renew(p,next,s,commit)
 assert.throws(()=>R.save(p,{...next,issue:C.day(s,-1)}))
 assert.ok(valid(p))
 for(const previousId of [next.id,C.uid()]){
  const a=structuredClone(p);a.rx[0].previousId=previousId;assert.equal(valid(a),false)
 }
 p.rx.push({...next,id:C.uid(),archived:true});assert.equal(valid(p),false)
})
test('累積超過 30 筆異動後盤點，完整歷程與備份均保留，關閉庫存後仍能查閱',()=>{
 const {p,m}=setup()
 for(let i=0;i<74;i++)C.addStock(m,1)
 C.countStock(m,80,3);assert.equal(m.stock.history.length,30);assert.equal(m.stock.older.length,46)
 assert.equal(L.ledger(p).filter(x=>x.e?.type==='refill').length,74)
 L.retire(p,m);m.stock=null;assert.ok(valid(p))
 p.meds=[];assert.equal(L.ledger(p).length,77);assert.ok(valid(p))
 p.pastStock[0].stock.older[0].left=-1;assert.equal(valid(p),false)
})
test('領藥與撤銷均保留原批次藥局及庫存連結，重領不重複計數',()=>{
 const {p,r,m}=setup(),rec=R.receive(p,r.id,0,s,[12],s,{pharmacy:'藥局甲'})
 R.undo(p,r.id,rec.id);assert.equal(m.stock.left,10)
 const other=R.receive(p,r.id,0,s,[28],s,{pharmacy:'藥局乙'})
 const rows=L.ledger(p)
 assert.equal(rows.filter(x=>x.kind==='reversal').length,1)
 assert.equal(rows.find(x=>x.voided).rec.pharmacy,'藥局甲')
 assert.equal(rows.filter(x=>x.visit?.rec.id===rec.id).length,2)
 assert.deepEqual(L.summary(p,q,now).pickups.map(x=>x.rec.id),[other.id])
 assert.ok(valid(p))
})
test('只補登再撤銷不改餘量，原紀錄與撤銷都可查',()=>{
 const {p,m,r}=setup(),before=structuredClone(m.stock)
 const rec=R.receive(p,r.id,0,s,[1],s,{posted:false})
 R.undo(p,r.id,rec.id)
 assert.deepEqual(m.stock,before);assert.equal(L.ledger(p).filter(x=>x.voided).length,2)
 assert.ok(valid(p));assert.deepEqual(L.summary(p,q,now).pickups,[])
})
test('服用、更正、撤銷保留服藥日、當時品名和異動原因',()=>{
 const {p,m}=setup(),e=C.entries(p,s)[0]
 for(const amount of [1,0.5])C.replaceRecord(p,e.key,{...e,status:'taken',amount,actual:'09:30'})
 C.replaceRecord(p,e.key,null);m.name='改名'
 const rows=L.ledger(p).filter(x=>x.e.doseDay===s)
 assert.deepEqual(rows.map(x=>x.e.type),['undo','edit','take'])
 assert.ok(rows.every(x=>x.name==='A'));assert.equal(m.stock.left,10)
})
test('月季年跨年切換、閏日、完整年度分組與截至今天的區間',()=>{
 const {p}=setup()
 assert.equal(L.period('2024-02-21','month').end,'2024-02-29')
 assert.equal(L.period(s,'quarter').start,'2026-10-01')
 assert.equal(L.period(s,'quarter').next,'2027-01-01')
 assert.equal(L.period(s,'year').prev,'2025-01-01')
 const g=L.summary(p,{kind:'year',anchor:'2024-01-01'},now)
 assert.equal(g.days.length,366);assert.equal(g.groups.length,12);assert.equal(L.rate(g.totals),null)
 assert.equal(L.summary(p,q,now).end,s)
})
test('只計已到時或已記錄排程，略過、不確定、未記錄與手動已服分開，實際用量獨立加總',()=>{
 const {p,m}=setup()
 m.slots=['08:00','09:00','10:00','11:00','13:00'].map(t=>({...m.slots[0],t}))
 const slots=C.entries(p,s)
 for(const [i,status] of ['taken','skip','unknown'].entries())p.logs[slots[i].key]={...slots[i],status,actual:'08:12',amount:0.5}
 const e=C.eventOf(m,s,{t:'12:00',dose:1,when:'不限'},true)
 p.logs[e.key]={...e,status:'taken',actual:'12:00',amount:2}
 const g=L.summary(p,q,now)
 assert.deepEqual(g.totals,{total:4,taken:1,skip:1,unknown:1,open:1,manual:1})
 assert.equal(g.pending.length,3);assert.equal(L.rate(g.totals),25);assert.equal(g.meds[0].amount,2.5)
 assert.equal(L.summary(p,q,C.stamp(s,'13:00')).totals.total,5)
})
test('僅有手動已服與已刪藥物紀錄的月份不顯示成 0% 或 100%',()=>{
 const {p,m}=setup()
 const e=C.eventOf(m,s,m.slots[0],true)
 p.logs[e.key]={...e,status:'taken',amount:1,actual:'08:00'};p.meds=[]
 const g=L.summary(p,q,now);assert.equal(g.totals.manual,1);assert.equal(L.rate(g.totals),null)
 assert.equal(g.current.length,0);assert.equal(g.meds[0].name,m.name)
})
test('跨院所與科別篩選使用同一張慢箋，歷次慢箋重疊不重複計算',()=>{
 const p=R.demo(C.sample(s),s),a={...q,clinic:'日和診所',dept:'家庭醫學科'}
 const g=L.summary(p,a,now)
 assert.equal(g.plans.length,2);assert.equal(g.pickups.length,1);assert.equal(g.current.length,2)
 assert.equal(g.totals.total,L.summary(p,{...a,mid:p.meds[0].id},now).totals.total*2)
 assert.equal(L.summary(p,{...a,dept:'骨科'},now).totals.total,0)
 assert.equal(L.summary(setup().p,a,now).plans.length,0)
})
test('領藥後從原箋移除的品項依然可用當次快照篩選，報表不列未選品項',()=>{
 const p=R.demo(C.sample(s),s),r=p.rx[1],i=r.items.pop()
 const a={...q,clinic:r.clinic,mid:i.mid},g=L.summary(p,a,now)
 assert.equal(g.plans.length,0);assert.equal(g.pickups.length,1)
 const csv=V.file('csv',p,g,a,'測試','',true)
 assert.match(csv,/益生菌 28 粒/);assert.doesNotMatch(csv,/維他命 C|骨科|鈣片/)
})
test('報表限所選成員與範圍，HTML 內容跳脫、不含照片，試算表公式前置保護，備註不寫回',()=>{
 const p=R.demo(C.sample(s),s),a={...q,dept:'骨科'}
 p.name='=測試()';p.rx[2].photo='data:image/jpeg;base64,AA=='
 const before=structuredClone(p),g=L.summary(p,a,now),args=[p,g,a,'骨科','@問題,"測試"\n<script>bad()</script>',true]
 const html=V.file('html',...args),csv=V.file('csv',...args)
 for(const body of [html,csv]){
  assert.doesNotMatch(body,/日和診所|維他命 C|晴天藥局|data:image/)
  assert.match(body,/青禾醫院/);assert.match(body,/日和藥局/)
 }
 assert.doesNotMatch(html,/<script>/);assert.match(html,/&lt;script&gt;/)
 assert.equal(csv.charCodeAt(0),0xFEFF);assert.match(csv,/'=測試/);assert.match(csv,/'@問題,""測試""/)
 assert.deepEqual(p,before)
})

function buildUI(){
 const dialog={addEventListener(){},showModal(){this.open=true}},memo={value:'回診測試問題'}
 const doc={addEventListener(){},querySelector:k=>k.includes('visitMemo')?memo:dialog}
 const files=[],ctx=vm.createContext({document:doc,crypto,structuredClone,window:{addEventListener(){},PillNative:{share:(body,name)=>files.push({body,name})}}})
 const run=code=>vm.runInContext(code,ctx)
 const index=fs.readFileSync(path.join(root,'index.html'),'utf8')
 for(const [,name] of index.matchAll(/<script src="([^"]+)"/g)){
  run(fs.readFileSync(path.join(root,name),'utf8').split('\nboot().catch(')[0])
 }
 run('store=fresh();profile=demo=Rx.demo(sample(today()),today());boxView="rx"')
 return {run,dialog,files}
}
test('從示範藥盒的比對前箋按鈕開啟正確處方，也可檢視完整歷程',async()=>{
 const {run,dialog}=buildUI(),html=run('rxPage()')
 const cmd=html.match(/data-do="(rxcompare:[a-f0-9]+)"/)[1]
 await run('act("'+cmd+'")')
 assert.match(dialog.innerHTML,/處方比對/);assert.match(dialog.innerHTML,/每次領 30 錠/)
 assert.match(dialog.innerHTML,/每次領 28 錠/);assert.match(dialog.innerHTML,/新增 1/)
 await run('act("rxledger")')
 assert.match(dialog.innerHTML,/領藥與庫存歷程/);assert.match(dialog.innerHTML,/晴天藥局/);assert.match(dialog.innerHTML,/初始盤點/)
})
test('統計切換年度後可產生指定院所的回診預覽，將同一範圍及本次備註交給匯出介面',async()=>{
 const {run,dialog,files}=buildUI()
 await run('act("rxanalysis:"+profile.rx[1].id)');await run('act("rxperiod:year")')
 assert.match(dialog.innerHTML,/每月紀錄趨勢/);assert.match(dialog.innerHTML,/已服紀錄率/)
 await run('act("rxreport")');assert.match(dialog.innerHTML,/回診用藥摘要/)
 for(const kind of ['html','csv']){
  assert.ok(dialog.innerHTML.includes('data-do="rxfile:'+kind+'"'))
  await run('act("rxfile:'+kind+'")')
  const {body,name}=files.at(-1)
  assert.ok(name.endsWith('.'+kind));assert.match(body,/日和診所/);assert.doesNotMatch(body,/青禾醫院|骨科|鈣片/)
  assert.match(body,/回診測試問題/)
 }
 assert.equal(files.length,2)
})
