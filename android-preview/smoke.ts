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
const add=()=>{q('plus').click();press('Ввести вручную')}
function swipe(selector:string,x:number,y=0){
 const a=el(selector)
 for(const [t,r] of [['pointerdown',0],['pointermove',0.65],['pointerup',1]] as const)
 a.dispatchEvent(new w.PointerEvent(t,{bubbles:true,isPrimary:true,pointerId:0,clientX:150+x*r,clientY:250+y*r,button:0}))
}
check(q('goalArc').getAttribute('visibility')==='hidden'&&q('extraArc').getAttribute('visibility')==='hidden','empty arcs')
hit('#balance button');check(!!q('profileView'),'goal button');back()
hit('.empty .link');check(d.querySelectorAll('.meal').length===4&&d.querySelectorAll('.mark svg').length===1,'T03')
check(el('.mark').offsetWidth>6&&el('.mark').offsetWidth<el('.energy').offsetHeight,'marker')
check(q('balance').innerText.includes('880')&&q('goalArc').getAttribute('stroke-dasharray')==='60 100','T08 first')
check(w.getComputedStyle(q('goalArc')).strokeLinecap==='round','round calories')
check(d.querySelectorAll('.track div').length===3&&Array.from(d.querySelectorAll('.track div')).every(a=>parseFloat(w.getComputedStyle(a).borderTopRightRadius)>0&&a.getBoundingClientRect().width>0),'rounded macros')
swipe('#dayPanel',110);check(q('eaten').textContent==='0','previous day')
swipe('#dayPanel',-110);check(q('eaten').textContent?.replace(/\s/g,'')==='1320','return to today')
hit('#meals .link')
q('user').click();q('example').click();check(q('goal').value==='1922','T09');q('save').click()
add();input('foodName','Йогурт');input('quantity','150');(q('portionBasis') as any).selectedIndex=1;input('cal','92');q('submitFood').click()
check(q('eaten').textContent==='138','150g')
hit('.portion');input('newMass','250');press('Сохранить');check(q('eaten').textContent==='230','250g')
hit('.portion');input('newMass','150');press('Сохранить');check(q('eaten').textContent==='138','T10')
hit('.mark');check(q('sheetTitle').textContent==='Источники данных','T05');back()
hit('.dish');check(el('.nutrition').innerText.includes('92 ккал'),'nutrition')
press('Сохранить как продукт');press('В избранное');check(JSON.parse(localStorage.getItem('qa040.saved')||'[]').length===1,'shelf')
back();swipe('.meal',100);check(q('sheetTitle').textContent==='Повторить блюдо'&&rows().length===1,'copy before save')
back();check(rows().length===1,'cancel')
swipe('.meal',100);input('quantity','250');press('Добавить копию')
check(rows().length===2&&rows()[0].id!==rows()[1].id&&rows()[1].mass===150&&q('eaten').textContent==='368','repeat')
hit('.when');press('Вчера');press('Сохранить');check(q('eaten').textContent==='230','move')
swipe('.meal',-120);check(rows().length===1,'delete');q('undoBtn').click();check(rows().length===2&&q('eaten').textContent==='230','T12')
swipe('#dayPanel',-110);check(q('eaten').textContent==='138','next day')
swipe('.meal',14,120);check(rows().length===2&&!q('sheet').hasAttribute('open'),'vertical')
add();input('foodName','Молоко');q('unit').value='мл';q('unit').dispatchEvent(new w.Event('change'));input('quantity','200');(q('portionBasis') as any).selectedIndex=1;input('macro0','3');input('macro1','2,5');input('macro2','5')
check(q('cal').value==='54,5','auto');q('submitFood').click();check(rows()[0].values[0]===109,'T11')
add();input('foodName','Тест');input('quantity','150');input('cal','138');q('submitFood').click()
hit('.portion');input('newMass','250');press('Сохранить');check(rows()[0].values[0]===230,'portion base')
hit('.portion');input('newMass','150');press('Сохранить');check(rows()[0].values[0]===138,'restore portion')
q('toggle').click();check(!!el('.meal .small'),'T06')
for(const id of ['summary','eaten','balance','bars','dayPanel'])q(id).click()
check(!q('sheet').hasAttribute('open')&&!q('summary').hasAttribute('role'),'no summary popup')
for(const width of [320,360,412]){f.style.width=width+'px';check(d.documentElement.scrollWidth<=width,'layout '+width)}
hit('.dish');press('Повторить');input('quantity','250')
check(q('cal').value==='230','visible rescaled energy')
input('quantity','150');press('Добавить копию');check(rows()[0].values[0]===138,'repeat portion')
let legacy={id:1797946900000,name:'Тест 0.3.2',day:q('daypick').value,time:'13:00',mass:220,unit:'г',per100:true,raw:[112,6.8,3.6,13],values:[246.4,14.96,7.92,28.6],source:3}
localStorage.setItem('qa040.food',JSON.stringify([legacy]))
const reload=new Promise(r=>f.onload=r);f.srcdoc=f.srcdoc+' ';await reload;d=f.contentDocument!;w=f.contentWindow
check(q('eaten').innerText==='246'&&!!el('.meal .small'),'legacy + preference')
hit('.portion');input('newMass','110');press('Сохранить');check(rows()[0].id===legacy.id&&q('eaten').innerText==='123','legacy edit')
add();input('foodName','Проверка');input('quantity','100');input('cal','2000');q('submitFood').click()
check(q('balance').innerText.includes('201')&&!q('goalArc').hasAttribute('stroke-dasharray')&&q('extraArc').getAttribute('visibility')==='visible'&&w.getComputedStyle(q('extraArc')).strokeLinecap==='round','T08 second')
hit('.dish');press('Изменить запись');q('unit').value='мл';q('unit').dispatchEvent(new w.Event('change'));check(!q('quantity').value&&!q('cal').value&&q('submitFood').disabled,'unit reset')
back();back();q('plus').dispatchEvent(new w.PointerEvent('pointerdown',{bubbles:true,isPrimary:true}));await new Promise(r=>setTimeout(r,605));check(q('sheetTitle').innerText==='Камера','plus hold')
return JSON.stringify(out)
}catch(e){return JSON.stringify(out)+' '+String(e)}
finally{f.remove();['qa040.food','qa040.goal','qa040.show','qa040.saved'].forEach(k=>localStorage.removeItem(k))}
}
