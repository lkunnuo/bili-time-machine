// Optional one-time preparation of the opening screens. Fetch only small,
// public cover thumbnails. Runtime loading of all other covers is on demand.
'use strict'
const fs=require('node:fs')
const {promisify}=require('node:util')
const run=promisify(require('node:child_process').execFile)
const delay=promisify(setTimeout)
const T=require('../src/core.js')
const all=require('../src/catalog.json').map(T.unpack)
const {files,allocate}=require('./preview-files.cjs')
const candidates=[]
for(const category of T.categories){
  candidates.push(...T.select(all,{year:2017,category}).slice(0,category==='全部'?20:8))
}
if (!process.argv.includes('--2017')) {
  for(let year=T.FIRST;year<=T.thisYear();year++) {
    if(year!==2017) candidates.push(...T.select(all,{year}).slice(0,10))
  }
}
const list=T.unique(candidates).filter(v=>v.cover && !files.has(v.id))
let done=0,errors=0
console.log(list.length,'uncached covers')
async function saveNext() {
  while(list.length) {
    const v=list.shift()
    const path=allocate(v.id)
    try{
      const {stdout}=await run(process.platform==='win32'?'curl.exe':'curl',[
        '--fail','--silent','--max-time','16',v.cover+'@480w_270h_1c.webp'
      ],{windowsHide:true,encoding:'buffer',maxBuffer:250000})
      // Some early uploads have very small, low-colour 120 × 90 posters.
      if(stdout.length>64 && stdout.slice(0,4).toString()==='RIFF' &&
         stdout.slice(8,12).toString()==='WEBP' && stdout.readUInt32LE(4)+8===stdout.length) {
        fs.writeFileSync(path,stdout)
        done++
      } else { errors++ }
    } catch{errors++}
    if((done+errors)%25===0) console.log('cached',done,'failures',errors)
    if(errors>10) break
    await delay(350)
  }
}
Promise.all([saveNext(),saveNext()]).then(()=>console.log('cached',done,'failures',errors))
