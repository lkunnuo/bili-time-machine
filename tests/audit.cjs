// Verify the released page, compact data, and (when available) source captures
// against one another. No network calls or external player sessions.
'use strict'
const fs=require('node:fs')
const assert=require('node:assert/strict')
const T=require('../src/core.js')
const html=fs.readFileSync('B站时光机.html','utf8')
const extract=id=>JSON.parse(html.split('id="'+id+'">')[1].split('</script>')[0])
const htmlIds=[...html.matchAll(/\sid="([^"]+)"/g)].map(m=>m[1])
assert.equal(htmlIds.length,new Set(htmlIds).size,'Duplicate UI elements')
const packed=extract('catalog')
const previews=extract('previews')
assert.deepEqual(packed,require('../src/catalog.json'))
const data=packed.map(T.unpack)
assert.ok(data.every(v=>v && T.validDate(v.date) && T.validId(v.id) && v.cover && v.duration))
assert.equal(new Set(data.map(v=>v.id)).size,data.length)
const ids=new Set(data.map(v=>v.id))
const featured=extract('featured-data')
const comments=extract('comments-data')
assert.deepEqual(featured,require('../src/showcase.json'))
assert.deepEqual(comments,require('../src/danmaku.json'))
assert.ok(!html.match(/@@[A-Z]+@@/),'Unexpanded page resource')
for(const [id,tint] of Object.entries(featured)){
  assert.ok(ids.has(id) && previews[id],'No local cover or no video for carousel item '+id)
  assert.match(tint,/^#[0-9a-f]{6}$/i)
}
for(const [id,count] of Object.entries(comments)){
  assert.ok(ids.has(id))
  assert.ok(Number.isSafeInteger(count) && count>=0 || typeof count==='string' && /^\d+(\.\d+)?[万亿]$/.test(count))
}
const {files}=require('../tools/preview-files.cjs')
assert.equal(files.size,Object.keys(previews).length)
// A 2009 and a 2012 card have case-colliding IDs and different posters.
assert.ok(previews.BV1xx411c7mU && previews.BV1xx411c7mu)
assert.notEqual(previews.BV1xx411c7mU,previews.BV1xx411c7mu)
for(const [id,src] of Object.entries(previews)){
  assert.ok(ids.has(id),'Thumbnail without video: '+id)
  assert.ok(src.startsWith('data:image/webp;base64,'))
  const bytes=Buffer.from(src.split(',')[1],'base64')
  assert.ok(bytes.length>64 && bytes.subarray(0,4).toString()==='RIFF')
  assert.equal(bytes.subarray(8,12).toString(),'WEBP')
  assert.equal(bytes.readUInt32LE(4)+8,bytes.length)
  assert.ok(bytes.equals(fs.readFileSync(files.get(id))))
}
const reference=new Map()
function record(v){
  const date=v.pubdate!=null ? new Date(v.pubdate*1000).toLocaleDateString('sv-SE',{timeZone:'Asia/Shanghai'}) : v.date
  if(!reference.has(v.bvid)) reference.set(v.bvid,new Set())
  reference.get(v.bvid).add(date)
}
const read=path=>JSON.parse(fs.readFileSync(path,'utf8'))
if(fs.existsSync('.work/precious.raw')){
  read('.work/precious.raw').data.list.forEach(record)
  for(const dir of ['.work/catalog/','.work/pages/']){
    for(const name of fs.readdirSync(dir).filter(n=>n.endsWith('.json'))){
      const {rows}=read(dir+name)
      rows.forEach(record)
    }
  }
  for(const v of data){
    const source=reference.get(v.id)
    assert.ok(source?.has(v.date) && source.size===1,'Unexpected source date: '+v.id)
  }
}
const tally={}
for(let year=T.FIRST;year<=T.thisYear();year++){
  const rows=T.select(data,{year})
  if(!rows.length) continue
  const opening=new Set(rows.slice(0,20).map(v=>v.id))
  const slides=rows.filter(v=>featured[v.id] && !opening.has(v.id))
  assert.ok(slides.length>=2,year+' has no distinct recommendations')
  const groups=Array.from({length:12},(_,i)=>T.select(data,{year,month:i+1}))
  assert.equal(groups.flat().length,rows.length)
  assert.ok(groups.every((month,i)=>month.every(v=>v.date.slice(0,7)===year+'-'+String(i+1).padStart(2,'0'))))
  tally[year]={count:rows.length,months:groups.map(g=>g.length),
    cached:rows.slice(0,10).filter(v=>previews[v.id]).length}
}
assert.equal(Object.values(tally).reduce((n,y)=>n+y.count,0),data.length)
assert.ok(Object.values(tally).every(v=>v.cached===Math.min(v.count,10)), 'Opening covers missing')
assert.ok(T.select(data,{year:2017}).slice(0,20).every(v=>previews[v.id]))
assert.ok(tally[2017].months.every(Boolean))
console.log('Verified',Object.keys(featured).length,'carousel covers and',Object.keys(comments).length,'danmaku labels.')
console.log('Checked',data.length,'unique videos,',Object.keys(previews).length,'local covers,',Object.keys(tally).length,'years.')
console.log('2017:',tally[2017])
console.log('Source matches:',reference.size?data.length:'no local source snapshots')
console.log('Uncached opening covers:',Object.entries(tally).filter(([,v])=>v.cached<10).map(([y,v])=>y+' '+(10-v.cached)))
