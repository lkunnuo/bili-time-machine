// Smoke test against the real, unmodified public Bilibili embedded player.
// No media is recorded. The test only checks the element's public playback state.
'use strict'
const {chromium}=require('playwright')
const {pathToFileURL}=require('node:url')
const path=require('node:path')
const assert=require('node:assert/strict')
async function run(){
  const browser=await chromium.launch({channel:process.env.BROWSER||'chrome',headless:true,args:['--mute-audio']})
  try{
    const p=await browser.newPage({viewport:{width:1380,height:900},locale:'zh-CN'})
    const errors=[]
    p.on('pageerror',err=>{if(err.stack?.includes('file:///'))errors.push(err.message)})
    await p.goto(pathToFileURL(path.resolve('B站时光机.html')).href)
    const first=process.env.TEST_BV||'BV1Sx41117dD'
    if(process.env.TEST_SLIDE){
      const featured=await p.locator('#slide-link').getAttribute('data-key')
      await p.locator('#slide-link').click()
      assert.ok((await p.locator('#visit').getAttribute('href')).includes(featured))
    }else await p.locator('[data-key="'+first+'"] .video-link').click()
    const check=async()=>{
      const link=await p.locator('#visit').getAttribute('href')
      const src=new URL(await p.locator('#screen iframe').getAttribute('src'))
      assert.ok(link.includes(src.searchParams.get('bvid')))
      const frame=await p.locator('#screen iframe').elementHandle().then(h=>h.contentFrame())
      const ready=await frame.waitForFunction(()=>{
        const v=document.querySelector('video')
        return !!(v && v.readyState>=2 && v.currentTime>1.2 && !v.paused)
      },null,{timeout:55000}).then(()=>true,()=>false)
      if(!ready) await p.screenshot({path:'.work/player-problem.png'})
      console.log(link,await frame.locator('video').evaluateAll(vs=>vs.map(v=>({playing:!v.paused,time:v.currentTime,length:v.duration,ready:v.readyState}))))
      assert.ok(ready,'No verified playback within 55 seconds.')
    }
    await check()
    await p.screenshot({path:'.work/playing.png'})
    await p.locator('#next').click()
    await check()
    await p.locator('#watch .close').click()
    await p.waitForSelector('#screen iframe',{state:'detached'})
    await p.locator('#history').click()
    assert.equal(await p.locator('#grid article').count(),2)
    assert.deepEqual(errors,[])
    console.log('OK player, next, close, history')
  }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
