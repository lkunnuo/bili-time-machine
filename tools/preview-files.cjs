// BVs differ by case, while regular Windows folders do not. Read the exact
// spelling on disk and give colliding IDs a unique, case-independent suffix.
'use strict'
const fs=require('node:fs')
const dir='src/assets/previews/'
const files=new Map()
const taken=new Set()
fs.mkdirSync(dir,{recursive:true})
for(const name of fs.readdirSync(dir)){
  const match=/^(BV[0-9A-Za-z]{10})(?:-[0-9a-f]{24})?\.webp$/.exec(name)
  if(!match) continue
  if(files.has(match[1])) throw Error('Multiple previews for '+match[1])
  files.set(match[1],dir+name)
  taken.add(name.toLowerCase())
}
function allocate(id) {
  if(files.has(id)) return files.get(id)
  let name=id+'.webp'
  if(taken.has(name.toLowerCase())) name=id+'-'+Buffer.from(id).toString('hex')+'.webp'
  taken.add(name.toLowerCase())
  return dir+name
}
module.exports={files,allocate}
