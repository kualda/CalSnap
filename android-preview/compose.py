from pathlib import Path
import re,json
old=Path('home-reference.html').read_text()
profile=Path('../stage2/CalSnap-Profile.html').read_text()
profileBody=profile[profile.index('<style>'):profile.index('<script>')].replace('Профиль　 /　 Этап 2','Профиль · 0.7.0').replace('<header>','<header><button style="width:auto;background:none;padding:4px" onclick="exitProfile()">‹ Дневник</button>').replace('</header>','</header><button type="button" style="margin-bottom:16px;background:#423b59;color:#e5ddff" onclick="openAccount()">Аккаунт ChatGPT</button><button type="button" style="margin-bottom:16px;background:#423b59;color:#e5ddff" onclick="exitProfile();mealTools(openProfileFromMeal)">Посуда и ладонь</button>').replace('только в этом браузере','только на устройстве').replace('пример из ТЗ','пример').replace('из ТЗ','').replace('Макет','CalSnap')
profileCode=profile.split('<script>')[1].split('</script>')[0].replace('loadRow(on(today()),today());historyList()','loadRow(on(day),day);historyList()').replace("locked=true;fixedMacros=true;historyList();draw();","if(!temporary){day=r.from;exitProfile();return}locked=true;fixedMacros=true;historyList();draw();")
profileCode=profileCode.replace('function loadRow(r,day){','function loadRow(r,day){')
icons=re.search('const icons=.*',old)[0]+'''
Object.assign(icons,{plus:'M12 3v18M3 12h18',left:'M15 5l-7 7 7 7',right:'M9 5l7 7-7 7',settings:'M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M17 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0',food:'M3 11h18q-1 9-9 9t-9-9M8 21h8M5 9Q6 4 11 7q1-6 6-3l-2 5M18 9l2-3'})
'''+re.search('const icon=k.*',old)[0]
pics=re.findall('<article class="meal"><time>.*?</time>(<svg.*?</svg>)',old)
assert len(pics)==4
src=old.split('<title>')[0].replace('img-src blob: data:', 'img-src blob: data:; media-src blob:; connect-src https://world.openfoodfacts.org')+'''<title>CalSnap</title><body><div id="daily">'''+Path('home.html').read_text().replace('</style>',Path('catalog.css').read_text()+'</style>')+'''</div><template id="profileTemplate">'''+profileBody+'''</template><script>
const pictures='''+json.dumps(pics)+'\n'+icons+'''
function openProfile(){
 if(document.getElementById('profileView'))return
 const daily=document.getElementById('daily');daily.hidden=true;daily.querySelector('style').sheet.disabled=true
 const root=document.createElement('div');root.id='profileView';root.append(document.getElementById('profileTemplate').content.cloneNode(true));document.body.append(root);window.scrollTo(0,0)
 document.title='CalSnap · Профиль';initProfile()
}
function exitProfile(){document.title='CalSnap';document.getElementById('profileView').remove();const daily=document.getElementById('daily');daily.querySelector('style').sheet.disabled=false;daily.hidden=false;demo=false;paint();window.scrollTo(0,0)}
function initProfile(){
'''+profileCode+'''\n}\n'''+Path('barcode.js').read_text()+'\n'+Path('label.js').read_text()+'\n'+Path('catalog.js').read_text()+'\n'+'\n'.join(Path(x).read_text() for x in ('meal.js','meal-ui.js','tools.js','home.js'))+'''</script></body></html>'''
Path('index.html').write_text(src)
Path('full.js').write_text(src.split('<script>')[1].split('</script>')[0])
