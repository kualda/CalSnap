const by=id=>document.getElementById(id)
const todayISO=()=>{let d=new Date();return new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,10)}
const fmt=(n,d=0)=>n.toLocaleString('ru-RU',{maximumFractionDigits:d})
const numeric=s=>/^\d+([.,]\d+)?$/.test(String(s).trim())?Number(String(s).trim().replace(',','.')):NaN
const readData=(k,b)=>{try{return JSON.parse(localStorage.getItem(k)||'null')??b}catch{return b}}
const keep=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));return true}catch{alert('Не удалось сохранить изменения на устройстве.');return false}}
let day=todayISO(),data=readData('food3',[]),details=readData('show3',false),demo=false
const colors=['#42BDE8','#F4D35E','#F18BC0'],names=['Белки','Жиры','Углеводы'],sources=['Оценка ИИ','Штрихкод','Этикетка','Ручной ввод'],tints=['#916bff','#54d6ad','#53bfff','#acaab9']
const sample=['Паста','Йогурт','Миндаль','Овсяная каша'].map((name,i)=>({name,id:i,day:todayISO(),time:['14:30','12:10','10:20','08:15'][i],mass:[320,150,30,250][i],unit:'г',source:i,values:[[680,40,28,67],[150,10,4,18],[180,6,15,6],[310,16,8,43]][i]}))
const showDay=d=>new Date(d+'T12:00').toLocaleDateString('ru-RU',{day:'numeric',month:'long',...(d!==todayISO()?{year:'numeric'}:{})})
function shift(n){const d=new Date(day+'T12:00');d.setDate(d.getDate()+n);day=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');paint()}
function create(tag,cls='',label=''){const el=document.createElement(tag);el.className=cls;el.textContent=label;return el}
function action(label,fn,ico=''){const el=create('button',ico?'rowbtn':'link',label);if(ico)el.insertAdjacentHTML('afterbegin',icon(ico));el.onclick=fn;return el}
let previous=null
function syncTitle(){
 document.title=by('sheet').open?'CalSnap · Окно':by('profileView')?'CalSnap · Профиль':demo||day!==todayISO()?'CalSnap · Дневник':'CalSnap'
}
function modal(title,parent=null){
 stopMeal()
 stopScanner()
 previous=parent
 by('sheetTitle').textContent=title
 const el=by('body');el.oninput=null;el.replaceChildren()
 if(!by('sheet').open)by('sheet').showModal()
 el.scrollTop=0;syncTitle();return el
}
function closeSheet(){stopMeal();stopScanner();previous=null;by('sheet').close();by('body').oninput=null;syncTitle()}
window.calBack=function(){
 if(by('sheet').open){if(previous)previous();else closeSheet();return}
 if(by('profileView')){exitProfile();return}
 if(demo||day!==todayISO()){demo=false;day=todayISO();paint()}
}
by('sheet').oncancel=e=>{e.preventDefault();window.calBack()}
function resizeSheet(){by('sheet').style.setProperty('--usable',Math.floor((window.visualViewport?.height||innerHeight)*.94)+'px')}
window.visualViewport?.addEventListener('resize',resizeSheet)
resizeSheet()
let undoTimer
function offerUndo(entry,index){
 clearTimeout(undoTimer)
 const bar=by('undoBar')
 const hide=()=>{bar.hidden=true;by('undoBtn').onclick=null;clearTimeout(undoTimer)}
 by('undoText').textContent='Удалено · '+entry.name
 by('undoBtn').onclick=()=>{
  if(!data.some(x=>x.id===entry.id)){
   const restored=data.slice();restored.splice(Math.min(index,restored.length),0,entry)
   if(!keep('food3',restored))return
   data=restored;day=entry.day;demo=false;paint()
  }
  hide()
 }
 bar.hidden=false;undoTimer=setTimeout(hide,10000)
}
function legend(){let box=modal('Источники данных');sources.forEach((name,i)=>{let b=create('div','rowbtn',name+' · '+['по фото или описанию','из базы','с упаковки','указано вручную'][i]);b.style.color=tints[i];box.append(b)})}
const portionLabel=m=>fmt(m.mass,1)+' '+m.unit
const basisOf=m=>m.per100?100:(m.refMass||m.mass)
const calcPortion=(m,amount)=>m.raw.map(x=>x===null?null:x*(amount/basisOf(m)))
const metric=(x,i)=>x==null?'—':fmt(x,i?1:0)+(i?' г':' ккал')
const nowHM=()=>new Date().toTimeString().slice(0,5)
const newId=()=>crypto.randomUUID?.()||Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('')
const infoTitle=m=>{const title=create('div','mealSummary');title.append(create('b','',m.name),create('small','',portionLabel(m)+' · '+showDay(m.day)+' · '+m.time));return title}
const selectDay=(d)=>{day=d;demo=false;closeSheet();paint();window.scrollTo(0,0)}
function nutrition(left,right,leftTitle,rightTitle){
 const grid=create('div','nutrition')
 grid.append(create('small','','Показатель'),create('small','',leftTitle),create('small','',rightTitle))
 ;['Калории',...names].forEach((n,i)=>{
  const label=create('span','',n);label.style.color=i?colors[i-1]:'#ffad66'
  grid.append(label,create('span','',metric(left[i],i)),create('b','',metric(right[i],i)))
 })
 return grid
}
function mainAction(text,fn){const a=action(text,fn);a.className='primary';return a}
function copyOf(m){return {...m,thumb:m.libraryId?m.thumb:undefined,id:newId(),day,time:nowHM(),createdAt:undefined,originId:m.id,edited:false}}
function repeat(m,parent=null){editor(copyOf(m),parent,true)}
function entryInfo(m,parent=null){
 const box=modal('Подробности',parent),back=()=>entryInfo(m,parent)
 box.append(infoTitle(m),nutrition(calcPortion(m,100),m.values,'На 100 '+m.unit,'Порция'),create('p','',sources[m.source]+' · '+(m.measurement||'количество указано вручную')+(m.edited?' · изменено':'')))
 if(m.parts){box.append(create('small','','Рецепт · версия '+(m.libraryRev||1)));ingredientsView(box,m.parts)}
 if(locationLabel(m))box.append(create('small','',locationLabel(m)))
 if(m.comment)box.append(create('p','comment',m.comment))
 const quick=create('div','cols')
 quick.append(action('Порция',()=>resizeEntry(m,back)),action('Дата и время',()=>move(m,back)))
 box.append(quick,mainAction('Повторить',()=>repeat(m,back)),action('Изменить запись',()=>editor(m,back),'pen'))
 const product=action('Сохранить',()=>saveProduct(false),'book'),star=action('Избранное',()=>saveProduct(true),'stars')
 const err=create('div','wrap');err.id='catalogError';err.setAttribute('role','status')
 const lookup=()=>findItem(m)
 function render(){
  const r=lookup()
  product.lastChild.textContent=m.parts?(r?'Сохранено в рецептах':'Сохранить как рецепт'):(r?'Сохранено в продуктах':'Сохранить как продукт')
  product.disabled=!!r
  star.lastChild.textContent=r?.favorite?'Убрать из избранного':'В избранное'
 }
 function saveProduct(toggle){
  let r=lookup()
  if(!r){
   const id=m.libraryId||newId()
   r={id,fromEntry:m.id,kind:m.parts?'recipe':'product',rev:m.libraryRev||1,signature:foodSig(m),food:{...m,id,libraryId:id},favorite:false}
   if(m.parts){r.food.mass=basisOf(m);r.food.values=m.raw.slice()}

  }
  if(toggle)r.favorite=!r.favorite
  if(putItem(r,err))render()
 }
 box.append(product,star,err,removeButton(m));render()
}
function removeButton(m){
 const remove=action('Удалить запись',()=>saveEntry(m,true))
 remove.className='remove'
 remove.insertAdjacentHTML('afterbegin','<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M6 6l1 15h10l1-15M9 6V3h6v3M10 10v7m4-7v7"/></svg>')
 return remove
}
function resizeEntry(m,parent=null){
 const box=modal('Изменить порцию',parent)
 const label=create('label','','Новая порция, '+m.unit),input=create('input'),out=create('div')
 input.id='newMass';input.inputMode='decimal';input.value=String(m.mass).replace('.',',');label.append(input)
 const proposed=()=>({...m,refMass:basisOf(m),mass:numeric(input.value),values:calcPortion(m,numeric(input.value)),edited:true})
 const save=mainAction('Сохранить',()=>{if(!save.disabled)saveEntry(proposed())})
 function render(){
  const n=proposed()
  const ok=n.mass>0&&Number.isFinite(n.mass)&&n.values.every(x=>x===null||Number.isFinite(x))
  save.disabled=!ok||n.mass===m.mass
  out.replaceChildren(ok?nutrition(m.values,n.values,'Было','Станет'):create('p','','Введите количество больше нуля.'))
 }
 box.append(infoTitle(m),label,out,save);input.oninput=render;input.onfocus=()=>input.select();render()
}
function move(m,parent=null){
 const box=modal('Дата и время',parent)
 box.append(infoTitle(m))
 const fields=create('div','cols')
 fields.innerHTML='<label>Дата<input type="date" id="dated"></label><label>Время<input type="time" id="timed"></label>'
 box.append(fields)
 const d=by('dated'),t=by('timed');d.value=m.day;t.value=m.time
 const save=mainAction('Сохранить',()=>saveEntry({...m,day:d.value,time:t.value,edited:true}))
 const check=()=>save.disabled=!d.value||!t.value||(d.value===m.day&&t.value===m.time)
 const row=create('div','cols')
 row.append(action('Вчера',()=>{const n=new Date();n.setDate(n.getDate()-1);d.value=localDay(n);check()}),action('Сегодня',()=>{d.value=todayISO();check()}))
 fields.oninput=check;box.append(row,save);check()
}
function localDay(d){return new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,10)}
function gesture(el,onSwipe,card=false){
 let start=null,block=0
 const clear=()=>{el.style.transform='';el.classList.remove('dragging');start=null}
 el.addEventListener('pointerdown',e=>{
  if(!e.isPrimary||e.button!==0){clear();return}
  block=0;start={x:e.clientX,y:e.clientY,t:performance.now(),id:e.pointerId}
 })
 el.addEventListener('pointermove',e=>{
  if(!start||start.id!==e.pointerId)return
  const x=e.clientX-start.x,y=e.clientY-start.y
  if(!start.drag){
   if(Math.max(Math.abs(y),Math.abs(x))<10)return
   if(Math.abs(x)<Math.abs(y)*1.55){block=performance.now()+500;clear();return}
   start.drag=true;el.setPointerCapture?.(e.pointerId)
  }
  if(card){el.classList.add('dragging');el.style.transform='translateX('+Math.max(-100,Math.min(100,x))+'px)'}
 })
 el.addEventListener('pointerup',e=>{
  if(!start||start.id!==e.pointerId)return
  const dx=e.clientX-start.x,dy=e.clientY-start.y
  const done=Math.abs(dx)>=Math.min(74,el.offsetWidth*.2)&&Math.abs(dx)>1.55*Math.abs(dy)
  if(done||start.drag||performance.now()-start.t>480)block=performance.now()+550
  clear()
  if(done){e.preventDefault();onSwipe(dx>0)}
 })
 el.addEventListener('pointercancel',clear)
 el.addEventListener('contextmenu',e=>e.preventDefault())
 el.addEventListener('click',e=>{if(e.detail&&performance.now()<block){e.stopImmediatePropagation();e.preventDefault()}},true)
}
function mealCard(m){
 const a=create('article','meal'),pic=create('div','pic'),txt=create('div','grow'),kcal=create('div','energy'),mark=create('button','mark')
 const when=create('button','when',m.time),mass=create('button','portion',portionLabel(m)),label=create('button','dish',m.name)
 a.append(when)
 if(demo)a.insertAdjacentHTML('beforeend',pictures[m.source]);else{if(m.thumb?.startsWith('data:image/webp;base64,')){const im=create('img');im.src=m.thumb;im.alt='';pic.append(im)}else pic.innerHTML=icon('food');a.append(pic)}
 txt.append(label,mass)
 if(details){let row=create('div','small');m.values.slice(1).forEach((v,i)=>{let t=create('span','',(v===null?'—':fmt(v,1)));t.style.color=colors[i];t.setAttribute('aria-label',names[i]+' '+(v??'—'));row.append(t)});txt.append(row)}
 mark.style.background=tints[m.source];mark.setAttribute('aria-label',sources[m.source]);if(m.source===0)mark.innerHTML=icon('stars')
 mark.onclick=e=>{e.stopPropagation();legend()};kcal.append(mark,fmt(m.values[0])+' ккал');a.append(txt,kcal)
 if(demo){when.disabled=true;mass.disabled=true;label.disabled=true;return a}
 when.setAttribute('aria-label','Перенести запись · '+m.time)
 mass.setAttribute('aria-label','Изменить порцию · '+portionLabel(m))
 label.setAttribute('aria-label',m.name+' · '+metric(m.values[0],0)+' · Подробности')
 when.onclick=e=>{e.stopPropagation();move(m)}
 mass.onclick=e=>{e.stopPropagation();resizeEntry(m)}
 a.onclick=()=>entryInfo(m)
 const wrap=create('div','swipeBox')
 const layer=create('div','swipeLabels')
 layer.setAttribute('aria-hidden','true');layer.append(create('span','','Повторить'),create('span','','Удалить'))
 wrap.append(layer,a)
 gesture(a,right=>right?repeat(m):saveEntry(m,true),true)
 return wrap
}
function progressArc(id,ratio){
 const arc=by(id)
 arc.setAttribute('visibility',ratio>0?'visible':'hidden')
 if(ratio<=0||ratio>=1){arc.removeAttribute('stroke-dasharray');return}
 arc.setAttribute('stroke-dasharray',String(100*ratio)+' 100')
}
function dayNutrition(items){
 const totals=[0,0,0,0]
 let partialCalories=0,incomplete=false
 for(const {values} of items){
  let missing=false
  for(let i=0;i<4;i++){
   if(Number.isFinite(values[i]))totals[i]+=values[i]
   else if(i>0)missing=true
  }
  if(missing){
   incomplete=true
   if(Number.isFinite(values[0]))partialCalories+=values[0]
  }
 }
 return {totals,partialCalories,incomplete}
}
function calorieLap(base,tail,total,partial,goal){
 const length=goal>0?Math.min(1,total/goal):0
 // Draw the tail inside the filled arc. Rounded ends keep tiny portions visible.
 const gray=total>0?length*(Math.min(partial,total)/total):0
 progressArc(base,length)
 progressArc(tail,gray)
 by(tail).setAttribute('transform','rotate('+((length-gray)*360)+' 50 50)')
}
function paint(){
 syncTitle()
 const d=by('daypick');d.value=day;by('todayTitle').textContent=(day===todayISO()?'Сегодня, ':'')+showDay(day)
 const g=demo?{goal:'2200',p:'120',f:'70',c:'270'}:readData('calsnap.profile.v2',[]).find(x=>x.from<=day)
 const items=(demo?sample:data).filter(x=>x.day===day).sort((a,b)=>b.time.localeCompare(a.time)||(b.createdAt??Number(b.id))-(a.createdAt??Number(a.id))||String(b.id).localeCompare(String(a.id)))
 const {totals,partialCalories,incomplete}=dayNutrition(items)
 const eaten=Math.round(totals[0]),goal=Number(g?.goal)||0
 // Round the day only once, then divide that same amount between both colors.
 const partial=totals[0]>0?eaten*(partialCalories/totals[0]):0
 const excess=Math.max(0,eaten-goal)
 by('eaten').textContent=fmt(eaten);by('of').textContent=goal?'из '+fmt(goal)+' ккал':'ккал'
 calorieLap('goalArc','partialArc',Math.min(eaten,goal),Math.max(0,partial-excess),goal)
 calorieLap('extraArc','partialExtraArc',excess,Math.min(partial,excess),goal)
 by('bars').replaceChildren()
 names.forEach((l,i)=>{const n=totals[i+1],cap=numeric(g?.[['p','f','c'][i]]),row=create('div','line'),track=create('div','track'),bar=create('div')
 row.append(create('small','',l),create('small','',fmt(n,1)+(Number.isFinite(cap)?' / '+fmt(cap,1):'')+' г'))
 bar.style.background=colors[i];bar.style.width=(cap>0?Math.min(100,n*100/cap):0)+'%';track.append(bar);by('bars').append(row,track)})
 const note=by('partial')
 note.classList.toggle('hasArc',goal>0&&partial>0)
 const amount=partialCalories<1?'< 1':fmt(partialCalories)
 note.textContent=partialCalories>0?amount+' ккал без полных данных о БЖУ':incomplete?'Учтены только известные БЖУ':''
 by('balance').replaceChildren(goal?goal===eaten?'Цель достигнута':(eaten>goal?'Сверх цели на ':'Осталось ')+fmt(Math.abs(eaten-goal))+' ккал':action('Настроить цель',openProfile))
 by('toggle').setAttribute('aria-pressed',String(details))
 let list=by('meals');list.replaceChildren()
 if(demo)list.append(action('Пример · К своим записям',()=>{demo=false;paint()}))
 if(!items.length){let empty=create('div','empty');empty.innerHTML=icon('food')+'<h2>Пока нет записей</h2><p>Нажмите +, чтобы добавить еду</p>';if(!demo)empty.append(action('Посмотреть пример',()=>{demo=true;day=todayISO();paint()}));list.append(empty)}
 items.forEach(m=>list.append(mealCard(m)))
}
function saveEntry(m,remove=false){
 const index=data.findIndex(x=>x.id===m.id)
 const next=data.filter(x=>x.id!==m.id)
 if(!remove)next.unshift(m)
 if(!keep('food3',next))return
 data=next;day=m.day;demo=false;closeSheet();paint()
 if(remove&&index>=0)offerUndo(m,index)
}
function editor(m,parent=null,copy=false,context=null){
 const id=m?.id??newId()
 const editing=!context&&!!m&&data.some(x=>x.id===m.id)
 const box=modal(context?context.title:copy?'Повторить блюдо':editing?'Изменить запись':'Ввести вручную',parent)
 box.innerHTML='<label>Блюдо<input id="foodName" maxlength="100" placeholder="Название"></label><div class="cols"><label>Количество<input id="quantity" inputmode="decimal"></label><label>Единицы<select id="unit"><option>г</option><option>мл</option></select></label></div><label>Пищевая ценность<select id="portionBasis"><option>На порцию</option><option>На 100 г</option></select></label><div class="line"><label for="cal">Калории, ккал</label><button type="button" id="autoK" hidden></button></div><input inputmode="decimal" id="cal" placeholder="Вручную или по БЖУ"><div class="cols three">'+names.map((l,i)=>'<label style="color:'+colors[i]+'">'+l+', г<input id="macro'+i+'" inputmode="decimal"></label>').join('')+'</div><div class="cols"><label>Дата<input id="dated" type="date"></label><label>Время<input id="timed" type="time"></label></div><label>Комментарий<input id="memo" maxlength="400" placeholder="Необязательно"></label><p id="hint"></p><small id="totals"></small><button class="primary" id="submitFood">Сохранить</button>'
 if(context){
  by('dated').closest('.cols').hidden=true
  by('foodName').parentElement.firstChild.textContent=context.product?'Название продукта':'Ингредиент'
  if(context.product){
   by('quantity').parentElement.firstChild.textContent='Порция / упаковка'
   by('foodName').closest('label').insertAdjacentHTML('afterend','<label>Бренд<input id="brand" maxlength="80" placeholder="Необязательно"></label><div class="cols"><label>Категория<input id="category" maxlength="60" placeholder="Например, крупы"></label><label>Штрихкод<input id="code" maxlength="32" inputmode="numeric" placeholder="Необязательно"></label></div>')
   for(const k of ['brand','category','code'])by(k).value=m?.[k]||''
  }
  by('submitFood').insertAdjacentHTML('beforebegin','<div id="catalogError" class="wrap" role="status"></div>')
 }
 const field=['cal','macro0','macro1','macro2'].map(by),t=new Date()
 by('dated').value=m?.day||day;by('timed').value=m?.time||t.toTimeString().slice(0,5)
 by('foodName').value=m?.name||'';by('unit').value=m?.unit||'г';by('quantity').value=m?.mass??''
 const base=by('portionBasis'),btn=by('submitFood')
 if(context?.product&&!m){base.selectedIndex=1;by('quantity').value='100'}
 btn.textContent=context?context.label:copy?'Добавить копию':editing?'Сохранить':'Добавить'
 by('memo').value=m?.comment||''
 base.options[1].textContent='На 100 '+by('unit').value
 if(m){
 base.selectedIndex=m.per100?1:0
 field.forEach((el,i)=>el.value=(m.per100?m.raw[i]:m.values[i])??'')
 if(editing)box.append(removeButton(m))
 }
 let original=m||null
 function refill(){
  const mass=numeric(by('quantity').value)
  if(!original||!(mass>0)||!Number.isFinite(mass))return
  const n=base.selectedIndex?100:mass
  calcPortion(original,n).forEach((v,i)=>field[i].value=v===null?'':String(Number(v.toFixed(8))).replace('.',','))
 }
 refill()
 let autoCal=!m||m.autoCal===true
 const cal=by('cal'),switcher=by('autoK')
 function read(e){
 if(e?.target===cal)autoCal=cal.value.trim()===''
 if(field.includes(e?.target))original=null
 if(e?.target===base||e?.target===by('quantity'))refill()
 const [p,f,c]=field.slice(1).map(el=>numeric(el.value))
 const calculated=4*p+9*f+4*c,complete=Number.isFinite(calculated)
 if(autoCal)cal.value=complete?String(Number(calculated.toFixed(8))).replace('.',','):''
 cal.dataset.auto=autoCal&&complete?'1':'0'
 switcher.hidden=!complete;switcher.disabled=autoCal
 switcher.textContent=!complete?'':autoCal?'По БЖУ · авто':'По БЖУ · '+fmt(calculated,2)+' ккал ↺'
 const name=by('foodName').value.trim(),mass=numeric(by('quantity').value),unit=by('unit').value,per100=base.selectedIndex===1,raw=field.map((el,i)=>i&&!el.value.trim()?null:numeric(el.value)),d=by('dated').value,time=by('timed').value
 const preserve=original&&unit===original.unit
 const refMass=per100?100:preserve?basisOf(original):mass
 const originalRaw=preserve?(per100?calcPortion(original,100):original.raw):raw
 const values=originalRaw.map(n=>n===null?null:n*(mass/refMass))
 const ok=name&&mass>0&&Number.isFinite(mass)&&values.every(x=>x===null||Number.isFinite(x)&&x>=0)&&d&&time
 btn.disabled=!ok
 by('hint').textContent=ok?'В порции '+fmt(values[0])+' ккал':'Укажите блюдо, количество и калории. БЖУ можно пропустить.'
 by('totals').textContent=ok?names.map((name,i)=>name+' '+metric(values[i+1],i+1)).join(' · '):''
 return {...m,name,mass,unit,per100,autoCal,raw:originalRaw,refMass,values,day:d,time,source:m?.source??3,id,comment:by('memo').value.trim(),edited:editing||!!m?.edited,createdAt:m?.createdAt??(editing&&typeof id==='number'?id:Date.now())}
 }
 cal.onfocus=()=>{if(autoCal&&cal.value)cal.select()}
 switcher.onclick=()=>{autoCal=true;original=null;read()}
 base.onchange=()=>{refill();read()}
 by('unit').onchange=()=>{original=null;autoCal=true;field.forEach(el=>el.value='');by('quantity').value='';base.options[1].textContent='На 100 '+by('unit').value;read()}
 box.oninput=e=>{
  if(context)by('catalogError').replaceChildren()
  const item=read(e)
  if(m&&!original&&field.includes(e.target)&&!btn.disabled)original=item
 }
 btn.onclick=()=>{
  let item=read()
  if(btn.disabled||!by('sheet').open)return
  if(context){
   if(context.product)for(const k of ['brand','category','code'])item[k]=by(k).value.trim()
   context.done(item)
  }else saveEntry(item)
 };read()
}
function stats(){let box=modal('Последние 7 дней');for(let i=0;i<7;i++){let d=new Date(day+'T12:00');d.setDate(d.getDate()-i);const key=new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,10);const arr=data.filter(m=>m.day===key);box.append(action(showDay(key)+' · '+(arr.length?fmt(arr.reduce((a,b)=>a+b.values[0],0))+' ккал':'—'),()=>{day=key;demo=false;closeSheet();paint()},'chart'))}}
function openAccount(){document.title='CalSnap.Account';setTimeout(syncTitle,500)}
function menu(){let box=modal('Добавить еду');box.append(mainAction(mealDraft?'Продолжить оценку':'Оценить блюдо',()=>mealDraft?(mealDraft.result?mealReview(mealDraft):mealForm(mealDraft)):mealStart()),action('Сканировать штрихкод',()=>scanner(menu),'barcode'),action('Этикетка через ChatGPT',()=>labelImport(menu),'stars'),action('Ввести вручную',()=>editor(null,menu),'pen'),action('Найти продукт',()=>products(menu),'book'),action('Выбрать рецепт',()=>products(menu,'Рецепты'),'food'),action('Аккаунт ChatGPT',openAccount,'settings'),action('Посуда и ладонь',()=>mealTools(),'food'))}
document.querySelectorAll('[data-i]').forEach(el=>el.innerHTML=icon(el.dataset.i))
gesture(by('dayPanel'),right=>shift(right?-1:1))
let lastDay=todayISO()
function rollover(){
 const next=todayISO()
 if(next===lastDay||by('sheet').open||by('profileView'))return
 if(day===lastDay){day=next;demo=false}
 lastDay=next;paint()
}
setInterval(rollover,30000)
document.addEventListener('visibilitychange',()=>{if(!document.hidden)rollover()})
by('prev').onclick=()=>shift(-1);by('next').onclick=()=>shift(1)
by('home').onclick=by('todayTitle').onclick=()=>{day=todayISO();demo=false;paint()}
by('daypick').onchange=e=>{if(e.target.value){day=e.target.value;paint()}}
by('toggle').onclick=()=>{details=!details;keep('show3',details);paint()}
by('close').onclick=closeSheet;by('sheet').onclose=syncTitle
let holdTimer,heldPlus=false
const plus=by('plus')
plus.onpointerdown=()=>{heldPlus=false;holdTimer=setTimeout(()=>{heldPlus=true;const panel=modal('Камера');panel.append(create('p','','Оценка по фото появится на этапе 7.'),action('Ввести вручную',()=>editor(null,menu)))},550)}
plus.onpointerleave=plus.onpointercancel=plus.onpointerup=()=>clearTimeout(holdTimer)
plus.oncontextmenu=e=>e.preventDefault()
plus.onclick=e=>{if(!heldPlus||!e.detail)menu();heldPlus=false};by('items').onclick=()=>products();by('chart').onclick=stats;by('user').onclick=openProfile
paint()
