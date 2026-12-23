// Retail barcodes. Keep strings throughout so leading zeroes survive.
const leftWidths=['3211','2221','2122','1411','1132','1231','1114','1312','1213','3112']
const parity13=['LLLLLL','LLGLGG','LLGGLG','LLGGGL','LGLLGG','LGGLLG','LGGGLL','LGLGLG','LGLGGL','LGGLGL']
const parityE=['GGGLLL','GGLGLL','GGLLGL','GGLLLG','GLGGLL','GLLGGL','GLLLGG','GLGLGL','GLGLLG','GLLGLG']
function expandUPC(s){
 const [n,a,b,c,d,e,f,k]=s
 if(!/^[01]\d{7}$/.test(s))return ''
 const body=f<3?a+b+f+'0000'+c+d+e:f==='3'?a+b+c+'00000'+d+e:f==='4'?a+b+c+d+'00000'+e:a+b+c+d+e+'0000'+f
 return n+body+k
}
function validGTIN(s){
 return /^(?:\d{8}|\d{12}|\d{13})$/.test(s)&&[...s].reverse().reduce((t,d,i)=>t+d*(i%2?3:1),0)%10===0
}
function retailKey(s,upce=false){
 if(s.length===8&&(upce||!validGTIN(s)))s=expandUPC(s)
 return validGTIN(s)?s.padStart(13,'0'):''
}
function decodeRuns(r,i,count){
 let digits='',parity=''
 const guard=n=>{
  const a=r.slice(i,i+n);i+=n
  return a.length===n&&Math.max(...a)<=Math.min(...a)*2.5
 }
 if(!guard(3))return
 for(let j=0;j<count;j++){
  if(count!==6&&j===count/2&&!guard(5))return
  const bars=r.slice(i,i+4);i+=4
  const width=bars.reduce((a,b)=>a+b,0)
  const pattern=bars.map(x=>Math.round(x*7/width)).join('')
  let d=leftWidths.indexOf(pattern)
  if(d<0){
   if(count===8||count===12&&j>=6)return
   d=leftWidths.indexOf([...pattern].reverse().join(''))
   if(d<0)return
   parity+='G'
  }else parity+='L'
  digits+=d
 }
 if(!guard(count===6?6:3))return
 if(count===12){
  const lead=parity13.indexOf(parity.slice(0,6))
  if(lead<0)return
  digits=lead+digits
 }else if(count===6){
  const k=parityE.indexOf(parity),alt=parityE.indexOf([...parity].map(v=>v==='G'?'L':'G').join(''))
  if(k<0&&alt<0)return
  digits=expandUPC((k<0?'1':'0')+digits+Math.max(k,alt))
 }
 if(validGTIN(digits))return digits
}
function scanLine(gray){
 let lo=255,hi=0
 for(const v of gray){lo=Math.min(v,lo);hi=Math.max(v,hi)}
 if(hi-lo<42)return
 const threshold=(hi+lo)/2,r=[0]
 let dark=false
 for(const v of gray){
  if((v<threshold)!==dark){dark=!dark;r.push(0)}
  r[r.length-1]++
 }
 if(dark)r.push(0)
 for(let dir=0;dir<2;dir++){
  for(let i=1;i+33<=r.length;i+=2){
   if(i>1&&r[i-1]<r[i]*3)continue
   for(const n of [12,8,6]){
    const end=i+(n===12?59:n===8?43:33)
    if(end>r.length||end<r.length-1&&r[end]<r[end-1]*3)continue
    const result=decodeRuns(r,i,n)
    if(result)return result
   }
  }
  r.reverse()
 }
}

