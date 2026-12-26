'use strict'
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const dir=path.join(__dirname,'../docs')
const file=name=>fs.readFileSync(path.join(dir,name),'utf8')
const [C,R,L,V,S,F,O]=['core','rx-core','long-core','visit','smart-core','family-core','scan'].map(m=>require(path.join(dir,m+'.js')))
const s='2026-12-26',time=C.stamp(s,'12:30'),base={s,t:'10:30',context:'未指定',note:''}
const bp={...base,kind:'bp',values:[120,76,null]},opts={alias:'照護測試',plan:true,records:true,delay:30}
function setup(){
 const p=C.newPerson('不分享真名')
 const m={...C.newMed(s),name:'測試藥品甲',strength:'測試規格',photo:'data:image/jpeg;base64,AA==',sideEffects:'不分享藥袋筆記',slots:[{t:'08:00',when:'早餐後',dose:1},{t:'14:00',when:'不限',dose:1}]}
 C.countStock(m,12,3);p.meds=[m]
 const e=C.entries(p,s)[0];C.replaceRecord(p,e.key,{...e,status:'taken',amount:1,actual:'08:35'})
 const reaction={...base,key:e.key,kind:'reaction',context:'輕微',symptom:'口乾',resolved:false,note:'不分享備註'}
 return {p,m,e,reaction}
}
function valid(data){
 const src=file('actions.js'),ctx=vm.createContext({Rx:R,SmartCare:S,...C})
 vm.runInContext(src.slice(src.indexOf('function valid('),src.indexOf('async function importBackup')),ctx)
 return ctx.valid(JSON.parse(JSON.stringify(data)))
}
test('小晴含四類照護示範，絕不影響一般成員和扣量',()=>{
 const p=R.demo(C.sample(s),s),before=structuredClone(p)
 S.demo(p,s);assert.deepEqual(p.meds,before.meds);assert.deepEqual(p.logs,before.logs)
 assert.equal(S.range(p,C.day(s,-6),s,'bp').length,7)
 assert.deepEqual(new Set(p.health.map(x=>x.kind)),new Set(Object.keys(S.types)))
 assert.equal(S.list(setup().p).length,0)
})
test('可編輯血壓、脈搏、血糖和小數體重，依日期分段排序',()=>{
 const {p}=setup(),b=S.save(p,bp,time)
 S.save(p,{...bp,id:b.id,values:[124,75,60]},time)
 assert.equal(p.health.length,1);assert.match(S.showValue(b),/124 \/ 75 mmHg · 脈搏 60/)
 S.save(p,{...base,kind:'sugar',context:'餐後',t:'11:00',values:[121.5]},time)
 S.save(p,{...base,s:C.day(s,-7),kind:'weight',values:[65.75]},time)
 assert.equal(S.range(p,C.day(s,-6),s).length,2)
 assert.match(S.showValue(S.range(p,'',s)[0]),/121.5 mg\/dL/);assert.match(S.showValue(S.range(p,'',s).at(-1)),/65.75 kg/)
})
test('不接受未來時間、無效日期、欄位顛倒、缺漏與非法計量',()=>{
 const {p}=setup()
 for(const patch of [{s:'2026-02-30'},{t:'12:31'},{values:[60,102,null]},{values:[100,65]},{values:[0,0,null]},{values:[123,84,4.2]},{values:[120,80,NaN]},{kind:'sugar',values:[-1]},{kind:'weight',values:[1.333]}])assert.throws(()=>S.save(p,{...bp,...patch},time))
 assert.deepEqual(S.list(p),[])
})
test('反應只連結本成員實際已服，不能早於實際服用，保留原紀錄快照',()=>{
 const {p,m,e,reaction}=setup(),st=structuredClone(m.stock)
 assert.throws(()=>S.save(setup().p,reaction,time));assert.throws(()=>S.save(p,{...reaction,t:'08:30'},time))
 assert.throws(()=>S.save(p,{...reaction,key:C.entries(p,s)[1].key},time))
 const r=S.save(p,reaction,time)
 assert.ok(S.sameDose(p,r));assert.equal(r.dose.t,'08:35');assert.deepEqual(m.stock,st)
 C.replaceRecord(p,e.key,{...p.logs[e.key],actual:'09:10'});assert.ok(!S.sameDose(p,r))
 S.save(p,{...reaction,id:r.id,resolved:true},time);assert.equal(r.dose.t,'08:35')
 S.save(p,{...reaction,id:r.id,relink:true},time);assert.equal(r.dose.t,'09:10')
 C.replaceRecord(p,e.key,null);assert.ok(!S.sameDose(p,r));assert.equal(r.symptom,'口乾')
})
test('備份保留照護與關懷提醒，舊版相容，拒絕損壞紀錄和重複編號',()=>{
 const {p,reaction}=setup(),data={format:'PillDay-1',prefs:C.defaults(),people:[p]}
 assert.ok(valid(data));S.save(p,bp,time);S.save(p,reaction,time)
 S.subscribe(data,F.build(p,opts,time),'家人',time)
 assert.ok(valid(data))
 data.familyAlarms[0].times.unshift(0);assert.equal(valid(data),false)
 delete data.familyAlarms;p.health.push(p.health[0]);assert.equal(valid(data),false)
 p.health.pop();p.health[0].dose=null;assert.equal(valid(data),false)
})
test('回診資料由使用者勾選才附加，藥品篩選時排除其他量測，反應與藥袋筆記分列',()=>{
 const {p,m,reaction}=setup()
 S.save(p,bp,time);S.save(p,reaction,time)
 const q={anchor:s,kind:'month'},g=L.summary(p,q,time),args=[p,g,q,'全部','',false]
 assert.doesNotMatch(V.file('html',...args),/口乾|期間健康量測/)
 assert.match(V.file('csv',...args,S.sections(p,g,q)),/120 \/ 76 mmHg/)
 const part=V.file('html',...args,S.sections(p,g,{...q,mid:m.id}))
 assert.match(part,/口乾/);assert.doesNotMatch(part,/期間健康量測/)
 assert.doesNotMatch(JSON.stringify(S.sections(p,g,{...q,mid:C.uid()})),/口乾/)
})
test('辨識繁體標籤、中文空白、民國和西元日期，拒絕不存在日期和無效期程',()=>{
 assert.deepEqual(O.parse('rx','醫療 院 所 : 日 和 診所\n科 別 : 家 庭 醫 學 科\n開 立 日 期 : 115 年 12 月 20 日\n給 藥 天 數 :28 天\n領 藥 次 數 :3 次'),{clinic:'日和診所',dept:'家庭醫學科',issue:'2026-12-20',days:'28',count:'3'})
 assert.equal(O.clean('issue','2024/2/29'),'2024-02-29');assert.equal(O.clean('issue','2025-02-29'),'')
 assert.deepEqual(O.parse('rx','給藥天數：90\n領藥次數：0\n開立日期：999'),{})
})
test('藥袋多筆同名欄位不推測，保留說明，不直接更改用量排程或庫存',()=>{
 assert.deepEqual(O.parse('med','樂品名稱：樂樂錠\n樂品規格：100 mg'),{name:'樂樂錠',strength:'100 mg'})
 assert.deepEqual(O.parse('rx','給樂天數：28天\n領樂次數：3次'),{days:'28',count:'3'})
 const r=O.parse('med','藥品名稱：ＡＢＣ 100 mg\n副作用：請核對\n用法：每日一錠\n庫存：50\n每次用量：4')
 assert.deepEqual(r,{name:'ABC',strength:'100 mg',note:'每日一錠',sideEffects:'請核對'})
 assert.deepEqual(O.parse('med','藥名：甲\n藥名：乙\n藥名：丙'),{})
 assert.equal(O.parse('med','Drug Name: ABC\nStrength: 2 mg').strength,'2 mg')
})
test('OCR 為本機資產及離線快取，兩個語言模型皆存在',()=>{
 for(const n of ['worker.min.js','tesseract.min.js','tesseract-core-lstm.wasm.js','chi_tra.traineddata','eng.traineddata']){
  assert.ok(fs.statSync(path.join(dir,'ocr',n)).size>30000)
  assert.ok(file('sw.js').includes(n))
 }
 assert.doesNotMatch(file('scan.js'),/https?:\/\//)
})
test('照護卡預設無姓名、藥名、健康、反應、照片、備註，選填資料範圍獨立',()=>{
 const {p,reaction}=setup()
 S.save(p,bp,time);S.save(p,reaction,time)
 const card=F.build(p,opts,time),row=JSON.stringify(card)
 assert.doesNotMatch(row,/不分享|口乾|測試藥品甲|120 \/ 76|data:image/)
 assert.equal(card.times.length,13);assert.equal(card.times[0],C.stamp(s,'14:30'))
 const chosen=F.build(p,{...opts,health:true,names:true,reactions:true,plan:false},time)
 assert.equal(chosen.times.length,0);assert.match(JSON.stringify(chosen),/口乾/);assert.match(JSON.stringify(chosen),/測試藥品甲/)
 assert.doesNotMatch(JSON.stringify(chosen),/不分享|data:image/)
 assert.throws(()=>F.build(p,{alias:'A'},time))
})
test('加密照護卡可跨裝置解鎖，檔內無明文，拒絕錯誤密碼、備份及受損資料',async()=>{
 const {p}=setup(),pass='care-test-2026',card=F.build(p,{...opts,names:true},time),doc=await F.html(card,pass)
 assert.doesNotMatch(doc,/測試藥品甲|照護測試|care-test-2026/)
 assert.deepEqual(await F.open(F.packet(doc),pass),card)
 await assert.rejects(F.open(F.packet(doc),'wrong-password'))
 assert.throws(()=>F.packet('{"format":"PillDay.enc1"}'));assert.throws(()=>F.check({...card,times:[0]}))
 await assert.rejects(F.html(card,'tiny'))
})
test('獨立離線檢視器可在無原始藥盒的情況解鎖、鎖定，不把備註當 HTML',async()=>{
 const {p}=setup(),pass='care-test-2026',doc=await F.html(F.build(p,{...opts,alias:'<img src=x>'},time),pass)
 const els={},node=()=>({textContent:'',children:[],appendChild(x){this.children.push(x)},replaceChildren(){this.children=[]}})
 const ui=id=>els[id]??=node()
 ui('pillday-care').textContent=F.packet(doc);ui('key').value=pass
 const env={document:{getElementById:ui,createElement:node},crypto,TextEncoder,TextDecoder,btoa,atob}
 vm.runInNewContext(doc.split('<script>')[1].split('</script>')[0],env)
 await ui('form').onsubmit({preventDefault(){}})
 assert.equal(ui('view').children[0].textContent,'<img src=x>');assert.equal(ui('key').value,'')
 ui('lock').onclick();assert.equal(ui('view').children.length,0);assert.equal(ui('form').hidden,false)
})
test('匿名行事曆只有未來固定關懷時段，同時段合併，不含稱呼或藥品，示範不排程',()=>{
 const {p,m}=setup();p.meds.push({...m,id:C.uid()})
 const card=F.build(p,{...opts,names:true},time),ics=F.calendar(card,time)
 assert.equal((ics.match(/BEGIN:VEVENT/g)||[]).length,13)
 assert.doesNotMatch(ics,/不分享真名|測試藥品|照護測試/);assert.match(ics,/BEGIN:VALARM/)
 const sample=F.build(C.sample(s),opts,time)
 assert.throws(()=>F.calendar(sample,time));assert.throws(()=>S.subscribe({},sample,'示範',time))
})
test('接收端只保存關懷時段和稱呼，支援更新、防重複、舊檔保護與不同成員同時提醒',()=>{
 const {p}=setup(),store={people:[]},c=F.build(p,{...opts,names:true},time),b=F.build(setup().p,opts,time)
 S.subscribe(store,c,'甲',time);S.subscribe(store,c,'甲',time);S.subscribe(store,b,'乙',time)
 assert.equal(store.familyAlarms.length,2)
 assert.doesNotMatch(JSON.stringify(store),/藥品甲|測試規格|已服|藥名/)
 const [g]=S.alarms(store,time,c.times[0]);assert.equal(g.items.length,2);assert.equal(g.kind,'family')
 assert.doesNotMatch(C.voiceText(g,{private:false,sayNames:true}),/甲|乙|藥品/)
 store.familyAlarms[0].last=g.at
 assert.equal(S.alarms(store,time,g.at)[0].items.length,1)
 const later=F.build(p,{...opts,delay:0},time+10)
 S.subscribe(store,later,'甲',time+10);assert.throws(()=>S.subscribe(store,c,'甲',time+10))
 assert.equal(store.people.length,0)
})
test('前景關懷提醒可獨立於個人藥盒運作，關閉提醒時不觸發，同一筆不重響',async()=>{
 const {p}=setup(),store={people:[]},opt={...C.defaults(),on:false},card=F.build(p,opts,time)
 S.subscribe(store,card,'家人',time)
 const at=card.times[0]+100,groups=[]
 const ctx=vm.createContext({Rx:R,SmartCare:S,...C,Date:class extends Date{static now(){return at}},profile:C.sample(s),store,prefs:()=>opt,clockDay:s,today:()=>s,page:'alerts',lastBeat:at-300,volatile:false,saving:false,document:{hidden:false},persist:async()=>true,showAlarm:g=>groups.push(g)})
 const src=file('alarms.js')
 vm.runInContext(src.slice(src.indexOf('let lastMinute='),src.indexOf("window.addEventListener('beforeinstallprompt'")),ctx)
 await ctx.tick();assert.equal(groups.length,0)
 opt.on=true;ctx.lastBeat=at-300;await ctx.tick();ctx.lastBeat=at-300;await ctx.tick()
 assert.equal(groups.length,1);assert.equal(groups[0].kind,'family')
})
test('智慧照護入口、趨勢、反應、照護卡與辨識欄位可由既有選單開啟',async()=>{
 const el={addEventListener(){},showModal(){this.open=true}}
 const ctx=vm.createContext({document:{addEventListener(){},querySelector:()=>el},crypto,structuredClone,window:{addEventListener(){}}})
 const run=code=>vm.runInContext(code,ctx)
 for(const [,n] of file('index.html').matchAll(/<script src="([^"]+)"/g))run(file(n).split('\nboot().catch(')[0])
 run('store=fresh();profile=demo=SmartCare.demo(Rx.demo(sample(today()),today()),today());boxView="rx"')
 assert.match(run('rxPage()'),/scHub/)
 await run('act("scHub")');assert.match(el.innerHTML,/血壓趨勢/)
 await run('act("scTab:reaction")');assert.match(el.innerHTML,/有點口乾/)
 await run('act("scAdd:reaction")');assert.match(el.innerHTML,/關聯已服用紀錄/)
 await run('act("scFamily")');assert.match(el.innerHTML,/開啟照護卡/)
 await run('act("scShare")');assert.match(el.innerHTML,/建立加密照護卡/)
 assert.match(run('scanPanel("med")'),/拍照辨識藥袋/);assert.match(run('scanPanel("rx")'),/拍照辨識處方箋/)
})

test('範例圖片的新增草稿只給小晴，逐欄勾選才帶入，即使已有個人藥盒也不寫入',()=>{
 const hint={},save={},fields={name:{value:'原名'},strength:{value:'原規格'},note:{value:''}}
 const form={dataset:{id:''},querySelector:q=>q.startsWith('.')?hint:save,elements:{namedItem:k=>fields[k]}}
 const panel={closest:()=>form,dataset:{mode:'med'},querySelectorAll:()=>[{dataset:{check:'strength'}}],querySelector:()=>({value:'100 mg'})}
 const ctx=vm.createContext({Core:C,isDemo:()=>true,draftTarget:'personal',profile:{id:'demo'},modalPerson:'demo',$:()=>panel,toast(){}})
 vm.runInContext(file('scan.js'),ctx)
 ctx.runScan=()=>{}
 ctx.document={createElement:()=>({getContext:()=>({fillText(){},fillRect(){}}),toDataURL:()=>''})}
 ctx.scanAction('scanDemo');assert.equal(ctx.draftTarget,'demo')
 assert.match(save.textContent,/示範/);assert.equal(fields.strength.value,'原規格')
 ctx.scanAction('scanApply');assert.equal(fields.name.value,'原名');assert.equal(fields.strength.value,'100 mg')
 assert.equal(fields.note.value,'')
})
test('到點後查看本次關懷，依提醒時段找出稱呼，避免混淆其他家人',()=>{
 const a={id:C.uid(),made:time,alias:'甲',times:[time+60000],last:time+60000}
 const b={...a,id:C.uid(),made:time+1,alias:'乙',times:[time+120000],last:0}
 let view
 const ctx=vm.createContext({store:{familyAlarms:[b,a]},modal:(_,html)=>{view=html},scMember:()=>'',scBack:()=>'',ic:()=>'',button:()=>'',prefs:()=>({}),native:false,FamilyCard:F,esc:s=>s})
 vm.runInContext(file('family.js'),ctx);ctx.familyHome(a.last)
 assert.equal(view.match(/本次提醒/g).length,1);assert.ok(view.indexOf('甲')<view.indexOf('乙'))
 ctx.familyHome();assert.doesNotMatch(view,/本次提醒/)
})
