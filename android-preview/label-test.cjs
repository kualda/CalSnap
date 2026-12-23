const assert=require('node:assert/strict')
const parse=new Function(require('node:fs').readFileSync(__dirname+'/label.js','utf8')+';return parseLabel')()
const nutrition={basis_amount:25,basis_unit:'g',kcal:80,protein_g:0,carbs_g:10}
const data={task:'label',schema_version:1,status:'ok',nutrition}
const read=patch=>parse(JSON.stringify({...data,...patch}))
assert.deepEqual(read({}).raw,[320,0,null,40])
assert.equal(read({nutrition:{...nutrition,basis_unit:'ml'}}).unit,'мл')
assert.equal(read({pack_amount:500}).packSize,500)
for(const patch of [{task:'meal_estimate'},{schema_version:2},{status:'needs_input'},{status:'unable'},{pack_amount:'100'},{serving_amount:-1}]){
 assert.throws(()=>read(patch))
}
for(const patch of [{basis_amount:null},{basis_amount:0},{basis_unit:'oz'},{fat_g:-1},{fat_g:25},{kcal:300},{kcal:'?'}]){
 assert.throws(()=>read({nutrition:{...nutrition,...patch}}))
}
assert.throws(()=>parse('{"task":'))
console.log('17 label checks passed')
