let mediaSerial=0,part=1,start=0,playedSeconds=0,stopTimer=0,stopTime=0,lastProgress=0
  let viewportCount=30,endedSerial=0
  const current=()=>state.queue[state.watching]
  const livePlayback=!!desktop
  function updatePlayerButtons(){
    const v=current()
    if(!v) return
    saveBtn($('star-current'),v.id)
    laterButton($('later-current'),v.id)
    $('next').disabled=$('prev').disabled=$('mix-queue').disabled=state.queue.length<2
    $('queue-count').textContent=(state.watching+1)+' / '+state.queue.length
    $('autonext-label').hidden=!livePlayback
    $('autonext').checked=state.player.next
  }
  function playerManager(){
    const playing=$('watch').open && !!current()
    $('jump-controls').hidden=!playing
    $('part').value=part
    $('start-at').value=playing && playedSeconds>0?T.duration(playedSeconds):''
    $('play-auto').checked=state.player.autoplay
    $('play-mute').checked=state.player.muted
    $('play-dm').checked=state.player.danmaku
    $('play-resume').checked=state.player.resume
    $('play-next').checked=state.player.next
    $('record-history').checked=state.player.history
    $('resume-choice').hidden=$('continue-choice').hidden=!livePlayback
    $('play-resume').disabled=!state.player.history
    $('play-hint').textContent=(livePlayback?'自动连播只在当前片单内前进，到最后一条停止。':
      '可手动选择分 P 和开始位置。自动记录进度与连播请用 Windows 版。')+
      (playing?' 保存后将按指定位置重新载入视频。':'')
    $('save-player').textContent=playing?'应用到当前视频':'保存设置'
    if(!stopTime) $('timer').value='0'
  }
  $('record-history').onchange=()=>{
    $('play-resume').disabled=!$('record-history').checked
    if(!$('record-history').checked) $('play-resume').checked=false
  }
  $('autonext').onchange=()=>{
    state.player.next=$('autonext').checked
    persist('player')
    notifyPlayer()
    toast(state.player.next?'将在当前片单内自动播放下一条':'自动连播已关闭')
  }
  function setTimer(n){
    clearTimeout(stopTimer)
    stopTime=n?Date.now()+n*60000:0
    if(n) stopTimer=setTimeout(()=>{
      stopTime=0
      if($('watch').open){
        if($('settings').open) $('settings').close()
        $('watch').close()
      }
      toast('已按定时设置停止播放')
    },n*60000)
  }
  $('page-player').onsubmit=e=>{
    e.preventDefault()
    const playing=$('watch').open && current()
    let seconds
    try{seconds=F.toSeconds($('start-at').value)}catch(e){return settingsError(e.message)}
    state.player=L.playback({
      autoplay:$('play-auto').checked,muted:$('play-mute').checked,danmaku:$('play-dm').checked,
      resume:livePlayback && $('play-resume').checked,next:livePlayback && $('play-next').checked,
      history:$('record-history').checked
    })
    const timer=Number($('timer').value)
    setTimer(timer)
    const ok=persist('player')
    $('settings').close()
    if(playing) {
      part=Number($('part').value)
      start=seconds
      mount(current())
      updatePlayerButtons()
    }
    toast(!ok?'偏好只在本次打开期间有效':timer?'已设置 '+timer+' 分钟后停止播放':'播放设置已保存')
  }
  function startPlayback(id){
    // Snapshot the filtered, deduplicated results so a delayed search can never
    // change the selected time or insert videos while the player is open.
    let rows=T.select(state.items,{...period(),category:state.category})
    if (!rows.length) return
    let index=0
    if (id) {
      index=rows.findIndex(v=>v.id===id)
      if(index<0) return
    } else {
      const last=new Set(state.history.slice(0,Math.min(10,rows.length-1)).map(v=>v.id))
      rows=T.shuffled(rows,last)
    }
    state.queue=rows
    $('watch').showModal()
    playAt(index)
  }
  function drawQueue(){
    const {queue,watching:index}=state
    const entries=document.createDocumentFragment()
    // Keep current and following videos visible. The previous button still
    // walks backwards through the original order.
    const add=Math.min(queue.length,viewportCount)
    for(let n=0;n<add;n++){
      const pos=(n+index)%queue.length
      const next=queue[pos]
      const b=button('queue-item','',()=>{if(pos!==state.watching)playAt(pos)})
      b.title=next.title
      b.setAttribute('aria-current',String(index===pos))
      const label=node('span')
      const time=T.duration(next.duration)
      label.append(node('span','video-title',next.title),node('span','minor',next.date+(time?' · '+time:'')))
      b.append(cover(next,true),label)
      entries.append(b)
    }
    if(add<queue.length){
      entries.append(button('outline more-queue','显示更多片单',()=>{
        const pos=$('queue').scrollTop
        viewportCount+=30
        drawQueue()
        $('queue').scrollTop=pos
      }))
    }
    $('queue').replaceChildren(entries)
  }
  function playAt(index,auto=false){
    const v=state.queue[index]
    if(!v || !T.select([v],period()).length) return
    state.watching=index
    const progress=state.player.resume && livePlayback && state.progress[v.id]
    part=progress?progress.part:1
    start=progress?progress.time:0
    viewportCount=30
    mount(v,false,auto)
    $('current-title').textContent=v.title
    $('current-title').title=v.title
    $('current-meta').replaceChildren(byline(v,true))
    $('queue-title').textContent=fixedTime()+' 片单'
    $('queue-title').title=fixedTime()+' 片单'
    if(state.player.history){
      state.history=[v,...state.history.filter(t=>t.id!==v.id)].slice(0,L.limits.history)
      const keep=new Set(state.history.map(v=>v.id))
      for(const id in state.progress) if(!keep.has(id)) delete state.progress[id]
      persist('history','progress')
    }
    updatePlayerButtons()
    drawQueue()
    $('queue').scrollTop=$('watch').scrollTop=0
  }
  function notifyPlayer(){
    if(!desktop) return
    const v=current()
    const tracked=v && (state.player.next || state.player.resume)
    try{desktop.postMessage(JSON.stringify({type:'watch',request:mediaSerial,bvid:tracked?v.id:'',part}))}catch{}
  }
  function receiveProgress(msg){
    const v=current()
    if(!livePlayback || !v || !$('watch').open || msg.request!==mediaSerial || msg.bvid!==v.id || msg.part!==part) return
    if(!Number.isFinite(msg.length) || !Number.isFinite(msg.time) || msg.time<0 ||
      msg.length<=0 || msg.length>1e7 || msg.time>msg.length+2) return
    const time=Math.floor(msg.time),length=Math.ceil(msg.length)
    playedSeconds=time
    if(msg.ended && endedSerial!==mediaSerial) {
      endedSerial=mediaSerial
      if(state.player.history && state.progress[v.id]){
        delete state.progress[v.id]
        persist('progress')
      }
      if(state.player.next && state.watching+1<state.queue.length &&
          !$('settings').open && !$('confirm').open && (!stopTime || stopTime>Date.now())) playAt(state.watching+1,true)
      return
    }
    if(endedSerial===mediaSerial || !state.player.history || !state.player.resume) return
    if(!state.history.some(w=>w.id===v.id)) return
    if(time>=3 && time<length-2 && Math.abs(time-lastProgress)>=2){
      state.progress[v.id]={time,length,part}
      lastProgress=time
      prefs.set('progress',state.progress)
    }
  }
  function mount(v,manual=false,auto=false){
    const offline=!navigator.onLine && !manual
    mediaSerial++
    lastProgress=0
    playedSeconds=start
    $('visit').href=F.link(v,part,start)
    $('play-progress').hidden=!start && part===1
    $('resume-note').textContent=(part>1?'第 '+part+' P · ':'')+(start?'从 '+T.duration(start)+' 开始':'从头开始')
    $('reload-video').hidden=offline
    $('playback-tip').textContent=offline?'本地片单仍可浏览，视频播放需要联网。':'如果加载失败或视频需要登录，可在 B 站打开。'
    if(offline){
      const splash=node('div','offline-screen')
      const retry=button('glass','重新加载',()=>mount(v,true))
      retry.prepend(icon('refresh'))
      splash.append(node('b','','当前处于离线状态'),node('span','','连接网络后即可播放'),retry)
      $('screen').replaceChildren(splash)
      return
    }
    const frame=node('iframe')
    frame.title=v.title+' · B 站官方播放器'
    frame.allow='autoplay; fullscreen; picture-in-picture; encrypted-media'
    frame.allowFullscreen=true
    frame.referrerPolicy='no-referrer'
    frame.src=T.playerUrl(v.id,{...state.player,autoplay:auto || state.player.autoplay,part,start})
    $('screen').replaceChildren(frame)
    notifyPlayer()
  }
  $('star-current').onclick=()=>toggleSaved(current())
  $('later-current').onclick=()=>toggleLater(current())
  $('folder-current').onclick=()=>settings('library',[current()])
  $('play-more').onclick=()=>settings('player')
  $('theater').onclick=()=>{
    const yes=$('watch').classList.toggle('theater')
    pressed($('theater'),yes)
    $('theater').title=yes?'退出宽屏':'宽屏模式'
    $('theater').setAttribute('aria-label',$('theater').title)
  }
  $('copy').onclick=()=>copyText(F.link(current(),part,start),'视频链接已复制')
  $('reload-video').onclick=()=>{start=playedSeconds;mount(current(),true)}
  $('restart-video').onclick=()=>{
    start=0
    delete state.progress[current().id]
    persist('progress')
    mount(current())
  }
  $('mix-queue').onclick=()=>{
    state.queue=[current(),...T.shuffled(state.queue.filter(v=>v.id!==current().id))]
    state.watching=0
    drawQueue()
    updatePlayerButtons()
    toast('已打乱后续播放顺序')
  }
  window.addEventListener('online',()=>{
    if($('watch').open && $('screen').querySelector('.offline-screen')){
      $('screen').querySelector('b').textContent='网络已连接'
      $('screen').querySelector('span').textContent='点击重新加载即可播放'
    }
  })
  $('random').onclick=()=>startPlayback()
  $('prev').onclick=()=>playAt((state.watching+state.queue.length-1)%state.queue.length)
  $('next').onclick=()=>playAt((state.watching+1)%state.queue.length)
  $('watch').addEventListener('close',()=>{
    if($('watch').open) return
    $('screen').replaceChildren()
    $('queue').replaceChildren()
    state.queue=[]
    state.watching=-1
    part=1
    start=playedSeconds=0
    mediaSerial++
    notifyPlayer()
    if(personal() || state.filters.status) render(state.shown)
    else render(state.shown,state.items)
  })
