const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const root=path.join(__dirname,'../docs')
const {entries,summarize,newMed,newPerson,defaults,slotsFor,change,eventOf,sample,stamp,day,reminderItems,ics}=require(path.join(root,'core.js'))
const Rx=require(path.join(root,'rx-core.js'))
const s='2026-12-25',m=newMed(s)
function family(){let p=newPerson('A');p.meds.push({...newMed(s),name:'PrivateTest'});return p}
const onDate=(m,j)=>slotsFor(m,day(s,j)).map(a=>a.t)
test('起訖日期含最後一天，跨年、閏日',()=>{
 assert.deepEqual(onDate(m,-1),[])
 assert.deepEqual(onDate({...m,end:day(s,3)},3),['08:00'])
 assert.deepEqual(onDate({...m,end:day(s,3)},4),[])
 assert.equal(day(s,7),'2027-01-01')
 assert.equal(day('2028-02-28',1),'2028-02-29')
})
test('週期起點與指定星期分開判斷',()=>{
 assert.equal(onDate({...m,mode:'weekly'},0).length,1)
 assert.equal(onDate({...m,mode:'weekly'},1).length,0)
 assert.equal(onDate({...m,mode:'gap'},7).length,0)
 assert.equal(onDate({...m,mode:'gap'},8).length,1)
 assert.deepEqual([0,20,21,27,28].map(j=>onDate({...m,mode:'cycle'},j).length),[1,1,0,0,1])
})
test('每 8 小時從第一天開始並跨午夜',()=>{
 assert.deepEqual(onDate({...m,mode:'hour'},0),['08:00','16:00'])
 assert.deepEqual(onDate({...m,mode:'hour'},1),['00:00','08:00','16:00'])
})
test('藥包只佔一項，時段用量獨立，寫入相同鍵不重複',()=>{
 const p=family();Object.assign(p.meds[0],{kind:'pack',unit:'包',content:'A B',slots:[{t:'08:00',dose:.5},{t:'16:00',dose:1}]})
 let list=entries(p,s);assert.deepEqual(list.map(e=>e.dose),[.5,1])
 for(let n=0;n<2;n++)p.logs[list[0].key]={...list[0],status:'taken'}
 assert.equal(summarize(entries(p,s)).taken,1)
 assert.equal(entries(p,s).length,2)
})
test('調整計畫後過往用量保留，停用及恢復不更動原有紀錄',()=>{
 const p=family(),m=p.meds[0],e=entries(p,s)[0]
 p.logs[e.key]={...e,status:'taken'}
 change(m,{slots:[{t:'10:00',dose:3}]},day(s,2))
 change(m,{paused:true},day(s,3));change(m,{paused:false},day(s,5))
 assert.equal(entries(p,s)[0].status,'taken')
 assert.equal(entries(p,day(s,1))[0].dose,1);assert.equal(entries(p,day(s,2))[0].dose,3)
 assert.equal(entries(p,day(s,4)).length,0);assert.equal(entries(p,day(s,5)).length,1)
})
test('不確定及略過分開，不自動重響',()=>{
 const p=sample(s),a=entries(p,s)
 p.logs[a[2].key]={...a[2],status:'unknown'};p.logs[a[3].key]={...a[3],status:'skip'}
 assert.deepEqual(summarize(entries(p,s)),{total:6,taken:2,skipped:1,unknown:1,open:2})
 assert.equal(reminderItems([p],s,1,defaults(),stamp(s,'10:00'))[0].at,stamp(s,'18:30'))
})
test('需要時使用不列入排程進度',()=>{
 const p=family();const m=p.meds[0];m.mode='prn'
 const e=eventOf(m,s,m.slots[0],true);p.logs[e.key]={...e,status:'taken'}
 assert.equal(entries(p,s).length,1);assert.equal(summarize(entries(p,s)).total,0)
 assert.equal(reminderItems([p],s,7,defaults(),0).length,0)
})
test('家庭成員同時段合併，已服一人不影響其他人',()=>{
 const p=family(),q=family()
 assert.equal(reminderItems([p,q],s,1,defaults(),0)[0].items.length,2)
 const e=entries(p,s)[0];p.logs[e.key]={...e,status:'taken'}
 assert.equal(reminderItems([p,q],s,1,defaults(),0)[0].items[0].pid,q.id)
})
test('延後及重複提醒跨日且不修改原訂時程',()=>{
 const p=family(),e=entries(p,s)[0],next=day(s,1)
 p.defer[e.key]=stamp(next,'00:04')
 const g=reminderItems([p],next,1,{...defaults(),repeat:5},stamp(next,'00:00'))
 assert.deepEqual(g.slice(0,3).map(o=>o.at),['00:04','00:09','00:14'].map(t=>stamp(next,t)))
 assert.equal(entries(p,s)[0].time,'08:00')
})
test('行事曆提醒內容不含姓名和藥名',()=>{
 const p=family();p.name='PrivateName'
 const txt=ics(reminderItems([p],s,30,defaults(),0))
 assert.equal(txt.includes('Private'),false)
 assert.equal((txt.match(/BEGIN:VALARM/g)||[]).length,30)
 assert.ok(txt.includes('TRIGGER:PT0M'));assert.ok(txt.endsWith('END:VCALENDAR\r\n'))
})
test('加密備份可還原，拒絕錯誤密碼及無效週期',async()=>{
 const person=family(),st={people:[person],prefs:defaults(),rev:2,active:person.id,format:'PillDay-1'}
 const effects='第一行\n第二行'
 person.meds[0].sideEffects=effects
 const saved=entries(person,s)[0]
 person.logs[saved.key]={...saved,status:'taken',actual:'08:00'}
 change(person.meds[0],{sideEffects:'更新說明'},day(s,1))
 const rx={...Rx.newPlan(s),name:'PrivatePlan',photo:'data:image/jpeg;base64,/9j/2Q==',items:[{...Rx.identity(person.meds[0]),qty:28}]}
 Rx.save(person,rx)
 Rx.receive(person,rx.id,0,s,[28],s,{pharmacy:'PrivatePharmacy',remember:true,prior:{[person.meds[0].id]:3}})
 const src=fs.readFileSync(path.join(root,'actions.js'),'utf8')
 const context={Rx,console,crypto,TextEncoder,TextDecoder,btoa,atob,Date,store:st, ...require(path.join(root,'core.js')),val:()=>context.pass,pass:'test-pwd-2026',download:s=>{context.out=s},today:()=>s,confirmUI:()=>{context.ready=true},formError:t=>{context.error=t},closeModal:()=>{}}
 vm.createContext(context)
 vm.runInContext(src.slice(src.indexOf('const decode='),src.indexOf('async function importBackup')),context)
 await context.unlockBackup('export');assert.equal(context.out.includes('PrivateTest'),false);assert.equal(context.out.includes('PrivatePharmacy'),false)
 context.restoreData=JSON.parse(context.out);context.pass='wrongbackup'
 await context.unlockBackup('import');assert.ok(context.error);assert.ok(!context.ready)
 context.pass='test-pwd-2026';await context.unlockBackup('import')
 assert.equal(context.ready,true);assert.equal(context.restoreData.people[0].meds[0].name,'PrivateTest')
 const p=context.restoreData.people[0],m=p.meds[0]
 assert.equal(JSON.stringify(p.rx),JSON.stringify([rx]))
 assert.equal(p.pharmacies[0].name,'PrivatePharmacy')
 assert.equal(m.stock.left,31)
 assert.equal(m.sideEffects,'更新說明')
 assert.equal(m.versions[0].sideEffects,effects)
 assert.equal(p.logs[saved.key].sideEffects,effects)
 m.sideEffects={};assert.equal(context.valid(context.restoreData),false)
 delete m.sideEffects;delete m.versions[0].sideEffects;delete p.logs[saved.key].sideEffects
 assert.equal(context.valid(context.restoreData),true)
 context.restoreData.people[0].meds[0].hour=0
 assert.equal(context.valid(context.restoreData),false)
})
test('藥品與藥包可分行記錄副作用，舊紀錄保留原文，內容不進提醒',()=>{
 const p=family(),m=p.meds[0]
 assert.equal(m.sideEffects,'')
 delete m.sideEffects
 assert.equal(entries(p,s)[0].sideEffects,'')
 m.kind='pack'
 m.sideEffects='測試第一行\n測試第二行'
 m.note='獨立醫囑'
 const e=entries(p,s)[0]
 p.logs[e.key]={...e,status:'taken',actual:'08:00'}
 change(m,{sideEffects:'更新副作用'},s)
 assert.equal(entries(p,s)[0].sideEffects,e.sideEffects)
 assert.equal(entries(p,day(s,1))[0].sideEffects,'更新副作用')
 assert.equal(eventOf(m,s,m.slots[0],true).sideEffects,'更新副作用')
 assert.equal(m.note,'獨立醫囑')
 const items=reminderItems([p],s,3,defaults(),0)
 assert.ok(items.length)
 assert.ok(!JSON.stringify(items).includes('更新副作用'))
 assert.ok(!ics(items).includes('更新副作用'))
})
test('只更新副作用不取消延後提醒，清空後隱藏，文字安全顯示',async()=>{
 const p=family(),med=p.meds[0],key=entries(p,s)[0].key
 const later=stamp(s,'08:15');p.defer[key]=later
 const effects='  <說明> & 測試\n第二行  '
 const ctx={...require(path.join(root,'core.js')),profile:p,store:{people:[p]},demo:sample(s),draftTarget:p.id,draft:structuredClone(med),photoBusy:false,val:k=>k==='sideEffects'?effects:k==='time0'?med.slots[0].t:med[k],readSlots:()=>med.slots,today:()=>s,persist:async()=>true,navigate:()=>{},toast:()=>{},ic:()=>''}
 const forms=fs.readFileSync(path.join(root,'forms.js'),'utf8'),ui=fs.readFileSync(path.join(root,'app.js'),'utf8')
 ctx.Core=require(path.join(root,'core.js'))
 vm.createContext(ctx)
 vm.runInContext(fs.readFileSync(path.join(root,'care.js'),'utf8'),ctx)
 vm.runInContext(ui.match(/^const esc=.*$/m)[0]+'\n'+ui.slice(ui.indexOf('function sideEffectsInfo('),ui.indexOf('function box('))+forms.slice(forms.indexOf('async function saveMed('),forms.indexOf('function getEntry(')),ctx)
 const form={dataset:{id:med.id},elements:{namedItem:k=>({disabled:k!=='alarm',checked:k==='alarm'})}}
 await ctx.saveMed(form)
 assert.equal(med.sideEffects,effects.trim())
 assert.equal(p.defer[key],later)
 assert.match(ctx.sideEffectsInfo(med.sideEffects),/&lt;說明&gt; &amp; 測試\n第二行/)
 assert.equal(ctx.sideEffectsInfo(undefined),'')
 ctx.val=k=>k==='sideEffects'?'  ':k==='time0'?med.slots[0].t:med[k]
 await ctx.saveMed(form)
 assert.equal(med.sideEffects,'')
 assert.equal(ctx.sideEffectsInfo(med.sideEffects),'')
})

