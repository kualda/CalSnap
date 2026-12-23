const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict')
const html=fs.readFileSync('CalSnap-Profile.html','utf8')
function element(){let val='';return {children:[{style:{}},{style:{}},{style:{}}],get value(){return val},set value(x){val=String(x)},setAttribute(){},append(){},replaceChildren(){}}}
let store
function boot(){
 const els=Object.fromEntries([...html.matchAll(/ id="(\w+)"/g)].map(m=>[m[1],element()]))
 const ctx={document:{getElementById:id=>els[id],createElement:element},localStorage:{getItem:()=>store,setItem:(_,s)=>store=s},confirm:()=>true}
 vm.runInNewContext(html.split('<script>')[1].split('</script>')[0],ctx)
 return els
}
let e=boot()
function edit(k,v){e[k].value=v;e[k].oninput()}
assert.equal(e.save.disabled,true)
e.example.onclick();assert.equal(e.goal.value,'1922')
edit('percent',0);e.apply.onclick();assert.equal(e.goal.value,'2136')
e.reset.onclick();edit('goal',1950);edit('from','2020-01-01');e.save.onclick()
edit('mass','88,5');assert.equal(e.goal.value,'1950')
edit('from','2020-02-01');e.reset.onclick();assert.equal(e.goal.value,'2014');e.save.onclick()
edit('goal','1980');e.save.onclick()
assert.deepEqual(JSON.parse(store).map(x=>x.goal),['1980','1950'])
e=boot();assert.equal(e.goal.value,'1980')
edit('age',17);assert.equal(e.save.disabled,true)
e.manual.onclick();assert.equal(e.save.disabled,false)
edit('p',-1);assert.equal(e.save.disabled,true)
console.log('Profile OK')
e=boot();e.auto.onclick();e.example.onclick();edit('diet','base');e.reset.onclick();e.recalc.onclick()
const grams=()=>[e.p.value,e.f.value,e.c.value]
assert.deepEqual(grams(),['72,1','64,1','264,3'])
edit('bp',100);edit('bf',70);edit('bc',240)
assert.deepEqual(grams(),['90','63','216'])
edit('diet','low');edit('goal',1800);assert.deepEqual(grams(),['90','120','90'])
edit('diet','protein');assert.deepEqual(grams(),['135','60','180'])
edit('p',120);edit('mass',92);assert.equal(e.p.value,'120')
console.log('Diet OK')
