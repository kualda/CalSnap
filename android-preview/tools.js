function openProfileFromMeal(){closeSheet();openProfile()}
function mealTools(back=menu){
 const open=()=>mealTools(back)
 const box=modal('Посуда и ладонь',back),p=palm()
 box.append(create('b','groupTitle','Масштаб по ладони'),create('p','',p?'Ширина ладони · '+fmt(p.cm,2)+' см · '+showDay(p.date):'Калибровка помогает оценить размер блюда без весов. В запрос попадёт только измерение.'))
 box.append(action(p?'Повторить измерение':'Измерить ладонь',()=>mealStart('palm',null,open),'stars'))
 if(p)box.append(action('Удалить измерение',()=>{if(keep('meal.palm',null))open()}))
 box.append(create('b','groupTitle','Моя посуда'))
 for(const plate of plates()){
  const row=action(plate.name+' · '+fmt(plate.weight,2)+' г',()=>{
   const details=modal(plate.name,open)
   const pics=create('div','aiPhotos')
   plate.pics.forEach(src=>{let img=create('img');img.src=src;pics.append(img)})
   details.append(pics,create('p','wrap',plate.description),create('small','',[fmt(plate.weight,2)+' г',plate.diameter?'Ø '+plate.diameter+' см':'',plate.height?'Высота '+plate.height+' см':''].filter(Boolean).join(' · ')))
   details.append(mainAction('Изменить',()=>mealStart('dishware',plate,open)),action('Удалить посуду',()=>{
    const ask=modal('Удалить посуду?',open)
    ask.append(create('p','',plate.name+' · История дневника не изменится.'),mainAction('Удалить',()=>{if(keep('meal.vessels',plates().filter(x=>x.id!==plate.id)))open()}),action('Отмена',open))
   }))
  },'food')
  box.append(row)
 }
 box.append(mainAction('Добавить посуду',()=>mealStart('dishware',null,open)),action('Назад',back))
}
function plateFields(d){
 const name=d.plateName.trim(),weight=numeric(d.weight)
 if(!name||name.length>60||!(weight>0&&Number.isFinite(weight)))throw Error('Введите название и массу пустой посуды.')
 const size=x=>{if(!String(x).trim())return null;const v=numeric(x);if(!(v>0&&Number.isFinite(v)))throw Error('Проверьте размеры посуды.');return v}
 return {name,weight,diameter:size(d.diameter),height:size(d.height)}
}
function savePlate(d,description,pics){
 const entry={...plateFields(d),description,pics,id:d.id,version:(d.existing?.version||0)+1}
 if(keep('meal.vessels',[entry,...plates().filter(x=>x.id!==d.id)])){d.photos=[];d.back()}
}
function toolResult(d,r){
 const again=()=>mealForm(d)
 if(d.kind==='palm'){
  const cm=r.width*(d.scale==='in'?2.54:1)
  if(r.unit!==d.scale||!Number.isFinite(r.width)||!(cm>=2&&cm<=25))throw Error('Не удалось измерить ладонь. Проверьте деления и переснимите.')
  const box=modal('Ширина ладони',again)
  box.append(create('b','aiTotal',fmt(cm,2)+' см'),create('small','','Проверьте размер у основания пальцев без большого пальца.'),mainAction('Сохранить измерение',()=>{
   if(keep('meal.palm',{cm,unit:d.scale,date:todayISO(),version:(palm()?.version||0)+1})){d.photos=[];d.back()}
  }),action('Переснять',again));return
 }
 if(typeof r.description!=='string'||!r.description.trim()||r.description.length>500)throw Error('Переснимите пустую посуду.')
 const box=modal('Проверить посуду',again)
 box.append(create('b','groupTitle',d.plateName+' · '+d.weight+' г'),create('p','wrap',r.description))
 const status=create('div','aiError')
 const save=mainAction('Сохранить посуду',async()=>{
  save.disabled=true
  try{
   const pics=[]
   for(const photo of d.photos){
    const im=mealImage(photo);await im.decode()
    const size=Math.max(im.naturalWidth,im.naturalHeight)
    pics.push(mealCrop(im,{size,x:(im.naturalWidth-size)/2,y:(im.naturalHeight-size)/2}))
   }
   if(save.isConnected)savePlate(d,r.description,pics)
  }catch{status.textContent='Не удалось сохранить снимки.'}
  finally{save.disabled=false}
 })
 box.append(status,save,action('Вернуться',again))
}