const Core=require(path.join(root,'core.js'))
const {countStock,addStock,replaceRecord,lowMeds,stockStatus,refillGroups,voiceText,localVoiceIndex,validInventory}=Core
const dose=(e,amount=1)=>({...e,status:'taken',amount,actual:e.time})
test('實際用量、重複送出、更正與撤銷之間只扣一次',()=>{
 const p=family(),m=p.meds[0],e=entries(p,s)[0]
 const inv=countStock(m,5.1,4)
 assert.equal(replaceRecord(p,e.key,dose(e,1.1)).low,true)
 assert.equal(inv.left,4)
 replaceRecord(p,e.key,p.logs[e.key])
 assert.equal(inv.left,4);assert.equal(inv.history.length,2)
 replaceRecord(p,e.key,dose(e,0.75));assert.equal(inv.left,4.35)
 replaceRecord(p,e.key,dose(e,2));assert.equal(inv.left,3.1)
 replaceRecord(p,e.key,null);assert.equal(inv.left,5.1)
 assert.equal(replaceRecord(p,e.key,null),null)
 assert.equal(inv.history.length,5)
})
test('略過、不確定及延後不扣量，變更狀態會退回',()=>{
 const p=family(),m=p.meds[0],e=entries(p,s)[0]
 const inv=countStock(m,1,0)
 p.defer[e.key]=stamp(s,'09:00')
 for(const status of ['skip','unknown']){
  replaceRecord(p,e.key,{...e,status})
  assert.equal(inv.left,1)
  replaceRecord(p,e.key,dose(e));assert.equal(inv.left,0)
 }
 replaceRecord(p,e.key,{...e,status:'unknown'})
 assert.equal(inv.left,1)
})
test('舊紀錄、重新盤點和更改單位不會多回補',()=>{
 const p=family(),m=p.meds[0],e=entries(p,s)[0]
 replaceRecord(p,e.key,dose(e))
 countStock(m,7,3);replaceRecord(p,e.key,null)
 assert.equal(m.stock.left,7)
 replaceRecord(p,e.key,dose(e))
 countStock(m,3,2);replaceRecord(p,e.key,dose(e,2))
 replaceRecord(p,e.key,null);assert.equal(m.stock.left,3)
 change(m,{unit:'包'},day(s,1));countStock(m,5,0)
 replaceRecord(p,e.key,dose(e));assert.equal(m.stock.left,5)
 assert.equal(m.stock.history.length,1)
 assert.equal(m.versions[0].stock,undefined)
})
test('庫存不足仍記錄實際量，補藥後撤銷僅還原曾扣量',()=>{
 const p=family(),m=p.meds[0],e=entries(p,s)[0]
 countStock(m,0.5,0)
 const result=replaceRecord(p,e.key,dose(e,2))
 assert.equal(result.short,true);assert.equal(m.stock.left,0);assert.equal(p.logs[e.key].amount,2)
 addStock(m,7);replaceRecord(p,e.key,dose(e,2))
 assert.equal(m.stock.left,7)
 replaceRecord(p,e.key,null);assert.equal(m.stock.left,7.5)
 assert.throws(()=>addStock(m,-1));assert.throws(()=>countStock(m,1,NaN))
 for(let i=0;i<40;i++)addStock(m,0.1)
 assert.equal(m.stock.history.length,30);assert.equal(m.stock.left,11.5)
})
test('手動用藥、藥包、小數與不同家庭成員各自計算',()=>{
 const p=family(),q=family()
 const m=p.meds[0];m.mode='prn';m.unit='mL'
 countStock(m,1.25,1);countStock(q.meds[0],2,1)
 const e=eventOf(m,s,m.slots[0],true)
 replaceRecord(p,e.key,dose(e,0.25));assert.equal(m.stock.left,1)
 assert.equal(q.meds[0].stock.left,2);assert.deepEqual(lowMeds(p,s),[m])
 const demo=sample(s),pkg=demo.meds.find(m=>m.kind==='pack')
 const slot=entries(demo,s).find(e=>e.id===pkg.id)
 replaceRecord(demo,slot.key,dose(slot))
 assert.equal(pkg.stock.left,2);assert.equal(pkg.stock.history.length,2)
 assert.equal(summarize(entries(p,s)).total,0)
})
test('門檻含等號、合併家庭補藥、每日一次、停用或補足即取消',()=>{
 const p=family(),q=family(),people=[p,q],m=p.meds[0],n=q.meds[0]
 const o={...defaults(),refillTime:'14:05'},at=stamp(s,'14:05')
 countStock(m,3,3);countStock(n,0,0)
 assert.equal(stockStatus(n,s),'empty');assert.equal(stockStatus(m,s),'low')
 const g=refillGroups(people,s,2,o,at)
 assert.equal(g.length,2);assert.equal(g[0].at,at);assert.equal(g[0].items.length,2)
 for(const item of g[0].items)people.find(x=>x.id===item.pid).fired[item.key]=at
 assert.equal(refillGroups(people,s,2,o,0).length,1)
 assert.equal(refillGroups(people,s,2,{...o,refill:false},0).length,0)
 m.paused=true;n.end=s;assert.equal(refillGroups(people,s,3,o,at+1).length,0)
 m.paused=false;addStock(m,4);assert.equal(lowMeds(p,s).length,0)
 assert.equal(refillGroups(people,s,3,o,0).length,0)
})
test('舊版資料和新庫存可還原，擋下錯誤數量及不合法提醒時間',()=>{
 const p=family(),m=p.meds[0],e=entries(p,s)[0]
 const src=fs.readFileSync(path.join(root,'actions.js'),'utf8')
 const ctx=vm.createContext({Rx,...Core})
 vm.runInContext(src.slice(src.indexOf('function valid('),src.indexOf('async function importBackup')),ctx)
 const data={format:'PillDay-1',people:[p],prefs:defaults()}
 delete m.stock;for(const k of ['rate','senior','refill','refillTime','voice','sayNames'])delete data.prefs[k]
 assert.ok(ctx.valid(data))
 countStock(m,8,1);replaceRecord(p,e.key,dose(e,2))
 data.prefs=defaults();const copy=JSON.parse(JSON.stringify(data))
 assert.ok(ctx.valid(copy));replaceRecord(copy.people[0],e.key,null);assert.equal(copy.people[0].meds[0].stock.left,8)
 p.logs[e.key].stockUse.used=9;assert.equal(ctx.valid(data),false)
 p.logs[e.key].stockUse.used=2;data.prefs.refillTime='26:61';assert.equal(ctx.valid(data),false)
 data.prefs.refillTime='23:59';m.stock.left=-1;assert.equal(ctx.valid(data),false)
 assert.equal(validInventory(m),false)
})
test('語音預設隱私、兩道同意、試聽及本機台灣語音優先',()=>{
 const g={kind:'refill',items:[{person:'王女士',name:'測試藥'}]}
 assert.doesNotMatch(voiceText(g,defaults()),/王女士|測試藥/)
 assert.doesNotMatch(voiceText(g,{private:true,sayNames:true}),/王女士|測試藥/)
 assert.doesNotMatch(voiceText(g,{private:false,sayNames:false}),/王女士|測試藥/)
 assert.match(voiceText(g,{private:false,sayNames:true}),/王女士的測試藥/)
 assert.match(voiceText(null,defaults(),true),/測試/)
 const voices=['en-US','zh-HK','zh-CN','zh_TW'].map(lang=>({lang,localService:true}))
 assert.equal(localVoiceIndex(voices),3);voices[3].localService=false;assert.equal(localVoiceIndex(voices),2)
 assert.equal(localVoiceIndex([{lang:'zh-TW',localService:false}]),-1)
})
function careContext(extra){
 const state={hidden:true},ctx=vm.createContext({Rx,Core,...Core,clearTimeout,setTimeout,window:{},native:null,prefs:()=>({...defaults(),rate:0.75}),
  $$:q=>q==='.voice-status'?[state]:[],state,...extra})
 vm.runInContext(fs.readFileSync(path.join(root,'care.js'),'utf8'),ctx)
 return ctx
}
test('網頁語音以指定速度播放、可停止、不使用雲端語音',async()=>{
 let played,stopped=0
 const synth={getVoices:()=>[{localService:true,lang:'zh-TW'}],speak:x=>{played=x;x.onstart()},cancel:()=>stopped++}
 const Utterance=class{constructor(t){this.text=t}}
 const ctx=careContext({window:{speechSynthesis:synth,SpeechSynthesisUtterance:Utterance},SpeechSynthesisUtterance:Utterance})
 await ctx.say('測試');assert.equal(played.text,'測試');assert.equal(played.rate,0.75)
 ctx.cancelVoice();assert.equal(stopped,1)
 synth.getVoices=()=>[{localService:false,lang:'zh-TW'}]
 await ctx.say('不應朗讀');assert.equal(played.text,'測試');assert.match(ctx.state.textContent,/無法播放/)
})
test('原生語音橋接選用本機中文，取消後不延遲發聲',async()=>{
 let played,ready
 const tts={getSupportedVoices:async()=>({voices:[{lang:'zh-TW',localService:true}]}),speak:async params=>{played=params},stop:async()=>{}}
 const ctx=careContext({native:{tts}})
 await ctx.say('補藥提醒');assert.equal(played.text,'補藥提醒');assert.equal(played.lang,'zh-TW');assert.equal(played.rate,0.75)
 tts.getSupportedVoices=()=>new Promise(ok=>ready=ok)
 const later=ctx.say('過時提醒');ctx.cancelVoice();ready({voices:[{lang:'zh-TW',localService:true}]});await later
 assert.equal(played.text,'補藥提醒')
})
test('長輩模式首頁優先待確認，先確認才儲存，不提供未到時間的一鍵服用',()=>{
 const p=sample(s),list=entries(p,s),at=stamp(s,'12:30')
 const ctx=careContext({profile:p,now:()=>at,today:()=>s,week:'日一二三四五六',ic:()=>'',art:()=>'',esc:v=>String(v??''),fmt:t=>t,isDemo:()=>true,store:{people:[]},manualBar:()=>'',modal:(title,html)=>{ctx.dialog=html},button:(a,t)=>'<button data-do="'+a+'">'+t+'</button>'})
 const ui=fs.readFileSync(path.join(root,'app.js'),'utf8')
 vm.runInContext(ui.slice(ui.indexOf('function status('),ui.indexOf('function row(')),ctx)
 const html=ctx.seniorHome(),e=list.find(x=>x.time==='12:30')
 assert.ok(html.indexOf('現在請先核對')<html.indexOf('接下來'));assert.match(html,/唸給我聽/)
 assert.ok(html.includes('verify:'+e.key));assert.ok(!html.includes('take:'));assert.equal((html.match(/verify:/g)||[]).length,2)
 ctx.verifyDose(e);assert.match(ctx.dialog,/返回，不做紀錄/);assert.ok(ctx.dialog.includes('take:'+e.key))
 assert.equal(p.logs[e.key],undefined);assert.equal(p.meds.find(m=>m.id===e.id).stock.left,4)
})

