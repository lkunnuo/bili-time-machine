'use strict'
const YearSearch=(()=>{
  const T=TimeMachine,F=VideoTools
  const choices={all:'标题或 UP 主',title:'只搜标题',author:'只搜 UP 主',related:'只限日期'}
  function fill(year,month,scope){
    for(let y=T.thisYear();y>=T.FIRST;y--) year.add(new Option(y+' 年',String(y)))
    year.value='2017'
    month.add(new Option('全部月份','0'))
    for(let i=1;i<=12;i++) month.add(new Option(i+' 月',String(i)))
    for(const [v,k] of Object.entries(choices)) scope.add(new Option(k,v))
    year.onchange=()=>{
      month.options[0].text='全部月份'
      for(const o of month.options) o.disabled=+year.value===T.thisYear() && +o.value>+T.today().slice(5,7)
      if(month.selectedOptions[0]?.disabled) month.value='0'
    }
  }
  function build(raw,year,month,scope,order,keep){
    const parsed=F.parse(raw)
    if(!parsed.keyword) throw Error('请输入关键词或 UP 主昵称')
    const time=parsed.period || keep || F.time({year:Number(year),month:Number(month)})
    const url=new URL(T.official({...time,keyword:F.queryForSite(parsed.keyword),order}))
    const hash=new URLSearchParams({bty:parsed.scope||scope})
    if(parsed.exclude) hash.set('exclude',parsed.exclude)
    if(parsed.creator) hash.set('creator',parsed.creator)
    url.hash=hash
    return {url:url.href,time,scope:parsed.scope||scope}
  }
  function period(q){
    const start=Number(q.get('pubtime_begin_s')),end=Number(q.get('pubtime_end_s'))
    const from=T.dateAt(start),to=T.dateAt(end)
    if(!T.validDate(from) || !T.validDate(to) || from>to) return null
    return F.dates(from,to)
  }
  function label(range) {
    const {first,last}=T.period(range)
    const y=+first.slice(0,4)
    const month=+first.slice(5,7)
    const bounds=m=>{const b=T.calendar(y,m);return T.dateAt(b.begin)===first && (T.dateAt(b.end)===last || last===T.today() && T.dateAt(b.end)>last)}
    if(bounds(0)) return y+' 年'
    if(bounds(month)) return y+' 年 '+month+' 月'
    return F.stamp(range)
  }
  return {choices,fill,build,period,label}
})()
