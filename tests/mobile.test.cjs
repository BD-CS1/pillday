const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const root=path.join(__dirname,fs.existsSync(path.join(__dirname,'../docs'))?'../docs':'../dist')
const file=n=>fs.readFileSync(path.join(root,n),'utf8')
const C=require(path.join(root,'core.js'))
function session(){
 const data=new Map(),el={innerHTML:'',addEventListener(){},querySelector(){return null},showModal(){},close(){},insertAdjacentHTML(){}}
 const ctx=vm.createContext({crypto,structuredClone,MessageChannel,clearTimeout,setTimeout,navigator:{onLine:true,userAgent:'Android'},
  document:{addEventListener(){},querySelector:s=>['#modal','#alarm','.inside'].includes(s)?el:null,querySelectorAll:()=>[]},window:{addEventListener(){}},
  localStorage:{getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)}})
 const run=s=>vm.runInContext(s,ctx)
 for(const [,f] of file('index.html').matchAll(/<script src="([^"]+)"/g))run(file(f).split('\nboot().catch(')[0])
 run('store=fresh();profile=demo=SmartCare.demo(Rx.demo(sample(today()),today()),today());toast=()=>{}')
 return {run,M:run('Mobile'),el,data}
}
test('選擇手機、平板及桌面引導，辨認 iPad 桌面 UA',()=>{
 const {M}=session()
 assert.equal(M.platform('iPhone'),'iOS')
 assert.equal(M.platform('Macintosh',5),'iOS')
 assert.equal(M.platform('Macintosh',0),'電腦')
 assert.equal(M.platform('Android 14'),'Android')
})
test('版本以數字比較，避免誤用字串順序及降版',()=>{
 const {M}=session()
 assert(M.future('2.10.0','2.9.9'))
 assert(!M.future('2.3.0','2.3.0'))
 assert(!M.future('2.2.9','2.3.0'))
})
test('備份每週及跨月、暫緩一天、關閉和未備份',()=>{
 const {M}=session(),v={last:'2026-12-26',period:7}
 assert.equal(M.backupState(v,'2027-01-01').next,'2027-01-02')
 assert(!M.backupState(v,'2027-01-01').show)
 assert(M.backupState(v,'2027-01-02').show)
 v.snooze='2027-01-03'
 assert(!M.backupState(v,'2027-01-02').show)
 assert(M.backupState(v,'2027-01-03').show)
 assert(!M.backupState({period:0},'2027-01-03').show)
 assert(M.backupState({period:30},'2027-01-03').show)
})
test('只有手動確認保存才更新日期，還原清除舊確認且保留週期',async()=>{
 const {M,run,data}=session()
 const read=()=>JSON.parse(data.get('pillday.device.v1'))
 await M.act('period','14');M.confirmBackup()
 assert(!read().last)
 await M.act('saved')
 assert.equal(read().last,run('today()'))
 M.afterRestore();assert(!read().last);assert.equal(read().period,14)
})
test('自測及示範入口不寫入紀錄、不扣庫存，禁止匯出示範行事曆',async()=>{
 const {run,M,el}=session(),before=run('JSON.stringify(profile)')
 await M.act('check');assert.match(el.innerHTML,/提醒總開關已關閉/)
 await M.act('calendar');assert.match(el.innerHTML,/切換成員/)
 assert(!el.innerHTML.includes('mobile:download'))
 run('download=()=>{throw Error("demo export")}')
 await M.act('download','30');assert.equal(run('JSON.stringify(profile)'),before)
})
test('行事曆 7、14、30 天只取未來，同時段合併且不含姓名與藥名',()=>{
 const {M}=session(),p=C.newPerson('隱私成員'),s='2026-12-26',at=C.stamp(s,'10:00')
 p.meds=Array.from({length:2},()=>({...C.newMed(s),name:'隱私藥品'}))
 for(const n of [7,14,30]){
  const {events,end}=M.upcoming(p,n,at)
  assert.equal(events.length,n);assert(events.every(e=>e.items.length===2&&e.at>=at&&e.at<end))
  assert(!C.ics(events).includes('隱私'))
 }
 const mark=M.planMark(p)
 p.meds[0].name='新名稱';assert.equal(M.planMark(p),mark)
 p.meds[0].alarm=false;assert.notEqual(M.planMark(p),mark)
 p.meds[1].paused=true;assert.equal(M.upcoming(p,7,at).events.length,0)
})
test('行事曆匯出過濾非法範圍，失敗不留紀錄，完成只記摘要',async()=>{
 const {M,run,data}=session()
 run('profile=Core.newPerson("虛構姓名");modalPerson=profile.id;profile.meds=[{...Core.newMed(today()),name:"虛構藥品"}];download=async()=>false')
 await M.act('download','7');assert.equal(data.size,0)
 run('download=async()=>true')
 await M.act('download','99');assert.equal(data.size,0)
 await M.act('download','7')
 const s=data.get('pillday.device.v1')
 assert.match(s,/"days":7/);assert(!s.includes('虛構'))
})
function worker(){
 const scope='https://example.invalid/pillday/',handlers={},files=new Set(),removed=[]
 const cache={match:async url=>files.has(url)?{ok:true}:undefined,addAll:async reqs=>reqs.forEach(r=>files.add(r.url))}
 const ctx=vm.createContext({URL,Request,self:{registration:{scope},clients:{claim:async()=>{}},addEventListener:(n,cb)=>handlers[n]=cb},
  caches:{open:async()=>cache,keys:async()=>['other','pillday-web:'+scope+':2.2.0','pillday-web:https://example.invalid/other/:2.2.0'],delete:async key=>removed.push(key)}})
 const run=s=>vm.runInContext(s,ctx)
 run(file('sw.js'))
 return {run,handlers,files,removed,scope}
}
test('相對路徑及快取清單涵蓋所有入口腳本、樣式與辨識檔',()=>{
 const {run}=worker(),files=run('[...ASSETS,...OCR]')
 for(const [,name] of file('index.html').matchAll(/(?:src|href)="([^"]+)"/g))assert(files.includes('./'+name),name)
 for(const pathName of files)assert(fs.existsSync(path.join(root,pathName)),pathName)
 assert(file('mobile.js').includes(run('VERSION')))
})
test('離線自檢區分介面與 OCR 缺檔，手動修復補齊兩者',async()=>{
 const {run,files,scope}=worker()
 await run('audit(true)')
 files.delete(scope+'mobile.css');files.delete(scope+'ocr/eng.traineddata')
 const result=await run('audit(false)')
 assert.equal(result.app,1);assert.equal(result.ocr,1)
 const final=await run('audit(true)');assert.equal(final.app+final.ocr,0)
})
test('啟用只清本網站舊版快取，不接管其他路徑或版本檢查請求',async()=>{
 const {handlers,removed,scope}=worker()
 let work
 handlers.activate({waitUntil:p=>work=p});await work
 assert.deepEqual(removed,['pillday-web:'+scope+':2.2.0'])
 for(const url of [scope+'sw.js','https://example.invalid/other/index.html'])handlers.fetch({request:new Request(url),respondWith:()=>assert.fail('unexpected intercept')})
})
test('更新或跨版本訊息不可以誤報快取完整',async()=>{
 const {M}=session()
 const mock={postMessage:(m,ports)=>ports[0].postMessage({version:'2.2.0',app:0,ocr:0})}
 await assert.rejects(M.inspect(mock,false))
})
