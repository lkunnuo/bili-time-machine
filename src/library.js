'use strict'
const VideoLibrary = ((T,F)=>{
  const limits={history:200,saved:5000,later:2000,pins:80,recent:20,folders:100}
  const array=v=>Array.isArray(v)?v:[]
  const bounded=(n,max)=>Number.isSafeInteger(n) && n>0 && n<=max
  function playback(input) {
    const obj=input||{}
    return {autoplay:obj.autoplay!==false,muted:obj.muted===true,danmaku:obj.danmaku!==false,
      history:obj.history!==false,resume:obj.resume!==false && obj.history!==false,next:obj.next===true}
  }
  function search(input){
    try {
      const keyword=F.text(input.keyword)
      if(!keyword) return null
      return {keyword,...F.time(input),filters:F.readFilters(input.filters),
        category:T.categories.includes(input.category)?input.category:'全部',
        order:['click','pubdate','oldest','duration','longest','quiet','random'].includes(input.order)?input.order:'default'}
    } catch {return null}
  }
  function key(q){return JSON.stringify(search(q))}
  function distinct(values,identity,limit){
    const seen=new Set()
    const rows=[]
    for(const v of values) {
      if(!v) continue
      const id=identity(v)
      if(seen.has(id)) continue
      seen.add(id)
      rows.push(v)
      if(rows.length>=limit) break
    }
    return rows
  }
  function make(index) {
    function clean(value) {
      const v=T.normalize(value)
      if(!v) return null
      const existing=index.get(v.id)
      return existing ? (existing.date===v.date ? existing:null) : v
    }
    function read(data) {
      const result={}
      for(const name of ['saved','later','history']){
        result[name]=T.unique(array(data[name]).slice(0,limits[name]).map(clean))
      }
      for(const name of ['pins','recent']){
        result[name]=distinct(array(data[name]).slice(0,limits[name]).map(search),key,limits[name])
      }
      const ids=new Set(result.saved.map(v=>v.id))
      const names=new Set()
      result.folders=[]
      let total=0
      for(const row of array(data.folders).slice(0,limits.folders)){
        const name=F.text(row?.name,32)
        if(!name || names.has(name)) continue
        names.add(name)
        const kept=[...new Set(array(row.ids).filter(id=>ids.has(id)))]
        if(total+kept.length>30000) throw Error('片单中的条目过多')
        total+=kept.length
        result.folders.push({name,ids:kept})
      }
      result.progress={}
      for(const {id} of result.history){
        const p=data.progress?.[id]
        if(!p || !bounded(p.part,10000) || !bounded(p.time,9999999)) continue
        const length=bounded(p.length,9999999)?p.length:0
        if(length && p.time>=length) continue
        result.progress[id]={part:p.part,time:p.time,length}
      }
      return result
    }
    function backup(data){
      return JSON.stringify({format:'bili-years',version:2,date:T.today(),...read(data)})
    }
    function merge(current,source){
      let data
      try {data=JSON.parse(source.replace(/^\uFEFF/,''))} catch{throw Error('无法读取 JSON，请选择时光机导出的备份')}
      if(!data || data.format!=='bili-years' || data.version!==2 ||
        !Object.keys(limits).every(k=>Array.isArray(data[k]) && data[k].length<=limits[k]))
        throw Error('请使用时光机 2.0 或 3.0 导出的有效备份')
      const a=read(current),b=read(data)
      const gain={}
      const result={}
      for(const k of ['saved','later','history','pins','recent']){
        const rows=a[k].concat(b[k])
        const combined=(k==='recent'||k==='pins')?distinct(rows,key,limits[k]+1):T.unique(rows)
        if(combined.length>limits[k] && !['history','recent'].includes(k))
          throw Error('合并后超出本机容量，请先精简对应的片单或收藏')
        result[k]=combined.slice(0,limits[k])
        gain[k]=result[k].length-a[k].length
      }
      result.progress={...b.progress,...a.progress}
      result.folders=a.folders
      for(const other of b.folders){
        const known=result.folders.find(row=>row.name===other.name)
        if(known) known.ids=[...new Set([...known.ids,...other.ids])]
        else result.folders.push(other)
      }
      if(result.folders.length>limits.folders) throw Error('合并后片单超过 100 个')
      gain.folders=result.folders.length-array(current.folders).length
      return {gain,result:read(result)}
    }
    return {clean,read,merge,backup}
  }
  return {limits,playback,search,key,distinct,make}
})(typeof module!=='undefined' && module.exports?require('./core.js'):TimeMachine,
   typeof module!=='undefined' && module.exports?require('./features.js'):VideoTools)
if(typeof module!=='undefined' && module.exports) module.exports=VideoLibrary
