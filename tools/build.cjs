// No runtime dependencies. A built page works from file://, or as an embedded
// document in the Windows application. Run from the project root with Node.
'use strict'
const fs=require('node:fs')
const text=path=>fs.readFileSync('src/'+path,'utf8')
const base64=(path,mime)=>'data:'+mime+';base64,'+fs.readFileSync('src/'+path).toString('base64')
const json=value=>JSON.stringify(value).replaceAll('<','\\u003c').replaceAll('>','\\u003e').replaceAll('&','\\u0026')
const T=require('../src/core.js')
const rows=JSON.parse(text('catalog.json'))
if(!rows.every(r=>T.unpack(r))) throw Error('Invalid video in collection')
const previews={}
for(const [id,path] of require('./preview-files.cjs').files){
  const bytes=fs.readFileSync(path)
  if(bytes.subarray(8,12).toString()!=='WEBP') throw Error('Invalid WEBP: '+path)
  previews[id]='data:image/webp;base64,'+bytes.toString('base64')
}
const replacements={
  STYLE:[text('style.css'),text('features.css'),text('home.css')].join('\n')
    .replace('@@ART@@',()=>base64('assets/seaside.webp','image/webp'))
    .replace('@@SUMMER@@',()=>base64('assets/summer.webp','image/webp')),
  WORDMARK:base64('assets/bilibili.png','image/png'),
  FEATURED:json(JSON.parse(text('showcase.json'))),COMMENTS:json(JSON.parse(text('danmaku.json'))),
  SYMBOLS:text('icons.svg'),ICON:base64('assets/television.svg','image/svg+xml'),
  CORE:text('core.js'),FEATURES:text('features.js'),LIBRARY:text('library.js'),
  APP:text('app.js').replace(/^  \/\/ include ([a-z-]+\.js)$/gm,(_,file)=>text('app/'+file)),
  CATALOG:json(rows),PREVIEWS:json(previews)
}
const html=text('index.html').replace(/@@([A-Z]+)@@/g,(_,key)=>{
  if(!replacements[key]) throw Error('No replacement for '+key)
  return replacements[key]
})
const output='B站时光机.html'
fs.writeFileSync(output,html)
console.log(output,rows.length+' videos',Object.keys(previews).length+' previews',Math.round(Buffer.byteLength(html)/1024)+' KiB')
