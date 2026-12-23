const fs=require('node:fs'),assert=require('node:assert/strict')
const {scanLine,retailKey,expandUPC,validGTIN}=new Function(fs.readFileSync('barcode.js','utf8').split('icons.barcode')[0]+';return {scanLine,retailKey,expandUPC,validGTIN}')()
const L=['0001101','0011001','0010011','0111101','0100011','0110001','0101111','0111011','0110111','0001011']
const R=L.map(x=>x.replace(/./g,c=>c==='0'?'1':'0'))
const G=R.map(x=>[...x].reverse().join(''))
function fixture(left,pattern,right){
 const start=[...left].map((d,i)=>(pattern[i]==='G'?G:L)[d]).join('')
 const end=right?'01010'+[...right].map(d=>R[d]).join('')+'101':'010101'
 return '0'.repeat(12)+'101'+start+end+'0'.repeat(12)
}
const cases=[
 ['4006381333931',fixture('006381','LGLLGG','333931')],
 ['96385074',fixture('9638','LLLL','5074')],
 ['0036000291452',fixture('036000','LLLLLL','291452')],
 ['042100005264',fixture('425261','GLGGLL')]
]
for(const [s,bits] of cases){
 for(const scale of [2,3,5,8]){
  const gray=[...bits].flatMap(c=>Array(scale).fill(c==='1'?30:220))
  assert.equal(scanLine(gray),s)
  assert.equal(scanLine(gray.reverse()),s)
 }
}
assert.equal(expandUPC('04252614'),'042100005264')
assert.equal(retailKey('036000291452'),retailKey('0036000291452'))
assert(!validGTIN('4006381333932'))
assert(!scanLine(Array(600).fill(100)))
console.log('EAN-13, EAN-8, UPC-A, UPC-E, both directions, checksum and blank frame passed')
