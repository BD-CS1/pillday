'use strict';
const {pad,ymd,hm,date,diff,day,stamp,uid,modes,colors,kinds,units,ways,times,defaults,newPerson,newMed,version,change,slotsFor,eventOf,entries,summarize,sample,reminderItems,ics}=Core
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],today=()=>ymd(new Date()),week='日一二三四五六'
const esc=v=>String(v??'').replace(/[&<>"']/g,s=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[s]))
const ic=(name,size=20)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" aria-hidden="true" stroke-width="1.9" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">${icons[name]||''}</svg>`
const button=(action,text,cls='',title='',disabled=false)=>`<button type="button" data-do="${esc(action)}" class="${cls}" ${title?`title="${esc(title)}" aria-label="${esc(title)}"`:''} ${disabled?'disabled':''}>${text}</button>`
const opt=(value,text,sel)=>`<option value="${esc(value)}" ${value===sel?'selected':''}>${esc(text)}</option>`
const fmt=s=>`${date(s).getMonth()+1} 月 ${date(s).getDate()} 日`
const labels={home:['House','今日用藥'],box:['Pill','我的藥盒'],records:['CalendarDays','服藥紀錄'],alerts:['Bell','提醒設定']}
let db,store,backup,profile,demo,screenDay=today(),month=screenDay.slice(0,7),page='home',filter='all',boxTab='active',range=7,toastTimer,clockDay=today(),modalPerson,editing=false,volatile=false,channel,saving=false
const isDemo=()=>profile?.id==='demo',now=()=>isDemo()?stamp(today(),'12:30'):Date.now()
const current=()=>store.people.find(p=>p.id===store.active)||demo
const prefs=()=>store.prefs
function toast(s){$('#notice').textContent=s;$('#notice').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#notice').classList.remove('show'),3500)}
function warn(s){$('#errorBar').textContent=s;$('#errorBar').hidden=!s}
function modal(title,html,w=''){
 stopScan();openedCareCard=null
 const d=$('#modal');modalPerson=profile.id
 d.className=w
 d.innerHTML=`<div class="modalhead"><h2 id="modal-title">${title}</h2>${button('close',ic('X'),'iconbtn','關閉')}</div><div class="inside">${html}</div>`
 if(!d.open)d.showModal()
 d.scrollTop=0;$('.inside').scrollTop=0
}
function closeModal(){stopScan();openedCareCard=null;editing=false;$('#modal').close();$('#modal').innerHTML=''}
function confirmUI(title,body,action,text,danger=false){modal(title,`<div class="stack"><p>${body}</p><div class="row end">${button('close','取消','sub')}${button(action,text,danger?'danger':'primary')}</div></div>`,'compact')}
function badge(p=profile){return `<span class="avatar" style="--t:${colors[p.color]}">${esc([...p.name][0])}</span>`}
function nav(){return Object.entries(labels).map(([id,[i,text]])=>button('go:'+id,ic(i,21)+`<span>${text}</span>`,page===id?'selected':'')).join('')}
function shell(){
 document.documentElement.classList.toggle('large',prefs().large&&!simpleMode())
 document.documentElement.classList.toggle('senior',simpleMode())
 $('#head').innerHTML=`<div class="wrap head"><button class="brand" data-do="go:home"><img src="brand.svg" width="43" height="43" alt="">藥時光 <b>PillDay</b></button><nav aria-label="主選單">${nav()}</nav><div class="account">${seniorSwitch()}${button('family',badge()+`<span class="crop">${esc(profile.name)}</span>${isDemo()?'<span class="demo-label">示範</span>':''}`+ic('ChevronDown',16),'person','切換成員 · '+profile.name)}${button('settings',ic('Settings',22),'iconbtn','設定與資料備份')}</div></div>`
 $('#bottom').innerHTML=nav()
 document.title=labels[page][1]+'｜藥時光 PillDay'
}
function render(){
 profile=current()
 // A delayed notification for another date belongs in the history view.
 if(simpleMode()&&page==='home'&&screenDay!==today())page='records'
 shell()
 $('#main').innerHTML=({home,box,records,alerts:alertsPage}[page])()
 Mobile.mount()
 if(page==='home'&&screenDay===today()){
   const target=$('.senior-home > :is(.biggroup,.clear-now)')||$('.big-banner')||$('.layout .left .low-mobile')
   target?.insertAdjacentHTML('afterend',rxHome())
 }
 if(page==='records')$('.reverse .left .pagetitle').insertAdjacentHTML('afterend',smartEntry()+longEntry())
 if(page==='records'&&Rx.list(profile).length)$('.reverse .left .pagetitle').insertAdjacentHTML('afterend',button('rxhistory',ic('History',18)+'領藥紀錄','plain rxlink'))
}
function navigate(dest,s=today(),view='meds'){
 if(reading&&!runningAlert)cancelVoice()
 boxView=view;rxArchive=false;stockScope='all';resetRxFilters()
 page=dest;screenDay=s;month=s.slice(0,7);filter='all';boxTab='active'
 closeModal();render();window.scrollTo(0,0)
}
function art(m,noPhoto=false){
 const original=profile.meds.find(x=>x.id===m.id)
 const photo=m.photo??(original&&original.name===m.name?original.photo:'')
 const c=colors[m.color],d=colors[m.color2]
 if(photo&&!noPhoto)return `<span class="art"><img src="${esc(photo)}" alt="藥品照片"></span>`
 return `<span class="art ${esc(m.kind)}" style="--c:${c};--d:${d}" aria-hidden="true"><i>${['pack','bottle','drop','tube'].includes(m.kind)?'<b>+</b>':m.kind==='other'?ic('Package',28):''}</i></span>`
}
function status(e){
 if(e.status==='taken')return ['done','CircleCheck','已服用',e.actual]
 if(e.status==='skip')return ['skip','CircleMinus','已略過','']
 if(e.status==='unknown')return ['unknown','CircleHelp','不確定','']
 const postpone=profile.defer[e.key]
 if(postpone>now())return ['wait','AlarmClock',ymd(new Date(postpone))===today()?hm(new Date(postpone))+' 再提醒':'已延後','']
 if(e.at>now())return ['later','Clock','未到時間','']
 if(e.at<now()-3600000)return ['late','CircleAlert','逾時未確認','']
 return ['due','Clock','待確認','']
}
const period=t=>t<'05:00'?['Moon','凌晨','night']:t<'11:00'?['Sunrise','早上','am']:t<'14:00'?['Sun','中午','noon']:t<'17:00'?['CloudSun','下午','am']:t<'20:00'?['Sunset','傍晚','pm']:['Moon','晚上','night']
function row(e){
 const [type,i,label,actual]=status(e)
 const canTake=type==='due'&&e.s===today()
 const desc=`${esc(e.amount??e.dose)} ${esc(e.unit)} <em>·</em> ${esc(e.way)}${e.when!=='不限'?' <em>·</em> <span class="when">'+esc(e.when)+'</span>':''}`
 const info=`${art(e)}<span class="info"><strong>${esc(e.name)}${e.strength?' <small>'+esc(e.strength)+'</small>':''}</strong><small>${desc}</small></span>`
 const pick='event:'+e.key
 return `<div class="drugrow">${button(pick,info,'drug','查看 '+e.name+' 紀錄')}<div class="trailing">${canTake&&type==='due'?button((simpleMode()?'verify:':'take:')+e.key,ic('Check',18)+'我已服用','primary take','我已服用 '+e.name):button(pick,ic(i,17)+label+(actual?' '+actual:''),'state '+type)}${button(pick,ic('Ellipsis',21),'iconbtn more',e.name+' 的更多選項')}</div></div>`
}
function timeline(list){
 const grouped=new Map()
 for(const e of list){
   if(filter==='open'&&e.status!=='open'&&e.status!=='unknown')continue
   if(filter==='taken'&&e.status!=='taken')continue
   if(!grouped.has(e.time))grouped.set(e.time,[])
   grouped.get(e.time).push(e)
 }
 if(!grouped.size)return empty(list.length?'沒有符合的紀錄':(screenDay===today()?'今天沒有排定用藥':'當天沒有用藥排程'),list.length?button('resetfilter','查看全部','sub'):'')
 return [...grouped].map(([t,g])=>{
   const [icon,periodName,color]=period(t), due=g.some(e=>e.alarm&&['due','late'].includes(status(e)[0]))
   const nowGroup=g.some(e=>status(e)[0]==='due')
   return `<section class="slot ${nowGroup?'current':''}"><div class="slottitle"><div class="row"> <span class="period ${color}">${ic(icon,20)}</span><b>${t}</b><span class="periodname">${periodName}</span>${nowGroup?'<span class="tag warm">待確認</span>':''}</div>${due&&screenDay===today()?button('postgroup:'+t,ic('AlarmClock',17)+'稍後提醒','plain snooze'):''}</div><div class="panel rows">${g.map(row).join('')}</div></section>`
 }).join('')
}
function empty(text,action=''){return `<div class="panel empty">${ic('PillBottle',35)}<h3>${text}</h3>${action}</div>`}
function hero(list){
 const stats=summarize(list),s=screenDay,dt=date(s),h=new Date(now()).getHours()
 const greet=h<5?'夜深了':h<11?'早安':h<14?'午安':h<18?'下午好':'晚安'
 return `<div class="hero"><div class="date">${ic('CalendarDays',17)}${dt.getFullYear()} 年 ${fmt(s)}<span>星期${week[dt.getDay()]}</span></div>
 <h1>${s===today()?greet+(profile.name==='我'?'！':'，'+esc(profile.name)+'！'):fmt(s)+'的用藥'}</h1>
 <div class="progressText">${s===today()?'今日':'當日'}已服用 <b>${stats.taken}</b><span>/ ${stats.total} 項</span></div>
 <div class="progress" role="progressbar" aria-label="完成服用" aria-valuemin="0" aria-valuenow="${stats.taken}" aria-valuemax="${stats.total||1}"><div style="width:${stats.taken/(stats.total||1)*100}%"></div></div></div>`
}
function calendar(){
 const start=month+'-01',dt=date(start),total=new Date(dt.getFullYear(),dt.getMonth()+1,0).getDate()
 let cells=''
 for(let i=0;i<Math.ceil((total+dt.getDay())/7)*7;i++){
  const s=day(start,i-dt.getDay()),faint=!s.startsWith(month),all=entries(profile,s),st=summarize(all)
  let mark=!all.length?'':s>today()?'future':st.total===st.taken&&all.every(e=>e.status==='taken')?'complete':all.some(e=>e.status!=='taken'&&e.at<=now())?'partial':'future'
  if(faint)mark=''
  cells+=button('date:'+s,`<span>${date(s).getDate()}</span>${mark?`<i class="${mark}"></i>`:''}`,`calday ${faint?'faint':''} ${s===screenDay?'picked':''} ${s===today()?'istoday':''}`,s+' 已服 '+st.taken+' / '+st.total)
 }
 return `<section class="panel calendar"><div class="spread"><h3>${dt.getFullYear()} 年 ${dt.getMonth()+1} 月</h3><div class="row tight">${button('prev',ic('ChevronLeft'),'iconbtn','上個月')}${button('today','今天','todaybtn')}${button('next',ic('ChevronRight'),'iconbtn','下個月')}</div></div>
 <div class="calgrid">${[...week].map(s=>'<div class="weekday">'+s+'</div>').join('')}${cells}</div>
 <div class="legend"><span><i class="complete"></i>已服用</span><span><i class="partial"></i>待核對</span><span><i class="future"></i>已排程</span></div></section>`
}
function helperPanel(){
 if(isDemo())return `<section class="panel help"><div class="row"><span class="tile sand">${ic('Sparkles',21)}</span><h3>體驗示範藥盒</h3></div><p>模擬時間為 12:30。這裡的用藥紀錄不會加入你的個人藥盒。</p>${button('start',store.people.length?'切換至個人藥盒':ic('Plus',18)+'建立我的藥盒','sub full')}</section>`
 const next=[...reminderItems([profile],today(),30,{...prefs(),repeat:0},Date.now()),...refillGroups([profile],today(),30,prefs(),Date.now()),...Rx.alerts([profile],today(),30,prefs(),Date.now())].sort((a,b)=>a.at-b.at)[0]
 return `<section class="panel help"><div class="spread"><h3>${ic('Bell',21)}下次提醒</h3>${button('go:alerts','設定','plain')}</div>${next?`<div class="nexttime">${hm(new Date(next.at))} <small>${ymd(new Date(next.at))===today()?'今天':fmt(ymd(new Date(next.at)))}</small></div><p>${next.kind==='refill'?'補藥 · ':Rx.titles[next.kind]?Rx.titles[next.kind]+' · ':''}${esc(next.items.map(i=>i.name).join('、'))}</p>`:'<p>未來 30 天沒有安排提醒。</p>'}<div class="hint">${ic('Info',16)}${prefs().on?native?'請至提醒設定查看已排程的通知':'網頁開啟時才可響鈴':'尚未啟用裝置提醒'}</div></section>`
}
function headerList(){
 const label=screenDay===today()?'用藥時程':fmt(screenDay)+'時程'
 return `<div class="spread sectiontitle"><h2>${label}</h2><div class="row tight">${screenDay!==today()?button('today','回今天','plain'):''}<select id="filter" aria-label="紀錄篩選">${opt('all','全部',filter)+opt('open','未確認',filter)+opt('taken','已服用',filter)}</select>${button('new',ic('Plus',18)+'新增藥物','primary add')}</div></div>`
}
function manualBar(){
 const prns=profile.meds.filter(m=>!m.paused&&m.mode==='prn'&&m.begin<=screenDay&&(!m.end||m.end>=screenDay))
 if(!prns.length||screenDay>today())return ''
 return `<div class="panel prn"><h3>需要時使用</h3><small>獨立記錄，不列入排程進度。</small>${prns.map(m=>button('prn:'+m.id,art(m)+esc(m.name)+ic('Plus'),'sub')).join('')}</div>`
}
function home(){
 if(simpleMode())return seniorHome()
 const list=entries(profile,screenDay)
 return `<div class="layout"><div class="left">${hero(list)}${isDemo()?`<div class="mobiledemo">示範時間 12:30 ${button('start',store.people.length?'切換成員':'建立我的藥盒','plain')}</div>`:''}<div class="low-mobile">${stockPanel()}</div>${headerList()}${timeline(list)}${manualBar()}</div><aside>${calendar()}${stockPanel()}${helperPanel()}</aside></div>`
}
function stats(){
 const items=Array.from({length:range},(_,i)=>{const s=day(today(),i+1-range);return {...summarize(entries(profile,s)),s}})
 const sum=k=>items.reduce((a,r)=>a+r[k],0)
 return `<section class="panel stats"><div class="spread"><h3>近 ${range} 天紀錄</h3>${button('range',range===7?'看 30 天':'看 7 天','plain')}</div><div class="graph">${items.map(o=>button('date:'+o.s,`<span style="height:${o.total?o.taken/o.total*100:0}%"></span>`,'bar',o.s+' 已服 '+o.taken+' / '+o.total)).join('')}</div><div class="spread"><small>${items[0].s.slice(5)}</small><small>今天</small></div><p>已服 ${sum('taken')} / ${sum('total')} 項，略過 ${sum('skipped')} 項，不確定 ${sum('unknown')} 項。含今日尚未到時的排程。</p></section>`
}
function records(){
 const list=entries(profile,screenDay)
 return `<div class="layout reverse"><aside>${calendar()}${stats()}</aside><div class="left"><div class="spread pagetitle"><h1>服藥紀錄</h1>${button('chooseDay',ic('CalendarDays',18)+screenDay,'sub')}</div>${headerList()}${timeline(list)}${manualBar()}</div></div>`
}
function frequency(m){
 return ({weekly:'每週'+m.days.map(i=>week[i]).join('、'),daily:'每天',hour:'每隔 '+m.hour+' 小時',gap:'每隔 '+m.gap+' 天',cycle:'用 '+m.on+' 天，停 '+m.off+' 天',prn:'需要時使用'})[m.mode]
}
function sideEffectsInfo(text){
 if(typeof text!=='string'||!text.trim())return ''
 return `<div class="side-effects"><strong>${ic('Info',16)}副作用</strong><p>${esc(text)}</p></div>`
}
function box(){
 if(boxView==='rx')return rxPage()
 if(boxView==='stock')return inventoryPage()
 const ms=profile.meds.filter(m=>(m.paused||!!(m.end&&m.end<today()))===(boxTab==='archive'))
 return `<section>${boxTop()}${boxTab==="active"?stockSummary():""}<div class="row boxtabs">${button('active','使用中','tab '+(boxTab==='active'?'on':''))}${button('archive','已停用或結束','tab '+(boxTab==='archive'?'on':''))}${isDemo()?'<span class="tag warm">示範資料</span>':''}</div>
 ${ms.length?`<div class="meds">${ms.map(m=>`<article class="panel med"><div class="spread"><div class="row">${art(m)}<div><h3>${esc(m.name)}</h3><small>${esc([m.alias,m.strength,m.way].filter(Boolean).join(' · '))}</small></div></div>${button('edit:'+m.id,ic('SquarePen'),'iconbtn','編輯 '+m.name)}</div>
 <div class="row wraprow">${ic('CalendarDays',17)}${frequency(m)}<small>${m.paused?'已停用':m.end?'至 '+m.end:'自 '+m.begin+' 起'}</small></div><div class="times">${m.slots.map(t=>`<div class="spread"><b>${m.mode==='prn'?'需要時':t.t}</b><span>${esc(t.when)}</span><b>${t.dose} ${esc(m.unit)}</b></div>`).join('')}</div>${m.content&&m.kind==='pack'?'<p>藥包內容｜'+esc(m.content)+'</p>':''}${rxLink(m)}${stockBlock(m)}${sideEffectsInfo(m.sideEffects)}${m.note?'<p>'+esc(m.note)+'</p>':''}<div class="spread medfoot"><span class="hint">${ic(m.alarm&&!m.paused&&(!m.end||m.end>=today())?'Bell':'BellOff',16)}${m.alarm&&!m.paused&&m.mode!=='prn'&&(!m.end||m.end>=today())?'加入提醒':'無提醒'}</span><div class="row tight">${m.mode==='prn'&&!m.paused&&m.begin<=today()&&(!m.end||m.end>=today())?button('prn:'+m.id,'記錄','plain'):''}${button('pause:'+m.id,m.paused?'恢復使用':'停用','plain')}${m.paused?button('remove:'+m.id,'刪除','plain red'):''}</div></div></article>`).join('')}</div>`:empty(boxTab==='active'?'還沒有使用中的藥物':'沒有停用的藥物',boxTab==='active'?button('new','新增第一種藥物','sub'):'')}
 </section>`
}
