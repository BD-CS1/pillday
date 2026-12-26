const test=require('node:test'),assert=require('node:assert/strict')
test('系統通知上限、替換與隱私',async()=>{
 const {toNotifications,equalAlert}=await import('../queue.mjs')
 const groups=Array.from({length:60},(_,i)=>({at:Date.now()+i*60000,items:[{name:'PrivateMed',person:'PrivateName',pid:'p',key:'id_2026-12-25_timestamp'}]}))
 const list=toNotifications(groups,{private:true},{})
 assert.equal(list.length,48);assert.equal(new Set(list.map(r=>r.id)).size,48)
 assert.ok(!JSON.stringify(list).includes('Private'))
 assert.ok(equalAlert(list[0],list[0]))
 assert.ok(!equalAlert(list[0],toNotifications(groups,{private:false},{})[0]))
})

test('用藥與補藥同時分開提醒，同步時安全替換及取消',async()=>{
 const {toNotifications,equalAlert}=await import('../queue.mjs')
 const at=Date.now()+60000,item={name:'PrivateMed',person:'PrivateName',pid:'p',key:'refill_2026-12-26_id'}
 const refill={kind:'refill',at,items:[item]},dose={at,items:[{...item,key:'id_2026-12-26_ts'}]}
 const list=toNotifications([dose,refill],{private:true},{})
 assert.equal(list.length,2);assert.notEqual(list[0].id,list[1].id)
 assert.ok(!JSON.stringify(list).includes('Private'));assert.match(list[1].title,/補藥/)
 assert.equal(list[1].extra.day,'2026-12-26');assert.equal(list[1].extra.refill,true)
 const remaining=toNotifications([dose],{private:true},{})
 assert.deepEqual(list.filter(x=>!remaining.some(y=>equalAlert(x,y))),[list[1]])
 const onlyRefill=toNotifications([refill],{private:true},{})
 assert.equal(equalAlert(list[0],onlyRefill[0]),false)
})


test('領藥、回診、續箋、預測與服藥同時送達時保留各自入口和隱私',async()=>{
 const {toNotifications,equalAlert}=await import('../queue.mjs')
 const at=Date.now()+60000
 const groups=['pickup','visit','renew','forecast',undefined].map((kind,i)=>({
  at,kind,items:[{key:'rx_2026-06-25_key_'+i,pid:'p',rid:'r'+i,person:'PrivateMember',name:'PrivatePlan',label:'PrivateLabel'}]
 }))
 const list=toNotifications(groups,{private:true},{channelId:'pillday-1'})
 assert.equal(new Set(list.map(x=>x.id)).size,5)
 assert.deepEqual(list.map(x=>x.extra.kind),groups.map(x=>x.kind))
 assert.equal(list[0].extra.day,'2026-06-25')
 assert.equal(list[1].extra.rid,'r1')
 assert.equal(list[2].extra.refill,false)
 assert.match(list[3].body,/庫存總覽/)
 assert.doesNotMatch(JSON.stringify(list),/Private/)
 assert.equal(equalAlert(list[0],{...list[0],extra:{...list[0].extra,rid:'different'}}),false)
 assert.match(toNotifications(groups,{private:false},{})[0].body,/PrivatePlan.*PrivateLabel/)
})


test('家人關懷通知隱藏稱呼與藥名，與服藥同時仍分開排程',async()=>{
 const {toNotifications,equalAlert}=await import('../queue.mjs')
 const at=Date.now()+60000,item={person:'不公開稱呼',name:'藥名甲',label:'不公開內容',pid:'p',rid:'p',key:'family_2026-12-26_p'}
 const [a,b]=toNotifications([{at,kind:'family',items:[item]},{at,items:[{...item,key:'id_2026-12-26_item'}]}],{private:false},{})
 assert.ok(a.title.includes('家人關懷'));assert.equal(a.extra.kind,'family')
 assert.doesNotMatch(JSON.stringify(a),/不公開|藥名甲/);assert.notEqual(a.id,b.id);assert.equal(equalAlert(a,b),false)
})
