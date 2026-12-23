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
const data={schema_version:1,task:'label',status:'ok',name:'Молоко',brand:'Тест',pack_amount:500,serving_amount:200,servings:2.5,nutrition:{basis_amount:200,basis_unit:'ml',kcal:120,protein_g:6,fat_g:6,carbs_g:10}}
const submit=(v:string)=>{input('labelReply',v);press('Проверить продукт')}
q('plus').click();press('Этикетка через ChatGPT')
d.execCommand=()=>false
hit('#copyPrompt');check(!el('.labelText').hidden,'copy fallback')
submit('{');check(!!q('catalogError').innerText&&!shelf().length,'broken JSON')
submit(JSON.stringify({...data,status:'needs_input',question:'Снимите крупнее'}))
check(q('catalogError').innerText==='Снимите крупнее'&&!rows().length,'question')
submit(JSON.stringify(data))
check(q('unit').value==='мл'&&q('cal').value==='60'&&q('macro0').value==='3'&&q('quantity').value==='200'&&q('packSize').value==='500','normalize serving')
check(!shelf().length&&!q('code').readOnly,'no implicit save')
back();check(q('labelReply').value===JSON.stringify(data),'draft')
press('Проверить продукт');input('foodName','Молоко 3%');press('Сохранить продукт')
check(shelf()[0].food.source===2&&shelf()[0].food.name==='Молоко 3%'&&!rows().length,'label source')
press('Добавить в дневник');press('Добавить')
check(rows().length===1&&rows()[0].values[0]===120&&rows()[0].source===2,'portion')
Object.defineProperty(w.navigator,'onLine',{value:false})
w.scanner(null,null,true);input('digits','1234567890128');hit('#scanFind');press('Этикетка через ChatGPT')
submit(JSON.stringify({...data,name:'Йогурт',nutrition:{basis_amount:100,basis_unit:'g',kcal:null,protein_g:5,fat_g:0,carbs_g:10}}))
check(q('code').readOnly&&q('code').value==='1234567890128'&&q('cal').value==='60','barcode and auto kcal')
press('Сохранить продукт')
check(q('serving')&&shelf().length===2&&rows().length===1,'T16 save only')
close();w.scanner(null,null,true);input('digits','1234567890128');hit('#scanFind')
check(!!q('serving')&&q('body').innerText.includes('Йогурт'),'T16 offline')
close();q('plus').click();press('Этикетка через ChatGPT')
submit(JSON.stringify({...data,name:'Молоко 3%'}));press('Сохранить продукт')
check(q('catalogError').innerText.includes('уже есть')&&shelf().length===2,'duplicate denied')
return JSON.stringify(out)
}catch(e){return JSON.stringify(out)+' '+String(e)}
finally{f.remove();['qa040.cache','qa040.food','qa040.goal','qa040.show','qa040.saved'].forEach(k=>localStorage.removeItem(k))}
}
