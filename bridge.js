import { TextToSpeech } from '@capacitor-community/text-to-speech'
import { Capacitor } from '@capacitor/core'
import { LocalNotifications as Notifications } from '@capacitor/local-notifications'
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
import { toNotifications, equalAlert } from './queue.mjs'
const android=Capacitor.getPlatform()==='android'
const channelId='pillday-1'
async function allow(){
 let a=await Notifications.checkPermissions()
 if(a.display!=='granted')a=await Notifications.requestPermissions()
 return a.display==='granted'
}
async function exact(){
 const check=await Notifications.checkExactNotificationSetting()
 if(check.exact_alarm!=='granted')await Notifications.changeExactNotificationSetting()
 else window.alert('已允許精確排程，實際通知仍受系統設定影響。')
}
async function update(groups,options){
 const channel=android?{channelId}:{}
 const next=toNotifications(groups,options,channel)
 const pending=(await Notifications.getPending()).notifications.filter(x=>x.id>=1000)
 const remove=pending.filter(old=>!next.some(x=>equalAlert(old,x))).map(({id})=>({id}))
 if(remove.length)await Notifications.cancel({notifications:remove})
 if(!options.on)return '已關閉本機提醒'
 if((await Notifications.checkPermissions()).display!=='granted')return '沒有通知權限，請至系統設定開啟'
 if(!next.length)return '未來 60 天沒有待排提醒'
 if(android)await Notifications.createChannel({id:channelId,name:'用藥提醒',description:'依用藥時程發出通知',importance:4,vibration:true,visibility:0})
 const add=next.filter(x=>!pending.some(old=>equalAlert(old,x)))
 if(add.length)await Notifications.schedule({notifications:add})
 const active=(await Notifications.getPending()).notifications
 const verified=next.filter(n=>active.some(a=>a.id===n.id))
 if(verified.length!==next.length)return '有提醒未排入，請確認通知設定'
 let note=''
 if(android&&(await Notifications.checkExactNotificationSetting()).exact_alarm!=='granted')note=' · 未允許精確排程'
 return '已排入 '+verified.length+' 則，至 '+next.at(-1).schedule.at.toLocaleString('zh-TW')+note
}
async function share(content,name){
 const entry=await Filesystem.writeFile({path:name,data:content,directory:Directory.Cache,encoding:Encoding.UTF8})
 await Share.share({title:'藥時光',files:[entry.uri],dialogTitle:'儲存或分享檔案'})
}
async function test(){
 if(!await allow())throw Error('notifications unavailable')
 await Notifications.schedule({notifications:[{title:'藥時光',body:'測試通知，不會新增服藥紀錄。',id:33,schedule:{at:new Date(Date.now()+5000)},silent:false}]})
}
if(Capacitor.isNativePlatform()){
 window.PillNative={tts:TextToSpeech,android,update,exact,allow,share,test}
 Notifications.addListener('localNotificationActionPerformed',event=>{
  if(event.notification?.id===33)return
  const open=()=>window.dispatchEvent(new CustomEvent('pillday-open',{detail:event.notification.extra}))
  if(document.readyState==='complete')open()
  else window.addEventListener('load',open,{once:true})
 })
}