icons.barcode='M3 7V4h4m10 0h4v3M3 17v3h4m10 0h4v-3M6 8v8m3-8v8m2-8v8m4-8v8m3-8v8'
let scannerStop=null,lastQuery=0
function stopScanner(){scannerStop?.();scannerStop=null}
function scanKey(c){return retailKey(c)||c}
function withScanner(search,parent){
 const head=create('div','scanSearch')
 const b=action('',()=>scanner(parent),'barcode')
 b.className='scanButton';b.setAttribute('aria-label','Сканировать штрихкод');b.id='scanSearch'
 head.append(search,b)
 return head
}
function packButtons(m,field,update){
 const box=create('div','packOptions')
 if(m.packSize>0){
  for(const [label,factor] of [['¼',.25],['½',.5],['¾',.75],['Вся упаковка',1]]){
   const b=action(label,()=>{field.value=m.packSize*factor;update()})
   b.className='packChoice'
   box.append(b)
  }
 }
 return box
}
// Read multiple independent lines rather than trusting a single checksum match.
async function photoCode(file,alive){
 const bitmap=await createImageBitmap(file)
 const surface=create('canvas'),ctx=surface.getContext('2d',{willReadFrequently:true})
 const ratio=Math.min(1,2304/Math.max(bitmap.width,bitmap.height))
 const w=surface.width=Math.round(bitmap.width*ratio),h=surface.height=Math.round(bitmap.height*ratio)
 try{ctx.drawImage(bitmap,0,0,w,h)}finally{bitmap.close()}
 const pixels=ctx.getImageData(0,0,w,h).data
 surface.width=surface.height=1
 const votes=new Map()
 for(const vertical of [false,true]){
  const length=vertical?h:w,span=vertical?w:h,line=new Uint8Array(length)
  for(const slope of [0,.16,-.16,.34,-.34]){
   if(!alive())return
   await new Promise(resolve=>setTimeout(resolve,0))
   for(let i=0;i<51;i++){
    const mid=span*(.5+(i%2?-1:1)*Math.ceil(i/2)*.018)
    for(let x=0;x<length;x++){
     const y=Math.round(mid+slope*(x-length/2))
     line[x]=y<0||y>=span?255:pixels[4*(vertical?x*w+y:y*w+x)+1]
    }
    const margin=Math.floor(length*.16)
    const result=scanLine(line)||scanLine(line.subarray(margin,length-margin))
    if(result){
     votes.set(result,(votes.get(result)||0)+1)
     if(votes.get(result)>=3)return result
    }
   }
  }
 }
}
function scanner(parent,ingredient,manual=false){
 const box=modal('Сканировать штрихкод',parent)
 box.innerHTML='<div class="scanView"><video muted playsinline></video><div class="aim"></div></div><p id="scanHint" role="status">Поместите полосы в рамку</p><label>Штрихкод<input id="digits" inputmode="numeric" maxlength="18" placeholder="Введите цифры с упаковки"></label><div id="scanError" role="status"></div>'
 const video=box.querySelector('video'),input=by('digits'),hint=by('scanHint'),error=by('scanError')
 let stream,interval,active=true,pending=false,started=false,prev='',cancel
 const view=video.parentElement,controls=create('div','zoomControls'),ring=create('span','focusRing')
 view.append(ring);view.after(controls);controls.hidden=true
 let zoom=1.5,crop=1,sequence=0,focusTimer,ringTimer
 const buttons=[1,1.5,2].map(value=>{
  const b=action(String(value).replace('.',',')+'×',()=>{zoom=value;configure()})
  b.className='zoomChoice';controls.append(b);return b
 })
 let direct=false,watch=0,nextFrame=0,lockTimer=0,serial=0,mode='',lastFrame=0
 const nativeCanvas=create('canvas','cameraPreview')
 const nativeCtx=nativeCanvas.getContext('2d',{willReadFrequently:true})
 const diagnostics=create('small','cameraMode')
 const refocus=action('Фокус по центру',focusCenter)
 const engine=action('Другой режим',()=>{
  stopVideo();started=true;retry.hidden=true;hint.textContent='Запуск видеопотока…'
  setTimeout(()=>{if(active&&started&&!pending)capture()},250)
 })
 nativeCanvas.hidden=diagnostics.hidden=refocus.hidden=engine.hidden=true
 view.prepend(nativeCanvas);controls.after(diagnostics)
 function command(name){
  if(direct)document.title='Direct.'+name
 }
 function requestFrame(){
  clearTimeout(nextFrame)
  nextFrame=setTimeout(()=>command(++serial%2?'A':'B'),85)
 }
 function endDirect(){
  if(!direct)return
  direct=false;window.calStatus=null;window.calFrame=null
  clearInterval(watch);clearTimeout(nextFrame);clearTimeout(lockTimer)
  nativeCanvas.hidden=refocus.hidden=diagnostics.hidden=engine.hidden=true
  nativeCanvas.width=1;nativeCanvas.height=1;video.hidden=false
  syncTitle()
 }
 function focusCenter(){
  if(!direct||!mode||mode==='fixed')return
  clearTimeout(lockTimer);clearTimeout(nextFrame)
  hint.textContent='Навожу резкость по центру…'
  ring.style.left=ring.style.top='50%';ring.classList.add('show')
  command('Focus');requestFrame()
  lockTimer=setTimeout(()=>{if(direct){ring.classList.remove('show');hint.textContent='Нет подтверждения фокуса. Отодвиньте телефон и повторите.';command('Free')}},3000)
 }
 function directCamera(){
  if(!active||!started||pending)return
  direct=true;mode='';lastFrame=Date.now()
  controls.hidden=nativeCanvas.hidden=diagnostics.hidden=engine.hidden=false;video.hidden=true
  diagnostics.textContent='Android · основная камера'
  view.onclick=focusCenter
  configure()
  function fail(){
   stopVideo();hint.textContent='Нет изображения с камеры Android. Проверьте разрешение или выберите другой режим.'
   engine.hidden=false
  }
  window.calStatus=status=>{
   if(!direct)return
   const labels={ready:'Непрерывный фокус',auto:'Фокус по запросу',video:'Непрерывный фокус видео',fixed:'Фокус недоступен'}
   if(status==='failed'){fail();return}
   if(labels[status]){
    mode=status;diagnostics.textContent='Android · '+labels[mode]
    refocus.hidden=mode==='fixed'
    hint.textContent=mode==='fixed'?'Попробуйте другой режим камеры.':'Поместите штрихкод целиком в рамку'
    if(mode==='auto')focusCenter();else requestFrame()
   }
   if(status==='sharp'||status==='blur'){
    clearTimeout(lockTimer);ring.classList.remove('show')
    hint.textContent=status==='sharp'?'Камера подтвердила фокус':'Фокус не пойман. Отодвиньте телефон и повторите.'
    lockTimer=setTimeout(()=>command('Free'),status==='sharp'?1600:350)
   }
  }
  window.calFrame=async encoded=>{
   if(!direct||pending)return
   const image=new Image()
   image.src='data:image/jpeg;base64,'+encoded
   try{await image.decode()}catch{if(direct)requestFrame();return}
   if(!active||!direct||pending)return
   lastFrame=Date.now()
   const portrait=innerHeight>=innerWidth
   const width=portrait?image.height:image.width,height=portrait?image.width:image.height
   const w=Math.floor(width/zoom),h=Math.min(Math.round(w/1.95),Math.floor(height/zoom))
   if(nativeCanvas.width!==w||nativeCanvas.height!==h){nativeCanvas.width=w;nativeCanvas.height=h}
   nativeCtx.setTransform(1,0,0,1,w/2,h/2)
   if(portrait)nativeCtx.rotate(Math.PI/2)
   nativeCtx.drawImage(image,-image.width/2,-image.height/2)
   nativeCtx.resetTransform()
   const pixels=nativeCtx.getImageData(0,0,w,h).data
   const line=new Uint8Array(w)
   for(const percent of [50,48,52,45,55,40,60,35,65]){
    const row=Math.floor(h*percent/100)*w
    for(let x=0;x<w;x++)line[x]=pixels[(row+x)*4+1]
    const value=scanLine(line)||scanLine(line.subarray(Math.floor(w*.07),Math.ceil(w*.93)))
    if(value){
     if(value===prev){input.value=value;lookup(value);return}
     prev=value;break
    }
   }
   requestFrame()
  }
  command('Open')
  watch=setInterval(()=>{if(Date.now()-lastFrame>4500)fail()},500)
 }
 function configure(){
  if(direct){
   prev=''
   buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(zoom===[1,1.5,2][i])))
   return
  }
  const track=stream?.getVideoTracks()[0]
  if(!track)return
  const seq=++sequence,cap=track.getCapabilities?.()||{},modes=cap.focusMode||[]
  const current=()=>seq===sequence&&active&&track.readyState==='live'
  const continuous=modes.includes('continuous')
  const single=modes.includes('single-shot')
  const canPoint=!!navigator.mediaDevices.getSupportedConstraints?.().pointsOfInterest&&!!modes.length
  clearTimeout(focusTimer)
  controls.hidden=false
  buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(zoom===[1,1.5,2][i])))
  const limits=cap.zoom
  function setCrop(){
   if(!current())return
   const hardware=limits?track.getSettings().zoom||1:1
   crop=Math.max(1,zoom/hardware)
   video.style.transform='scale('+crop+')'
   prev=''
  }
  setCrop()
  const base={}
  if(continuous)base.focusMode='continuous'
  if(limits?.max>=1){
   const step=limits.step||.01,min=limits.min||1
   base.zoom=Math.max(min,Math.min(limits.max,min+Math.round((zoom-min)/step)*step))
  }
  async function apply(settings){
   if(!current()||!Object.keys(settings).length)return
   try{await track.applyConstraints({advanced:[settings]})}catch{
    if(current()&&continuous)try{await track.applyConstraints({advanced:[{focusMode:'continuous'}]})}catch{}
   }
   setCrop()
  }
  apply(single&&!continuous?{...base,focusMode:'single-shot'}:base).then(()=>{
   if(!current())return
   if(continuous&&track.getSettings().focusMode==='continuous')hint.textContent='Автофокус включён. Если кадр размыт, попробуйте системную камеру.'
   else if(!single&&!canPoint)hint.textContent='Если кадр размыт, используйте системную камеру.'
  })
  hint.textContent=single||canPoint?'Коснитесь штрихкода для фокусировки. Если размыто, отодвиньте телефон.':'Держите телефон чуть дальше и совместите штрихкод с линией.'
  view.onclick=e=>{
   if(!current()||!(single||canPoint))return
   const rect=view.getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top
   const scale=Math.max(rect.width/video.videoWidth,rect.height/video.videoHeight)*crop
   const point={x:.5+(x-rect.width/2)/(video.videoWidth*scale),y:.5+(y-rect.height/2)/(video.videoHeight*scale)}
   ring.style.left=x+'px';ring.style.top=y+'px';ring.classList.add('show')
   clearTimeout(ringTimer);ringTimer=setTimeout(()=>ring.classList.remove('show'),750)
   const settings={...base}
   if(canPoint)settings.pointsOfInterest=[point]
   if(single)settings.focusMode='single-shot'
   apply(settings)
   clearTimeout(focusTimer)
   if(continuous)focusTimer=setTimeout(()=>apply(base),1500)
  }
 }
 let lens='',lenses=[]
 const tools=create('div','cameraTools')
 const file=create('input')
 file.type='file';file.accept='image/*';file.setAttribute('capture','environment');file.hidden=true;file.id='scanPhoto'
 const system=action('Системная камера',()=>{
  if(pending||!active)return
  stopVideo();file.value='';hint.textContent='Снимите штрихкод целиком и подтвердите фото'
  file.click()
 })
 const switchLens=action('Сменить объектив',()=>{
  if(!stream||lenses.length<2)return
  const current=stream.getVideoTracks()[0].getSettings().deviceId||lens
  lens=lenses[(lenses.findIndex(x=>x.deviceId===current)+1)%lenses.length].deviceId
  stopVideo();started=true;hint.textContent='Переключение камеры…';capture()
 })
 switchLens.hidden=true
 tools.append(refocus,engine,system,switchLens,file);hint.before(tools)
 function cleanup(){
  file.value=''
  if(location.protocol==='file:'){
   document.title='CalSnap.Clean'
   setTimeout(()=>{if(document.title==='CalSnap.Clean')syncTitle()},200)
  }
 }
 file.oncancel=()=>{cleanup();hint.textContent='Съёмка отменена'}
 file.onchange=async()=>{
  const photo=file.files?.[0]
  if(!photo||!active||pending){cleanup();return}
  system.disabled=retry.disabled=find.disabled=input.disabled=true
  hint.textContent='Читаю штрихкод…'
  let result
  try{
   result=await photoCode(photo,()=>active)
   if(!result)hint.textContent='Код не прочитан. Снимите его крупнее, без бликов и с полями по краям.'
  }catch{hint.textContent='Не удалось открыть фото. Попробуйте ещё раз или введите цифры.'}
  finally{cleanup();system.disabled=retry.disabled=find.disabled=input.disabled=false}
  if(result&&active){input.value=result;lookup(result)}
 }
 async function detectLenses(media){
  try{
   const devices=await navigator.mediaDevices.enumerateDevices()
   if(!active||stream!==media)return
   const id=media.getVideoTracks()[0].getSettings().deviceId
   lenses=devices.filter(x=>x.kind==='videoinput'&&x.deviceId&&(x.deviceId===id||/rear|back|environment|задн|тылов/i.test(x.label)))
   switchLens.hidden=lenses.length<2
  }catch{}
 }
 const find=mainAction('Найти продукт',()=>lookup(input.value.replace(/\s/g,'')))
 const retry=action('Включить камеру',start)
 box.append(find,retry,create('small','','Неизвестные коды ищем в Open Food Facts. Изображение остаётся на телефоне.'))
 input.oninput=()=>{error.textContent='';stopVideo()}
 input.onfocus=()=>{stopVideo();hint.textContent='Ручной ввод'}
 input.onkeydown=e=>{if(e.key==='Enter'&&!find.disabled)find.click()}
 function stopVideo(){
  endDirect();engine.hidden=true
  switchLens.hidden=true;sequence++;clearTimeout(focusTimer);clearTimeout(ringTimer);controls.hidden=true;view.onclick=null;ring.classList.remove("show")
  clearInterval(interval);stream?.getTracks().forEach(t=>t.stop());stream=null
  video.srcObject=null;retry.hidden=false;started=false;prev=''
 }
 const hide=()=>{
  if(document.hidden&&(stream||direct)){stopVideo();hint.textContent='Камера остановлена'}
  if(!document.hidden&&deferred){deferred=false;if(started)launchPreview()}
 }
 let deferred=false
 document.addEventListener('visibilitychange',hide)
 scannerStop=()=>{active=false;stopVideo();cancel?.abort();window.cameraReady=null;document.removeEventListener('visibilitychange',hide)}
 function start(){
  if(started||pending)return
  started=true;retry.hidden=true;hint.textContent='Запуск камеры…'
  if(location.protocol==='file:'&&navigator.userAgent.startsWith('CalSnap/')){
   window.cameraReady=()=>{window.cameraReady=null;syncTitle();if(active&&started){if(document.hidden)deferred=true;else launchPreview()}}
   document.title='CalSnap.Camera'
   setTimeout(()=>{if(active&&window.cameraReady)window.cameraReady()},6500)
  }else capture()
 }
 function launchPreview(){
  if(location.protocol==='file:'&&navigator.userAgent.startsWith('CalSnap/'))directCamera()
  else capture()
 }
 async function capture(){
  try{
   const media=await navigator.mediaDevices.getUserMedia({video:{...(lens?{deviceId:{exact:lens}}:{facingMode:{ideal:'environment'}}),width:{ideal:1920},height:{ideal:1080},focusMode:{ideal:'continuous'}},audio:false})
   if(!active||!started||pending||document.hidden){
    media.getTracks().forEach(t=>t.stop())
    if(active&&started&&document.hidden)deferred=true
    return
   }
   stream=media;video.srcObject=stream;await video.play()
   if(!active||!stream)return
   detectLenses(media);configure()
   const canvas=create('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true})
   interval=setInterval(()=>{
    if(!video.videoWidth||!active||pending)return
    const w=Math.floor(video.videoWidth/crop),h=video.videoHeight
    canvas.width=w;canvas.height=7
    ctx.drawImage(video,(video.videoWidth-w)/2,h/2-14,w,28,0,0,w,7)
    const rgba=ctx.getImageData(0,0,w,7).data
    for(let j=0;j<7;j++){
     const line=new Uint8Array(w)
     for(let x=0;x<w;x++)line[x]=rgba[(j*w+x)*4+1]
     const result=scanLine(line)||scanLine(line.subarray(Math.floor(w*.08),Math.ceil(w*.92)))
     if(result){
      if(result===prev){input.value=result;lookup(result)}
      prev=result;break
     }
    }
   },155)
  }catch{if(active&&!pending){lens='';stopVideo();hint.textContent='Камера недоступна. Разрешите доступ в настройках или введите цифры.'}}
 }
 const again=()=>scanner(parent,ingredient)
 async function lookup(code){
  if(pending||!active)return
  const key=retailKey(code)
  if(!key){error.textContent='Проверьте цифры. Нужен корректный код из 8, 12 или 13 цифр.';return}
  pending=true;tools.hidden=true;stopVideo();retry.hidden=true;find.disabled=true;input.disabled=true
  const local=getShelf().find(r=>r.kind==='product'&&r.food.code&&scanKey(r.food.code)===key)
  const open=r=>scanResult(r,again,ingredient)
  if(local)return open(local)
  const cache=readData('barcode.cache.v1',[]).filter(o=>usefulProduct(o.product))
  const cached=cache.find(o=>o.key===key)
  if(cached)return offer(code,cached.product,'Из кеша Open Food Facts',again,open)
  const fail=(message,retryable=true)=>{
   if(active)offer(code,null,message,again,open,retryable?()=>{scanner(parent,ingredient,true);by('digits').value=code;by('scanFind').click()}:null)
  }
  if(!navigator.onLine)return fail('Нет подключения')
  hint.textContent='Поиск в Open Food Facts…'
  cancel=new AbortController()
  const timer=setTimeout(()=>cancel?.abort(),12000)
  try{
   await new Promise(res=>setTimeout(res,Math.max(0,lastQuery+1100-Date.now())))
   if(!active)return
   lastQuery=Date.now()
   const query=code.length===8&&!validGTIN(code)?expandUPC(code):code
   const fields='code,product_name_ru,product_name,product_name_en,generic_name_ru,brands,quantity,nutriments,nutrition_data_per'
   const response=await fetch('https://world.openfoodfacts.org/api/v2/product/'+query+'.json?fields='+fields,{credentials:'omit',referrerPolicy:'no-referrer',signal:cancel.signal,redirect:'error'})
   if(!active)return
   if(response.status===404)return fail('Товар не найден',false)
   if(response.status===429)return fail('Слишком много запросов. Повторите позже.')
   if(!response.ok)throw Error()
   const json=await response.json()
   if(!active)return
   if(json.status===0)return fail('Товар не найден',false)
   const p=json.product
   if(!p||p.code&&scanKey(String(p.code))!==key)throw Error()
   const product=catalogFields(p)
   if(!usefulProduct(product))return fail('Код есть в Open Food Facts, но данных о продукте нет.',false)
   try{localStorage.setItem('barcode.cache.v1',JSON.stringify([{key,product},...cache.slice(0,99)]))}catch{}
   offer(code,product,'Open Food Facts',again,open)
  }catch{if(active)fail(navigator.onLine?'Не удалось связаться с каталогом':'Нет подключения')}
  finally{clearTimeout(timer)}
 }
 find.id='scanFind'
 if(manual){retry.hidden=true}else start()
}
function usefulProduct(item){
 return !!(item?.name?.trim()||item?.brand?.trim()||item?.packSize>0||item?.raw?.some(Number.isFinite))
}
function catalogFields(p){
 const n=p.nutriments||{}
 const raw=['energy-kcal','proteins','fat','carbohydrates'].map(k=>{
  const value=n[k+'_100g']
  return value!=null&&String(value).trim()&&Number.isFinite(+value)&&+value>=0?+value:null
 })
 const q=String(p.quantity||'').trim().match(/^(\d+(?:[.,]\d+)?)\s*(кг|kg|г|g|мл|ml|л|l)(?:\s*[℮e])?$/i)
 const unit=q&&/л|l/i.test(q[2])?'мл':'г'
 const packSize=q?numeric(q[1])*(/^(кг|kg|л|l)$/i.test(q[2])?1000:1):null
 return {name:String([p.product_name_ru,p.product_name,p.product_name_en,p.generic_name_ru].find(v=>v?.trim())||'').trim().slice(0,100),brand:String(p.brands||'').slice(0,80),unit,raw,packSize}
}
function offer(code,product,status,parent,open,retry){
 if(product)return productEdit(null,parent,{code,product,open})
 const box=modal('Штрихкод',parent)
 const back=()=>offer(code,product,status,parent,open,retry)
 box.append(create('small','',code),create('h2','wrap',status))
 if(retry)box.append(action('Повторить поиск',retry))

 const edit=()=>productEdit(null,back,{code,product,open})
 box.append(action('Этикетка через ChatGPT',()=>labelImport(back,{code,open}),'stars'),mainAction('Ввести с этикетки',edit),action('Привязать существующий продукт',()=>bindCode(code,back,open)),action('Другой штрихкод',parent))
}
function bindCode(code,parent,open){
 const box=modal('Привязать продукт',parent)
 const search=create('input'),list=create('div','foodList')
 search.placeholder='Название или бренд';box.append(search,list)
 const render=()=>{
  list.replaceChildren()
  for(const r of getShelf().filter(x=>x.kind==='product'&&matches(x.food,search.value))){
   const pick=()=>{
    const panel=modal('Привязать штрихкод',()=>bindCode(code,parent,open))
    panel.append(create('h2','wrap',r.food.name),create('p','',r.food.code?'Заменить '+r.food.code+' на '+code+'?':'Привязать код '+code+'?'))
    const err=create('p')
    panel.append(err,mainAction('Привязать',()=>{
     const next={...r,rev:r.rev+1,food:{...r.food,code}}
     if(putItem(next,err))open(next)
    }))
   }
   list.append(foodRow(r.food,pick,pick))
  }
  if(!list.children.length)list.append(create('p','','Нет подходящих продуктов'))
 }
 search.oninput=render;render()
}
function scanResult(r,parent,ingredient){
 const next={...r,food:{...r.food,source:r.food.source===2?2:1}}
 if(ingredient)return ingredient(next,parent)
 serve(next,parent,true)
}
