'use strict'
const fs=require('node:fs')
const path=require('node:path')
const out='B站年份筛选插件'
fs.mkdirSync(out,{recursive:true})
const read=name=>fs.readFileSync('src/'+name,'utf8')
const write=(name,data)=>fs.writeFileSync(path.join(out,name),data)
for(const name of ['manifest.json','popup.html','popup.css','popup.js','shared.js']) write(name,read('addon/'+name))
write('使用说明.txt','\uFEFF'+read('addon/使用说明.txt'))
for(const file of ['core.js','features.js']) write(file,read(file))
const reader=read('read-search.js').trim()
write('reader.js',"'use strict'\nconst readYearCards = () =>\n"+reader+'\n')
write('content.js',read('addon/content.js').replace('String.rawCSS',()=>JSON.stringify(read('addon/bar.css'))))
write('sea.webp',fs.readFileSync('src/assets/seaside.webp'))
const ico=fs.readFileSync('src/assets/app.ico')
for(let i=0;i<ico.readUInt16LE(4);i++){
  const offset=6+i*16,size=ico[offset]
  if(![16,32,48,128].includes(size)) continue
  const first=ico.readUInt32LE(offset+12),n=ico.readUInt32LE(offset+8)
  write(size+'.png',ico.subarray(first,first+n))
}
const manifest=JSON.parse(read('addon/manifest.json'))
for(const name of [...Object.values(manifest.icons),...manifest.content_scripts[0].js]){
  if(!fs.existsSync(path.join(out,name))) throw Error('Missing '+name)
}
console.log('Built',manifest.name,'with access limited to',manifest.content_scripts[0].matches)
