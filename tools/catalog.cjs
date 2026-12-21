// Compile the editorial list. Inputs are one-time public search snapshots.
// The shipped reader has no dependency on these files or the build environment.
'use strict'
const fs = require('node:fs')
const T = require('../src/core.js')
const pick = [
  'BV1sx411k7ug', 'BV1Mx411Q7u5', 'BV1jx411k7pS', 'BV1ax411j7yg', 'BV1Tx411s779',
  'BV1Sx41117dD', 'BV1Zs411b7ZL', 'BV1Vx411j7Ro', 'BV1Zx411h7qU','BV1Cx41167B3',
  'BV1Dx411Y7q1','BV1Hx411V7n9','BV1Cx411H7VM','BV1Qx411W7Zj','BV1Px411s7Wi',
  'BV1Kx411y7TJ','BV1Tx411V7be', 'BV1nx411576L', 'BV1wx411E76Q', 'BV1Vx411J73Y'
]
const records = new Map()
const sources = []
let rejected = 0
const read = filepath => JSON.parse(fs.readFileSync(filepath,'utf8'))
const signature = new Set()
function take(row,topic,year){
  if(!row || row.is_pay || row.is_charge_video || row.badgepay) return
  const clean = s=>s?.replace(/<\/?em(?: class="keyword")?>/gi,'').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;/g,"'")
  const v = T.normalize({...row,title:clean(row.title),author:clean(row.author)},topic)
  if(!v || !v.cover || !v.duration || (year && !v.date.startsWith(year+'-')) ||
     !v.author || /已注销/.test(v.author) ||
     /已失效|18\+|黑丝|限制级|色气满满|比基尼/i.test(v.title) ||
     /福利姬|成人向|大尺度|18禁|R18|卖肉|脱衣|走光|胸器|露点|色情|性暗示|裸露|肉番|写真|裤子都脱|拷问|猎奇|血腥|性感|福利向|福利合集|sexy|爆乳|乳摇|羞耻play|绅士向|福利放送|催眠调教/i.test(v.title)){
    rejected++
    return
  }
  if (records.has(v.id)) {
    const saved = records.get(v.id)
    if(saved.date!==v.date) throw Error('Inconsistent posting date: '+v.id+' '+saved.date+' '+v.date)
    if(topic && !saved.tags.includes(topic)) saved.tags += ','+topic
    if(saved.category==='生活' && v.category!=='生活' && !saved.aid) saved.category=v.category
    return
  }
  const sig = v.date.slice(0,4)+' '+v.title.toLowerCase().replace(/\s/g,'')
  if(signature.has(sig)) return
  signature.add(sig)
  // For search-only cards use clearly identifiable title genres when possible.
  if(!row.pubdate) {
    const basedOnTitle=T.categoryFor('',v.title)
    if(basedOnTitle!=='生活' && !['动画短片','鬼畜','宅舞','舞蹈','电影解说','游戏实况'].includes(topic)) v.category=basedOnTitle
  }
  records.set(v.id,v)
}
if(fs.existsSync('.work/precious.raw')) {
  const precious=read('.work/precious.raw')
  for (const row of precious.data.list) take(row,'入站必刷')
  sources.push('https://www.bilibili.com/v/popular/history/')
} else {
  // After distribution all that is required to add a topic is the compiled
  // list itself, not the original pages or any browser profile.
  for (const packed of read('src/catalog.json')){
    const v=T.unpack(packed)
    if(!v) throw Error('Invalid item in existing catalog')
    records.set(v.id,v)
    signature.add(v.date.slice(0,4)+' '+v.title.toLowerCase().replace(/\s/g,''))
  }
  sources.push(...read('src/sources.json').urls)
}
for (const folder of ['.work/pages/','.work/catalog/']){
  if(!fs.existsSync(folder)) continue
  for (const file of fs.readdirSync(folder).filter(f=>f.endsWith('.json')).sort()) {
    const {rows,topic,year,source}=read(folder+file)
    if (file==='2017-游戏.json') continue
    sources.push(source||T.official({keyword:topic,year,order:topic==='MAD'?'totalrank':'click'}))
    for (const row of rows) take(row,topic,year)
  }
}
// Interleave popular titles, with different creators and topics near each other.
function arrange(videos){
  const featured = pick.map(id=>videos.find(v=>v.id===id)).filter(Boolean)
  const preferred=new Set(featured.map(v=>v.id))
  const waiting=T.sorted(videos.filter(v=>!preferred.has(v.id)),'click')
  const result=[...featured]
  while(waiting.length) {
    const last=result.slice(-10)
    const position = [5,3,2,1,0].map(max=>waiting.findIndex(v=>
      (!max || !last.slice(-max).some(w=>w.category===v.category)) &&
      (!max || !last.some(w=>w.author===v.author))))
      .find(i=>i!==-1)
    result.push(waiting.splice(position,1)[0])
  }
  return result
}
const byYear = {}
for(const v of records.values()) (byYear[v.date.slice(0,4)]??=[]).push(v)
const packed=[]
for (const [y,list] of Object.entries(byYear)) {
  const ordered=arrange(list)
  console.log(y, list.length, new Set(list.map(v=>v.date.slice(0,7))).size+' months',
    T.categories.slice(1).map(c=>c+list.filter(v=>v.category===c).length).join(' '))
  packed.push(...ordered.map(T.pack))
}
console.log('Catalog:',packed.length,'Excluded:',rejected)
fs.writeFileSync('src/catalog.json',JSON.stringify(packed))
fs.writeFileSync('src/sources.json',JSON.stringify({collected:T.today(),urls:[...new Set(sources)]},null,2)+'\n')
