export default async function(){
 const f=document.createElement('iframe')
 f.style.cssText="position:fixed;left:-2000px;width:360px;height:690px"
 const html=HTML_SOURCE
 const out:string[]=[]
 const q=(id:string)=>f.contentDocument!.getElementById(id)!
 const check=(condition:boolean,label:string)=>{if(!condition)throw Error(label+' '+q('dayPanel').innerText);out.push(label)}
 const arc=(id:string)=>q(id).getAttribute('visibility')==='hidden'?0:parseFloat(q(id).getAttribute('stroke-dasharray')||'100')
 const near=(a:number,b:number)=>Math.abs(a-b)<.00001
 const macros=()=>Array.from(q('bars').querySelectorAll('.line small:last-child'),n=>n.textContent!.split(' ')[0]).join('/')
 const day=new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10)
 async function show(values:(number|null)[][],goal=2009){
  localStorage.setItem('qa040.goal',JSON.stringify(goal?[{from:'2000-01-01',goal,p:150.7,f:67,c:200.9}]:[]))
  localStorage.setItem('qa040.food',JSON.stringify(values.map((v,i)=>({id:i+1,day,name:'Тест '+i,source:3,time:'1'+i+':00',mass:100,unit:'г',values:v,raw:v,per100:true}))))
  const ready=new Promise(r=>f.onload=r)
  f.srcdoc=html
  if(!f.isConnected)document.body.append(f)
  await ready
 }
 try{
  const coke=[1,null,null,null],a=[187,10,5,20],b=[114,7,2,17]
  await show([a,b,coke])
  check(macros()==='17/7/37','known sums')
  check(Array.from(q('bars').querySelectorAll('.track div')).every(n=>parseFloat((n as HTMLElement).style.width)>0),'known bars')
  check(q('eaten').textContent==='302'&&q('balance').innerText.replace(/\s/g,'').includes('1707'),'302 and 1707')
  check(near(arc('goalArc'),30200/2009)&&near(arc('partialArc'),100/2009),'1 kcal tail')
  const angle=()=>parseFloat(q('partialArc').getAttribute('transform')!.slice(7))
  check(near(angle(),301*360/2009)&&q('partial').innerText.startsWith('1 ккал'),'gray at end')
  await show([coke,b,a]);check(near(angle(),301*360/2009),'independent of order')
  await show([[100,5,null,10],[100,null,4,0],a])
  check(macros()==='15/9/30'&&near(arc('partialArc'),20000/2009),'per nutrient null')
  await show([[100,0,0,0]])
  check(!arc('partialArc')&&!q('partial').textContent,'zero known')
  await show([[500,null,null,null]])
  check(macros()==='0/0/0'&&arc('partialArc')===arc('goalArc'),'all incomplete')
  await show([[900,1,2,3],[200,null,1,2]],1000)
  check(near(arc('partialArc'),10)&&near(arc('partialExtraArc'),10)&&arc('goalArc')===100,'cross target')
  await show([[1100,1,2,3],[50,null,null,null]],1000)
  check(!arc('partialArc')&&near(arc('partialExtraArc'),5)&&near(arc('extraArc'),15),'overflow only')
  await show([a,coke],0);check(!arc('partialArc')&&macros()==='10/5/20','no goal')
  await show([]);check(!arc('partialArc')&&!arc('partialExtraArc')&&!q('partial').textContent,'empty')
  return JSON.stringify(out)
 }catch(e){return JSON.stringify(out)+' '+String(e)}
 finally{f.remove();['qa040.goal','qa040.food'].forEach(k=>localStorage.removeItem(k))}
}
