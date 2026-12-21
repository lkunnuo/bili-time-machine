'use strict'
// Pure helpers shared by local browsing, the live client and automated tests.
const VideoTools = (T => {
  const pad=n=>String(n).padStart(2,'0')
  const defaults=()=>({scope:'all',creator:'',exclude:'',length:'',plays:0,status:'',exact:false})
  const lengths={'':'不限','0-300':'5 分钟内','300-600':'5–10 分钟','600-1800':'10–30 分钟',
    '1800-3600':'30–60 分钟','3600-':'1 小时以上'}
  const plays={0:'不限',10000:'1 万以上',100000:'10 万以上',1000000:'100 万以上',10000000:'1000 万以上'}
  const statuses={'':'全部','new':'未打开','opened':'打开过','saved':'已收藏','later':'稍后再看','unfinished':'未看完'}
  const scopes={all:'综合匹配',title:'只搜标题',author:'只搜 UP 主',related:'B 站相关'}
  const text=(s,n=80)=>typeof s==='string'?s.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,' ').trim().slice(0,n):''
  function readFilters(value={}) {
    const f=value || {}
    return {scope:Object.hasOwn(scopes,f.scope)?f.scope:'all',
      creator:text(f.creator),exclude:text(f.exclude,120),
      exact:f.exact===true && !!text(f.creator),
      length:Object.hasOwn(lengths,f.length)?f.length:'',
      plays:Object.hasOwn(plays,f.plays)?Number(f.plays):0,
      status:Object.hasOwn(statuses,f.status)?f.status:''}
  }
  function filter(rows,filters,library) {
    const f=readFilters(filters)
    const creator=T.canon(f.creator)
    const exclude=T.canon(f.exclude).split(/[\s,，、]+/).filter(Boolean)
    const [min,max]=f.length.split('-').map(Number)
    const ids=f.status==='unfinished'?new Set(Object.keys(library.progress).filter(id=>library.progress[id].time>0)):
      f.status?new Set((library[f.status]||library.history).map(v=>v.id)):null
    return rows.filter(v=>{
      if(creator && !(f.exact ? T.canon(v.author)===creator : T.canon(v.author).includes(creator))) return false
      if(f.length && (!v.duration || v.duration<min || (max && v.duration>=max))) return false
      if(f.plays && v.views<f.plays) return false
      if(ids && ids.has(v.id)===(f.status==='new')) return false
      if(exclude.length) {
        const hay=T.canon(v.title+'\n'+v.author)
        if(exclude.some(term=>hay.includes(term))) return false
      }
      return true
    })
  }
  function time(input) {
    const year=input.year,until=input.until??year,month=input.month??0
    const value={year,until,month,from:input.from||'',to:input.to||''}
    const {first}=T.period(value)
    if(first>T.today()) throw RangeError('还没有到这个月份，请换一个时间')
    return value
  }
  function dates(from,to) {
    if(!T.validDate(from)||!T.validDate(to)) throw RangeError('请选择 2009 年至今天之间的有效日期')
    return time({year:+from.slice(0,4),until:+to.slice(0,4),from,to})
  }
  function stamp(s) {
    if(s.from) return s.from+(s.from===s.to?'':' 至 '+s.to)
    return String(s.year)+(s.until && s.until!==s.year?'–'+s.until:'')+' 年'+(s.month?' '+s.month+' 月':'')
  }
  function shortTime(s){
    if(s.from) return s.from===s.to?s.from.slice(5):'指定日期'
    return s.month?s.year+'.'+pad(s.month):String(s.year)+(s.until && s.until!==s.year?'–'+s.until:'')
  }
  const dateToken='20\\d{2}(?:[-./]\\d{1,2}[-./]\\d{1,2}(?!\\d)|年\\d{1,2}月\\d{1,2}日)'
  const wholeDate=new RegExp('^('+dateToken+')(?:\\s*(?:~|～|至|到|—|–|-|\\.\\.)\\s*('+dateToken+'))?')
  const normDate=value=>{
    const [y,m,d]=value.match(/\d+/g)
    return y+'-'+pad(m)+'-'+pad(d)
  }
  function leadingTime(s){
    let match=s.match(wholeDate)
    if(match){
      const from=normDate(match[1])
      return [match[0],dates(from,match[2]?normDate(match[2]):from)]
    }
    match=s.match(/^(20\d{2})(?:年|[./-])(\d{1,2})月?\s*(?:-|–|—|~|～|至|到|\.\.)\s*(?:(20\d{2})(?:年|[./-]))?(\d{1,2})月?(?!\d)/)
    if(match){
      const a=T.calendar(+match[1],+match[2])
      const b=T.calendar(+(match[3]||match[1]),+match[4])
      if(!+match[2] || !+match[4]) throw RangeError('月份应当介于 1 和 12 之间')
      const end=T.dateAt(b.end)
      return [match[0],dates(T.dateAt(a.begin),end>T.today()?T.today():end)]
    }
    match=s.match(/^(20\d{2})年?\s*(?:-|–|—|~|～|至|到|\.\.)\s*(20\d{2})年?/)
    if(match) return [match[0],time({year:+match[1],until:+match[2]})]
    match=s.match(/^(20\d{2}|\d{2})年\s*(?:(\d{1,2})月)?/)
    if(match){
      if(match[2] && !+match[2]) throw RangeError('月份应当介于 1 和 12 之间')
      return [match[0],time({year:match[1].length===2?2000+Number(match[1]):+match[1],month:Number(match[2]||0)})]
    }
    match=s.match(/^(20\d{2})(?:[./-](\d{1,2}))?(?=$|\s)/)
    if(match && +match[1]>=T.FIRST && +match[1]<=T.thisYear()){
      if(match[2] && !+match[2]) throw RangeError('月份应当介于 1 和 12 之间')
      return [match[0],time({year:+match[1],month:Number(match[2]||0)})]
    }
    return null
  }
  // A plain number embedded in a title (e.g. 赛博朋克2077) is never a time filter.
  // Quotation marks let readers search for text such as “2017年” literally.
  function parse(raw){
    const value=text(raw,500)
    let q=value.trim(),period=null,scope='',exclude='',creator=''
    if(!q) return {keyword:'',period,scope,exclude,creator}
    const url=T.queryText(q)
    if(T.validId(url)) return {keyword:url,period,scope,exclude,creator}
    const head=q.replace(/^(?:只看|年份[:：]|year:)\s*/i,'')
    const prefix=leadingTime(head)
    if(prefix) {
      period=prefix[1]
      q=head.slice(prefix[0].length).replace(/^\s*的?\s*/,'')
    }else {
      const tail=q.match(/^(.*?)\s+((?:20\d{2}|\d{2}年)\S*)$/) || q.match(/^(.+?)(20\d{2}年(?:\d{1,2}月)?)$/)
      if(tail){
        const token=leadingTime(tail[2])
        if(token && token[0]===tail[2]) {period=token[1];q=tail[1]}
      }
    }
    if(/^(?:标题[:：]|title:)/i.test(q)){scope='title';q=q.replace(/^(?:标题[:：]|title:)\s*/i,'')}
    if(/^(?:UP主?[:：]|作者[:：]|author:)/i.test(q)){scope='author';q=q.replace(/^(?:UP主?[:：]|作者[:：]|author:)\s*/i,'')}
    const all=q.match(/"[^"]+"|“[^”]+”|\S+/g)||[]
    const terms=all.filter(t=>{
      if(t.length>1 && t.startsWith('-')){exclude+=(exclude?' ':'')+t.slice(1);return false}
      if(t.length>1 && /^[@＠]/.test(t)){creator=t.slice(1);return false}
      return true
    })
    const unchanged=terms.length===all.length
    if(creator && !terms.length) {terms.push(creator);creator='';scope='author'}
    return {keyword:T.queryText(unchanged?q:terms.join(' ')),period,scope,creator:text(creator),exclude:text(exclude,120)}
  }
  const queryForSite=q=>T.queryText(q).replace(/["“”]/g,'').trim()||T.queryText(q)
  function toSeconds(input){
    const s=String(input).trim()
    if(!s) return 0
    if(/^\d{1,7}$/.test(s)) return Number(s)
    if(!/^\d{1,4}:[0-5]?\d(?::[0-5]?\d)?$/.test(s)) throw RangeError('请填秒数或 02:30 这样的时间')
    const n=s.split(':').reduce((p,v)=>p*60+Number(v),0)
    if(n>=1e7) throw RangeError('时间太长了')
    return n
  }
  function link(v,part=1,start=0){
    const url=new URL(T.videoUrl(v.id))
    if(part>1) url.searchParams.set('p',part)
    if(start>0) url.searchParams.set('t',Math.floor(start))
    return url.href
  }
  function csv(rows) {
    const field=value=>{
      let s=String(value??'').replace(/[\r\n]+/g,' ')
      if(/^\s*[=+@-]/.test(s)) s="'"+s
      return '"'+s.replaceAll('"','""')+'"'
    }
    const lines=[['投稿日期','标题','UP 主','BV 号','分类','时长','播放量（约）','原站链接']]
    for(const v of rows) lines.push([v.date,v.title,v.author,v.id,v.category,T.duration(v.duration),v.views||'',T.videoUrl(v.id)])
    return lines.map(line=>line.map(field).join(',')).join('\r\n')+'\r\n'
  }
  return {text,defaults,readFilters,filter,lengths,plays,statuses,scopes,time,dates,stamp,shortTime,parse,queryForSite,toSeconds,link,csv}
})(typeof module!=='undefined' && module.exports ? require('./core.js'):TimeMachine)
if(typeof module!=='undefined' && module.exports) module.exports=VideoTools
