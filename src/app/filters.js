const controls={scope:F.scopes,length:F.lengths,plays:F.plays,status:F.statuses}
  function showFilters(show) {
    $('filter-panel').hidden=!show
    $('filters').setAttribute('aria-expanded',String(show))
    $('active-filters').hidden=show || !$('active-filters').childElementCount
    if(show) $('filters').scrollIntoView({block:'nearest'})
  }
  $('filters').onclick=()=>showFilters($('filter-panel').hidden)
  function sourceChanged(value){
    if(!native || state.source===value) return
    state.source=value
    if(value==='local' && state.filters.scope==='related') state.filters.scope='all'
    prefs.set('live-enabled',value!=='local')
    if(state.view==='search') restart()
    else render()
  }
  for(const b of $('f-source').children) b.onclick=()=>sourceChanged(b.dataset.value)
  function editFilter(key,value){
    const f=state.filters
    delete inferred[key]
    if(key==='creator') f.exact=false
    f[key]=value
    if(key==='scope' && value!=='author' && f.exact){f.creator='';f.exact=false;delete inferred.creator;delete inferred.exact}
    if(key==='category') {delete f.category;state.category=value}
    render()
  }
  function clearFilters(){
    inferred={}
    state.filters=F.defaults()
    state.category='全部'
    render()
  }
  $('clear-filters').onclick=$('relax').onclick=clearFilters
  for(const [key,items] of Object.entries(controls)){
    const area=$('f-'+key)
    for(const [value,label] of Object.entries(items)){
      if(key==='scope' && value==='related' && !native) continue
      const b=button('',label,()=>editFilter(key,key==='plays'?Number(value):value))
      b.dataset.value=value
      area.append(b)
    }
  }
  const applyText=()=>{
    const f=state.filters,creator=$('creator').value.trim()
    if(creator!==f.creator){f.exact=false;delete inferred.creator;delete inferred.exact}
    if(f.exclude!==$('exclude').value.trim()) delete inferred.exclude
    f.creator=creator
    f.exclude=$('exclude').value.trim()
    render()
  }
  let filterDelay
  for(const name of ['creator','exclude']) {
    $(name).oninput=e=>{
      clearTimeout(filterDelay)
      if(!e.isComposing) filterDelay=setTimeout(applyText,220)
    }
    $(name).onchange=()=>{clearTimeout(filterDelay);applyText()}
  }
  $('fine-form').onsubmit=e=>{e.preventDefault();clearTimeout(filterDelay);applyText();showFilters(false)}
  function quarter(q){
    const first=state.year+'-'+String(q*3-2).padStart(2,'0')+'-01'
    const last=T.dateAt(T.calendar(state.year,q*3).end)
    if(first<=T.today()) setPeriod(F.dates(first,last>T.today()?T.today():last))
  }
  function drawFilters(){
    const f=state.filters,defaults=F.defaults()
    $('source-options').hidden=!native || personal()
    for(const b of $('f-source').children) pressed(b,state.source===b.dataset.value)
    for(const key of ['creator','exclude']){
      if(document.activeElement!==$(key)) $(key).value=f[key]
    }
    for(const key in controls){
      for(const b of $('f-'+key).children) pressed(b,b.dataset.value===String(f[key]))
    }
    $('quarter-group').hidden=multi()
    if(!multi()) {
      const all=button('','全年',()=>changeTime(state.year))
      pressed(all,!state.month && !state.from)
      $('quarter-group').replaceChildren(all)
      for(let q=1;q<=4;q++) {
        const b=button('','第'+q+'季度',()=>quarter(q))
        const first=T.dateAt(T.calendar(state.year,q*3-2).begin)
        const last=T.dateAt(T.calendar(state.year,q*3).end)
        b.disabled=first>T.today()
        pressed(b,state.from===first && state.to===(last>T.today()?T.today():last))
        $('quarter-group').append(b)
      }
    }
    const scope=f.scope
    $('scope-hint').textContent=(scope==='related'?'接受 B 站的相关搜索结果，仍严格核对投稿日期。':
      scope==='title'?'每个关键词都要出现在标题里。':
      scope==='author'?'每个关键词都要出现在 UP 主昵称里。':
      '综合匹配包含标题、UP 主和本地收录主题。输入多个词时，每个词都要匹配。')+
      (native && state.source!=='local' && state.view==='search'?' 筛选作用于已加载的结果，可继续翻页。':'')
    const related=$('f-scope').querySelector('[data-value=related]')
    if(related) related.hidden=personal() || state.source==='local'
    const area=$('active-filters')
    area.replaceChildren()
    const chip=(label,action)=>{
      const b=button('filter-chip',label,action)
      b.append(icon('close'))
      b.title='取消 '+label
      area.append(b)
    }
    if(state.from && state.view==='home') chip(fixedTime(),()=>changeTime(state.year,0,state.until))
    const keys=['scope','length','plays','creator','exclude','status'].filter(key=>f[key]!==defaults[key])
    for(const key of keys){
      const label=key==='creator'?'UP 主 '+f.creator:key==='exclude'?'排除 '+f.exclude:
        (key==='plays'?'播放量 ':'')+controls[key][f[key]]
      chip(label,()=>editFilter(key,defaults[key]))
    }
    if(keys.length>1) area.append(button('muted','全部清除',clearFilters))
    if(keys.length || state.from) area.append(node('span','minor',state.items.length+' 个视频'))
    $('filter-label').textContent='筛选'+(keys.length?' '+keys.length:'')
    $('filters').classList.toggle('active',!!keys.length)
    $('relax').hidden=!(keys.length || state.category!=='全部')
    area.hidden=!$('filter-panel').hidden || !area.childElementCount
  }
  function paintLayout(){
    const list=state.layout==='list'
    $('grid').classList.toggle('list-mode',list)
    $('layout').replaceChildren(icon(list?'grid':'rows'),node('span','',list?'网格':'列表'))
    $('layout').title=list?'切换到网格':'切换到列表'
    $('layout').setAttribute('aria-label',$('layout').title)
  }
  $('layout').onclick=()=>{
    state.layout=state.layout==='list'?'grid':'list'
    prefs.set('layout',state.layout)
    paintLayout()
    paintShowcase()
    if(state.shown<size()) showThrough(size())
  }
  paintLayout()
