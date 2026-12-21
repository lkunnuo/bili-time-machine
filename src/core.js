'use strict'

// Shared by the standalone page, the Windows build, and the test suite.
const TimeMachine = (() => {
  const ZONE = 8 * 3600
  const FIRST = 2009
  const DAY = 86400
  const categories = ['全部', '动画', '游戏', '鬼畜', '音乐', '舞蹈', '影视', '知识', '生活']
  const validId = id => typeof id === 'string' && /^BV[a-zA-Z0-9]{10}$/.test(id)
  const pad = n => String(n).padStart(2,'0')
  const dateAt = s => Number.isSafeInteger(s) && s>0 && s<1e10
    ? new Date((s+ZONE)*1000).toISOString().slice(0,10) : ''
  const today = () => dateAt(Math.floor(Date.now()/1000))
  const thisYear = () => +today().slice(0,4)

  function calendar(year, month = 0) {
    if (!Number.isInteger(year) || year<FIRST || year>thisYear() ||
        !Number.isInteger(month) || month<0 || month>12) throw RangeError('请选择有效的年份和月份')
    const begin = Date.UTC(year,month ? month-1 : 0,1)/1000 - ZONE
    const end = Date.UTC(year,month || 12,1)/1000 - ZONE - 1
    return { begin, end, prefix: month ? year+'-'+pad(month) : String(year) }
  }
  function validDate(s) {
    if (typeof s !== 'string' || !/^20\d\d-\d\d-\d\d$/.test(s) || s<'2009-01-01' || s>today()) return false
    const ms = Date.parse(s+'T00:00:00Z')
    return Number.isFinite(ms) && new Date(ms).toISOString().slice(0,10)===s
  }
  function period({year,month=0,until=year,from='',to=''}) {
    const single=calendar(year,month)
    if(until<year || (until!==year && month)) throw RangeError('年份范围有误')
    if(from || to){
      if(!validDate(from) || !validDate(to) || from>to || month ||
         year!==Number(from.slice(0,4)) || until!==Number(to.slice(0,4)))
        throw RangeError('请检查日期范围，起始日期不能晚于结束日期')
      return {begin:Date.parse(from+'T00:00:00+08:00')/1000,
        end:Date.parse(to+'T23:59:59+08:00')/1000,first:from,last:to}
    }
    const end=until===year ? single.end : calendar(until).end
    return {begin:single.begin,end,first:dateAt(single.begin),last:dateAt(end)}
  }
  function official({keyword,order='totalrank',page=1,...time}) {
    const {begin,end} = period(time)
    const todayEnd = Date.parse(today()+'T23:59:59+08:00')/1000
    if (begin>todayEnd) throw RangeError('不能搜索未来月份')
    const q = String(keyword || '').trim().slice(0,80)
    if (!q || !Number.isInteger(page) || page<1 || page>50) throw RangeError('请填写关键词并检查页码')
    const params = new URLSearchParams({
      keyword:q, order: ['click','pubdate','dm','stow'].includes(order) ? order : 'totalrank',
      pubtime_begin_s:begin,pubtime_end_s:Math.min(end,todayEnd)
    })
    if (page>1) { params.set('page',page); params.set('o',(page-1)*42) }
    return 'https://search.bilibili.com/video?'+params
  }
  function videoUrl(id) {
    if (!validId(id)) throw RangeError('无效的 BV 号')
    return 'https://www.bilibili.com/video/'+id+'/'
  }
  function playerUrl(id,{part=1,start=0,muted=false,danmaku=true,autoplay=true}={}) {
    if (!validId(id)) throw RangeError('无效的 BV 号')
    const params=new URLSearchParams({bvid:id,autoplay:autoplay?'1':'0',poster:'1'})
    if(Number.isSafeInteger(part) && part>1 && part<=10000) params.set('p',part)
    if(Number.isSafeInteger(start) && start>0 && start<1e7) params.set('t',start)
    if(muted) params.set('muted','1')
    if(!danmaku) params.set('danmaku','0')
    return 'https://player.bilibili.com/player.html?'+params
  }
  function coverUrl(raw) {
    if (typeof raw !== 'string') return ''
    const match = raw.trim().match(/^(?:https?:)?\/\/((?:i[0-9]+\.hdslb|archive\.biliimg|i[0-9]+\.biliimg)\.com\/[a-z0-9/_-]+\.(?:jpg|jpeg|png|webp|gif))(?:@[^?]*|\?.*)?$/i)
    return match ? 'https://'+match[1] : ''
  }
  function durationSeconds(raw) {
    if (Number.isInteger(raw)) return raw>0 && raw<1e8 ? raw : 0
    if (typeof raw!=='string' || !/^\d{1,6}:\d{1,2}(?::\d{1,2})?$/.test(raw)) return 0
    const segments = raw.split(':').map(Number)
    if (segments.slice(1).some(n=>n>=60)) return 0
    return segments.reduce((s,t)=>s*60+t,0)
  }
  function duration(seconds) {
    const h = Math.floor(seconds/3600)
    return seconds ? (h ? h+':' : '')+pad(Math.floor(seconds/60)%60)+':'+pad(seconds%60) : ''
  }
  function views(n) {
    if (!n) return ''
    const round = v => String(Math.round(v*10)/10)
    if (n>=1e8) return round(n/1e8)+'亿'
    if (n>=1e4) return round(n/1e4)+'万'
    return String(Math.round(n))
  }
  function compact(s,limit) {
    return typeof s==='string' ? s.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,' ').replace(/\s+/g,' ').trim().slice(0,limit) : ''
  }
  function categoryFor(topic, title='') {
    const types = [
      ['鬼畜', /鬼畜|人力vocaloid|音mad|调教|全明星rap|空耳/i],
      ['游戏', /大司马|阴阳师|魔兽世界|三国杀|籽岷/],
      ['动画', /全职高手|漫展/],
      ['音乐', /周杰伦|中国有嘻哈|极乐净土|凉凉/],
      ['知识', /高考|开箱/],
      ['舞蹈', /宅舞|舞蹈|街舞|编舞|舞见|dancing festival/i],
      ['游戏', /游戏|实况|单机|手游|电竞|网游|荒岛求生|我的世界|minecraft|英雄联盟|王者荣耀|绝地求生|守望先锋|生化危机|饥荒|塞尔达|dota|lol\b|csgo|王者峡谷|植物大战僵尸|黑魂|吃鸡|GTA[0-9V]|速通|逃生2|战地1/i],
      ['音乐', /音乐|音游演奏|原创曲|歌曲|歌手|演唱|翻唱|摇滚|乐器|VOCALOID|初音|古风|洛天依|言和|钢琴|电音|remix|MV\b|单曲|演奏|合唱|吉他|唱见|民谣|作曲|歌回|伴奏/i],
      ['动画', /动画|动漫|二次元|番剧|手书|MMD|MAD|AMV|東方|东方|国创|短片·手书|漫评|泡面番|新番/i],
      ['知识', /科技|数码|人文|科普|知识|校园学习|科学|技术|教程|实验|电脑|物理|化学|数学|历史|评测|摄影器材|装机|硬件|手机测评|编程|趣味科普|天文/i],
      ['影视', /电影|剧集|影视|影评|电视剧|预告|混剪|美剧|英剧|韩剧|短剧|综艺|纪录片|镜头|片段|影视解说/],
      ['生活', /生活|美食|日常|旅行|萌宠|动物|美妆|搞笑|手工|运动|美景|美味|vlog|探店|早餐|手作/i]
    ]
    return types.find(([,re])=>re.test(topic))?.[0] || types.find(([,re])=>re.test(title))?.[0] || '生活'
  }
  function normalize(row,topic='') {
    if (!row || typeof row!=='object') return null
    const id = row.bvid ?? row.id
    const title = compact(row.title,180)
    // Never use the last edit time (senddate), an ID range, or a year from the title.
    const date = row.pubdate != null ? dateAt(row.pubdate) : row.date
    if (!validId(id) || !title || !validDate(date)) return null
    const author = compact(row.author ?? row.owner?.name,80)
    const cover = coverUrl(row.coverUrl||row.pic||row.cover)
    const value = Number(row.play ?? row.stat?.view ?? row.views)
    const views = Number.isFinite(value) && value>0 && value<1e12 ? Math.round(value) : 0
    const typical = compact(row.typename ?? row.tname,60)
    const tags = compact(row.tags || [topic,typical,row.tag].filter(Boolean).join(','),180)
    const category = categories.includes(row.category) && row.category!=='全部'
      ? row.category : categoryFor(typical || topic, title)
    const aid = Number.isSafeInteger(row.aid) && row.aid>0 ? row.aid : 0
    return { id, title, author, date, cover, category, views, duration:durationSeconds(row.duration), tags, aid }
  }
  // Compact representation used by the built-in catalog only.
  const pack = v => [v.id,v.title,v.author,v.date,v.cover.replace(/^https:\/\//,''),v.category,v.views,v.duration,v.tags,v.aid]
  function unpack([id,title,author,date,cover,category,views,duration,tags,aid]) {
    return normalize({id,title,author,date,cover:'https://'+cover,category,views,duration,tags,aid})
  }
  function unique(list) {
    const ids=new Set()
    return list.filter(v => {
      if(!v || ids.has(v.id)) return false
      ids.add(v.id)
      return true
    })
  }
  const canon = s => String(s).normalize('NFKC').toLowerCase()
  function queryText(raw) {
    const source=String(raw||'').trim()
    const link=source.match(/^(?:https?:\/\/)?(?:(?:www|m)\.)?bilibili\.com\/(?:zh-Hans\/)?video\/(BV[a-zA-Z0-9]{10})(?:[/?#]|$)/i)
    if(link) return 'BV'+link[1].slice(2)
    return source.slice(0,80)
  }
  const synonyms=[
    ['我的世界','minecraft'],['英雄联盟','league of legends'],['绝地求生','pubg'],
    ['守望先锋','overwatch'],['星露谷物语','stardew valley'],['初音未来','初音ミク','hatsune miku'],
    ['魔兽世界','world of warcraft'],['东方','東方','touhou'],['哔哩哔哩','bilibili','b站']
  ]
  const aliasMap=new Map(synonyms.flatMap(group=>group.map(key=>[key,group])))
  aliasMap.set('mc',aliasMap.get('minecraft'))
  aliasMap.set('lol',aliasMap.get('英雄联盟'))
  // The prefix is conventional, but the following ten characters are case
  // sensitive. Only accept a case-folded shortcut if it is unambiguous.
  function findBV(list,query) {
    if(!/^bv[0-9a-z]{10}$/i.test(query)) return null
    const id='BV'+query.slice(2)
    const lower=id.toLowerCase()
    let fallback=null,ambiguous=false
    for(const v of list) {
      if(!v || !v.id) continue
      if(v.id===id) return v
      if(v.id.toLowerCase()===lower) {
        if(fallback && fallback.id!==v.id) ambiguous=true
        fallback=v
      }
    }
    return ambiguous ? null : fallback
  }
  function words(raw,aliases=true) {
    const q=canon(raw).trim()
    if(!q) return []
    if(aliases && aliasMap.has(q)) return [aliasMap.get(q)]
    return (q.match(/"[^"]+"|“[^”]+”|\S+/g)||[]).map(t=>{
      const value=t.replace(/^"(.+)"$|^“(.+)”$/,(_,a,b)=>a||b)
      return aliases && aliasMap.get(value)||[value]
    })
  }
  function select(list, {year,until=year,month=0,from='',to='',keyword='',category='全部',scope='all'}) {
    const {first,last} = period({year,until,month,from,to})
    const text=queryText(keyword).normalize('NFKC')
    const q=canon(text)
    const exact=/^bv[a-z0-9]{10}$/.test(q)
    const id=exact ? findBV(list,text)?.id : ''
    if(exact && !id) return []
    const terms=words(q,scope!=='title' && scope!=='author')
    return list.filter(v=>{
      if (!v || typeof v.date!=='string' || v.date<first || v.date>last || (category!=='全部' && category!==v.category)) return false
      if (!terms.length) return true
      if (exact) return v.id===id
      const fields=scope==='author' ? [v.author] : scope==='title' ? [v.title] :
        [v.title,v.author,v.id,v.aid?'av'+v.aid:'',v.tags,v.tags?v.category:'']
      const search = canon(fields.join(' '))
      return terms.every(group=>group.some(t=>search.includes(t)))
    })
  }
  function sorted(list,order) {
    const rows = list.slice()
    if(order==='click') rows.sort((a,b)=>b.views-a.views)
    if(order==='pubdate') rows.sort((a,b)=>b.date.localeCompare(a.date))
    if(order==='oldest') rows.sort((a,b)=>a.date.localeCompare(b.date))
    if(order==='duration') rows.sort((a,b)=>a.duration-b.duration)
    if(order==='longest') rows.sort((a,b)=>b.duration-a.duration)
    if(order==='quiet') rows.sort((a,b)=>(a.views||Infinity)-(b.views||Infinity))
    return rows
  }
  function shuffled(list,avoid=new Set(),random=Math.random) {
    const a=list.slice()
    for (let i=a.length-1;i>0;i--) {
      const j=Math.floor(random()*(i+1))
      ;[a[i],a[j]]=[a[j],a[i]]
    }
    return a.filter(v=>!avoid.has(v.id)).concat(a.filter(v=>avoid.has(v.id)))
  }
  function mixYears(list) {
    const groups=new Map()
    for(const item of list){
      const year=item.date.slice(0,4)
      if(!groups.has(year)) groups.set(year,[])
      groups.get(year).push(item)
    }
    const result=[]
    for(let i=0;result.length<list.length;i++){
      for(const group of groups.values()) if(i<group.length) result.push(group[i])
    }
    return result
  }
  return { FIRST, DAY, categories, calendar, period, mixYears, dateAt, today, thisYear, validDate,
    validId, official, videoUrl, playerUrl, coverUrl, duration, views,
    categoryFor, normalize, pack, unpack, unique, queryText, findBV, canon, words, select, sorted, shuffled }
})()
if (typeof module!=='undefined' && module.exports) module.exports=TimeMachine
