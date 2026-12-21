// The masthead, channels and carousel always use the active publication period.
  const featured=JSON.parse($('featured-data').textContent)
  const danmaku=JSON.parse($('comments-data').textContent)
  $('featured-data').remove()
  $('comments-data').remove()
  const strip=$('categories')
  const spotlight=$('spotlight')
  const channelNames=['全部','电影','番剧','纪录片','动画','游戏','鬼畜','音乐','舞蹈','影视','生活','知识','数码','美食','翻唱','搞笑','旅行','动物','手工','科普','宅舞']
  const otherTopics=['初音','东方','洛天依','拜年祭','Vocaloid','MAD','游戏实况','我的世界','英雄联盟',
    '王者荣耀','动漫','日常','数码','美食','翻唱','搞笑','旅行','动物','手工','科普','宅舞','科技','猫','钢琴','舞台','古风','剪辑']
  function selectChannel(name,forceSearch=false){
    if($('channel-popup').open) $('channel-popup').close()
    if(forceSearch || !T.categories.includes(name)){
      search(name)
      return
    }
    state.category=name
    const b=strip.querySelector('[data-category="'+name+'"]')
    if(b) centerElement(strip,b,true)
    render()
  }
  function channelButton(name){
    const b=button('category',name,()=>selectChannel(name))
    if(T.categories.includes(name)){
      b.dataset.category=name
      b.title='只看'+name+'分类'
      if(name==='全部') b.title='不限视频分类'
    }else{
      b.dataset.topic=name
      b.title='在当前投稿时间内搜索「'+name+'」'
    }
    return b
  }
  for(const name of channelNames) strip.append(channelButton(name))
  const channelsMore=button('category more-channels','更多',()=>{
    $('channel-period').textContent=fixedTime()+' · 选择分区筛选，或按主题搜索'
    $('channel-popup').showModal()
  })
  channelsMore.append(icon('down'))
  channelsMore.setAttribute('aria-haspopup','dialog')
  strip.append(channelsMore)
  $('show-channels').onclick=()=>channelsMore.click()
  for(const [name,values] of [['分区',T.categories],['主题',[...new Set(channelNames.filter(n=>!T.categories.includes(n)).concat(otherTopics))]]]){
    const group=node('div','channel-group')
    group.append(...values.map(channelButton))
    $('channel-list').append(node('h3','',name),group)
  }
  for(const b of document.querySelectorAll('.portals [data-topic]')){
    b.title='在当前投稿时间内搜索「'+b.dataset.topic+'」'
    b.onclick=()=>selectChannel(b.dataset.topic,true)
  }
  function paintChannels(){
    for(const b of document.querySelectorAll('.category[data-category]')){
      pressed(b,b.dataset.category===state.category)
    }
    for(const b of document.querySelectorAll('.category[data-topic]')){
      pressed(b,state.view==='search' && state.keyword===b.dataset.topic)
    }
    const active=state.view==='home' && state.category==='全部'
    pressed($('popular'),active && state.order==='click')
    pressed($('recommend'),active && state.order==='default')
  }
  $('wordmark').onclick=()=>home()
  $('my-library').onclick=()=>settings('library')
  $('open-pins').onclick=()=>settings('search')
  $('how-to').onclick=()=>$('about').click()
  $('recommend').onclick=()=>home(false)
  $('popular').onclick=()=>goView('home',false,'','click')
  function setTimeline(on){
    $('timeline').hidden=!on
    $('time-toggle').setAttribute('aria-expanded',String(on))
    if(on) centerYear(false)
  }
  $('time-toggle').onclick=()=>{
    setTimeline($('timeline').hidden)
    prefs.set('timeline-visible',!$('timeline').hidden)
  }
  const navigation=document.querySelector('.site-top')
  function paintSticky(){
    $('to-top').hidden=scrollY<450
    navigation.classList.toggle('scrolled',scrollY>24)
  }

  // Keep the large recommendations separate from the cards shown beside them.
  // Only IDs from compose() are eligible. No out-of-range or unfiltered fallback.
  let slides=[],currentSlide=0,slideTimer=0,swipe=null
  let autoRotate=prefs.get('rotate',true)!==false && !noMotion.matches
  function scheduleSlide(){
    clearTimeout(slideTimer)
    if(!autoRotate || slides.length<2 || spotlight.hidden || document.hidden ||
      spotlight.querySelector(':focus-visible') || (matchMedia('(hover:hover)').matches && spotlight.matches(':hover')) ||
      document.querySelector('dialog[open]') || !inView) return
    slideTimer=setTimeout(()=>{
      if(!document.querySelector('dialog[open]')) moveSlide(currentSlide+1)
    },7500)
  }
  let inView=true
  if('IntersectionObserver' in window){
    new IntersectionObserver(([entry])=>{inView=entry.isIntersecting;scheduleSlide()}).observe(spotlight)
  }
  function setSlideButton(){
    const b=spotlight.querySelector('#slide-toggle')
    b.replaceChildren(icon(autoRotate?'pause':'play'))
    b.title=autoRotate?'暂停轮播':'自动轮播'
    b.setAttribute('aria-label',b.title)
  }
  function moveSlide(index){
    if(!slides.length) return
    currentSlide=(index+slides.length)%slides.length
    const v=slides[currentSlide]
    const link=$('slide-link')
    link.href=T.videoUrl(v.id)
    link.dataset.key=v.id
    link.dataset.date=v.date
    link.title=v.title+' · '+v.author+' · '+v.date
    link.setAttribute('aria-label','播放 '+link.title)
    if($('slide-art').dataset.id!==v.id){
      const img=node('img')
      img.src=previews[v.id]
      img.alt=''
      img.decoding='async'
      $('slide-art').replaceChildren(img)
      $('slide-art').dataset.id=v.id
    }
    spotlight.style.setProperty('--slide-color',featured[v.id])
    $('slide-title').textContent=v.title
    for(const [i,dot] of Array.from($('slide-dots').children).entries()) pressed(dot,i===currentSlide)
    scheduleSlide()
  }
  function paintShowcase(){
    const clean=state.layout==='grid' && state.view==='home' && state.category==='全部' &&
      ['default','random'].includes(state.order) && state.items.length>=12
    const byId=new Map(clean?state.items.map(v=>[v.id,v]):[])
    const selected=Object.keys(featured).filter(key=>byId.has(key) && previews[key]).map(key=>byId.get(key))
    // Interleave multiple years so the first period does not take every slot.
    const rows=multi()?T.mixYears(selected):selected
    const firstCards=new Set(state.items.slice(0,20).map(v=>v.id))
    const next=rows.filter(v=>!firstCards.has(v.id)).slice(0,9)
    if(next.length<2){
      clearTimeout(slideTimer)
      slides=[]
      spotlight.hidden=true
      spotlight.remove()
      $('grid').classList.remove('has-feature')
      return
    }
    const active=slides[currentSlide]?.id
    slides=next
    spotlight.hidden=false
    $('grid').classList.add('has-feature')
    $('grid').prepend(spotlight)
    $('slide-dots').replaceChildren(...slides.map((v,i)=>{
      const b=button('','',()=>moveSlide(i))
      b.title=v.title
      b.setAttribute('aria-label','第 '+(i+1)+' 个推荐 · '+v.title)
      return b
    }))
    setSlideButton()
    moveSlide(Math.max(0,slides.findIndex(v=>v.id===active)))
  }
  $('slide-link').onclick=e=>{
    if(e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button!==0) return
    e.preventDefault()
    if(slides.length) startPlayback(slides[currentSlide].id)
  }
  $('slide-back').onclick=()=>moveSlide(currentSlide-1)
  $('slide-next').onclick=()=>moveSlide(currentSlide+1)
  $('slide-toggle').onclick=()=>{
    autoRotate=!autoRotate
    prefs.set('rotate',autoRotate)
    setSlideButton()
    scheduleSlide()
  }
  spotlight.addEventListener('keydown',e=>{
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
      e.preventDefault()
      moveSlide(currentSlide+(e.key==='ArrowLeft'?-1:1))
      if(e.target.closest('#slide-dots')) $('slide-dots').children[currentSlide].focus({preventScroll:true})
    }
  })
  spotlight.addEventListener('touchstart',e=>{swipe=e.touches.length===1?e.touches[0]:null},{passive:true})
  spotlight.addEventListener('touchend',e=>{
    if(!swipe || !e.changedTouches.length) return
    const t=e.changedTouches[0],dx=t.clientX-swipe.clientX,dy=t.clientY-swipe.clientY
    swipe=null
    if(Math.abs(dx)>45 && Math.abs(dx)>Math.abs(dy)*1.5){
      if(e.cancelable) e.preventDefault()
      moveSlide(currentSlide+(dx<0?1:-1))
    }
  },{passive:false})
  spotlight.addEventListener('touchcancel',()=>{swipe=null})
  spotlight.addEventListener('mouseenter',()=>clearTimeout(slideTimer))
  spotlight.addEventListener('mouseleave',scheduleSlide)
  spotlight.addEventListener('focusin',scheduleSlide)
  spotlight.addEventListener('focusout',()=>setTimeout(scheduleSlide,0))
  document.addEventListener('visibilitychange',scheduleSlide)
  for(const dialog of document.querySelectorAll('dialog')){
    dialog.addEventListener('close',scheduleSlide)
    dialog.addEventListener('beforetoggle',e=>{if(e.newState==='open') clearTimeout(slideTimer)})
  }
  noMotion.addEventListener('change',e=>{
    autoRotate=!e.matches && prefs.get('rotate',true)!==false
    setSlideButton()
    scheduleSlide()
  })
