// The v1 shelf stays readable. Legacy rows get their own stable identifiers on the next write.
const shelfKey='diary.saved.v1'
const normName=x=>String(x||'').toLowerCase().replaceAll('ё','е').trim().replace(/\s+/g,' ')
const foodSig=m=>JSON.stringify([normName(m.name),m.unit,m.source,calcPortion(m,100).map(n=>n===null?null:+n.toFixed(8))])
const matches=(m,q)=>normName([m.name,m.brand,m.category,m.code].join(' ')).includes(normName(q))
function getShelf(){
 const all=readData(shelfKey,[])
 return all.map(r=>({...r,id:r.id||'old-'+r.signature,kind:r.kind||'product',rev:r.rev||1}))
}
function findItem(m,all=getShelf()){
 if(m.libraryId)return all.find(r=>r.id===m.libraryId)
 const saved=all.find(r=>r.fromEntry===m.id||(!r.fromEntry&&r.food.id===m.id))
 if(saved)return saved
 const sig=foodSig(m)
 return all.find(r=>r.kind==='product'&&r.signature===sig&&normName(r.food.brand)===normName(m.brand))
}
function nameConflict(r,list=getShelf()){
 const name=normName(r.food.name)
 const same=x=>x.kind===r.kind&&normName(x.food.name)===name
 // Keep legacy duplicates editable without creating any new ones.
 if(list.some(x=>x.id===r.id&&same(x)))return
 return list.find(same)
}
function putItem(r,err,reuse){
 const all=getShelf(),existing=nameConflict(r,all)
 if(existing){
  err.textContent=(r.kind==='recipe'?'Рецепт':'Продукт')+' с таким названием уже есть. Выберите другое название.'
  if(reuse){
   err.textContent='Продукт «'+existing.food.name+'» уже есть. Можно взять его пищевую ценность из базы или изменить название.'
   err.append(action('Использовать из базы',()=>reuse(existing)))
  }
  err.scrollIntoView({block:'nearest'})
  return false
 }
 const list=all.filter(x=>x.id!==r.id)
 return keep(shelfKey,[r,...list])
}
function usage(all){
 const table=new Map(),byId=new Map(all.map(r=>[r.id,r]))
 const references=new Map(all.map(r=>[r.fromEntry??r.food.id,r]))
 const unlinked=new Map()
 all.forEach(r=>{if(r.kind==='product')unlinked.set(r.signature+'|'+normName(r.food.brand),r)})
 for(const m of data){
  const sig=m.libraryId?'':foodSig(m)+'|'+normName(m.brand)
  const r=m.libraryId?byId.get(m.libraryId):(references.get(m.id)||unlinked.get(sig))
  const id=r?.id||m.libraryId||sig
  const at=m.createdAt||Number(m.id)||0
  let u=table.get(id)
  if(!u){u={id,r,last:m,at,count:0};table.set(id,u)}
  u.count++
  if(at>u.at){u.at=at;u.last=m}
 }
 return table
}
function locationLabel(m){return [m.brand,m.category].filter(Boolean).join(' · ')}
function foodRow(m,onOpen,onAdd,extra=''){
 const row=create('div','foodRow')
 const main=create('button','foodMain')
 main.append(create('b','',m.name))
 const sub=locationLabel(m)
 if(sub)main.append(create('small','',sub))
 main.append(create('small','',metric(calcPortion(m,100)[0],0)+' / 100 '+m.unit+(extra?' · '+extra:'')))
 const add=action('',onAdd,'plus')
 add.className='addFood';add.setAttribute('aria-label','Добавить '+m.name)
 main.onclick=onOpen
 row.append(main,add)
 return row
}
function products(parent=null,tab='Все',query=''){
 const box=modal('Продукты',parent)
 const search=create('input','catalogSearch');search.setAttribute('aria-label','Искать продукты и рецепты');search.type='search';search.id='catalogSearch';search.placeholder='Название, бренд или штрихкод';search.value=query
 const tabs=create('div','catalogTabs'),list=create('div','foodList'),newButtons=create('div','cols catalogCreate')
 const ret=()=>products(parent,tab,search.value)
 const all=getShelf(),seen=usage(all)
 const filters=['Все','Избранное','Недавние','Частые','Рецепты']
 newButtons.append(action('+ Продукт',()=>productEdit(null,ret)),action('+ Рецепт',()=>recipeEdit(null,ret)))
 box.append(withScanner(search,ret),tabs,newButtons,list)
 function render(){
  list.replaceChildren()
  for(const b of tabs.children)b.setAttribute('aria-pressed',String(b.textContent===tab))
  const byUse=tab==='Недавние'||tab==='Частые'
  const show=(r,u)=>{
   const food=r?.food||u?.last
   if(!food||!matches(food,search.value))return
   const start=()=>r?serve(r,ret):repeat(food,ret)
   const inspect=()=>r?catalogInfo(r,ret):entryInfo(food,ret)
   const detail=[r?.favorite?'★':'',r?.kind==='recipe'?'Рецепт':'',byUse?'Записей: '+u.count:''].filter(Boolean).join(' · ')
   list.append(foodRow(food,inspect,start,detail))
  }
  if(byUse){
   const ordered=[...seen.values()].sort((a,b)=>(tab==='Частые'?b.count-a.count:0)||b.at-a.at)
   ordered.forEach(u=>show(u.r,u))
  }else{
   all.filter(r=>tab==='Все'||(tab==='Избранное'?r.favorite:r.kind==='recipe')).forEach(r=>show(r,seen.get(r.id)))
  }
  if(!list.children.length){
   const empty=create('div','catalogEmpty')
   empty.append(create('b','',search.value?'Ничего не найдено':({'Все':'Пока нет продуктов','Рецепты':'Создайте свой первый рецепт','Избранное':'Здесь появится избранное'}[tab]||'Пока нет записей')))
   empty.append(create('p','',search.value?'Проверьте запрос или выберите другой раздел.':tab==='Все'?'Добавьте продукт вручную или сохраните блюдо из дневника.':tab==='Рецепты'?'Укажите ингредиенты и массу готового блюда.':tab==='Избранное'?'Откройте карточку и нажмите «В избранное».':'Добавляйте блюда в дневник, чтобы видеть их здесь.'))
   list.append(empty)
  }
 }
 filters.forEach(label=>{const b=action(label,()=>{tab=label;render();b.scrollIntoView({block:'nearest',inline:'nearest'})});tabs.append(b)})
 search.oninput=render;render()
 tabs.querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest',inline:'nearest'})
}
function catalogInfo(r,parent){
 const recipe=r.kind==='recipe',m=r.food
 const box=modal(recipe?'Рецепт':'Продукт',parent)
 const back=()=>catalogInfo(r,parent)
 box.append(create('h2','wrap',m.name))
 if(locationLabel(m))box.append(create('p','',locationLabel(m)))
 if(m.off)box.append(create('small','','Данные Open Food Facts · ODbL 1.0'))
 if(m.packSize)box.append(create('p','','Упаковка · '+fmt(m.packSize,2)+' '+m.unit))
 if(m.code)box.append(create('p','','Штрихкод · '+m.code))
 box.append(create('p','',(recipe?'Выход · ':'Порция · ')+portionLabel(m)+(recipe?' · Версия '+r.rev:'')))
 box.append(nutrition(calcPortion(m,100),m.values,'На 100 '+m.unit,recipe?'Всего':'Порция'))
 if(m.comment)box.append(create('p','comment',m.comment))
 if(recipe)ingredientsView(box,m.parts)
 box.append(mainAction('Добавить в дневник',()=>serve(r,back)))
 box.append(action(r.favorite?'Убрать из избранного':'В избранное',()=>{
  const next={...r,favorite:!r.favorite}
  if(putItem(next))catalogInfo(next,parent)
 },'stars'))
 box.append(action(recipe?'Изменить рецепт':'Изменить продукт',()=>recipe?recipeEdit(r,parent):productEdit(r,parent),'pen'))
 const del=action(recipe?'Удалить рецепт':'Удалить продукт',()=>{
  const dialog=modal('Подтвердите удаление',back)
  dialog.append(create('b','wrap',m.name),create('p','','Записи дневника и состав сохранённых рецептов останутся без изменений.'))
  warnLinks(r,dialog)
  const sure=action('Удалить',()=>{if(keep(shelfKey,getShelf().filter(x=>x.id!==r.id)))parent()});sure.className='remove'
  dialog.append(sure,action('Отмена',back))
 })
 del.className='remove';box.append(del)
}
function warnLinks(r,box){
 if(!r)return
 const links=getShelf().filter(x=>x.food.parts?.some(p=>p.libraryId===r.id))
 if(links.length)box.append(create('p','notice','Используется в рецептах: '+links.map(x=>x.food.name).join(', ')+'. В них сохранятся прежние значения.'))
}
function serve(r,parent,scanned=false){
 const box=modal('Добавить в дневник',parent),m=r.food
 const last=usage(getShelf()).get(r.id)?.last
 const recent=last?.unit===m.unit?last.mass:null
 const measure=create('div')
 measure.innerHTML='<label>Съедено, '+m.unit+'<input id="serving" inputmode="decimal" placeholder="Количество"></label><div class="cols"><label>Дата<input id="serveDay" type="date"></label><label>Время<input id="serveTime" type="time"></label></div>'
 box.append(create('h2','wrap',m.name),create('p','',recent?'Последняя порция · '+fmt(recent,1)+' '+m.unit:r.kind==='recipe'?'Выход рецепта · '+portionLabel(m):'Стандартная порция · '+portionLabel(m)),measure)
 const amount=by('serving'),d=by('serveDay'),t=by('serveTime'),info=create('div'),id=newId()
 if(scanned){
  box.replaceChildren(create('h2','wrap',m.name),create('small','wrap',[m.brand,m.code].filter(Boolean).join(' · ')),create('p','',m.packSize?'Упаковка · '+fmt(m.packSize,2)+' '+m.unit:'Вес или объём упаковки неизвестен. Укажите порцию.'),measure)
  if(m.off)box.append(create('small','','Open Food Facts · ODbL 1.0'))
  box.append(action('Изменить продукт',()=>productEdit(getShelf().find(x=>x.id===r.id)||r,parent,{code:m.code,open:next=>scanResult(next,parent)})))
 }
 amount.value=recent??(r.kind==='recipe'?'':scanned?m.packSize||'':m.mass);amount.onfocus=()=>amount.select();d.value=day;t.value=nowHM()
 const send=mainAction('Добавить',()=>{
  if(send.disabled)return
  const mass=numeric(amount.value)
  saveEntry({...m,id,mass,refMass:basisOf(m),values:calcPortion(m,mass),day:d.value,time:t.value,libraryId:r.id,libraryRev:r.rev,createdAt:Date.now(),edited:false})
 })
 function update(){
  const mass=numeric(amount.value),values=calcPortion(m,mass)
  send.disabled=!(mass>0&&Number.isFinite(mass)&&d.value&&t.value&&values.every(v=>v===null||Number.isFinite(v)))
  info.replaceChildren(send.disabled&&scanned?nutrition(calcPortion(m,100),[null,null,null,null],'На 100 '+m.unit,'Порция'):send.disabled?create('p','','Укажите количество, дату и время.'):nutrition(calcPortion(m,100),values,'На 100 '+m.unit,'Порция'))
 }
 measure.firstChild.after(packButtons(m,amount,update))
 box.append(info,send);measure.oninput=update;update()
}
function productEdit(r,parent,scan=null){
 const id=r?.id||newId()
 editor(r?.food?{...r.food,id}:null,parent,false,{title:r?'Изменить продукт':'Новый продукт',label:'Сохранить продукт',product:true,done:m=>{
  const all=getShelf().filter(x=>x.id!==id)
  const err=by('catalogError')
  if(scan?.code&&m.code!==scan.code){err.textContent='Код сканирования изменён.';return}
  if(m.code&&m.code!==r?.food.code&&!retailKey(m.code)){err.textContent='Проверьте длину и контрольную цифру штрихкода.';return}
  const size=by('packSize').value.trim()
  m.packSize=size?numeric(size):null
  if(size&&!(m.packSize>0&&Number.isFinite(m.packSize))){err.textContent='Проверьте размер упаковки.';return}
  if(scan&&!r){m.off=!!scan.product&&!scan.label;m.source=m.off?1:2}
  const signature=foodSig(m)
  if(m.code&&!/^\d{1,32}$/.test(m.code)){err.textContent='Штрихкод должен содержать только цифры.';return}
  if(m.code&&all.some(x=>x.kind==='product'&&scanKey(x.food.code||'')===scanKey(m.code))){err.textContent='Такой штрихкод уже сохранён.';return}
  const next={id,signature,fromEntry:r?.fromEntry??r?.food.id,favorite:r?.favorite||false,kind:'product',rev:(r?.rev||0)+1,food:{...m,id,libraryId:id}}
  if(putItem(next,err))scan?scan.open(next):catalogInfo(next,parent)
 }})
 const pack=create('label','','Вся упаковка, г или мл (необязательно)')
 const size=create('input');size.id='packSize';size.inputMode='decimal';size.placeholder='По маркировке';size.value=r?.food.packSize||''
 pack.append(size);by('quantity').closest('.cols').after(pack)
 by('quantity').parentElement.firstChild.textContent='Порция'
 if(scan){
  const item=scan.product
  by('code').value=scan.code;by('code').readOnly=!!scan.code
  if(!r){
   const missing=item?['название','калории','белки','жиры','углеводы'].filter((_,i)=>i?item.raw[i-1]==null:!item.name.trim()):[]
   if(scan.label){
    by('sheetTitle').textContent='Проверить этикетку'
    by('body').prepend(labelSummary(item))
   }else{
   by('sheetTitle').textContent=item?(missing.length?'Дополнить продукт':'Проверить продукт'):'Ввести с этикетки'
   by('body').prepend(create('p','notice',item?'Open Food Facts · ODbL 1.0. '+(missing.length?'В каталоге не указаны '+missing.join(', ')+'. Дополните по этикетке.':'Сверьте КБЖУ на 100 г или 100 мл, единицы и упаковку. Проверьте, для сухого или готового продукта указаны значения.'):'Укажите данные с упаковки. Сохранение продукта не добавит его в дневник.'))
   if(item)by('body').querySelector('.notice').after(action('Этикетка через ChatGPT',()=>labelImport(()=>productEdit(null,parent,scan),scan),'stars'))
   }
   if(scan.code){
   const bind=action('Привязать существующий продукт',()=>bindCode(scan.code,parent,scan.open))
   by('submitFood').after(bind)
   }
   if(item){
    by('foodName').value=item.name;by('brand').value=item.brand;size.value=item.packSize||''
    by('unit').value=item.unit;by('unit').dispatchEvent(new Event('change'));by('quantity').value=item.portion||'100'
    ;['cal','macro0','macro1','macro2'].forEach((id,i)=>by(id).value=item.raw[i]==null?'':+item.raw[i].toFixed(8))
    by('cal').dispatchEvent(new Event('input',{bubbles:true}))
   }
  }
 }
 if(r){
  const hint=create('div')
  warnLinks(r,hint)
  by('body').prepend(hint)
 }
}
function ingredientsView(box,parts){
 const list=create('div','parts')
 list.append(create('small','groupTitle','Состав рецепта'))
 parts.forEach(m=>{let row=create('div','line');row.append(create('span','wrap',m.name),create('small','',portionLabel(m)));list.append(row)})
 box.append(list)
}
function recipeEdit(r,parent,draft){
 const id=r?.id||draft?.id||newId()
 const state=draft||{id,name:r?.food.name||'',yield:r?.food.mass??'',parts:r?.food.parts?.slice()||[]}
 const back=()=>recipeEdit(r,parent,state)
 const box=modal(r?'Изменить рецепт':'Новый рецепт',parent)
 box.innerHTML='<label>Название рецепта<input id="recipeName" maxlength="100" placeholder="Например, сырники"></label><div class="line"><h2>Ингредиенты</h2><small id="partCount"></small></div><div id="recipeParts"></div><div class="cols catalogCreate" id="addParts"></div><label>Вес готового блюда без посуды, г<input id="yield" inputmode="decimal" placeholder="После приготовления"></label><div id="recipeTotal"></div>'
 const rec=by('recipeName'),output=by('yield'),parts=state.parts
 rec.value=state.name;output.value=state.yield
 const err=create('div','wrap');err.id='catalogError';err.setAttribute('role','status')
 rec.oninput=()=>{err.replaceChildren();state.name=rec.value;update()}
 output.oninput=()=>{state.yield=output.value;update()}
 function changePart(i,part){
  if(i<0)parts.push(part);else parts[i]=part
  back()
 }
 function manual(i=-1,old=parts[i]){
  editor(old?{...old,id:newId()}:null,back,false,{title:'Ингредиент',label:i<0?'Добавить ингредиент':'Сохранить ингредиент',done:m=>{
   const food={...m,libraryId:m.id,libraryRev:1}
   const product={id:m.id,kind:'product',rev:1,favorite:false,signature:foodSig(food),food}
   if(putItem(product,by('catalogError'),existing=>{
    const saved=existing.food
    const mass=m.unit===saved.unit?m.mass:saved.mass
    quantity({...saved,libraryId:existing.id,libraryRev:existing.rev,mass,refMass:basisOf(saved)},i,()=>manual(i,m))
   }))changePart(i,food)
  }})
  by('submitFood').before(create('small','','При добавлении ингредиент сохранится в «Продуктах».'))
 }
 function choose(){
  const panel=modal('Выберите продукт',back)
  const search=create('input');search.id='partSearch';search.type='search';search.placeholder='Название, бренд или штрихкод'
  const list=create('div','foodList')
  panel.append(search,list)
  function display(){
   list.replaceChildren()
   for(const r of getShelf().filter(x=>x.kind==='product'&&matches(x.food,search.value))){
    const pick=()=>quantity({...r.food,libraryId:r.id,libraryRev:r.rev},-1,choose)
    list.append(foodRow(r.food,pick,pick,r.food.code||''))
   }
   if(!list.children.length)list.append(create('p','','В базе нет подходящего продукта. Можно ввести ингредиент вручную.'),action('Ввести вручную',()=>manual()))
  }
  search.oninput=display;display()
 }
 function quantity(m,i,parent){
  const panel=modal('Ингредиент',parent)
  const label=create('label','','Количество, '+m.unit),field=create('input'),hint=create('p')
  field.inputMode='decimal';field.id='partAmount';field.value=m.mass;field.onfocus=()=>field.select();label.append(field)
  const save=mainAction(i<0?'Добавить ингредиент':'Сохранить количество',()=>{
   const mass=numeric(field.value)
   changePart(i,{...m,mass,refMass:basisOf(m),values:calcPortion(m,mass)})
  })
  function recalc(){
   const n=numeric(field.value),v=calcPortion(m,n)
   save.disabled=!(n>0&&Number.isFinite(n)&&v.every(x=>x===null||Number.isFinite(x)))
   hint.textContent=save.disabled?'Введите положительное количество.':metric(v[0],0)
  }
  panel.append(create('h2','wrap',m.name),label,packButtons(m,field,recalc),hint,save)
  field.oninput=recalc;recalc()
 }
 by('addParts').after(action('Сканировать штрихкод',()=>scanner(back,(row,ret)=>quantity({...row.food,libraryId:row.id,libraryRev:row.rev,mass:row.food.packSize||'',refMass:basisOf(row.food)},-1,ret)),'barcode'))
 by('addParts').append(action('Из базы',choose),action('Вручную',()=>manual()))
 const submit=mainAction('Сохранить рецепт',()=>{
  const totals=sum(),mass=numeric(state.yield)
  const next={id,kind:'recipe',rev:(r?.rev||0)+1,favorite:r?.favorite||false,
   food:{id,name:state.name.trim(),mass,refMass:mass,unit:'г',source:3,raw:totals,values:totals,per100:false,autoCal:false,libraryId:id,parts:parts.slice()}}
  if(putItem(next,err))catalogInfo(next,parent)
 })
 box.append(err,submit)
 function sum(){return [0,1,2,3].map(i=>parts.some(m=>m.values[i]==null)?null:parts.reduce((t,m)=>t+m.values[i],0))}
 function update(){
  const totals=sum(),mass=numeric(state.yield),valid=parts.length>0&&mass>0&&Number.isFinite(mass)&&totals.every(x=>x===null||Number.isFinite(x)&&Number.isFinite(x*100/mass))
  submit.disabled=!valid||!state.name.trim()
  const area=by('recipeTotal')
  area.replaceChildren()
  if(!parts.length){area.append(create('p','','Добавьте хотя бы один ингредиент.'));return}
  if(!valid){area.append(create('p','','Всего '+metric(totals[0],0)+'. Для расчёта на 100 г укажите вес готового блюда больше нуля.'));return}
  area.append(nutrition(totals,totals.map(x=>x===null?null:x*100/mass),'Всего','На 100 г'))
  if(totals.includes(null))area.append(create('p','','Прочерк означает, что данных об ингредиентах не хватает.'))
 }
 function render(){
  by('partCount').textContent=String(parts.length)
  const list=by('recipeParts');list.replaceChildren()
  parts.forEach((m,i)=>{
   const row=create('div','foodRow')
   const btn=create('button','foodMain')
   btn.append(create('b','',m.name),create('small','',portionLabel(m)+' · '+metric(m.values[0],0)))
   btn.onclick=()=>m.libraryId?quantity(m,i,back):manual(i)
   const del=action('',()=>{parts.splice(i,1);render()},'x');del.className='partRemove';del.setAttribute('aria-label','Удалить '+m.name)
   row.append(btn,del);list.append(row)
  })
  update()
 }
 render()
}