test('前景檢查同一分鐘同時觸發服藥與補藥，重查不重響，背景不唸出',async()=>{
 const person=family(),m=person.meds[0],o={...defaults(),on:true,refillTime:'08:00'}
 countStock(m,2,2)
 let current=stamp(s,'08:00')+500
 const alerts=[],context=vm.createContext({Rx,...Core,Date:class extends Date {static now(){return current}},
 profile:person,store:{people:[person]},prefs:()=>o,clockDay:s,today:()=>s,page:'alerts',
 lastBeat:current-2000,volatile:false,saving:false,document:{hidden:true},persist:async()=>true,showAlarm:g=>alerts.push(g)})
 const src=fs.readFileSync(path.join(root,'alarms.js'),'utf8')
 vm.runInContext(src.slice(src.indexOf('let lastMinute='),src.indexOf("window.addEventListener('beforeinstallprompt'")),context)
 await context.tick();assert.equal(alerts.length,0)
 context.document.hidden=false;await context.tick()
 assert.equal(alerts.length,2);assert.equal(alerts[1].kind,'refill')
 current+=1500;context.lastBeat-=5000;await context.tick()
 assert.equal(alerts.length,2);assert.equal(m.stock.left,2)
})
test('自訂補藥時間可以保存，拒絕無效時間，打開隱私模式會清除朗讀姓名授權',async()=>{
 const opt={...defaults(),private:false,sayNames:true}
 const ctx=vm.createContext({prefs:()=>opt,persist:async()=>true,render(){},toast(){},cancelVoice(){}})
 const src=fs.readFileSync(path.join(root,'alarms.js'),'utf8')
 vm.runInContext(src.slice(src.indexOf('async function changePref('),src.indexOf('function postpone(')),ctx)
 await ctx.changePref({name:'refillTime',type:'time',value:'16:20'})
 assert.equal(opt.refillTime,'16:20')
 await ctx.changePref({name:'refillTime',type:'time',value:'26:61'})
 assert.equal(opt.refillTime,'16:20')
 await ctx.changePref({name:'private',type:'checkbox',checked:true})
 assert.equal(opt.sayNames,false)
})

