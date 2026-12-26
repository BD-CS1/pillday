'use strict'
const PillScan=(C=>{
 const fields={
  rx:{name:['慢箋名稱','慢箋名稱|處方名稱|處方箋名稱',60],clinic:['醫療院所','醫療機構名稱|醫療院所|院所名稱|院所|診所|醫院名稱|醫院',120],dept:['科別','就診科別|看診科別|科別|科名',120],doctor:['醫師','處方醫師|看診醫師|醫師姓名|醫師|醫生',120],pharmacy:['預設藥局','調劑藥局|藥局名稱|藥局',120],issue:['開立日期','開立日期|開方日期|處方日期|看診日期|就醫日期|就診日期',25],days:['每次給藥天數','每次給[藥樂]天數|每次天數|給[藥樂]天數|用[藥樂]天數|調劑天數',8],count:['領藥次數','可調劑次數|領[藥樂]次數|調劑次數',8]},
  med:{name:['藥品或藥包名稱','[藥樂]品名稱|[藥樂]物名稱|中文[藥樂]名|英文[藥樂]名|品名|[藥樂]名|Drug Name|Medicine',60],strength:['規格','[藥樂]品規格|每錠含量|規格|含量|Strength',35],note:['醫囑或備註','用法用量|服用方式|使用方法|用法及用量|用法|醫囑|Directions',500],sideEffects:['副作用','可能副作用|副作用|Side Effects',500]}
 }
 const normalize=s=>String(s).normalize('NFKC').replace(/[\u200B-\u200D]/g,'').replace(/([\u3400-\u9fff])[\t ]+(?=[\u3400-\u9fff])/g,'$1').trim()
 function clean(k,raw){
  let s=normalize(raw)
  if(k==='issue'){
   const m=s.replace(/\s+/g,'').match(/^(?:民國)?(\d{3,4})[-./年](\d{1,2})[-./月](\d{1,2})日?$/)
   if(!m)return ''
   const y=Number(m[1])+(m[1].length===3?1911:0)
   const day=y+'-'+C.pad(m[2])+'-'+C.pad(m[3])
   return y>=1900&&y<=2200&&C.ymd(C.date(day))===day?day:''
  }
  if(k==='count'||k==='days'){
   const m=s.match(k==='days'?/^(\d{1,2})\s*(?:日|天)?$/:/^(\d{1,2})\s*次?$/)
   return m&&+m[1]>=1&&+m[1]<=(k==='days'?30:90)?String(+m[1]):''
  }
  return s
 }
 function parse(mode,text){
  const defs=fields[mode],out={},dupes=new Set()
  const labels=Object.values(defs).map(x=>x[1]).join('|')
  const sep=new RegExp('(?:\\s+|[;|])(?=(?:'+labels+')\\s*[:：])','gi')
  const lines=normalize(text).replace(sep,'\n').split(/\r?\n/).map(s=>s.trim()).filter(Boolean)
  function offer(k,v){
   if(!v||v.length>defs[k][2]||dupes.has(k))return
   if(out[k]&&out[k]!==v){delete out[k];dupes.add(k)}else out[k]=v
  }
  for(const line of lines){
   for(const [k,[,label]] of Object.entries(defs)){
    const match=line.match(new RegExp('^(?:'+label+')(?:\\s*[:：=]\\s*|\\s+)(.+)$','i'))
    if(match){offer(k,clean(k,match[1]));break}
   }
  }
  if(mode==='rx'&&!out.clinic)for(const l of lines)if(/^[\u3400-\u9fff]{2,28}(醫院|診所|醫療中心)$/.test(l))offer('clinic',l)
  if(mode==='med'&&out.name&&!out.strength){
   const m=out.name.match(/^(.+?)\s+(\d+(?:\.\d+)?\s*(?:mg|mcg|g|mL|毫克|微克|公克))$/i)
   if(m){out.name=m[1];offer('strength',m[2])}
  }
  return out
 }
 return {fields,parse,clean}
})(typeof module==='object'&&module.exports?require('./core.js'):Core)
if(typeof module==='object'&&module.exports)module.exports=PillScan
function scanPanel(mode){
 const rx=mode==='rx',label=rx?'處方箋':'藥袋'
 return `<details class="scScan" id="scScan" data-mode="${mode}"><summary>${ic('Camera',22)}拍照辨識${label}</summary>
 <div class="stack"><small>本機辨識繁體中文與英文。請拍清楚、一次一張${rx?'，辨識院所與期程，藥品需自己勾選':'，多種藥請逐項核對'}。照片僅供這次辨識，需保留請用下方相片欄。</small>
 <div class="scTools"><label class="sub upload">${ic('Camera',18)}拍照<input type="file" id="scCamera" accept="image/*" capture="environment"></label><label class="sub upload">${ic('Image',18)}選取圖片<input type="file" id="scImage" accept="image/*"></label></div>
 ${isDemo()?button('scanDemo','用範例圖片試辨識','sub full'):''}
 ${button('scanStored','辨識表單已附的照片','plain')}
 <img hidden id="scPreview" alt="待核對的${label}照片">
 <small id="scStatus" role="status">也可直接貼上文字。建議每行一欄，保留欄位名稱。</small>
 <textarea id="scText" aria-label="辨識文字，可手動修正" maxlength="16000" rows="5" placeholder="${rx?'醫療院所：日和診所&#10;科別：家庭醫學科&#10;給藥天數：28 天':'藥品名稱：&#10;規格：&#10;用法：'}"></textarea>
 ${button('scanParse','整理文字並核對欄位','sub full')}<div id="scReview" class="stack"></div>
 </div></details>`
}
function reviewScan(panel){
 const f=panel.closest('form'),mode=panel.dataset.mode,defs=PillScan.fields[mode],result=PillScan.parse(mode,$('#scText').value)
 const fields=Object.entries(result).filter(([k])=>f.elements.namedItem(k)&&!f.elements.namedItem(k).readOnly)
 const view=$('#scReview')
 view.innerHTML=fields.length?`<small>請逐欄核對。只會覆蓋勾選的欄位，未勾選的欄位保留原值。</small>
 ${fields.map(([k,v])=>`<div class="scCheck"><label><input type="checkbox" data-check="${k}">${defs[k][0]}</label><input aria-label="修正${defs[k][0]}" maxlength="${defs[k][2]}" data-value="${k}" value="${esc(v)}">${f.elements.namedItem(k).value?'<small>目前　'+esc(f.elements.namedItem(k).value)+'</small>':''}</div>`).join('')}
 ${button('scanApply','已核對，帶入勾選欄位','primary full')}`:'<small>沒有可帶入的明確欄位。請按上方範例補上欄名，多筆同名欄位請保留一筆再整理。已鎖定的期程不會更動。</small>'
}
function applyScan(panel){
 const f=panel.closest('form'),draft=[]
 for(const c of panel.querySelectorAll('[data-check]:checked')){
  const k=c.dataset.check,el=f.elements.namedItem(k),v=PillScan.clean(k,panel.querySelector('[data-value="'+k+'"]').value)
  if(!v||el.readOnly||el.disabled)return toast('請核對勾選項目，日期用年／月／日，天數與次數請填數字')
  draft.push([el,v])
 }
 if(!draft.length)return toast('請先勾選已核對的欄位')
 for(const [el,v] of draft)el.value=v
 if(panel.dataset.mode==='rx')rxPreview()
 panel.open=false
 toast('已帶入 '+draft.length+' 欄，請再確認用法與排程後儲存')
}
let scanJob=null,scanLib=null
function stopScan(){
 if(scanJob){scanJob.cancelled=true;scanJob.worker?.terminate();scanJob=null}
}
function loadScanLib(){
 if(window.Tesseract)return Promise.resolve()
 if(!scanLib)scanLib=new Promise((ok,no)=>{
  const s=document.createElement('script');s.src='ocr/tesseract.min.js';s.onload=ok;s.onerror=()=>{scanLib=null;no(Error('無法載入辨識程式'))};document.head.append(s)
 })
 return scanLib
}
async function runScan(panel,src){
 if(!src)return toast('請先加入相片，或在辨識區直接選圖')
 stopScan()
 const job=scanJob={cancelled:false},status=$('#scStatus'),preview=$('#scPreview'),box=$('#scText')
 const live=()=>panel.isConnected&&job===scanJob&&!job.cancelled
 const enable=v=>{box.disabled=!v;panel.querySelector('[data-do=scanParse]').disabled=!v}
 const url=typeof src==='string'?src:URL.createObjectURL(src)
 status.textContent='正在讀取影像…';enable(false);box.value='';$('#scReview').innerHTML='';preview.hidden=true
 let timeout
 try{
  if(src.size>24000000)throw Error('相片請小於 24 MB')
  const img=new Image();img.src=url;await img.decode()
  if(!live())return
  const canvas=document.createElement('canvas'),scale=Math.min(2,2200/Math.max(img.width,img.height))
  canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale))
  const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height)
  preview.src=canvas.toDataURL('image/jpeg',.86);preview.hidden=false
  status.textContent='正在載入本機辨識工具，請稍候…'
  const ocr=async()=>{
   await loadScanLib()
   if(!live())return
   const base=new URL('ocr/',document.baseURI).href
   const worker=await window.Tesseract.createWorker('chi_tra+eng',1,{workerPath:base+'worker.min.js',workerBlobURL:false,corePath:base+'tesseract-core-lstm.wasm.js',langPath:base.slice(0,-1),gzip:false,cacheMethod:'none',logger:m=>{
    if(live()&&m.status==='recognizing text')status.textContent='辨識中　'+Math.round(m.progress*100)+'%'
   },errorHandler:()=>{}})
   if(!live()){await worker.terminate();return}
   job.worker=worker
   await worker.setParameters({tessedit_pageseg_mode:'6',preserve_interword_spaces:'1'})
   const result=await worker.recognize(canvas)
   return result.data.text
  }
  const result=await Promise.race([ocr(),new Promise((_,no)=>{timeout=setTimeout(()=>no(Error('逾時')),90000)})])
  if(!live())return
  box.value=(result||'').trim().slice(0,16000)
  status.textContent=box.value?'辨識完成。請對照圖片，修正後可重新整理欄位。':'未讀到文字，請重拍或直接輸入。'
  if(box.value)reviewScan(panel)
 }catch{if(live())status.textContent='無法辨識。請選用清楚的 JPG 或 PNG（24 MB 內），或貼上文字後整理。'}
 finally{
  clearTimeout(timeout)
  if(typeof src!=='string')URL.revokeObjectURL(url)
  if(live()){enable(true);stopScan()}
 }
}
function scanAction(a){
 const panel=$('#scScan')
 if(!panel||profile.id!==modalPerson)return
 if(a==='scanDemo'&&isDemo()){
  if(panel.dataset.mode==='med'&&draftTarget!=='demo'){
   const form=panel.closest('form')
   if(form.dataset.id)return
   draftTarget='demo'
   form.querySelector('.hint.tint').textContent='範例辨識 · 這次只儲存至小晴的示範藥盒。要新增個人藥品，請關閉後重新開啟表單。'
   form.querySelector('button[type=submit]').textContent='加入示範藥盒'
  }
  const lines=panel.dataset.mode==='rx'?['醫療院所：日和診所','科別：家庭醫學科','給藥天數：28 天','領藥次數：3 次']:['藥品名稱：Vitamin C','規格：100 mg','用法：請核對藥袋','副作用：請核對說明']
  const canvas=document.createElement('canvas');canvas.width=1120;canvas.height=480
  const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,1120,480)
  ctx.fillStyle='#142c27';ctx.font='52px "Noto Sans CJK TC","Microsoft JhengHei",sans-serif'
  lines.forEach((line,i)=>ctx.fillText(line,40,90+i*98))
  return runScan(panel,canvas.toDataURL())
 }
 if(a==='scanStored')return runScan(panel,panel.dataset.mode==='rx'?rxDraft.photo:draft.photo)
 if(a==='scanParse')return reviewScan(panel)
 if(a==='scanApply')return applyScan(panel)
}
if(typeof document!=='undefined'){
 document.addEventListener('change',e=>{
  if(['scImage','scCamera'].includes(e.target.id)){
   const file=e.target.files[0];e.target.value=''
   if(file)runScan($('#scScan'),file)
  }
 })
 document.addEventListener('input',e=>{if(e.target.id==='scText')$('#scReview').innerHTML=''})
 document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.matches('#scScan input'))e.preventDefault()})
}
