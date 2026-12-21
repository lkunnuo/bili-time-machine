'use strict'
const assert=require('node:assert/strict')
const path=require('node:path')
const fs=require('node:fs')
const {pathToFileURL}=require('node:url')
const {chromium}=require('playwright')
const T=require('../src/core.js')
const dir=path.resolve('B站年份筛选插件')
const manifest=JSON.parse(fs.readFileSync(path.join(dir,'manifest.json')))
assert.deepEqual(manifest.content_scripts[0].matches,['https://search.bilibili.com/*'])
assert.ok(!manifest.permissions && !manifest.host_permissions)
const live=process.argv.includes('--live')
const select='#bty-search'
async function run(){
  // Only install into a new disposable browser context.
  const context=await chromium.launchPersistentContext('',{channel:'msedge',headless:true,
    locale:'zh-CN',viewport:{width:1440,height:1090},
    args:['--mute-audio','--disable-extensions-except='+dir,'--load-extension='+dir]})
  try {
    const popup=context.pages()[0]||await context.newPage()
    await popup.setViewportSize({width:350,height:411})
    await popup.addInitScript(()=>{window.chrome.tabs={create:({url})=>{window.launched=url}}})
    await popup.goto(pathToFileURL(path.join(dir,'popup.html')).href)
    await popup.locator('#word').fill('2017年 我的世界')
    await popup.screenshot({path:'.work/popup.png'})
    await popup.locator('button').click()
    const target=await popup.evaluate(()=>window.launched)
    assert.ok(target)
    const u=new URL(target)
    assert.equal(u.searchParams.get('keyword'),'我的世界')
    assert.equal(u.searchParams.get('pubtime_end_s'),'1514735999')
    assert.equal(u.hash,'#bty=all')
    const p=await context.newPage()
    p.setDefaultTimeout(8000)
    const card=(i,date,title='我的世界')=>'<div class="video-list-item"><div class="bili-video-card"><a href="https://www.bilibili.com/video/BV123456789'+i+'/"></a><h3 class="bili-video-card__info--tit">'+title+'</h3><span class="bili-video-card__info--date">'+date+'</span></div></div>'
    const fixture='<!doctype html><html><head><title>B站测试</title></head><body><div class="search-header"></div><div class="video-list">'+card(1,'2016-12-31')+card(2,'2017年1月1日')+card(3,'2017年12月31日')+card(4,'2018年1月1日')+card(5,'昨天')+card(6,'2017年2月2日','其他')+card(2,'2017年1月1日')+'</div></body></html>'
    await p.route('https://search.bilibili.com/**',r=>r.fulfill({contentType:'text/html;charset=utf-8',body:fixture}))
    await p.goto(target)
    await p.locator(select).waitFor()
    const summary=()=>p.locator(select+' #summary').textContent()
    const checkCount=async expected=>{
      await p.waitForFunction(expected=>document.querySelectorAll('.video-list-item:not([data-bty-hidden])').length===expected,expected)
      assert.equal(await p.locator('.video-list-item:visible').count(),expected)
    }
    await checkCount(2)
    await p.locator(select+' #scope').selectOption('related')
    await checkCount(3)
    await p.evaluate(html=>document.querySelector('.video-list').insertAdjacentHTML('beforeend',html),card(7,'2017年3月3日')+card(9,'2020-01-05'))
    await checkCount(4)
    await p.locator(select+' #scope').selectOption('title')
    await checkCount(3)
    await p.locator(select+' #month').selectOption('3')
    await p.locator(select+' #run').click()
    await p.waitForURL(url=>Number(url.searchParams.get('pubtime_begin_s'))===T.calendar(2017,3).begin)
    await p.locator(select).waitFor()
    await checkCount(0)
    await p.locator(select+' #clear').click()
    await p.waitForURL(url=>!url.searchParams.has('pubtime_begin_s'))
    await checkCount(7)
    console.log('Edge loaded the extension. Popup URL, date boundaries, strict keywords, duplicates, unknown dates, dynamic cards, month selection and reset OK.')
    if(!live) return
    const page=await context.newPage()
    page.setDefaultTimeout(20000)
    const status=()=>page.locator(select+' #summary').textContent()
    const checkLive=async (year,keyword,month=0,allowEmpty=false)=>{
      await page.locator(select).waitFor()
      await page.locator('.video-list-item .bili-video-card__info--date').first().waitFor({state:'attached'})
      await page.waitForTimeout(1800)
      // If an optional sign-in invitation covers the public cards, use its
      // visible close button. Do not act on verification or required sign-in.
      if(await page.locator('.bili-mini-mask:visible').count() &&
        await page.getByText('扫码登录',{exact:true}).first().isVisible()){
        const dismiss=page.locator('.bili-mini-close:visible, .bili-mini-login-right .close:visible').first()
        if(!await dismiss.isVisible()) throw Error('Sign-in dialog has no visible dismissal control')
        await dismiss.click()
        await page.locator('.bili-mini-mask').first().waitFor({state:'hidden',timeout:4000})
        console.log('Closed optional sign-in prompt using its X.')
      }
      const source=await page.locator('.video-list-item').evaluateAll(els=>els.map(el=>({
        title:el.querySelector('.bili-video-card__info--tit')?.textContent,
        date:el.querySelector('.bili-video-card__info--date')?.textContent,
        link:el.querySelector('a[href*="/video/BV"]')?.pathname
      })))
      if(allowEmpty) await page.screenshot({path:'.work/plugin2.png'})
      console.log('Source',source.length,'title hits',source.filter(r=>keyword.test(r.title)).length,source.slice(0,2))
      const results=await page.locator('.video-list-item:visible').evaluateAll(rows=>rows.map(el=>({
        title:el.querySelector('.bili-video-card__info--tit')?.textContent,
        author:el.querySelector('.bili-video-card__info--author')?.textContent,
        date:el.querySelector('.bili-video-card__info--date')?.textContent,
        link:el.querySelector('a[href*="/video/BV"]')?.pathname
      })))
      console.log(await status(),await page.locator(select+' #scope').inputValue(),results[0],page.url())
      if(!results.length && allowEmpty){
        assert.ok((await status()).includes('本页无匹配'))
        assert.ok(!source.some(r=>keyword.test(r.title) && r.date?.includes(year+'年')))
      }else assert.ok(results.length>0)
      for(const result of results){
        assert.ok(result.date?.includes(year+'年'))
        if(month) assert.ok(result.date.includes(year+'年'+month+'月'))
        assert.ok(keyword.test(result.title+' '+result.author),result.title)
      }
      return source.map(r=>r.link)
    }
    await page.goto(target,{waitUntil:'domcontentloaded',timeout:30000})
    const initial=await checkLive(2017,/我的世界|minecraft/i)
    await page.screenshot({path:'.work/live-plugin.png'})
    await page.locator(select+' #word').fill('鬼畜')
    await page.locator(select+' #run').click()
    await page.waitForURL(url=>url.searchParams.get('keyword')==='鬼畜')
    const before=await checkLive(2017,/鬼畜/)
    assert.ok(before.some(href=>!initial.includes(href)))
    await page.screenshot({path:'.work/plugin-keyword.png'})
    const next=page.getByRole('button',{name:'下一页',exact:true}).first()
    await next.click()
    await page.waitForURL(url=>url.searchParams.get('page')==='2')
    await page.waitForTimeout(1200)
    const second=await checkLive(2017,/鬼畜/,0,true)
    assert.ok(second.some(href=>!before.includes(href)))
    await page.locator(select+' #month').selectOption('3')
    await page.locator(select+' #run').click()
    await page.waitForURL(url=>Number(url.searchParams.get('pubtime_begin_s'))===T.calendar(2017,3).begin)
    await checkLive(2017,/鬼畜/,3)
    console.log('Live extension: year-specific term, pagination, changed keyword and month verified.')
  }finally{await context.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
