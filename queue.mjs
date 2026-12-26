export function toNotifications(groups,options,channel){
 const ids=new Set()
 return groups.slice(0,48).map(g=>{
   let id=1000+Math.floor(g.at/1000)%2000000000
   while(ids.has(id))id++
   ids.add(id)
   const refill=g.kind==='refill'
   const task={family:'家人關懷提醒',pickup:'慢箋領藥提醒',visit:'回診提醒',renew:'續箋提醒',forecast:'庫存天數提醒'}[g.kind]
   const title='藥時光'+(task?' · '+task:refill?' · 補藥提醒':'')
   const generic=g.kind==='family'?'請聯絡家人確認近況':task?(g.kind==='forecast'?'請查看庫存總覽':'請查看慢箋資訊'):refill?'請查看需要補充的藥品':'請確認用藥紀錄'
   const body=options.private||g.kind==='family'?generic:g.items.map(x=>x.person+' · '+x.name+(task?' · '+x.label:'')).join('、').slice(0,180)
   const first=g.items[0]
   return {id,title,body,...channel,schedule:{at:new Date(g.at),allowWhileIdle:true},
     extra:{refill,at:g.at,pid:first.pid,day:first.key.split('_')[1],...(task?{kind:g.kind,rid:first.rid}:{})}}
 })
}
export function equalAlert(a,b){
 return a.id===b.id && a.extra?.kind===b.extra.kind && a.extra?.rid===b.extra.rid && a.title===b.title && !!a.extra?.refill===b.extra.refill && a.body===b.body && a.extra?.at===b.extra.at && a.extra?.pid===b.extra.pid && a.extra?.day===b.extra.day
}
