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
const legacy={id:1797946900000,name:'Йогурт',day:q('daypick').value,time:'13:00',mass:150,unit:'г',per100:true,raw:[92,4,2,12],values:[138,6,3,18],source:3}
localStorage.setItem('qa040.saved',JSON.stringify([{signature:JSON.stringify(['йогурт','г',3,[92,4,2,12]]),food:legacy,favorite:true}]))
await reload();catalog();press('Избранное');openRow('Йогурт',true);check(q('serving').value==='150','legacy')
input('serving','250');press('Добавить');check(rows()[0].values[0]===230,'250g')
catalog();press('Избранное');openRow('Йогурт',true);check(q('serving').value==='250','usual')
press('Добавить');catalog();openRow('Йогурт');press('Изменить продукт');input('cal','100');press('Сохранить продукт')
check(rows().length===2&&rows()[0].values[0]===230&&shelf().length===1,'T13 unchanged history')
press('Убрать из избранного');check(shelf().length===1&&!shelf()[0].favorite,'unfavorite')
close();catalog();press('+ Продукт')
fill({foodName:'Гречка',brand:'Ёлка',code:'00123457',category:'Крупы',cal:'300',macro0:'10',macro1:'3',macro2:'50'})
press('Сохранить продукт');check(rows().length===2&&shelf().length===2,'save only')
back();for(const k of ['елКА','00123457','КРУПЫ','ГРЕЧКА']){search(k);check(d.querySelectorAll('.foodRow').length===1,k)}
press('+ Рецепт');input('recipeName','Каша');press('Из базы');input('partSearch','00123457');hit('.foodMain');input('partAmount','300');press('Добавить ингредиент')
press('Вручную');fill({foodName:'Молоко',quantity:'500',cal:'300',macro0:'10',macro1:'15',macro2:'20'});press('Добавить ингредиент')
check(q('partCount').innerText==='2'&&q('recipeName').value==='Каша','draft')
check(shelf().length===3&&shelf()[0].food.name==='Молоко'&&rows().length===2,'manual saved immediately')
input('yield','0');check((el('#body .primary') as HTMLButtonElement).disabled,'reject zero')
input('yield','800');check(q('recipeTotal').innerText.includes('150 ккал'),'per100')
press('Сохранить рецепт');check(rows().length===2,'ingredients do not enter diary')
press('Добавить в дневник');check(q('serving').value==='','ask weight')
input('serving','240');press('Добавить')
check(rows().length===3&&rows()[0].values[0]===360&&rows()[0].values[1]===12&&rows()[0].source===3,'T14 360 kcal')
catalog();press('Рецепты');openRow('Каша');press('Изменить рецепт')
input('yield','600');press('Сохранить рецепт');press('Добавить в дневник')
check(q('serving').value==='240','recipe usual')
press('Добавить');check(rows()[0].values[0]===480&&rows()[0].libraryRev===2&&rows()[1].values[0]===360&&rows()[1].libraryRev===1,'history')
catalog();openRow('Гречка');press('Удалить продукт');check(q('body').innerText.includes('Каша'),'recipe warning');press('Удалить')
check(shelf().find((r:any)=>r.kind==='recipe').food.parts.length===2,'snapshot')
press('Частые');check(el('.foodMain').innerText.includes('Каша'),'frequent');press('Недавние');check(el('.foodMain').innerText.includes('Каша'),'recent')
for(const width of [320,360,412]){f.style.width=width+'px';check(q('body').scrollWidth<=q('body').clientWidth,'width '+width)}
await reload();catalog();press('Рецепты');openRow('Каша');check(el('.parts').innerText.includes('Гречка'),'reload')
const conflict=()=>q('catalogError').innerText.includes('уже есть')
close();catalog();press('+ Продукт')
fill({foodName:'  МОЛОКО ',cal:'900',code:'4006381333931',brand:'Другой'});press('Сохранить продукт')
check(conflict()&&shelf().length===3,'duplicate across brands')
back();openRow('Молоко');press('Изменить продукт');input('foodName','йОгУрт');press('Сохранить продукт')
check(conflict()&&shelf().length===3,'product rename')
close();catalog();press('+ Рецепт');input('recipeName','КАША');press('Вручную')
fill({foodName:'молоко',quantity:'250',cal:'999'});press('Добавить ингредиент')
check(conflict()&&shelf().length===3,'manual conflict')
press('Использовать из базы');check(q('partAmount').value==='250','reuse amount')
press('Добавить ингредиент');input('yield','250');press('Сохранить рецепт')
check(conflict()&&shelf().length===3,'duplicate recipe')
input('recipeName','Каша с мёдом');press('Сохранить рецепт')
check(shelf()[0].food.values[0]===150&&shelf().length===4,'reuse saved values')
press('Изменить рецепт');input('recipeName','  каша ');press('Сохранить рецепт')
check(conflict()&&shelf().length===4,'recipe rename')
close();catalog();press('+ Рецепт');fill({recipeName:'каша  с МЕДОМ',yield:'100'});press('Из базы');openRow('Молоко');press('Добавить ингредиент');press('Сохранить рецепт')
check(conflict()&&shelf().length===4,'spaces & yo')
localStorage.setItem('qa040.food',JSON.stringify([{...legacy,id:45,name:'МОЛОКО'}]))
await reload();hit('.dish');press('Сохранить как продукт')
check(conflict()&&shelf().length===4,'diary conflict')
press('В избранное');check(conflict()&&shelf().length===4&&!shelf().some((r:any)=>r.favorite),'favorite conflict')
return JSON.stringify(out)
}catch(e){return JSON.stringify(out)+' '+String(e)}
finally{f.remove();['qa040.food','qa040.goal','qa040.show','qa040.saved'].forEach(k=>localStorage.removeItem(k))}
}
