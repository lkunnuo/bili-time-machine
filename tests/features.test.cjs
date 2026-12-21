'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const T=require('../src/core.js')
const F=require('../src/features.js')
const L=require('../src/library.js')
const all=require('../src/catalog.json').map(T.unpack)
test('human search forms keep keyword and period separate',()=>{
  for(const value of ['只看17年的鬼畜','2017年鬼畜','17年 鬼畜','2017 鬼畜','鬼畜 2017','鬼畜2017年','year:2017 鬼畜']){
    const q=F.parse(value)
    assert.equal(q.keyword,'鬼畜',value)
    assert.deepEqual(q.period,F.time({year:2017}))
  }
  for(const value of ['赛博朋克2077','2077 游戏','B站十周年','“2017年”','2017拜年祭','17 岁']){
    const q=F.parse(value)
    assert.equal(q.keyword,value)
    assert.equal(q.period,null)
  }
  const year=T.period(F.parse('2015-2017 鬼畜').period)
  assert.equal(year.first,'2015-01-01')
  assert.equal(year.last,'2017-12-31')
  for(const value of ['2017-02-29 鬼畜','17年13月 鬼畜','2017年0月 鬼畜','2017-2014 鬼畜','2008年 鬼畜']) assert.throws(()=>F.parse(value))
  assert.equal(F.parse('2017年 @老番茄').scope,'author')
  assert.equal(F.parse('2017年 标题：我的世界').scope,'title')
  const q=F.parse('2017年3月 我的世界 @籽岷 -合集 -剪辑')
  assert.equal(q.creator,'籽岷')
  assert.equal(q.exclude,'合集 剪辑')
  assert.equal(q.keyword,'我的世界')
  assert.equal(q.period.month,3)
})
test('UTC+8 day, month and custom inclusive intervals work from links to local records',()=>{
  for(const [input,first,last] of [
    ['2017-02-10 拜年祭','2017-02-10','2017-02-10'],
    ['2017年2月10日 拜年祭','2017-02-10','2017-02-10'],
    ['2017.02.10~2017.03.02 拜年祭','2017-02-10','2017-03-02'],
    ['2017年3月到6月 测试','2017-03-01','2017-06-30'],
    ['2017年3月~2018年5月 测试','2017-03-01','2018-05-31'],
    ['2016-02 电影','2016-02-01','2016-02-29'],
    ['2016-12-30至2017-01-01 跨年','2016-12-30','2017-01-01']
  ]){
    const q=F.parse(input)
    const period=T.period(q.period)
    assert.equal(period.first,first)
    assert.equal(period.last,last)
    const url=new URL(T.official({...q.period,keyword:q.keyword,page:3}))
    assert.equal(url.searchParams.get('keyword'),q.keyword)
    assert.equal(+url.searchParams.get('pubtime_begin_s'),Date.parse(first+'T00:00:00+08:00')/1000)
    assert.equal(+url.searchParams.get('pubtime_end_s'),Date.parse(last+'T23:59:59+08:00')/1000)
    const ids=T.select(all,q.period).map(v=>v.id)
    assert.deepEqual(ids,all.filter(v=>v.date>=first && v.date<=last).map(v=>v.id))
  }
  assert.throws(()=>F.dates('2017-02-28','2017-02-01'))
  assert.throws(()=>F.dates('2017-12-31','2018-02-29'))
  assert.throws(()=>T.period({year:2017,from:'2017-12-31',to:'2018-01-01'}))
})
test('scope, uploader, exclusion, duration, minimum plays and viewed status intersect',()=>{
  const q=F.parse('2017年 我的世界 @籽岷 -合集')
  const target=F.filter(T.select(all,{...q.period,keyword:q.keyword}),q,{})
  assert.ok(target.length>1)
  assert.ok(target.every(v=>v.date.startsWith('2017-') && v.author.includes('籽岷') && !v.title.includes('合集')))
  const rows=[299,300,599,600,1799,1800,3599,3600].map((duration,i)=>({...target[0],duration,id:String(i),views:10000*i}))
  assert.deepEqual(F.filter(rows,{length:'300-600',plays:10000},{}).map(v=>v.duration),[300,599])
  assert.deepEqual(F.filter(rows,{length:'3600-'},{}).map(v=>v.duration),[3600])
  assert.equal(F.filter(rows,{status:'new'},{history:rows.slice(0,3)}).length,5)
  assert.equal(F.filter(rows,{status:'opened'},{history:rows.slice(0,3)}).length,3)
  assert.equal(F.filter(rows,{status:'unfinished'},{progress:{0:{time:60}}}).length,1)
  const uploaders=T.select(all,{year:2017,keyword:'老番茄',scope:'author'})
  assert.ok(uploaders.length && uploaders.every(v=>v.author.includes('老番茄')))
  const local=T.select(all,{year:2017,keyword:'鬼畜',scope:'title'})
  assert.ok(local.length && local.every(v=>v.title.includes('鬼畜')))
})
test('backup round-trip validates IDs, dates, progress, safe origins and named folder members',()=>{
  const library=L.make(new Map(all.map(v=>[v.id,v])))
  const [a,b]=T.select(all,{year:2017})
  const snap=L.search({year:2017,keyword:'鬼畜',filters:{scope:'title'}})
  const state=library.read({history:[a],progress:{[a.id]:{time:59,part:1,length:200}},saved:[a,b],later:[b],
    folders:[{name:'2017 的歌',ids:[a.id,b.id]}],pins:[snap],recent:[snap]})
  const raw=library.backup(state)
  assert.deepEqual(library.merge(library.read({}),raw).result,state)
  assert.deepEqual(library.merge(state,raw).result,state)
  const changed=JSON.parse(raw)
  changed.saved[0].date='2018-03-01'
  changed.saved[1].cover='https://outside.invalid/x.jpg'
  changed.history.push({title:'unknown',id:'BV1234567890'})
  const copy=library.merge(library.read({}),JSON.stringify(changed)).result
  assert.deepEqual(copy.saved,[b])
  assert.deepEqual(copy.folders[0].ids,[b.id])
  assert.equal(copy.history.length,1)
  for(const value of ['{}','[]','bad','{"format":"bili-years","version":9}']) assert.throws(()=>library.merge(state,value))
})
test('CSV neutralizes formula-like fields and media URLs accept only bounded parameters',()=>{
  const row={...all[0],title:'=1+1,"hey"',author:'@user'}
  const data=F.csv([row])
  assert.ok(data.includes("\"'=1+1,\"\"hey\"\"\""))
  assert.ok(data.includes("\"'@user\""))
  assert.equal(F.toSeconds('2:03'),123)
  assert.equal(F.toSeconds('1:10:30'),4230)
  assert.throws(()=>F.toSeconds('1:66'))
  const src=new URL(T.playerUrl(row.id,{part:2,start:123,muted:true,danmaku:false,autoplay:false}))
  for(const [key,value] of [['p','2'],['t','123'],['muted','1'],['danmaku','0'],['autoplay','0']])
    assert.equal(src.searchParams.get(key),value)
})
