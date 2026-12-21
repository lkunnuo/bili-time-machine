// Suggestions are computed locally. No text is sent until a search is submitted.
  let suggestionIndex=-1
  // Search operators apply to one query. Manual filter selections persist.
  let inferred={}
  function typedFilters(q,commit=false){
    const same=state.keyword===q.keyword
    const f={...state.filters}
    if(!same) for(const key of Object.keys(inferred)) {
      if(f[key]===inferred[key]) f[key]=F.defaults()[key]
    }
    const next=same?{...inferred}:{}
    if(q.scope) next.scope=q.scope
    if(q.creator){next.creator=q.creator;next.exact=false}
    if(q.exclude) next.exclude=q.exclude
    if(commit) inferred=next
    return {...f,...next}
  }
  const snapshot=()=>state.view==='search'?L.search({...period(),keyword:state.keyword,
    filters:state.filters,category:state.category,order:state.order}):null
  function remember(){
    const snap=snapshot()
    if(!snap || !state.recordSearch) return
    state.recent=L.distinct([snap,...state.recent],L.key,L.limits.recent)
    prefs.set('recent',state.recent)
  }
  function loadSearch(snap) {
    const data=L.search(snap)
    if(!data) return
    setPeriod(data,false)
    inferred={}
    state.filters=data.filters
    if(state.source==='local' && state.filters.scope==='related') state.filters.scope='all'
    state.view='search'
    state.folder=''
    state.keyword=data.keyword
    state.order=data.order
    state.category=data.category
    setField(data.keyword)
    $('keyword').blur()
    $('categories').scrollLeft=0
    remember()
    restart()
    window.scrollTo(0,0)
  }
  function showPins(){
    for(const [source,id,cap] of [['pins','pin',4],['recent','recent',6]]){
      $(id==='pin'?'pinned-block':'recent-block').hidden=!state[source].length
      $(id+'-items').replaceChildren(...state[source].slice(0,cap).map(s=>{
        const btn=button('',s.keyword,()=>loadSearch(s))
        btn.title=s.keyword+' · '+F.stamp(s)
        btn.append(node('small','',F.shortTime(s)))
        return btn
      }))
    }
  }
  function suggest(){
    const q=$('keyword').value.trim()
    $('suggest-title').textContent='只搜 '+fixedTime()+'的投稿'
    $('suggest-items').replaceChildren(...topics().map(word=>button('',word,()=>search(word))))
    $('suggest-hint').textContent=state.source==='site'?'回车查询 B 站公开视频':state.source==='both'?'回车查询本地片单和 B 站':'回车搜本地片单，更多结果可去 B 站'
    $('suggest').hidden=false
    $('clear-keyword').hidden=!q
    $('quick-hits').hidden=$('search-preview').hidden=$('suggest-external').hidden=true
    $('quick-hits').replaceChildren()
    $('search-preview').classList.remove('error')
    $('suggest-items').hidden=!!q
    suggestionIndex=-1
    if(!q){
      showPins()
      $('search-preview').textContent='试试「2017年3月 鬼畜」「@老番茄」或「我的世界 -合集」'
      $('search-preview').hidden=false
      return
    }
    $('recent-block').hidden=$('pinned-block').hidden=true
    let parsed
    try {parsed=F.parse(q)}catch(e){
      $('search-preview').classList.add('error')
      $('search-preview').textContent=e.message
      $('search-preview').hidden=false
      return
    }
    const {keyword,creator,exclude,scope}=parsed
    const time=parsed.period || period()
    const filters=typedFilters(parsed)
    $('suggest-title').textContent='只搜 '+F.stamp(time)+'的投稿'
    const list=state.source==='site'?[]:F.filter(T.select(catalog,{...time,keyword,scope:filters.scope}),filters,state)
    const preview=[keyword?'“'+keyword+'”':'全部投稿',filters.scope!=='all'?F.scopes[filters.scope]:'',
      filters.creator?'UP 主 '+filters.creator:'',filters.exclude?'排除 '+filters.exclude:'',state.source==='site'?'仅 B 站':'本地 '+list.length+' 条']
    $('search-preview').textContent=preview.filter(Boolean).join(' · ')
    $('search-preview').hidden=false
    if(keyword){
      $('suggest-external').href=T.official({...time,keyword:F.queryForSite(keyword)})
      $('suggest-external').hidden=false
      const action=button('first-hit','搜索 “'+keyword+'”',()=>search(q))
      action.prepend(icon('search'))
      action.append(node('time','',F.shortTime(time)))
      $('quick-hits').append(action)
    }
    for(const v of list.slice(0,3)) {
      const b=button('hit','',()=>{
        search(q)
        if(state.items.some(r=>r.id===v.id)) startPlayback(v.id)
      })
      b.title='播放 '+v.title+' · '+v.date
      const label=node('span','',v.title)
      b.append(icon('play'),label,node('time','',v.date))
      $('quick-hits').append(b)
    }
    $('quick-hits').hidden=!$('quick-hits').childElementCount
  }
  function setField(value){
    $('keyword').value=value
    $('clear-keyword').hidden=!value
    $('suggest').hidden=true
  }
  function search(raw){
    let parsed
    try{parsed=F.parse(raw)}catch(e){toast(e.message);return}
    const {keyword,creator,scope,exclude}=parsed
    if(!keyword && !parsed.period && !exclude) {
      if(state.keyword) home(false)
      else suggest()
      return
    }
    if(parsed.period) setPeriod(parsed.period,false)
    state.filters=typedFilters(parsed,true)
    state.view=keyword?'search':'home'
    state.keyword=keyword
    state.folder=''
    state.category='全部'
    state.order='default'
    setField(keyword)
    $('keyword').blur()
    $('categories').scrollLeft=0
    remember()
    restart()
    window.scrollTo(0,0)
  }
  function authorSearch(author){
    if(!author) return
    inferred={scope:'author',creator:author,exact:true}
    state.filters={...F.defaults(),...inferred}
    state.category='全部'
    state.view='search'
    state.folder=''
    state.keyword=author
    state.order='default'
    setField(author)
    remember()
    restart()
    window.scrollTo(0,0)
  }
  $('pin-query').onclick=()=>{
    const item=snapshot()
    if(!item) return
    const pos=state.pins.findIndex(s=>L.key(s)===L.key(item))
    if(pos>=0) state.pins.splice(pos,1)
    else {
      if(state.pins.length>=L.limits.pins){toast('常用搜索已满，请先移除一条');return}
      state.pins.unshift(item)
    }
    const ok=prefs.set('pins',state.pins)
    updatePin()
    toast(ok?(pos>=0?'已移出常用搜索':'已保存关键词、投稿时间和筛选条件'):'仅本次打开期间有效')
  }
  function updatePin(){
    const snap=snapshot()
    $('pin-query').hidden=!snap
    if(!snap) return
    const pinned=state.pins.some(s=>L.key(s)===L.key(snap))
    pressed($('pin-query'),pinned)
    $('pin-query').querySelector('span').textContent=pinned?'已保存':'保存搜索'
  }
  function clearRecent(){
    state.recent=[]
    prefs.set('recent',[])
    showPins()
    if($('settings').open) searchManager()
  }
  $('clear-recent').onclick=$('clear-searches').onclick=clearRecent
  $('manage-pins').onclick=()=>settings('search')
  $('find').onsubmit=e=>{e.preventDefault();search($('keyword').value)}
  $('keyword').onfocus=suggest
  $('keyword').oninput=suggest
  $('keyword').onclick=suggest
  $('keyword').onkeydown=e=>{
    if(e.isComposing || $('suggest').hidden) return
    const hits=Array.from($('quick-hits').querySelectorAll('button'))
    if(!hits.length) return
    if(e.key==='Enter' && suggestionIndex>=0) {e.preventDefault();hits[suggestionIndex].click();return}
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){
      e.preventDefault()
      const n=hits.length
      suggestionIndex=suggestionIndex<0?(e.key==='ArrowDown'?0:n-1):(suggestionIndex+(e.key==='ArrowDown'?1:-1)+n)%n
      hits.forEach((b,i)=>b.classList.toggle('current',i===suggestionIndex))
      hits[suggestionIndex].scrollIntoView({block:'nearest'})
    }
  }
  $('close-suggest').onclick=()=>{$('suggest').hidden=true}
  $('clear-keyword').onclick=()=>{
    setField('')
    if(state.view==='search') home(false)
    $('keyword').focus()
    suggest()
  }
  document.addEventListener('pointerdown',e=>{if(!e.target.closest('.find-area')) $('suggest').hidden=true})
  document.addEventListener('focusin',e=>{if(!e.target.closest('.find-area')) $('suggest').hidden=true})
  document.addEventListener('keydown',e=>{
    if(e.isComposing || e.ctrlKey || e.altKey || e.metaKey) return
    if(e.key==='Escape') {
      $('suggest').hidden=true
      if(document.activeElement===$('keyword')) {e.preventDefault();setField(state.keyword);$('keyword').blur()}
      else if(!document.querySelector('dialog[open]')) showFilters(false)
    }
    if(e.target.closest('input,select,textarea,[contenteditable]')) return
    const key=e.key.toLowerCase()
    if(document.querySelector('dialog[open]')){
      if($('watch').open && !document.querySelector('dialog:not(#watch)[open]')){
        if(key==='p') $('prev').click()
        if(key==='n') $('next').click()
      }
      return
    }
    if(key==='/'){e.preventDefault();$('keyword').focus();$('keyword').select()}
    if(key==='f'){e.preventDefault();$('filters').click()}
    if(key==='y'){e.preventDefault();choose('year')}
  })
  function goView(view,resetMonth=false,folder='',order='default'){
    state.view=view
    $('local-keyword').value=''
    state.folder=folder
    state.keyword=''
    state.category='全部'
    state.order=order
    inferred={}
    state.filters=F.defaults()
    if(resetMonth) setPeriod({year:state.year,until:state.until},false)
    setField('')
    $('categories').scrollLeft=0
    drawYear()
    restart()
    window.scrollTo(0,0)
  }
  const home=(all=true)=>goView('home',all)
  $('home').onclick=()=>home()
  $('reset').onclick=()=>home()
  $('back-home').onclick=()=>home(false)
  for(const view of ['saved','history','later']){
    const b=$(quickView(view))
    b.title=view==='saved'?'本地收藏夹':view==='history'?'本地历史记录':'稍后再看'
    b.setAttribute('aria-label',b.title)
    b.onclick=()=>goView(state.view===view?'home':view)
  }
