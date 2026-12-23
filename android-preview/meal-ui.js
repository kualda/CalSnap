function mealForm(d){
 const food=d.kind==='meal_estimate',dish=d.kind==='dishware'
 const box=modal(food?'Оценить блюдо':dish?'Карточка посуды':'Калибровка ладони',d.back)
 const err=create('div','aiError');err.setAttribute('role','status')
 const photos=create('div','aiPhotos'),count=create('b','groupTitle')
 const actions=create('div','cols')
 const limit=d.kind==='palm'?1:5
 const run=mainAction(food?'Рассчитать КБЖУ':dish?'Описать посуду':'Измерить ладонь',()=>submit())
 const settings=create('div')
 let busy=false
 const update=()=>{
  const ready=d.photos.length>0||food&&d.desc.trim()
  run.disabled=!!(busy||!ready||!d.model)
  count.textContent='Фото · '+d.photos.length+' из '+limit
 }
 async function media(type,pos){
  if(busy||mealCall)return
  if(pos==null&&d.photos.length>=limit){err.textContent=limit===1?'Замените текущий снимок.':'Можно добавить до 5 фотографий';return}
  busy=true;update();err.textContent=''
  try{
   const jpeg=await askMeal('media',type)
   if(!jpeg.startsWith('/9j/'))throw Error('Фото недоступно.')
   d.photos[pos??d.photos.length]=jpeg
   showPhotos()
  }catch(e){err.textContent=e.message}
  finally{busy=false;update()}
 }
 function showPhotos(){
  photos.replaceChildren()
  d.photos.forEach((photo,i)=>{
   const card=create('div'),image=mealImage(photo)
   const see=action('',()=>mealPreview(d,i))
   image.alt='Кадр '+(i+1);see.append(image)
   card.append(see,action('Удалить',()=>{d.photos.splice(i,1);showPhotos();update()}))
   photos.append(card)
  })
  update()
 }
 actions.append(action('Камера',()=>media('camera')),action('Галерея',()=>media('gallery')))
 box.append(count,photos,actions)
 showPhotos()
 if(food){
  box.append(create('small','','Снимите одну порцию с разных сторон или опишите её словами.'))
  const desc=mealField(box,d,'desc','Описание','area','Например, омлет из двух яиц на сливочном масле')
  mealVoice(box,d,'desc',desc,err)
  const amount=mealCols(box)
  const mass=mealField(amount,d,'amount','Количество','decimal','Необязательно')
  const unit=mealSelect(amount,d,'unit','Единицы',[['g','г'],['ml','мл']])
  box.append(settings)
  const weighing=()=>{
   settings.replaceChildren()
   if(!d.amount){
    settings.append(create('small','',palm()?'Для масштаба положите ладонь рядом с блюдом.':'Если вес неизвестен, добавьте ориентир размера в кадр.'))
   }else if(d.unit==='g'){
    const weight=mealSelect(settings,d,'weigh','Взвешивание',[['net','Вес еды'],['manual','С посудой · указать тару'],['auto','С посудой · определить по фото'],...d.vessels.map(v=>[v.id,v.name+' · −'+fmt(v.weight,2)+' г'])])
    weight.onchange=()=>{d.weigh=weight.value;weighing()}
    if(d.weigh==='manual')mealField(settings,d,'tare','Вес посуды, г','decimal')
    if(d.weigh==='auto')settings.append(create('small','','В запрос добавятся описания сохранённой посуды без её снимков.'))
   }
  }
  mass.oninput=()=>{d.amount=mass.value;weighing()};unit.onchange=()=>{d.unit=unit.value;weighing()}
  weighing()
  const date=mealCols(box)
  mealField(date,d,'date','Дата','date');mealField(date,d,'time','Время','time')
  box.append(action('Моя посуда и ладонь',()=>mealTools(()=>{d.vessels=plates();if(!['net','auto','manual'].includes(d.weigh)&&!d.vessels.some(v=>v.id===d.weigh))d.weigh='manual';mealForm(d)})))
 }else if(dish){
  box.append(create('small','','Добавьте от 1 до 5 видов пустой посуды. Взвесьте её отдельно.'))
  mealField(box,d,'plateName','Название','text','Белая тарелка')
  mealField(box,d,'weight','Масса пустой посуды, г','decimal')
  const size=mealCols(box)
  mealField(size,d,'diameter','Диаметр, см','decimal','Если известен')
  mealField(size,d,'height','Высота, см','decimal','Если известна')
  if(d.existing)box.append(action('Сохранить без пересъёмки',()=>{try{savePlate(d,d.existing.description,d.existing.pics)}catch(e){err.textContent=e.message}}))
 }else{
  box.append(create('p','','Положите раскрытую ладонь и линейку в одной плоскости. Снимите сверху так, чтобы были видны края руки и деления шкалы.'))
  mealSelect(box,d,'scale','Деления линейки',[['cm','Сантиметры'],['in','Дюймы']])
 }
 const modelBox=create('div'),note=create('small','','Выбранные снимки и данные оценки уйдут в OpenAI по нажатию кнопки. Используется лимит плана ChatGPT.')
 box.append(modelBox,note,err,run)
 if(food)box.append(action('Отменить',()=>mealAbort(d)))
 function showModels(){
  modelBox.replaceChildren()
  const choose=mealSelect(modelBox,d,'model','Модель ChatGPT',[['','Выберите модель'],...d.models.choices.map(m=>[m.id,m.name])])
  choose.onchange=()=>{d.model=choose.value;update()}
  update()
 }
 async function fetchModels(){
  modelBox.replaceChildren(create('small','','Загружаем модели…'))
  err.textContent=''
  try{
   d.models=JSON.parse(await askMeal('models',{}))
   d.model=d.models.choices.some(m=>m.id===d.models.selected)?d.models.selected:''
   if(modelBox.isConnected)showModels()
  }catch(e){modelBox.replaceChildren(action('Загрузить модели',fetchModels),action('Аккаунт ChatGPT',openAccount));err.textContent=e.message}
 }
 if(d.models)showModels();else fetchModels()
 box.oninput=()=>{err.textContent=food&&d.amount&&!d.desc.trim()&&!d.photos.length?'Добавьте фото или описание блюда.':'';update()}
 async function submit(){
  if(run.disabled||mealCall)return
  try{
   if(food&&(!d.date||!d.time))throw Error('Проверьте дату и время.')
   if(dish)plateFields(d)
   d.last=null;d.correction='';d.result=null
   await mealSubmit(d,()=>mealForm(d))
  }catch(e){err.textContent=e.message;err.scrollIntoView({block:'nearest'})}
 }
}
function mealPreview(d,i){
 const box=modal('Кадр '+(i+1),()=>mealForm(d)),img=mealImage(d.photos[i])
 img.className='aiFull'
 const error=create('div','aiError')
 async function replace(mode){
  try{const jpg=await askMeal('media',mode);if(!jpg.startsWith('/9j/'))return;d.photos[i]=jpg;mealForm(d)}
  catch(e){error.textContent=e.message}
 }
 box.append(img,error,action('Переснять',()=>replace('camera')),action('Заменить из галереи',()=>replace('gallery')),action('Назад',()=>mealForm(d)))
}
async function mealSubmit(d,back){
 const input=mealInput(d)
 if(d.closed||mealCall)return
 const token=++d.revision
 const box=modal('Оценка ChatGPT',()=>{d.revision++;stopMeal();back()})
 const marker=create('p','notice','Обрабатываем запрос… Дневник пока не изменён.')
 box.append(marker,action('Отменить запрос',()=>window.calBack()))
 try{
  const result=mealRead(await askMeal('send',{model:d.model,ticket:d.models.ticket,input,photos:d.photos}))
  if(!marker.isConnected||d.revision!==token||d.closed)return
  if(result.task!==d.kind||result.schema_version!==1)throw Error('Неожиданный формат ответа.')
  if(result.status!=='ok')throw Error(typeof result.question==='string'?result.question.slice(0,320):'Уточните описание или переснимите фото.')
  if(d.kind!=='meal_estimate'){toolResult(d,result);return}
  const item=mealResult(d,result)
  item.thumb=await mealThumb(d,result.thumbnail)
  if(!marker.isConnected||d.revision!==token||d.closed)return
  d.result=item;d.last=result
  if(d.correction.trim())d.desc=(d.desc+'\n'+d.correction.trim()).trim()
  d.correction=''
  mealReview(d)
 }catch(e){
  if(!marker.isConnected||d.closed)return
  marker.textContent=e.message
  box.append(mainAction('Вернуться и исправить',back))
  if(d.result)box.append(action('Предыдущая оценка',()=>mealReview(d)))
 }
}
function mealReview(d){
 const m=d.result,box=modal('Оценка блюда',()=>menu())
 const head=create('div','aiHead')
 if(m.thumb){const img=create('img');img.src=m.thumb;head.append(img)}
 head.append(infoTitle(m));box.append(head,create('b','aiTotal',fmt(m.values[0])+' ккал'),create('small','',m.measurement))
 if(m.comment)box.append(create('p','wrap',m.comment))
 box.append(nutrition(m.raw,m.values,'На 100 '+m.unit,'Порция'))
 if(d.photos.length)box.append(action('Настроить миниатюру',()=>cropView(d,0)))
 const total=Math.round(data.filter(x=>x.day===m.day).reduce((s,x)=>s+x.values[0],m.values[0]))
 const goal=Number(readData('calsnap.profile.v2',[]).find(x=>x.from<=m.day)?.goal)||0
 box.append(create('div','notice',!goal?'Итого за день · '+fmt(total)+' ккал':total<=goal?'После добавления останется '+fmt(goal-total)+' ккал':'После добавления сверх цели '+fmt(total-goal)+' ккал'))
 const add=mainAction('Добавить в дневник',()=>{
  if(d.closed||!add.isConnected||data.some(x=>x.id===m.id))return
  saveEntry(m)
  if(data.some(x=>x.id===m.id)){d.closed=true;d.photos=[];mealDraft=null}
 })
 box.append(add,action('Уточнить оценку',()=>mealClarify(d)),action('Исправить исходные данные',()=>mealForm(d)),action('Отменить',()=>mealAbort(d)))
}
function mealClarify(d){
 const box=modal('Уточнить оценку',()=>mealReview(d))
 box.append(infoTitle(d.result),create('small','','Сохранены снимки, измерения и предыдущая оценка. Уточнение расходует лимит ChatGPT.'))
 const input=mealField(box,d,'correction','Что изменить?','area','Например, соус был без масла')
 const err=create('div','aiError')
 mealVoice(box,d,'correction',input,err)
 const send=mainAction('Пересчитать',async()=>{try{await mealSubmit(d,()=>mealClarify(d))}catch(e){err.textContent=e.message}})
 input.oninput=()=>{d.correction=input.value;send.disabled=!d.correction.trim()};input.oninput()
 box.append(err,send,action('Вернуться к оценке',()=>mealReview(d)),action('Отменить оценку',()=>mealAbort(d)))
}
function cropView(d,index){
 const box=modal('Миниатюра',()=>mealReview(d)),im=mealImage(d.photos[index]),preview=create('img','aiCrop')
 const sliders=['Масштаб','По горизонтали','По вертикали'].map((name,i)=>{
  const l=create('label','',name),s=create('input');s.type='range';s.min=0;s.max=100;s.value=i?50:0
  l.append(s);box.append(l);s.oninput=draw;return s
 })
 function draw(){
  const w=im.naturalWidth,h=im.naturalHeight
  if(!w||!h)return
  const size=Math.max(w,h)*(1-.9*sliders[0].value/100)
  preview.src=mealCrop(im,{size,x:(w-size)*sliders[1].value/100,y:(h-size)*sliders[2].value/100})
 }
 box.prepend(preview);im.onload=draw;draw()
 if(d.photos.length>1)box.append(action('Следующий кадр',()=>cropView(d,(index+1)%d.photos.length)))
 box.append(mainAction('Сохранить миниатюру',()=>{if(preview.src){d.result.thumb=preview.src;mealReview(d)}}),action('Без фото',()=>{d.result.thumb='';mealReview(d)}),action('Назад',()=>mealReview(d)))
}
