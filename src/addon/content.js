'use strict'
// Runs only on the Bilibili search origin. Read public result metadata, never
// account data. No background requests. Searching uses a normal page navigation.
;(()=>{
  if(location.origin!=='https://search.bilibili.com' || window!==window.top || document.getElementById('bty-search')) return
  const T=TimeMachine,F=VideoTools,Y=YearSearch
  // The site normalizes its URL after loading. Capture our fragment before
  // hydration so the chosen matching mode survives pagination and redirects.
  let initial=new URL(location.href)
  const host=document.createElement('div')
  host.id='bty-search'
  host.className='i_wrapper'
  const shadow=host.attachShadow({mode:'open'})
  const dom=(name,value='',id='')=>{
    const el=document.createElement(name)
    if(value) el.textContent=value
    if(id) el.id=id
    return el
  }
  const css=dom('style',String.rawCSS)
  const form=dom('form'),year=dom('select','','year'),month=dom('select','','month')
  const scope=dom('select','','scope'),field=dom('input','','word')
  const mark=dom('strong','时光机')
  const summary=dom('span','','summary'),search=dom('button','只搜这一年','run')
  const clear=dom('button','取消限定','clear'),fold=dom('button','收起','fold')
  form.autocomplete='off'
  year.setAttribute('aria-label','年份')
  month.setAttribute('aria-label','月份')
  scope.setAttribute('aria-label','匹配方式')
  field.type='search'
  field.placeholder='输入关键词'
  field.setAttribute('aria-label','在所选时间内搜索')
  field.maxLength=180
  field.required=true
  summary.setAttribute('role','status')
  clear.type=fold.type='button'
  form.append(mark,field,year,month,scope,search,summary,clear,fold)
  shadow.append(css,form)
  Y.fill(year,month,scope)
  const pageStyle=dom('style','[data-bty-hidden]{display:none!important}')
  let url='',range=null,keep=null,applied=null,keyword='',lastKey='',lastSettings=null
  const restore=()=>document.querySelectorAll('[data-bty-hidden]').forEach(el=>el.removeAttribute('data-bty-hidden'))
  function activate(){
    const params=new URLSearchParams(location.search)
    let options=new URLSearchParams(location.hash.slice(1))
    if(initial && !options.has('bty') && initial.searchParams.get('keyword')===params.get('keyword') &&
         initial.searchParams.get('pubtime_begin_s')===params.get('pubtime_begin_s') &&
         initial.searchParams.get('pubtime_end_s')===params.get('pubtime_end_s')){
      options=new URLSearchParams(initial.hash.slice(1))
    }
    initial=null
    range=location.pathname==='/video'?Y.period(params):null
    keyword=T.queryText(params.get('keyword')||'')
    const key=keyword+'|'+(range?F.stamp(range):'')
    const mode=options.get('bty')
    applied=Object.hasOwn(Y.choices,mode)?F.readFilters({
      scope:mode,creator:options.get('creator'),exclude:options.get('exclude')
    }):key===lastKey && lastSettings?lastSettings:F.defaults()
    lastKey=key
    lastSettings=applied
    field.value=[keyword,applied.creator?'@'+applied.creator:'',...applied.exclude.split(' ').filter(Boolean).map(t=>'-'+t)].filter(Boolean).join(' ')
    scope.value=applied.scope
    keep=range
    month.options[0].text='全部月份'
    if(range){
      const m=Number(range.from.slice(5,7))
      year.value=String(range.year)
      year.onchange()
      const full=Y.label(range)
      if(full===range.year+' 年 '+m+' 月') month.value=String(m)
      else {
        month.value='0'
        if(full!==range.year+' 年') month.options[0].text='指定日期'
      }
    }
    clear.hidden=!range
    mark.textContent=range?'时光机 · 已限定':'时光机'
    search.textContent=range?'按时间搜索':'限定时间'
    if(!range) {restore();summary.textContent='选择投稿时间后搜索'}
  }
  function filter(){
    if(!range) return
    const cards=[...document.querySelectorAll('.bili-video-card')]
    const data=readYearCards()
    if(data.blocked){summary.textContent='请先完成 B 站验证';return}
    const rows=new Map(data.rows.map(row=>[row.position,T.normalize(row)]))
    const unique=new Set()
    let kept=0
    const time=Y.label(range)
    const selected={...range,scope:applied.scope,keyword:applied.scope==='related'?'':keyword}
    cards.forEach((card,i)=>{
      const el=card.closest('.video-list-item')||card
      const v=rows.get(i)
      const ok=v && !unique.has(v.id) && F.filter(T.select([v],selected),applied,{}).length
      if(ok){
        unique.add(v.id)
        el.removeAttribute('data-bty-hidden')
        kept++
      }else el.setAttribute('data-bty-hidden','')
    })
    summary.textContent=time+' · '+(cards.length?'本页 '+kept+' / '+cards.length+' 条':data.empty?'暂无匹配':'等待结果')
    if(cards.length && !kept) summary.textContent=time+' · 本页无匹配，可翻页'
    summary.title='日期不明、超出所选时间、重复或不匹配的卡片会被隐藏。'
  }
  function render(){
    const isSearch=/^\/(?:all|video)\/?$/.test(location.pathname)
    const header=document.querySelector('.search-header')
    if(!isSearch || !header){
      if(host.isConnected) host.remove()
      restore()
      url=''
      return
    }
    if(!pageStyle.isConnected) document.head.append(pageStyle)
    if(host.parentElement!==header) header.append(host)
    if(url!==location.href){url=location.href;activate()}
    filter()
  }
  function changeTime(){
    keep=null
    month.options[0].text='全部月份'
    search.textContent='按时间搜索'
    summary.textContent='点击搜索以应用新时间'
  }
  year.addEventListener('change',changeTime)
  month.addEventListener('change',changeTime)
  scope.onchange=()=>{
    if(!range || !keep) return
    applied={...applied,scope:scope.value}
    lastSettings=applied
    const hash=new URLSearchParams(location.hash.slice(1))
    hash.set('bty',scope.value)
    history.replaceState(history.state,'',location.pathname+location.search+'#'+hash)
    url=location.href
    filter()
  }
  form.onsubmit=e=>{
    e.preventDefault()
    const order=new URLSearchParams(location.search).get('order')
    try {
      const info=Y.build(field.value,year.value,month.value,scope.value,order,keep)
      const dest=new URL(info.url)
      if(dest.pathname+dest.search===location.pathname+location.search){
        history.replaceState(history.state,'',info.url)
        url=''
        render()
      } else location.assign(info.url)
    }catch(e){summary.textContent=e.message}
  }
  clear.onclick=()=>{
    const dest=new URL(location.href)
    for(const k of ['pubtime_begin_s','pubtime_end_s','o','page']) dest.searchParams.delete(k)
    dest.hash=''
    location.assign(dest.href)
  }
  fold.onclick=()=>{
    const folded=form.classList.toggle('folded')
    fold.textContent=folded?'展开':'收起'
  }
  const observer=new MutationObserver(()=>{
    if(!scheduled){scheduled=true;requestAnimationFrame(()=>{scheduled=false;render()})}
  })
  let scheduled=false
  observer.observe(document,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['href','datetime']})
  window.addEventListener('pageshow',render)
  window.addEventListener('popstate',render)
  window.addEventListener('hashchange',render)
  render()
})()
