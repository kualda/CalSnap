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
const tick=()=>new Promise(r=>setTimeout(r,40))
const reply=async(result:any)=>{
 const id=d.title.split('.').pop()
 const args=w.takeMeal(id)
 if(!args)throw Error('Missing request '+d.title)
 w.mealReply(id,btoa(unescape(encodeURIComponent(typeof result==='string'?result:JSON.stringify(result)))),false)
 await tick();return args
}
const models={ticket:'one',choices:[{id:'test',name:'Test'}],selected:'test'}
const food={schema_version:1,task:'meal_estimate',status:'ok',name:'Паста',portion:{unit:'g',amount:200},nutrition:{basis_amount:100,basis_unit:'g',kcal:212.5,protein_g:12.5,fat_g:8.75,carbs_g:20.9375}}
q('plus').click();press('Оценить блюдо');await reply(models)
input('ai_amount','320')
check((el('.primary') as HTMLButtonElement).disabled,'no weight only')
press('Диктовать');await reply('паста')
check(q('ai_desc').value==='паста','editable dictation')
press('Рассчитать КБЖУ')
const req=await reply(food)
check(req.input.net.amount===320&&req.photos.length===0&&d.body.innerText.includes('680 ккал')&&!rows().length,'measured input and preview')
press('Уточнить оценку');input('ai_correction','без масла');press('Пересчитать')
const revision=await reply({...food,name:'Паста без масла'})
check(revision.input.correction==='без масла'&&revision.input.previous.name==='Паста','revision')
press('Отменить');check(!rows().length,'cancel')
q('plus').click();press('Оценить блюдо');await reply(models)
input('ai_desc','паста');input('ai_amount','735')
const select=q('ai_weigh');select.value='manual';select.dispatchEvent(new w.Event('change'))
input('ai_tare','285');press('Рассчитать КБЖУ');await reply(food)
const btn=el('#body .primary')
btn.click();btn.click()
check(rows().length===1&&rows()[0].mass===450&&rows()[0].source===0,'tare and single add')
q('plus').click();press('Посуда и ладонь');press('Измерить ладонь');await reply(models)
const c=d.createElement('canvas');c.width=c.height=64
const jpeg=c.toDataURL('image/jpeg').split(',')[1]
press('Галерея');await reply(jpeg)
q('ai_scale').value='in';q('ai_scale').dispatchEvent(new w.Event('change'))
press('Измерить ладонь');await reply({schema_version:1,task:'palm',status:'ok',width:3,unit:'in'})
press('Сохранить измерение')
check(d.body.innerText.includes('7,62'),'inch calibration')
press('Добавить посуду');await reply(models);input('ai_plateName','Тарелка');input('ai_weight','285')
for(let i=0;i<5;i++){press('Камера');await reply(jpeg)}
press('Камера');check(d.body.innerText.includes('Можно добавить до 5'),'photo limit')
press('Описать посуду');await reply({task:'dishware',schema_version:1,status:'ok',description:'белая'})
press('Сохранить посуду');await tick();await tick()
check(d.body.innerText.includes('Тарелка'),'save dishware')
close();q('plus').click();press('Оценить блюдо');await reply(models)
press('Камера');await reply(jpeg)
press('Галерея');await reply(jpeg)
hit('.aiPhotos img[alt="Кадр 2"]')
c.width=120
const second=c.toDataURL('image/jpeg').split(',')[1]
press('Заменить из галереи');await reply(second)
press('Рассчитать КБЖУ')
const photoReq=await reply({...food,thumbnail:{photo_index:1,bounding_box:{x_min:100,y_min:300,x_max:700,y_max:900}}})
await tick()
check(photoReq.photos.length===2&&photoReq.photos[0]===jpeg&&photoReq.photos[1]===second&&photoReq.input.palm_cm===7.62,'photo order, replacement and scale')
check(el('.aiHead img')?.getAttribute('src')?.startsWith('data:image/webp'),'WebP crop')
press('Настроить миниатюру');press('Следующий кадр');await tick();press('Сохранить миниатюру')
press('Добавить в дневник')
check(rows().length===2&&rows()[0].thumb.startsWith('data:image/webp')&&!JSON.stringify(rows()).includes(second),'thumbnail only')
q('plus').click();press('Оценить блюдо');await reply(models);input('ai_desc','обед');press('Рассчитать КБЖУ')
const stale=d.title.split('.').pop()
press('Отменить запрос');w.mealReply(stale,btoa('{}'),false)
check(rows().length===2&&q('ai_desc').value==='обед','cancel rejects late response')
return JSON.stringify(out)
}catch(e){return JSON.stringify(out)+' '+String(e)+' '+f.contentDocument?.body.innerText.slice(-340)}
finally{f.remove();['qa040.food','qa040.saved','qa040.palm','qa040.vessels'].forEach(k=>localStorage.removeItem(k))}
}
