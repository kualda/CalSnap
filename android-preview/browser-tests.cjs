// From android-preview after compose.py, with Node.js 24 and Playwright installed:
// npm install --no-save playwright
// npx playwright install chromium
// node browser-tests.cjs
const fs=require('node:fs')
const {stripTypeScriptTypes}=require('node:module')
const {chromium}=require('playwright')
async function run(){
 const html=fs.readFileSync('index.html','utf8')
  .replaceAll('calsnap.profile.v2','qa040.goal').replaceAll('food3','qa040.food')
  .replaceAll('show3','qa040.show').replaceAll('diary.saved.v1','qa040.saved')
  .replaceAll('barcode.cache.v1','qa040.cache').replaceAll('meal.vessels','qa040.vessels').replaceAll('meal.palm','qa040.palm')
 const browser=await chromium.launch()
 try{
  for(const name of fs.readdirSync('.').filter(n=>n.endsWith('.ts')).sort()){
   const page=await browser.newPage()
   const errors=[]
   page.on('pageerror',err=>errors.push(err.message))
   await page.route('**/*',route=>route.request().url()==='https://localhost/'?
    route.fulfill({contentType:'text/html',body:'<body></body>'}):route.abort())
   await page.goto('https://localhost/')
   const source=stripTypeScriptTypes(fs.readFileSync(name,'utf8')).replace('export default','')
   const result=await page.evaluate('('+source.replace('HTML_SOURCE',()=>JSON.stringify(html))+')()')
   console.log(name,result)
   if(!Array.isArray(JSON.parse(result))||errors.length)throw Error(errors.join('\n')||name)
   await page.close()
  }
 }finally{await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1})
