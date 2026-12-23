export default async function(){
const f=document.createElement('iframe')
f.style.cssText="position:fixed;left:-2000px;width:360px;height:690px"
const done=new Promise(r=>f.onload=r);f.srcdoc=HTML_SOURCE;document.body.append(f);await done
const out:string[]=[]
try{
let d=f.contentDocument!,w=f.contentWindow as any
const q=(id:string)=>d.getElementById(id) as HTMLInputElement
const el=(s:string)=>d.querySelector(s) as HTMLElement
const hit=(s:string)=>el(s).click()
const press=(t:string)=>{let b=Array.from(d.querySelectorAll('#body button')).find(a=>a.textContent===t) as HTMLButtonElement;if(!b||b.disabled) throw Error(t+' unavailable '+q('body').innerText);b.click()}
const back=()=>w.calBack()
const input=(id:string,v:string)=>{q(id).value=v;q(id).dispatchEvent(new w.Event('input',{bubbles:true}))}
const check=(ok:any,n:string)=>{if(!ok)throw Error(n+' failed: '+d.body.innerText.slice(-320));out.push(n)}
const rows=()=>JSON.parse(localStorage.getItem('qa040.food')||'[]')
const shelf=()=>JSON.parse(localStorage.getItem('qa040.saved')||'[]')
const catalog=()=>q('items').click()
const close=()=>q('close').click()
const fill=(items:Record<string,string>)=>{for(const [k,v] of Object.entries(items))input(k,v)}
const search=(v:string)=>input('catalogSearch',v)
const openRow=(name:string,add=false)=>{
 const row=Array.from(d.querySelectorAll('.foodList .foodRow')).find(x=>x.querySelector('b')?.textContent===name)
 if(!row)throw Error('no row '+name+' '+q('body').innerText.slice(-130))
 ;(row.querySelector(add?'.addFood':'.foodMain') as HTMLElement).click()
}
const reload=async()=>{const wait=new Promise(r=>f.onload=r);f.srcdoc=f.srcdoc+' ';await wait;d=f.contentDocument!;w=f.contentWindow}
const delay=(n:number)=>new Promise(r=>setTimeout(r,n))
const waitFor=async(id:string)=>{for(let i=0;i<70&&!q(id);i++)await delay(40);if(!q(id))throw Error(id+' missing '+q('body').innerText)}
const submit=(code:string)=>{input('digits',code);hit('#scanFind')}
localStorage.removeItem('qa040.cache')
Object.defineProperty(w.navigator,'mediaDevices',{configurable:true,value:{getUserMedia:async()=>{throw Error('blocked')}}})
let requests=0
w.fetch=async(url:string)=>{
 requests++
 check(url.includes('/4006381333931.json?fields='),'only barcode')
 return {ok:true,status:200,json:async()=>({status:1,product:{code:'4006381333931',product_name_ru:'Творог',brands:'Тест',quantity:'400 g e',nutriments:{'energy-kcal_100g':125,proteins_100g:16,fat_100g:5,carbohydrates_100g:4}}})}
}
q('plus').click();press('Сканировать штрихкод');await delay(25)
check(q('scanHint').innerText.includes('недоступна'),'camera denied')
submit('4006381333932');check(!requests&&q('scanError').innerText.includes('Проверьте'),'invalid')
submit('4006381333931');await waitFor('packSize')
check(q('foodName').value==='Творог'&&q('packSize').value==='400'&&q('cal').value==='125'&&rows().length===0,'check before save')
press('Сохранить продукт');check(shelf().length===1&&rows().length===0,'save separately')
press('¼');check(q('serving').value==='100','quarter')
press('¾');check(q('serving').value==='300','three quarters')
press('Вся упаковка');check(q('serving').value==='400','whole')
press('½');press('Добавить');check(rows()[0].values[0]===250&&rows()[0].source===1,'half green')
Object.defineProperty(w.navigator,'onLine',{value:false,configurable:true})
catalog();hit('#scanSearch');submit('4006381333931')
check(q('serving').value==='200'&&requests===1,'T15 local offline')
close();catalog();press('+ Рецепт');input('recipeName','Крем');press('Сканировать штрихкод');submit('4006381333931');press('¼');press('Добавить ингредиент')
check(q('partCount').innerText==='1'&&q('recipeName').value==='Крем'&&rows().length===1,'scan ingredient')
close();catalog();hit('#scanSearch');submit('96385074')
check(q('body').innerText.includes('Нет подключения'),'offline miss')
press('Ввести с этикетки');fill({foodName:'Сыр',cal:'320'});press('Сохранить продукт')
check(q('serving').value===''&&shelf().length===2,'unknown package')
input('serving','40');press('Добавить');check(rows()[0].values[0]===128&&rows()[0].source===2,'T16 label')
catalog();press('+ Продукт');fill({foodName:'Сок',cal:'60'});press('Сохранить продукт');close()
catalog();hit('#scanSearch');submit('036000291452');press('Привязать существующий продукт');openRow('Сок');press('Привязать')
check(shelf().length===3&&shelf()[0].food.code==='036000291452','manual binding')
close();catalog();hit('#scanSearch');submit('0036000291452')
check(!!q('serving')&&requests===1,'equivalent UPC')
close()
const canvas=d.createElement('canvas')
canvas.width=952;canvas.height=480
const ctx=canvas.getContext('2d')!
const bars='00000000000010100011010100111010111101111010001001011001101010100001010000101000010111010010000101100110101000000000000'
const draw=()=>{ctx.fillStyle='white';ctx.fillRect(0,0,952,480);ctx.fillStyle='black';[...bars].forEach((v,i)=>{if(v==='1')ctx.fillRect(178+i*5,70,5,340)})}
draw()
const stream=canvas.captureStream(12)
Object.defineProperty(w.navigator,'mediaDevices',{value:{getUserMedia:async()=>stream}})
catalog();hit('#scanSearch')
for(let i=0;i<25&&!el('video').style.transform;i++){draw();await delay(35)}
check(el('video').style.transform==='scale(1.5)','default digital zoom')
press('1×');check(el('video').style.transform==='scale(1)','zoom out')
press('2×');check(el('video').style.transform==='scale(2)','zoom in')
press('1,5×')
const timer=setInterval(draw,80)
try{await waitFor('serving')}finally{clearInterval(timer)}
check(stream.getTracks()[0].readyState==='ended'&&requests===1&&rows().length===2,'two frames / camera stopped')
close()
Object.defineProperty(w.navigator,'onLine',{value:true})
const empty={name:'',brand:'',unit:'г',raw:[null,null,null,null],packSize:null}
localStorage.setItem('qa040.cache',JSON.stringify([{key:'1234567890128',product:empty}]))
let calls=0
w.fetch=async()=>({ok:true,status:200,json:async()=>{calls++;return {status:1,product:{code:'1234567890128',lang:'en'}}}})
catalog();hit('#scanSearch');submit('1234567890128')
for(let i=0;i<60&&!q('body').innerText.includes('данных о продукте нет');i++)await delay(40)
check(calls===1&&!q('foodName')&&q('body').innerText.includes('данных о продукте нет'),'empty cached & live')
press('Ввести с этикетки');check(q('code').value==='1234567890128','preserve code')
close()
w.fetch=async()=>({ok:true,status:200,json:async()=>({status:1,product:{code:'1234567890128',product_name_ru:'Сырок',nutriments:{fat_100g:0}}})})
catalog();hit('#scanSearch');submit('1234567890128');await waitFor('foodName')
check(q('sheetTitle').innerText==='Дополнить продукт'&&q('foodName').value==='Сырок'&&q('macro1').value==='0','partial, zero retained')
close()
const camera=canvas.captureStream(12),track=camera.getVideoTracks()[0]
const commands:any[]=[]
let hardware=1
track.getCapabilities=()=>({focusMode:['continuous','single-shot'],zoom:{min:1,max:4,step:.1}})
track.getSettings=()=>({deviceId:'rear1',zoom:hardware} as any)
track.applyConstraints=async(opts:any)=>{commands.push(opts.advanced[0]);hardware=opts.advanced[0].zoom}
let selected=''
Object.defineProperty(w.navigator,'mediaDevices',{value:{
 enumerateDevices:async()=>['rear1','front','rear2'].map(deviceId=>({deviceId,label:deviceId,kind:'videoinput'})),
 getUserMedia:async(opts:any)=>{selected=opts.video.deviceId?.exact||'';return selected?canvas.captureStream(12):camera},getSupportedConstraints:()=>({pointsOfInterest:true})}})
ctx.fillStyle='white';ctx.fillRect(0,0,952,480)
catalog();hit('#scanSearch')
for(let i=0;i<30&&!commands.length;i++){ctx.fillRect(0,0,952,480);await delay(40)}
check(commands[0]?.focusMode==='continuous'&&hardware===1.5&&el('video').style.transform==='scale(1)','hardware focus and zoom')
const view=el('.scanView'),rect=view.getBoundingClientRect()
view.dispatchEvent(new w.MouseEvent('click',{clientX:rect.left+rect.width/2,clientY:rect.top+rect.height/2}))
check(commands[1]?.focusMode==='single-shot'&&Math.abs(commands[1].pointsOfInterest[0].x-.5)<.01,'tap focus')
await delay(1650)
check(commands[2]?.focusMode==='continuous','continuous restored')
press('Сменить объектив')
check(selected==='rear2'&&track.readyState==='ended','switch rear camera')

close()
for(const angle of [0,.15,Math.PI/2]){
 const shot=d.createElement('canvas')
 shot.width=1600;shot.height=1500
 const g=shot.getContext('2d')!
 g.fillStyle='white';g.fillRect(0,0,1600,1500);g.translate(800,560);g.rotate(angle);g.fillStyle='black'
 ;[...bars].forEach((v,i)=>{if(v==='1')g.fillRect(i*7-416,-115,7,230)})
 const jpg=await new Promise<Blob>(res=>shot.toBlob(blob=>res(blob!),'image/jpeg',.85))
 w.scanner(null,null,true)
 const transfer=new w.DataTransfer();transfer.items.add(new w.File([jpg],'barcode.jpg',{type:'image/jpeg'}))
 q('scanPhoto').files=transfer.files;q('scanPhoto').dispatchEvent(new w.Event('change'))
 await waitFor('serving')
 check(q('body').innerText.includes('Творог')&&rows().length===2,'system photo '+angle)
 close()
}
return JSON.stringify(out)
}catch(e){return JSON.stringify(out)+' '+String(e)}
finally{f.remove();['qa040.cache','qa040.food','qa040.goal','qa040.show','qa040.saved'].forEach(k=>localStorage.removeItem(k))}
}
