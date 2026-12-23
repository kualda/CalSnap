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
const html=f.srcdoc.replaceAll("location.protocol==='file:'&&navigator.userAgent.startsWith('CalSnap/')","true")
const loaded=new Promise(r=>f.onload=r)
f.srcdoc=html;await loaded;d=f.contentDocument!;w=f.contentWindow
const start=()=>{
 q('plus').click();press('Сканировать штрихкод')
 check(d.title==='CalSnap.Camera','permission')
 w.cameraReady()
 check(d.title==='Direct.Open','native requested')
}
start()
w.calStatus('ready')
check(el('.cameraMode').innerText.includes('Непрерывный'),'AF mode')
press('Фокус по центру')
check(d.title==='Direct.Focus','force AF')
w.calStatus('blur')
check(q('scanHint').innerText.includes('не пойман'),'negative callback')
await delay(380)
check(d.title==='Direct.Free','release lock')
hit('.scanView');w.calStatus('sharp')
check(q('scanHint').innerText.includes('подтвердила'),'positive callback')
press('1×')
const canvas=d.createElement('canvas')
canvas.width=1920;canvas.height=1080
const ctx=canvas.getContext('2d')!
const bars='00000000000010100011010100111010111101111010001001011001101010100001010000101000010111010010000101100110101000000000000'
ctx.fillStyle='white';ctx.fillRect(0,0,1920,1080)
ctx.translate(960,540);ctx.rotate(-Math.PI/2);ctx.fillStyle='black'
;[...bars].forEach((v,i)=>{if(v==='1')ctx.fillRect(i*8-476,-140,8,280)})
const payload=canvas.toDataURL('image/jpeg',.85).split(',')[1]
Object.defineProperty(w.navigator,'onLine',{value:false})
await w.calFrame(payload)
check(q('digits').value==='','single frame held')
await w.calFrame(payload)
check(q('body').innerText.includes('4006381333931')&&!w.calFrame,'decode and stop')
close();start();w.calStatus('failed')
check(!w.calFrame&&q('scanHint').innerText.includes('Нет изображения'),'camera error')
input('digits','96385074');hit('#scanFind')
check(q('body').innerText.includes('Нет подключения'),'manual fallback')
close();start();w.calStatus('ready');back()
check(!w.calFrame&&!w.calStatus&&!d.title.startsWith('Direct.'),'back releases')
return JSON.stringify(out)
}catch(e){return JSON.stringify(out)+' '+String(e)}
finally{f.remove();['qa040.cache','qa040.food','qa040.goal','qa040.show','qa040.saved'].forEach(k=>localStorage.removeItem(k))}
}