function seniorView(person){
 const source=fs.readFileSync(path.join(root,'app.js'),'utf8')
 const ctx=careContext({prefs:()=>({...defaults(),senior:true}),profile:person,screenDay:s,filter:'all',now:()=>stamp(s,'12:30'),today:()=>s,week:'日一二三四五六',ic:()=>'',art:()=>'',esc:x=>String(x??''),fmt:x=>x,isDemo:()=>false,store:{people:[person]},manualBar:()=>'',calendar:()=>'',stats:()=>'',headerList:()=>'',hero:()=>'',helperPanel:()=>'',button:(a,t)=>'<button data-do="'+a+'">'+t+'</button>'})
 vm.runInContext(source.slice(source.indexOf('function status('),source.indexOf('function hero('))+
                 source.slice(source.indexOf('function home('),source.indexOf('function stats('))+
                 source.slice(source.indexOf('function records('),source.indexOf('function frequency(')),ctx)
 return ctx
}
test('長輩首頁確認後移除該筆，低庫存只顯示項數，紀錄可查看與撤銷，一般模式不變',()=>{
 const p=sample(s),ctx=seniorView(p),e=entries(p,s).find(x=>x.name==='深海魚油')
 assert.doesNotMatch(ctx.home(),/維他命 C|益生菌|今天的紀錄/)
 assert.match(ctx.home(),/深海魚油/)
 replaceRecord(p,e.key,{...dose(e),actual:'12:30'})
 const html=ctx.home()
 assert.doesNotMatch(html,/深海魚油|今天的紀錄/)
 assert.ok(!html.includes(e.key))
 assert.match(html,/已服用 <b>3<\/b> \/ 6 項/)
 assert.match(html,/補藥提醒 · 2 項/);assert.match(html,/查看清單/)
 assert.ok(ctx.records().includes('event:'+e.key));assert.match(ctx.records(),/已服用 12:30/)
 ctx.prefs=()=>defaults();assert.ok(ctx.home().includes('event:'+e.key))
 ctx.prefs=()=>({...defaults(),senior:true})
 replaceRecord(p,e.key,null);assert.ok(ctx.home().includes('verify:'+e.key))
})
test('同藥不同時段分開，略過、不確定與延後仍可核對，全部完成就不顯示藥品卡',()=>{
 const p=family(),m=p.meds[0],ctx=seniorView(p)
 m.slots.push({...m.slots[0],t:'12:00'},{...m.slots[0],t:'12:15'})
 const [a,b,c]=entries(p,s)
 replaceRecord(p,a.key,dose(a))
 replaceRecord(p,b.key,{...b,status:'skip'})
 replaceRecord(p,c.key,{...c,status:'unknown'})
 assert.ok(!ctx.home().includes(a.key));assert.ok(ctx.home().includes(b.key));assert.ok(ctx.home().includes(c.key))
 assert.match(ctx.home(),/今天已略過/);assert.match(ctx.home(),/不確定/)
 replaceRecord(p,c.key,null);p.defer[c.key]=stamp(s,'12:45')
 assert.match(ctx.home(),/12:45 再提醒/)
 replaceRecord(p,b.key,dose(b));replaceRecord(p,c.key,dose(c))
 assert.doesNotMatch(ctx.home(),/bigdose|今天已略過|PrivateTest/)
 assert.match(ctx.home(),/今天的固定用藥已全部記錄/)
 assert.equal((ctx.records().match(/已服用 /g)||[]).length,3)
})
test('長輩首頁不重列手動已服紀錄，保留同藥尚未到時的排程',()=>{
 const p=family(),m=p.meds[0],ctx=seniorView(p)
 m.slots.push({...m.slots[0],t:'18:00'})
 const [a,b]=entries(p,s),c=eventOf(m,s,m.slots[0],true)
 replaceRecord(p,a.key,dose(a));replaceRecord(p,c.key,dose(c))
 const html=ctx.home()
 assert.ok(!html.includes(a.key)&&!html.includes(c.key));assert.ok(html.includes(b.key))
 assert.match(html,/接下來/);assert.match(html,/18:00/);assert.ok(ctx.records().includes(c.key))
})
