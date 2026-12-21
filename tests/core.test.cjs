'use strict'
const {test} = require('node:test')
const assert = require('node:assert/strict')
const T = require('../src/core.js')
const data = require('../src/catalog.json').map(T.unpack)
test('China Standard Time is independent of host timezone and checks seconds at either end',()=>{
  assert.deepEqual(T.calendar(2017),{begin:1483200000,end:1514735999,prefix:'2017'})
  const days=[1483199999,1483200000,1514735999,1514736000].map(T.dateAt)
  assert.deepEqual(days,['2016-12-31','2017-01-01','2017-12-31','2018-01-01'])
  assert.equal(T.select(days.map(date=>({date})), {year:2017}).length,2)
  assert.equal(T.dateAt(1483200000000),'')
  assert.equal(T.validDate('2017-02-29'),false)
  assert.equal(T.validDate('2024-02-29'),true)
})
test('calendar months partition every year without gaps or overlaps',()=>{
  for(let y=T.FIRST;y<=T.thisYear();y++){
    const year=T.calendar(y)
    let last=year.begin-1
    for(let month=1;month<=12;month++){
      const {begin,end,prefix}=T.calendar(y,month)
      assert.equal(begin,last+1)
      assert.equal(T.dateAt(begin),prefix+'-01')
      assert.equal(T.dateAt(end).slice(0,7),prefix)
      last=end
    }
    assert.equal(last,year.end)
  }
  const leap=T.calendar(2016,2)
  assert.equal(leap.end+1-leap.begin,29*T.DAY)
  assert.throws(()=>T.calendar(2008))
  assert.throws(()=>T.calendar(2017,13))
  assert.throws(()=>T.calendar(2017,0.5))
})
test('a title or edit date is never an upload date',()=>{
  const base={bvid:'BV1Sx41117dD',title:'2017拜年祭',senddate:1483200000}
  assert.equal(T.normalize(base),null)
  assert.equal(T.normalize({...base,date:'2017-04-31'}),null)
  const a=T.normalize({...base,pubdate:1514736000})
  assert.equal(T.select([a],{year:2017}).length,0)
  assert.equal(T.select([a],{year:2018}).length,1)
  assert.equal(T.normalize({...base,pubdate:0,date:'2017-01-01'}),null)
})
test('a date range stops at the last second of the chosen end year',()=>{
  const range={year:2015,until:2017}
  const p=T.period(range)
  assert.equal(p.first,'2015-01-01')
  assert.equal(p.last,'2017-12-31')
  const url=new URL(T.official({...range,keyword:'音乐'}))
  assert.equal(Number(url.searchParams.get('pubtime_begin_s')),T.calendar(2015).begin)
  assert.equal(Number(url.searchParams.get('pubtime_end_s')),T.calendar(2017).end)
  const selected=T.select(data,range)
  assert.ok(selected.every(v=>v.date>=p.first && v.date<=p.last))
  assert.equal(T.mixYears(selected).length,selected.length)
  assert.deepEqual(T.mixYears(selected).slice(0,3).map(v=>+v.date.slice(0,4)),[2015,2016,2017])
  assert.throws(()=>T.period({year:2018,until:2017}))
  assert.throws(()=>T.period({...range,month:6}))
})
test('only known Bilibili destinations and validated BV IDs can be opened',()=>{
  const keyword='A&B = “猫” #?x'
  const url=new URL(T.official({year:2017,month:12,keyword,page:2,order:'click'}))
  assert.equal(url.origin,'https://search.bilibili.com')
  assert.equal(url.searchParams.get('keyword'),keyword)
  assert.equal(url.searchParams.get('pubtime_end_s'),'1514735999')
  assert.equal(url.searchParams.get('page'),'2')
  assert.equal(url.searchParams.get('o'),'42')
  assert.throws(()=>T.official({year:2017,keyword:''}))
  assert.throws(()=>T.playerUrl('javascript:alert(1)'))
  assert.throws(()=>T.videoUrl('BV1Sx41117dD?extra'))
  assert.equal(T.coverUrl('https://i0.hdslb.com.example.net/a.jpg'),'')
  assert.equal(T.coverUrl('//i0.hdslb.com/bfs/a.jpg@720w_1c.webp'),'https://i0.hdslb.com/bfs/a.jpg')
})
test('the original Bilibili URL and game aliases respect the year filter',()=>{
  const sample='https://www.bilibili.com/video/BV1Sx41117dD/?spm_id_from=somewhere'
  assert.equal(T.queryText(sample),'BV1Sx41117dD')
  assert.equal(T.select(data,{year:2017,keyword:sample}).length,1)
  assert.equal(T.select(data,{year:2018,keyword:sample}).length,0)
  const direct=T.select(data,{year:2017,keyword:'我的世界'})
  assert.ok(direct.length>=10)
  assert.deepEqual(direct,T.select(data,{year:2017,keyword:'Minecraft'}))
  assert.deepEqual(direct,T.select(data,{year:2017,keyword:'mc'}))
})
test('case-sensitive BV identifiers stay distinct across years and within a year',()=>{
  for(const id of ['BV1xx411c7Dm','BV1xx411c7dm','BV1xx411c7mu','BV1xx411c7mU']){
    const item=T.findBV(data,id)
    assert.equal(item.id,id)
    assert.deepEqual(T.select(data,{year:2009,until:2012,keyword:id}),[item])
  }
  assert.deepEqual(T.select(data,{year:2012,keyword:'BV1xx411c7mU'}),[])
  assert.deepEqual(T.select(data,{year:2009,keyword:'BV1xx411c7mu'}),[])
  assert.deepEqual(T.select(data,{year:2009,keyword:'BV1XX411C7DM'}),[])
  assert.equal(T.findBV(data,'bv1sx411k7ug').id,'BV1sx411k7ug')
})
test('stored catalog has distinct dates and identifiers suitable for each view',()=>{
  assert.ok(data.length>0)
  assert.ok(data.every(v=>v && v.id && v.cover && T.validDate(v.date)))
  assert.equal(T.unique(data).length,data.length)
  for(const row of data) assert.deepEqual(T.unpack(T.pack(row)),row)
  const year=T.select(data,{year:2017})
  assert.equal(new Set(year.map(v=>v.date.slice(5,7))).size,12)
  assert.ok(T.select(data,{year:2017,category:'音乐',keyword:'达拉崩吧'}).length)
  assert.ok(T.select(data,{year:2017,keyword:'三无 病名为爱'}).length)
  assert.equal(T.select(data,{year:2017,keyword:'bv1sx411k7ug'}).length,1)
  assert.ok(T.select(data,{year:2017,month:3,category:'音乐'}).every(v=>v.category==='音乐' && v.date.startsWith('2017-03')))
  assert.equal(T.duration(3601),'1:00:01')
  const avoid=new Set(year.slice(0,20).map(v=>v.id))
  const mixed=T.shuffled(year,avoid)
  assert.ok(!mixed.slice(0,20).some(v=>avoid.has(v.id)))
  assert.equal(mixed.length,year.length)
})
