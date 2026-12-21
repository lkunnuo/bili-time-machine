'use strict'
;(() => {
  const T=TimeMachine
  const F=VideoTools
  const L=VideoLibrary
  const $=id=>document.getElementById(id)
  const desktop=location.hostname==='bili-years.invalid' && window.chrome?.webview
  const native=desktop
  const DB='bili-years.1.'
  const prefs = {
    get(key,fallback) {
      try { return JSON.parse(localStorage.getItem(DB+key)) ?? fallback }
      catch { return fallback }
    },
    set(key,value) {
      try { localStorage.setItem(DB+key,JSON.stringify(value)); return true }
      catch { return false }
    }
  }
  const libraryKeys=[...Object.keys(L.limits),'progress']
  function readLibrary(){
    try {return store.read(Object.fromEntries(libraryKeys.map(k=>[k,prefs.get(k,null)])))}
    catch {return store.read({})}
  }
  const node=(name,cls,txt)=>{
    const el=document.createElement(name)
    if(cls) el.className=cls
    if(txt!=null) el.textContent=txt
    return el
  }
  function icon(name){
    const ns='http://www.w3.org/2000/svg'
    const svg=document.createElementNS(ns,'svg')
    const use=document.createElementNS(ns,'use')
    svg.setAttribute('class','ico')
    svg.setAttribute('aria-hidden','true')
    use.setAttribute('href','#i-'+name)
    svg.append(use)
    return svg
  }
  function link(cls,url,txt){
    const el=node('a',cls,txt)
    el.href=url
    el.target='_blank'
    el.rel='noopener noreferrer'
    return el
  }
  const button=(cls,txt,click)=>{
    const b=node('button',cls,txt)
    b.type='button'
    b.addEventListener('click',click)
    return b
  }
  const pressed=(b,value)=>b.setAttribute('aria-pressed',String(value))
  const pastYears = Array.from({length:T.thisYear()-T.FIRST+1},(_,i)=>i+T.FIRST)
  const initial=prefs.get('year',2017)
  const firstYear=pastYears.includes(initial)?initial:2017
  const endYear=prefs.get('until',firstYear)
  const catalog=T.unique(JSON.parse($('catalog').textContent).map(T.unpack))
  const indexById=new Map(catalog.map(v=>[v.id,v]))
  const store=L.make(indexById)
  let initialTime=F.time({year:firstYear,until:pastYears.includes(endYear)&&endYear>=firstYear?endYear:firstYear})
  try {initialTime=F.time(prefs.get('time',initialTime))}catch{}
  // A short in-memory cache uses the entire URL (including period and page)
  // as its key. Switching years never reuses a different year's results.
  const searchCache=new Map()
  const previews=JSON.parse($('previews').textContent)
  $('catalog').remove()
  $('previews').remove()
  const state={
    ...initialTime,category:'全部',view:'home',keyword:'',order:'default',
    items:[],shown:0,...readLibrary(),queue:[],watching:-1,folder:'',filters:F.defaults(),
    player:L.playback(prefs.get('player',{})),recordSearch:prefs.get('record-search',true)!==false,
    layout:prefs.get('layout','grid')==='list'?'list':'grid',
    source:native && prefs.get('live-enabled',true)!==false?'both':'local',
    remote:[],pending:false,more:false,page:0,seq:0,remoteOrder:'totalrank',error:'',warning:'',seen:new Set()
  }
  const size=()=>state.layout==='list'?12:Number.parseInt(getComputedStyle(document.documentElement).getPropertyValue('--cols'),10)*4
  const multi=()=>state.until>state.year
  const yearsText=()=>multi()?state.year+'–'+state.until:String(state.year)
  const fixedTime=()=>F.stamp(state)
  const period=()=>F.time(state)
  const personal=()=>['saved','history','later'].includes(state.view)
  const quickView=id=>id==='later'?'watchlist':id
  const isSaved=id=>state.saved.some(v=>v.id===id)
  const isLater=id=>state.later.some(v=>v.id===id)
  const noMotion=matchMedia('(prefers-reduced-motion:reduce)')
  let toastHandle,requestTimeout
  const toastEl=$('toast')
  function toast(message){
    clearTimeout(toastHandle)
    ;(document.querySelector('dialog:modal:last-of-type')||Array.from(document.querySelectorAll('dialog[open]')).at(-1)||document.body).append(toastEl)
    toastEl.textContent=message
    toastEl.hidden=false
    toastHandle=setTimeout(()=>{toastEl.hidden=true},2400)
  }
  function setTheme(dark){
    document.documentElement.classList.toggle('dark',dark)
    $('theme').title=dark?'浅色模式':'深色模式'
    $('theme').setAttribute('aria-label',$('theme').title)
    $('theme').replaceChildren(icon(dark?'sun':'moon'),node('span','',dark?'日间':'夜间'))
    document.querySelector('meta[name=theme-color]').content=dark?'#131520':'#ffffff'
  }
  setTheme(prefs.get('dark',false)===true)
  $('theme').onclick=()=>{
    const dark=!document.documentElement.classList.contains('dark')
    setTheme(dark)
    prefs.set('dark',dark)
  }
  function drawYear(){
    $('year-accessible').textContent=yearsText()
    $('year-button').classList.toggle('range',multi())
    $('year-button').setAttribute('aria-label','当前 '+yearsText()+' 年，选择投稿年份')
    $('month-label').textContent=state.from?'指定日期':multi()?'调整年份':state.month?state.month+' 月':'全部月份'
    $('month-button').setAttribute('aria-label',multi()||state.from?'调整投稿时间':'选择月份，当前'+$('month-label').textContent)
    $('when-label').textContent=F.shortTime(state)
    $('when').title='只搜 '+fixedTime()+'的投稿，点击更改'
    $('when').setAttribute('aria-label',$('when').title)
    $('lock-label').textContent='只看 '+fixedTime()
    $('filter-date').textContent=fixedTime()
    $('track-prev').disabled=$('earlier').disabled=state.year===T.FIRST
    $('track-next').disabled=$('later').disabled=state.until===T.thisYear()
    $('clear-history').lastChild.nodeValue=multi()||state.from||state.month?'清空区间记录':'清空本年记录'
    $('reset').textContent=multi()?'回到区间精选':'回到当年精选'
    fieldHint()
    document.title='B站时光机 · '+fixedTime()
    for(const b of $('year-track').children) {
      const y=Number(b.dataset.year)
      pressed(b,y===state.year || y===state.until)
      b.classList.toggle('inner',y>state.year && y<state.until)
    }
  }
  function fieldHint(){
    const w=$('keyword').clientWidth
    $('keyword').placeholder=w<110?'搜视频':w<160?'搜视频、UP 主':w<310?'关键词、UP 主或 BV 号':'搜关键词、UP 主、BV 号，或试试「17年 鬼畜」'
  }
  function centerElement(view,active,smooth){
    if(!active) return
    const left=view.scrollLeft+active.getBoundingClientRect().left-view.getBoundingClientRect().left-(view.clientWidth-active.offsetWidth)/2
    view.scrollTo({left,behavior:smooth && !noMotion.matches?'smooth':'instant'})
  }
  function centerYear(smooth=true){
    const track=$('year-track')
    if(!track.clientWidth) return
    // A whole, odd number of visible stops keeps the active year centered
    // without clipping half a label at either edge of a small screen.
    let n=Math.max(3,Math.floor(track.clientWidth/(innerWidth<550?48:54)))
    n=n>=pastYears.length?pastYears.length:n%2?n:n-1
    track.style.setProperty('--visible',n)
    centerElement(track,track.querySelector('[data-year="'+Math.floor((state.year+state.until)/2)+'"]'),smooth)
  }
  function setPeriod(input,refresh=true){
    const value=F.time(input)
    Object.assign(state,value)
    prefs.set('year',value.year)
    prefs.set('until',value.until)
    prefs.set('time',value)
    drawYear()
    centerYear()
    $('suggest').hidden=true
    if(refresh) restart()
  }
  function changeTime(year,month=0,until=year){
    if(!pastYears.includes(year)||!pastYears.includes(until)||until<year) return
    if (year===T.thisYear() && month>+T.today().slice(5,7)) month=0
    if(year===state.year && month===state.month && until===state.until && !state.from) return
    setPeriod({year,month,until})
  }
  let returnToSearch=false
  function choose(kind){
    const month=kind==='month'
    returnToSearch=kind==='search'
    $('suggest').hidden=true
    $('time-error').hidden=true
    $('range-picker').hidden=month
    $('from-year').value=state.year
    $('to-year').value=state.until
    $('chooser-title').textContent=month?state.year+' 年 · 选择月份':returnToSearch?'只搜索这些时间的投稿':'选择投稿年份'
    const span=T.period(state)
    $('from-date').max=$('to-date').max=T.today()
    $('from-date').value=span.first
    $('to-date').value=span.last>T.today()?T.today():span.last
    $('same-day').textContent=state.year+' 年的今天'
    const values=month ? Array.from({length:13},(_,i)=>i) : pastYears
    $('choices').replaceChildren(...values.map(value=>{
      const text=month?(value?value+' 月':'全部月份'):String(value)
      const b=button(month && !value?'full':'',text,()=>{
        $('chooser').close()
        month?changeTime(state.year,value):changeTime(value)
      })
      pressed(b,month?value===state.month:value>=state.year&&value<=state.until)
      b.disabled=month && state.year===T.thisYear() && value>+T.today().slice(5,7)
      return b
    }))
    $('month-chart').hidden=!month
    if(month){
      const counts=Array(12).fill(0)
      for(const v of T.select(catalog,{year:state.year})) counts[+v.date.slice(5,7)-1]++
      $('month-chart').replaceChildren(node('span','minor','每月收录数'))
      for(const [i,n] of counts.entries()){
        const b=button('bar','',()=>{changeTime(state.year,i+1);$('chooser').close()})
        b.title=(i+1)+' 月 · '+n+' 条'
        b.setAttribute('aria-label',b.title)
        b.disabled=$('choices').children[i+1].disabled
        b.style.setProperty('--h',(100*n/Math.max(1,...counts))+'%')
        pressed(b,state.month===i+1)
        $('month-chart').append(b)
      }
    }
    $('chooser').showModal()
    $('choices').querySelector('[aria-pressed=true]')?.focus({preventScroll:true})
  }
  for(const y of pastYears){
    const b=button('year-stop',y,()=>changeTime(y))
    b.dataset.year=y
    b.setAttribute('aria-label','只看 '+y+' 年')
    $('year-track').append(b)
    for (const select of [$('from-year'),$('to-year')]) select.append(new Option(y,y))
  }
  $('from-year').onchange=()=>{if(+$('from-year').value>+$('to-year').value) $('to-year').value=$('from-year').value}
  $('to-year').onchange=()=>{if(+$('to-year').value<+$('from-year').value) $('from-year').value=$('to-year').value}
  $('apply-years').onclick=()=>{
    $('chooser').close()
    changeTime(+$('from-year').value,0,+$('to-year').value)
  }
  $('year-button').onclick=$('lock-label').onclick=$('filter-date').onclick=()=>choose('year')
  $('when').onclick=()=>choose('search')
  $('month-button').onclick=()=>choose(multi()?'year':'month')
  $('chooser').addEventListener('close',()=>{
    if(returnToSearch){$('keyword').focus({preventScroll:true});$('keyword').select()}
  })
  function applyDates(first,last){
    try{
      const value=F.dates(first,last)
      setPeriod(value)
      $('chooser').close()
    }catch(e){$('time-error').textContent=e.message;$('time-error').hidden=false}
  }
  $('date-form').onsubmit=e=>{e.preventDefault();applyDates($('from-date').value,$('to-date').value)}
  $('only-day').onclick=()=>applyDates($('from-date').value,$('from-date').value)
  $('same-day').onclick=()=>{
    let day=state.year+T.today().slice(4)
    if(!T.validDate(day) && day.endsWith('02-29')) day=state.year+'-02-28'
    applyDates(day,day)
  }
  const shiftYear=by=>changeTime(state.year+by,state.month,state.until+by)
  $('track-prev').onclick=$('earlier').onclick=()=>shiftYear(-1)
  $('track-next').onclick=$('later').onclick=()=>shiftYear(1)
  $('year-track').onkeydown=e=>{
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
      e.preventDefault()
      shiftYear(e.key==='ArrowLeft'?-1:1)
      $('year-track').querySelector('[data-year="'+Math.floor((state.year+state.until)/2)+'"]').focus({preventScroll:true})
    }
  }
  function topics(){
    if(state.year<=2012) return ['初音','东方','MAD','游戏','翻唱','鬼畜','动画','舞蹈']
    if(state.year<=2018) return ['鬼畜','我的世界','洛天依','拜年祭','游戏实况','动画','翻唱','美食']
    return ['游戏','动画','音乐','知识','美食','舞蹈','搞笑','电影解说']
  }
  const orderParam=()=>['click','pubdate'].includes(state.order)?state.order:'totalrank'
  const searchUrl=(keyword,page=1,order=orderParam())=>T.official({...period(),keyword:F.queryForSite(keyword),page,order})
  const externalSearch=keyword=>{
    const url=new URL(searchUrl(keyword))
    if(state.view==='search' && keyword===state.keyword) {
      const {scope,exclude,creator}=state.filters
      const flags=new URLSearchParams({bty:scope})
      if(exclude) flags.set('exclude',exclude)
      if(creator) flags.set('creator',creator)
      url.hash=flags.toString()
    }
    return url.href
  }
  $('copy-query').onclick=()=>copyText(externalSearch(state.keyword),'已复制带投稿时间的 B 站搜索链接')
  // include search.js
  // include filters.js
  // include home.js
  function clearRemote(){
    clearTimeout(requestTimeout)
    state.seq++
    state.remote=[]
    state.pending=false
    state.page=0
    state.more=false
    state.error=state.warning=''
  }
  function restart(){
    clearRemote()
    // An exact BV match in the catalog needs no network round-trip.
    const known=state.view==='search' && T.findBV(catalog,state.keyword)
    if(known && state.source!=='site'){
      if(!T.select([known],period()).length){
        state.warning='这条视频投稿于 '+known.date+'，不在所选时间内。'
      }
      render()
      return
    }
    if(native && state.source!=='local' && state.view==='search'){
      state.remoteOrder=orderParam()
      requestPage(1)
    } else render()
  }
  function requestPage(page){
    if(!native || state.source==='local' || state.pending || state.view!=='search' || page>50) return
    const request=++state.seq
    state.pending=true
    state.error=state.warning=''
    const url=searchUrl(state.keyword,page,state.remoteOrder)
    if(page===1) render()
    else updateStatus()
    const cached=searchCache.get(url)
    if(cached && cached.expires>Date.now()){
      acceptPage({request,status:'ok',...cached})
      return
    }
    requestTimeout=setTimeout(()=>acceptPage({request,status:'timeout'}),30000)
    try{native.postMessage(JSON.stringify({type:'search',request,url}))}
    catch {acceptPage({request,status:'error'})}
  }
  function acceptPage(msg){
    if(!msg || msg.request!==state.seq || !state.pending || state.view!=='search') return
    clearTimeout(requestTimeout)
    state.pending=false
    if(msg.status!=='ok' || !Array.isArray(msg.rows)){
      state.error=(msg.status==='verify'?'B 站需要网页验证。':'暂时无法加载 B 站搜索。')+
        (state.page?'已保留此前结果。':state.source==='site'?'可切换为本地片单。':'目前仅显示本地片单。')+'可以重试或在 B 站打开。'
      updateStatus()
      return
    }
    // Validate every card again, even after a successful source-side date filter.
    const valid=T.select(T.unique(msg.rows.slice(0,60).map(r=>{
      // Never tag the site's recommendations with the search term.
      const video=T.normalize(r)
      if(!video) return null
      if(Number.isSafeInteger(r.danmaku) && r.danmaku>=0 && r.danmaku<1e10) video.danmaku=r.danmaku
      const saved=indexById.get(video.id)
      if(saved && saved.date!==video.date) return null
      if(saved) {
        video.category=saved.category
        video.tags=saved.tags
        video.aid=saved.aid
        if(!video.cover) video.cover=saved.cover
        if(!video.duration) video.duration=saved.duration
      }
      return video
    })),{...period(),keyword:/^BV[0-9a-z]{10}$/i.test(state.keyword)?state.keyword:''})
    const old=state.remote.length
    if(valid.length && !msg.expires){
      const key=searchUrl(state.keyword,state.page+1,state.remoteOrder)
      if(searchCache.size>=16) searchCache.delete(searchCache.keys().next().value)
      searchCache.set(key,{rows:valid,more:msg.more,count:msg.count,expires:Date.now()+600000})
    }
    state.remote=T.unique(state.remote.concat(valid))
    state.page++
    state.more=Boolean(msg.more && state.page<50 && (state.remote.length>old || (!valid.length && msg.count)))
    if(!valid.length) state.warning=msg.count?'这页没有日期可确认的匹配投稿。':'B 站未返回匹配的投稿。'
    if(valid.length && state.remote.length===old) state.warning='这一页没有新的匹配视频。'
    if(state.page===1 || !['default','random'].includes(state.order)) render(state.page===1?size():state.shown+size())
    else {
      // Keep the grid the reader has already browsed in place when another
      // live search page arrives. Put new results immediately after it.
      const stable=state.items.slice(0,state.shown)
      const rows=compose()
      state.items=T.unique(stable.concat(state.order==='random'?T.shuffled(rows):rows))
      showThrough(state.shown+size())
    }
  }
  if(native) native.addEventListener('message',e=>{
    const msg=e.data
    if(msg?.type==='progress') {receiveProgress(msg);return}
    if(msg?.type==='export'){toast(msg.message);return}
    acceptPage(msg)
  })
  $('retry').onclick=()=>requestPage(state.page+1)
  $('live-more').onclick=()=>requestPage(state.page+1)
  function compose(){
    let base=personal()?state[state.view]:catalog
    if(state.view==='saved' && state.folder) {
      const folder=state.folders.find(f=>f.name===state.folder)
      const lookup=new Map(state.saved.map(v=>[v.id,v]))
      if(folder) base=folder.ids.map(id=>lookup.get(id)).filter(Boolean)
      else state.folder=''
    }
    const scope=state.filters.scope
    const params={...period(),keyword:personal()?$('local-keyword').value:state.keyword,category:state.category,scope}
    let rows=state.view==='search' && state.source==='site'?[]:T.select(base,params)
    // Prefer visible matches over catalog-only topics for default searches.
    if(state.view==='search' && state.order==='default' && scope==='all' && !T.validId(state.keyword)){
      const keys=T.words(state.keyword)
      const scores=new Map(rows.map(v=>{
        const title=T.canon(v.title),author=T.canon(v.author)
        const exact=T.canon(state.keyword)
        return [v.id,author===exact || title===exact?4:title.includes(exact)?3:
          keys.every(g=>g.some(k=>title.includes(k)||author.includes(k)))?2:1]
      }))
      rows.sort((a,b)=>scores.get(b.id)-scores.get(a.id))
    }
    if(multi() && base===catalog && state.order==='default') rows=T.mixYears(rows)
    state.matches=0
    if(state.view==='search' && state.remote.length){
      const online=T.select(state.remote,{...params,keyword:scope==='related'?'':state.keyword})
      state.matches=F.filter(online,state.filters,state).length
      rows=T.unique(online.concat(rows))
    }
    return T.sorted(F.filter(rows,state.filters,state),state.order)
  }
  // include personal.js
  function cover(v,small=false,early=false){
    const el=node('span',small?'thumbnail':'poster')
    el.dataset.fallback=v.category+' · '+v.date.slice(0,4)
    if(!v.cover) return el
    const img=node('img')
    img.alt=''
    img.referrerPolicy='no-referrer'
    img.decoding='async'
    img.loading=early?'eager':'lazy'
    if(!previews[v.id]){
      img.className='wait'
      img.onload=()=>img.classList.remove('wait')
    }
    img.onerror=()=>{
      if(!img.dataset.retry){
        img.dataset.retry='1'
        img.src=v.cover
      } else img.remove()
    }
    img.src=previews[v.id] || v.cover+(small?'@240w_135h_1c.webp':'@480w_270h_1c.webp')
    el.append(img)
    return el
  }
  function byline(v,full=false){
    const frag=document.createDocumentFragment()
    if(v.author){
      const name=button('author',v.author,()=>{
        if($('watch').open) $('watch').close()
        authorSearch(v.author)
      })
      name.title='只看 '+v.author+' 在 '+fixedTime()+'的投稿'
      name.setAttribute('aria-label',name.title)
      frag.append(icon('author'),name)
    }
    const time=node('time','',v.date)
    time.dateTime=v.date
    time.title='投稿于 '+v.date+'（北京时间）'
    frag.append(time)
    if(full && v.views) frag.append(node('span','plays',T.views(v.views)+' 次播放'))
    return frag
  }
  function card(v,i){
    const article=node('article','video-card')
    article.dataset.key=v.id
    const open=link('video-link',T.videoUrl(v.id))
    open.title=v.title
    open.setAttribute('aria-label','播放 '+v.title+'，'+v.date)
    const poster=cover(v,false,i<6)
    const resume=state.progress[v.id]
    if(resume){
      const bar=node('span','progress-bar')
      bar.style.width=Math.min(100,resume.time/(resume.length||v.duration||resume.time)*100)+'%'
      poster.append(bar,node('span','resume-tag','上次 '+T.duration(resume.time)))
    }
    const stats=node('span','stats')
    if(v.views){
      const count=node('span','',T.views(v.views))
      count.prepend(icon('video'))
      stats.append(count)
    }
    const comments=v.danmaku??danmaku[v.id]
    if(Number.isSafeInteger(comments) || typeof comments==='string'){
      const count=node('span','comments',typeof comments==='string'?comments:T.views(comments)||'0')
      count.title='弹幕量 '+comments.toLocaleString('zh-CN')
      count.prepend(icon('comment'))
      stats.append(count)
    }
    stats.append(node('span','duration',T.duration(v.duration)))
    poster.append(stats)
    const star=button('save-card','',()=>toggleSaved(v))
    star.append(icon('star'))
    saveBtn(star,v.id)
    const later=button('save-card later-card','',()=>toggleLater(v))
    laterButton(later,v.id)
    const actions=button('item-more','',()=>openItem(v))
    actions.append(icon('menu'))
    actions.title='更多操作'
    actions.setAttribute('aria-label','更多操作 · '+v.title)
    const meta=node('div','byline')
    meta.append(byline(v),actions)
    const heading=node('h3','video-title')
    highlight(heading,v.title)
    open.append(poster,heading)
    open.addEventListener('click',e=>{
      if(e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button!==0) return
      e.preventDefault()
      startPlayback(v.id)
    })
    article.append(open,meta,star,later)
    return article
  }
  function showThrough(limit){
    const end=Math.min(state.items.length,limit)
    const fragment=document.createDocumentFragment()
    for(let i=state.shown;i<end;i++) fragment.append(card(state.items[i],i))
    $('grid').append(fragment)
    state.shown=end
    updateStatus()
  }
  function contextualKeyword(){
    return state.keyword || (state.category==='全部'?topics()[0]:state.category)
  }
  function updateStatus(){
    const {items,view,shown,keyword,pending,more,error,warning}=state
    const n=items.length
    const searchMode=view==='search'
    const isPersonal=personal()
    $('random').disabled=!n
    $('shuffle').disabled=n<2
    $('shuffle').hidden=n<2
    $('more').hidden=shown>=n
    $('live-more').hidden=!native || !searchMode || !more
    $('live-more').disabled=pending
    $('live-more').textContent=pending?'正在查询…':error?'重新加载 B 站结果':'继续搜索 B 站'
    $('end-note').textContent=n?(shown>=n?'共 '+n+' 个视频':'已显示 '+shown+' / '+n):''
    const unmatched=searchMode && state.remote.length>0 && !state.matches && n && state.filters.scope!=='related'
      ?'已加载的 B 站视频没有匹配当前条件的投稿，下面显示本地片单。':''
    $('notice').hidden=!(pending||error||warning||unmatched)
    $('loading').hidden=!pending
    $('retry').hidden=!error
    $('notice-text').textContent=pending?'正在搜索 B 站 '+fixedTime()+'的投稿…':error||warning||unmatched
    const sourceNote=state.source==='site'?' · 仅 B 站':state.remote.length?' · 联网匹配 '+state.matches+' 条':state.source==='local'?' · 仅本地':' · 本地片单'
    $('list-count').textContent=n+' 个视频'+(searchMode?sourceNote:'')
    $('announcement').textContent=fixedTime()+'，'+state.category+'，'+n+' 个视频'
    $('clear-history').hidden=view!=='history' || !T.select(state.history,period()).length
    drawFilters()
    updatePin()
    $('empty').hidden=!!n || pending
    const tryNative=!!native && state.source!=='local' && !isPersonal && !searchMode
    $('external-empty').hidden=isPersonal || tryNative
    $('native-empty').hidden=!tryNative
    if(!n && !pending){
      const personalTitle=view==='history'?'这段时间还没有观看记录':view==='later'?'这段时间没有稍后再看的视频':'这段时间没有符合条件的收藏'
      $('empty-title').textContent=isPersonal?personalTitle:'没找到符合条件的视频'
      $('empty-tip').textContent=isPersonal?'可切换年份、月份或分类，也可以回到当年精选。':
        (searchMode && state.remote.length && !state.matches?'没有同时匹配时间和关键词的投稿。可继续搜索下一页，或在筛选中选择「B 站相关」。':
        (state.warning.includes('不在所选时间内')?'点击上方年份切换到该投稿年份，或查找其他视频。':
        '试试其他关键词或放宽筛选，去 B 站搜索也会带上当前投稿时间。'))
      $('external-empty').href=externalSearch(contextualKeyword())
      $('external-empty').firstChild.nodeValue=keyword?'去 B 站搜索':'去 B 站搜“'+contextualKeyword()+'”'
      if(tryNative) $('native-empty').textContent='联网搜“'+contextualKeyword()+'”'
    }
  }
  $('native-empty').onclick=()=>search(contextualKeyword())
  function render(limit=size(),manualOrder=null){
    state.items=manualOrder||compose()
    if(!manualOrder) {
      state.seen.clear()
      if(state.order==='random') state.items=T.shuffled(state.items)
    }
    state.shown=0
    const {view,keyword,category,order}=state
    const searchMode=view==='search'
    const isPersonal=personal()
    $('context').hidden=view==='home'
    $('local-keyword').hidden=!isPersonal
    $('go-search').hidden=!searchMode
    $('copy-query').hidden=!searchMode
    if(searchMode) $('go-search').href=externalSearch(keyword)
    else $('go-search').removeAttribute('href')
    $('list-title').textContent=searchMode?'“'+keyword+'”':view==='history'?'历史记录':view==='saved'?(state.folder||'收藏夹'):view==='later'?'稍后再看':''
    for(const name of ['history','saved','later']) pressed($(quickView(name)),view===name)
    drawFolders()
    paintChannels()
    $('sort').options[0].textContent=view==='history'?'最近打开':view==='saved'||view==='later'?'最近加入':searchMode?'综合排序':'综合推荐'
    $('sort').value=order
    $('sort-label').textContent=$('sort').selectedOptions[0].textContent
    $('sort-box').title='排序方式 · '+$('sort-label').textContent
    $('grid').replaceChildren()
    paintShowcase()
    showThrough(Math.max(limit,size()))
    $('explore').hidden=isPersonal
    if(!isPersonal){
      $('explore-label').textContent=(native?state.source==='local'?'在本地搜 ':'继续搜 ':'去 B 站搜 ')+fixedTime()+'的'
      const links=topics().slice(0,6).map(t=>native?button('',t,()=>search(t)):link('',searchUrl(t),t))
      $('explore-topics').replaceChildren(...links)
    }
  }
  $('local-keyword').oninput=()=>render()
  $('more').onclick=()=>showThrough(state.shown+size())
  $('sort').onchange=()=>{
    state.order=$('sort').value
    if(native && state.view==='search' && orderParam()!==state.remoteOrder) restart()
    else render()
  }
  $('shuffle').onclick=()=>{
    state.items.slice(0,state.shown).forEach(v=>state.seen.add(v.id))
    if(state.seen.size>=state.items.length) state.seen=new Set(state.items.slice(0,state.shown).map(v=>v.id))
    const mixed=T.shuffled(state.items,state.seen)
    if(mixed.length>=2 && mixed[0].id===state.items[0].id) mixed.push(mixed.shift())
    state.order='random'
    render(size(),mixed)
    $('shuffle').classList.add('spin')
    setTimeout(()=>$('shuffle').classList.remove('spin'),480)
  }

  // include settings.js
  // include playback.js
  $('about').onclick=()=>{
    const count=T.select(catalog,{year:state.year,until:state.until}).length
    $('data-info').textContent='片单共 '+catalog.length.toLocaleString('zh-CN')+' 条，'+yearsText()+' 年收录 '+count+' 条。'
    $('search-info').textContent=native?
      '默认同时查询本地片单和 B 站公开搜索页，可在「筛选」中修改搜索来源。联网结果会再次按日期筛选，暂时无法读取时仍可浏览片单或在 B 站打开。':
      '输入关键词后按回车搜索本地片单。点击“在 B 站搜更多”会带着选定的日期打开 B 站搜索页。'
    $('info').showModal()
  }
  document.querySelectorAll('dialog').forEach(d=>{
    d.querySelectorAll('button.close').forEach(b=>b.onclick=()=>d.close())
    d.addEventListener('click',e=>{
      if(e.target!==d) return
      const r=d.getBoundingClientRect()
      if(e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom) d.close()
    })
    d.addEventListener('close',()=>{
      if(d.contains(toastEl)){document.body.append(toastEl);toastEl.hidden=true}
    })
  })
  window.addEventListener('storage',e=>{
    if(e.key===DB+'dark') setTheme(prefs.get('dark',false)===true)
    if(!e.key || libraryKeys.includes(e.key.slice(DB.length)) && e.key.startsWith(DB)) {
      Object.assign(state,readLibrary())
      if(e.key===DB+'progress') return
      if($('watch').open) updatePlayerButtons()
      render(state.shown)
    }
  })
  window.addEventListener('resize',()=>{
    centerYear(false)
    fieldHint()
    if(state.shown<size() && state.shown<state.items.length) showThrough(size())
  })
  window.addEventListener('scroll',paintSticky,{passive:true})
  paintSticky()
  $('to-top').onclick=()=>window.scrollTo({top:0,behavior:noMotion.matches?'instant':'smooth'})
  drawYear()
  setTimeline(prefs.get('timeline-visible',false)===true)
  render()
  centerYear(false)
})()
