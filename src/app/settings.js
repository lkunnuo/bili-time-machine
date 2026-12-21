function settingsError(message){
    $('settings-error').hidden=false
    $('settings-error').textContent=message
    $('settings-error').scrollIntoView({block:'nearest'})
  }
  function confirmAction(title,message,yes,action){
    $('confirm-title').textContent=title
    $('confirm-text').textContent=message
    $('confirm-clear').textContent=yes
    $('confirm-clear').onclick=()=>{
      $('confirm').close()
      action()
    }
    $('confirm').showModal()
  }
  async function copyText(value,success){
    try{
      await navigator.clipboard.writeText(value)
      toast(success)
    }catch{
      const input=node('textarea')
      input.value=value
      ;(document.querySelector('dialog[open]')||document.body).append(input)
      input.select()
      let copied=false
      try{copied=document.execCommand('copy')}catch{}
      input.remove()
      toast(copied?success:'无法自动复制，请在视频链接上右键复制')
    }
  }
  function searchManager(){
    $('live-setting').hidden=!native
    $('live-enabled').checked=state.source!=='local'
    $('record-search').checked=state.recordSearch
    for(const [source,id] of [['pins','pin-list'],['recent','recent-list']]){
      const area=$(id)
      area.replaceChildren()
      for(const s of state[source]){
        const row=node('div','setting-row')
        const b=button('row-label',s.keyword,()=>{$('settings').close();loadSearch(s)})
        b.prepend(icon(source==='pins'?'bookmark':'clock'))
        b.append(node('small','',F.stamp(s)))
        b.title=s.keyword+' · '+F.stamp(s)
        const remove=button('i-button','',()=>{
          state[source]=state[source].filter(item=>item!==s)
          persist(source)
          searchManager()
          updatePin()
        })
        remove.title='移除 '+s.keyword
        remove.setAttribute('aria-label',remove.title)
        remove.append(icon('close'))
        row.append(b,remove)
        area.append(row)
      }
      if(!area.childElementCount) area.append(node('p','helper','暂无记录'))
    }
    $('clear-searches').hidden=!state.recent.length
  }
  $('live-enabled').onchange=()=>sourceChanged($('live-enabled').checked?'both':'local')
  $('record-search').onchange=()=>{
    state.recordSearch=$('record-search').checked
    prefs.set('record-search',state.recordSearch)
  }
  function dataManager(){
    const n=state.items.length
    $('export-count').textContent=fixedTime()+' · 共 '+n+' 个视频，含已加载的搜索结果。导出仅包含视频信息和链接。'
    $('local-count').textContent='收藏 '+state.saved.length+' · 片单 '+state.folders.length+' · 稍后再看 '+state.later.length+' · 历史 '+state.history.length+' · 常用搜索 '+state.pins.length
    $('export-csv').disabled=$('folder-batch').disabled=!n
    $('folder-batch').textContent='将已显示的 '+state.shown+' 条加入片单'
    $('clear-all-history').disabled=!state.history.length
    $('clear-later').disabled=!state.later.length
  }
  const tabs=['library','search','player','data']
  function settings(tab='library',targets=[]){
    $('suggest').hidden=true
    $('settings-error').hidden=true
    $('settings-title').textContent=targets.length?'加入片单':'我的时光机'
    $('settings').querySelector('.settings-tabs').hidden=!!targets.length || $('watch').open
    folderTargets=targets
    renameFolder=null
    $('folder-name').value=''
    for(const name of tabs) {
      $('page-'+name).hidden=name!==tab
      pressed($('tab-'+name),name===tab)
    }
    if(tab==='library') drawFolderManager()
    if(tab==='search') searchManager()
    if(tab==='player') playerManager()
    if(tab==='data') dataManager()
    if(!$('settings').open) $('settings').showModal()
    $('settings').scrollTop=0
    if(targets.length && !state.folders.length) $('folder-name').focus()
  }
  for(const name of tabs) $('tab-'+name).onclick=()=>settings(name)
  $('options').onclick=()=>settings()
  $('help-open').onclick=()=>$('about').click()
  $('folder-batch').onclick=()=>settings('library',state.items.slice(0,state.shown))
  $('clear-all-history').onclick=()=>confirmAction('清空全部历史','移除本机所有年份的观看历史和播放进度？收藏与片单不受影响。','清空全部历史',()=>{
    removeHistory(new Set(state.history.map(v=>v.id)))
    dataManager()
  })
  $('clear-later').onclick=()=>confirmAction('清空稍后再看','移除所有年份的 '+state.later.length+' 条稍后再看？','确认清空',()=>{
    state.later=[]
    persist('later')
    dataManager()
    render(state.shown)
  })
  function exportFile(format,content){
    if(desktop){
      try{desktop.postMessage(JSON.stringify({type:'export',format,content}))}
      catch{settingsError('导出失败，当前数据仍保存在本机。')}
      return
    }
    const csv=format==='csv'
    const blob=new Blob([csv?'\uFEFF':'',content],{type:csv?'text/csv;charset=utf-8':'application/json'})
    const url=URL.createObjectURL(blob)
    const a=node('a')
    a.href=url
    a.download='B站时光机-'+(csv?'片单':'本机备份')+'-'+T.today()+'.'+format
    document.body.append(a)
    a.click()
    a.remove()
    setTimeout(()=>URL.revokeObjectURL(url),30000)
  }
  $('export-csv').onclick=()=>exportFile('csv',F.csv(state.items))
  $('export-backup').onclick=()=>exportFile('json',store.backup(state))
  $('import-backup').onclick=()=>$('backup-file').click()
  $('backup-file').onchange=async()=>{
    const file=$('backup-file').files[0]
    $('backup-file').value=''
    if(!file) return
    if(file.size>16*1024*1024) return settingsError('备份超过 16 MB，请确认选择了正确的文件')
    try{
      const {gain,result}=store.merge(state,await file.text())
      const summary='将新增 '+gain.saved+' 条收藏、'+gain.folders+' 个片单、'+gain.later+' 条稍后再看、'+gain.history+' 条历史和 '+gain.pins+' 个常用搜索。同名片单会合并。'
      confirmAction('合并本机备份',summary,'确认导入',()=>{
        const original=libraryKeys.map(k=>[k,prefs.get(k,null)])
        const committed=[]
        for(const [key] of original){
          if(!prefs.set(key,result[key])){
            for(const [k,value] of original) if(committed.includes(k)) {
              try {if(value===null) localStorage.removeItem(DB+k);else prefs.set(k,value)}catch{}
            }
            return settingsError('本地空间不足或被禁用，未能完成合并。')
          }
          committed.push(key)
        }
        Object.assign(state,result)
        $('settings-error').hidden=true
        render(state.shown)
        dataManager()
        toast('备份已合并')
      })
    }catch(e){settingsError(e.message)}
  }
