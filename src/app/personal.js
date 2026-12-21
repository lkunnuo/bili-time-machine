function highlight(el,title){
    const keys=state.keyword && state.filters.scope!=='author'?T.words(state.keyword,state.filters.scope!=='title').flat().filter(Boolean):[]
    if(!keys.length){el.textContent=title;return}
    // Treat each query as plain text and build nodes, never HTML or a user-supplied pattern.
    const hay=title.toLowerCase()
    let offset=0
    while(offset<title.length){
      let i=title.length,n=0
      for(const key of keys){
        const hit=hay.indexOf(key,offset)
        if(hit>=0 && (hit<i || (hit===i && key.length>n))){i=hit;n=key.length}
      }
      if(i>offset) el.append(document.createTextNode(title.slice(offset,i)))
      if(n) el.append(node('mark','',title.slice(i,i+n)))
      offset=i+n
    }
  }
  function saveBtn(b,id){
    const yes=isSaved(id)
    pressed(b,yes)
    b.title=yes?'取消本地收藏':'添加到本地收藏夹'
    b.setAttribute('aria-label',b.title)
    if(b.id==='star-current') b.querySelector('span').textContent=yes?'已收藏':'收藏'
  }
  function laterButton(b,id){
    const yes=isLater(id)
    pressed(b,yes)
    b.title=yes?'从稍后再看移除':'加入稍后再看'
    b.setAttribute('aria-label',b.title)
    b.replaceChildren(icon(yes?'check':'later'))
    if(b.id==='later-current') b.append(node('span','',yes?'已加入':'稍后再看'))
  }
  function persist(...keys){
    const ok=keys.map(k=>prefs.set(k,state[k])).every(Boolean)
    if(!ok) toast('本机存储空间不足或被禁用，部分更改仅本次有效')
    return ok
  }
  function afterItem(v){
    if(personal() || state.filters.status) render(state.shown)
    else {
      const el=document.querySelector('.video-card[data-key="'+v.id+'"]')
      if(el) {
        saveBtn(el.querySelector('.save-card'),v.id)
        laterButton(el.querySelector('.later-card'),v.id)
      }
    }
    if($('watch').open) updatePlayerButtons()
  }
  function toggleSaved(v){
    const yes=isSaved(v.id)
    if(!yes && state.saved.length>=L.limits.saved){toast('本地收藏夹已满，请先移除一些视频');return}
    const folders=state.folders.filter(f=>f.ids.includes(v.id))
    function apply(){
      state.saved=yes?state.saved.filter(r=>r.id!==v.id):[v,...state.saved]
      if(yes) for(const folder of folders) folder.ids=folder.ids.filter(id=>id!==v.id)
      if(persist('saved','folders')) toast(yes?'已取消收藏':'已加入本地收藏夹')
      afterItem(v)
    }
    if(yes && folders.length) confirmAction('取消收藏','这条视频也将从 '+folders.length+' 个自建片单中移除。','取消收藏',apply)
    else apply()
  }
  function toggleLater(v){
    const yes=isLater(v.id)
    if(!yes && state.later.length>=L.limits.later){toast('稍后再看已满，请先移除一些视频');return}
    state.later=yes?state.later.filter(r=>r.id!==v.id):[v,...state.later]
    if(persist('later')) toast(yes?'已从稍后再看移除':'已加入稍后再看')
    afterItem(v)
  }
  function drawFolders(){
    const show=state.view==='saved'
    $('folder-select').hidden=!show
    $('folder-strip').hidden=!show || !state.folders.length
    if(!show) return
    const root=button('','全部收藏',()=>goView('saved'))
    pressed(root,!state.folder)
    $('folder-strip').replaceChildren(root)
    for(const f of state.folders) {
      const b=button('',f.name,()=>goView('saved',false,f.name))
      b.title=f.name
      pressed(b,state.folder===f.name)
      $('folder-strip').append(b)
    }
  }
  $('folder-select').onclick=()=>settings('library')
  $('all-folders').onclick=()=>{$('settings').close();goView('saved')}
  let folderTargets=[],renameFolder=null
  function folderAction(f){
    const full=folderTargets.every(v=>f.ids.includes(v.id))
    if(full) {
      const ids=new Set(folderTargets.map(v=>v.id))
      f.ids=f.ids.filter(id=>!ids.has(id))
    } else {
      const rows=T.unique([...folderTargets,...state.saved])
      const additions=folderTargets.map(v=>v.id).filter(id=>!f.ids.includes(id))
      if(rows.length>L.limits.saved || state.folders.reduce((n,f)=>n+f.ids.length,0)+additions.length>30000)
        return settingsError('片单容量不足，请先移除一些视频')
      f.ids=[...additions,...f.ids]
      state.saved=rows
    }
    if(persist('folders','saved')) toast((full?'已移出「':'已加入「')+f.name+'」')
    drawFolderManager()
    if(folderTargets.length===1) afterItem(folderTargets[0])
    else render(state.shown,state.items)
  }
  function drawFolderManager(){
    const area=$('folder-list'),count=folderTargets.length
    $('folder-heading').textContent=count?'加入片单':'自建片单'
    $('folder-intro').textContent=count?'已选 '+count+' 个视频，加入片单后也会加入收藏夹。移出片单不会取消收藏。':'可用片单整理收藏。打开时只显示所选时间内的投稿。'
    $('folder-submit').textContent=renameFolder?'保存名称':count?'新建并加入':'新建'
    area.replaceChildren()
    for(const f of state.folders){
      const row=node('div','setting-row')
      const open=button('row-label',f.name,()=>{
        if(count) folderAction(f)
        else {$('settings').close();goView('saved',false,f.name)}
      })
      open.title=f.name
      const iconEl=icon('folder')
      open.prepend(iconEl)
      open.append(node('small','',f.ids.length+' 条'))
      row.append(open)
      if(count) {
        const full=folderTargets.every(v=>f.ids.includes(v.id))
        row.append(button(full?'text-action':'muted',full?'移出':'加入',()=>folderAction(f)))
      }else{
        row.append(button('muted','重命名',()=>{
          renameFolder=f
          $('folder-name').value=f.name
          $('folder-submit').textContent='保存名称'
          $('folder-name').focus()
          $('folder-name').select()
        }))
        row.append(button('muted','删除',()=>confirmAction('删除片单','删除「'+f.name+'」？里面的视频仍在收藏夹。','删除',()=>{
          state.folders=state.folders.filter(v=>v!==f)
          if(state.folder===f.name) state.folder=''
          if(renameFolder===f){renameFolder=null;$('folder-name').value=''}
          persist('folders')
          drawFolderManager()
          if(state.view==='saved') render()
        })))
      }
      area.append(row)
    }
    if(!area.childElementCount) area.append(node('p','helper','还没有片单，可以在上方新建。'))
    $('all-folders').hidden=!!count
  }
  $('new-folder').onsubmit=e=>{
    e.preventDefault()
    const name=F.text($('folder-name').value,32)
    if(!name) return settingsError('请填写片单名称')
    if(state.folders.some(f=>f!==renameFolder && f.name===name)) return settingsError('已经有同名片单了')
    $('settings-error').hidden=true
    if(renameFolder){
      if(state.folder===renameFolder.name) state.folder=name
      renameFolder.name=name
      renameFolder=null
    }else{
      if(state.folders.length>=L.limits.folders) return settingsError('最多可建立 100 个片单')
      const f={name,ids:[]}
      state.folders.unshift(f)
      if(folderTargets.length) folderAction(f)
    }
    $('folder-name').value=''
    persist('folders')
    drawFolderManager()
    if(state.view==='saved') render()
  }
  function removeHistory(ids){
    state.history=state.history.filter(v=>!ids.has(v.id))
    for(const id of ids) delete state.progress[id]
    if(persist('history','progress')) toast('已清除 '+ids.size+' 条记录')
    render(state.shown)
  }
  $('clear-history').onclick=()=>{
    const rows=T.select(state.history,period())
    confirmAction('清空记录','清空 '+fixedTime()+'投稿的 '+rows.length+' 条本地记录和进度？其他日期和收藏不受影响。','确认清空',
      ()=>removeHistory(new Set(rows.map(v=>v.id))))
  }
  function openItem(v){
    const area=$('item-actions')
    area.replaceChildren()
    $('item-title').textContent=v.title
    const add=(symbol,title,fn)=>{
      const b=button('',title,()=>{$('item-menu').close();fn()})
      b.prepend(icon(symbol))
      area.append(b)
    }
    if(v.author) add('author','只看这位 UP 主',()=>authorSearch(v.author))
    add('folder','加入自建片单',()=>settings('library',[v]))
    if(state.folder) add('close','移出当前片单',()=>{
      const f=state.folders.find(f=>f.name===state.folder)
      if(f){f.ids=f.ids.filter(id=>id!==v.id);persist('folders');render(state.shown)}
    })
    add('later',isLater(v.id)?'从稍后再看移除':'加入稍后再看',()=>toggleLater(v))
    if(state.view==='later') add('up','移到队首',()=>{
      state.later=[v,...state.later.filter(w=>w.id!==v.id)]
      state.order='default'
      persist('later')
      render(state.shown)
    })
    if(state.history.some(w=>v.id===w.id)) add('trash','移除本条历史和进度',()=>removeHistory(new Set([v.id])))
    add('copy','复制视频链接',()=>copyText(T.videoUrl(v.id),'视频链接已复制'))
    add('copy','复制 BV 号',()=>copyText(v.id,'BV 号已复制'))
    const visit=link('',T.videoUrl(v.id),'在 B 站打开')
    visit.prepend(icon('open'))
    visit.onclick=()=>$('item-menu').close()
    area.append(visit)
    $('item-menu').showModal()
  }
