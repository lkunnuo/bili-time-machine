'use strict'
;(()=>{
  const $=id=>document.getElementById(id)
  const year=$('year'),month=$('month'),scope=$('scope'),order=$('order'),tip=$('tip')
  YearSearch.fill(year,month,scope)
  for(const el of [year,month,scope,order]){
    const v=localStorage.getItem('pref.'+el.id)
    if([...el.options].some(o=>o.value===v)) el.value=v
  }
  year.onchange()
  function read(){
    tip.className=''
    const q=$('word').value.trim()
    if(!q){tip.textContent='也能输入「17年3月 鬼畜」或「@老番茄」。';return}
    try{
      const info=YearSearch.build(q,year.value,month.value,scope.value,order.value)
      tip.textContent='只看 '+YearSearch.label(info.time)+'的投稿 · '+YearSearch.choices[info.scope]
      return info
    }catch(e){tip.className='error';tip.textContent=e.message}
  }
  const form=document.querySelector('form')
  form.oninput=read
  form.onchange=read
  form.onsubmit=e=>{
    e.preventDefault()
    const info=read()
    if(!info) return
    for(const el of [year,month,scope,order]) localStorage.setItem('pref.'+el.id,el.value)
    chrome.tabs.create({url:info.url})
  }
  read()
})()
