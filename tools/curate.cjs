// Editorial helper. Store only the displayed public metadata of one results page.
// Optional, not invoked on launch. Each operation is serial and bounded.
'use strict'
const { chromium } = require('playwright')
const { mkdirSync, existsSync, readFileSync, writeFileSync, appendFileSync } = require('node:fs')
const { setTimeout: delay } = require('node:timers/promises')
const readCards = readFileSync('src/read-search.js','utf8')
const folder = '.work/catalog/'
mkdirSync(folder, { recursive:true })
const log = s => {
  const line = new Date().toISOString()+' '+s
  appendFileSync('.work/catalog.log', line+'\n')
  console.log(line)
}
const T=require('../src/core.js')
const jobs=process.argv.slice(2).map(a=>[Number(a.slice(0,4)),a.slice(5)])
async function run(){
  if(!jobs.length) {
    console.log('Supply an explicit year-topic pair, e.g. node tools/curate.cjs 2017-音乐')
    return
  }
  const browser = await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio']})
  try {
    const p = await browser.newPage({viewport:{width:1366,height:800},locale:'zh-CN',timezoneId:'Asia/Shanghai'})
    await p.route('**/*', route => ['image','media','font'].includes(route.request().resourceType()) ?
      route.abort() : route.continue())
    let lastPage=0
    let errors=0
    for(const [year,topic] of jobs) {
      if(!/^[\p{L}\p{N} ]{1,40}$/u.test(topic)) throw Error('Bad selection')
      const source=T.official({year,keyword:topic,order:'click'})
      const name = folder+year+'-'+topic+'.json'
      if(existsSync(name)) continue
      if (existsSync('.work/stop-curation')) break
      await delay(Math.max(0,15000-(Date.now()-lastPage)))
      if (existsSync('.work/stop-curation')) break
      lastPage=Date.now()
      let result
      try {
        const r=await p.goto(source,{waitUntil:'domcontentloaded',timeout:35000})
        if (r.status()===412 || r.status()===429) { log('Paused, server limit.'); break }
        result=await p.evaluate(readCards)
        if(!result.blocked && !result.rows.length) {
          await p.locator('.bili-video-card__info--date').first().waitFor({state:'attached',timeout:5500}).catch(()=>{})
          result=await p.evaluate(readCards)
        }
      } catch(e) { log(year+' '+topic+' '+e.message.slice(0,80)) }
      if(result?.blocked) { log('Paused, verification required.'); break }
      const rows = (result?.rows || []).filter(v=>v.date.startsWith(year+'-') && T.validDate(v.date))
      if(!rows.length) {
        log(year+' '+topic+' empty ('+result?.count+' cards)')
        if (++errors>=3) break
        continue
      }
      errors=0
      log(year+' '+topic+' '+rows.length+' cards, '+rows.filter(v=>v.pic).length+' covers')
      writeFileSync(name,JSON.stringify({year,topic,source,rows}))
    }
  } finally { await browser.close() }
}
run().catch(e=>{console.log(e);process.exitCode=1})
