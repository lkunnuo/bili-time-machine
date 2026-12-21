// Runs on a normal Bilibili search page. Read only the public video cards,
// never the account area, cookies, page scripts, storage or network traffic.
(() => {
  const text = (card, selector) => card.querySelector(selector)?.textContent.trim() || ''
  const cards = [...document.querySelectorAll('.bili-video-card')].slice(0, 60)
  const rows = []
  // Bilibili omits the year for dates in the current year. Only expand those
  // dates if both visible endpoints independently confirm this calendar year.
  const current = new Date(Date.now()+28800000).getUTCFullYear()
  const bound = side => {
    const parts = text(document,'.search-date-picker__trigger .date-trigger.'+side+'.selected')
      .match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/)
    return parts && Number(parts[1])===current ? Date.UTC(current,+parts[2]-1,+parts[3]) : NaN
  }
  const begin = bound('start'), end = bound('end')
  const number = label => {
    const value = label.replaceAll(',', '').trim()
    return Math.round((Number.parseFloat(value) || 0) *
      (/[亿億]/.test(value) ? 1e8 : /[万萬]/.test(value) ? 1e4 : 1))
  }
  for (const [position,card] of cards.entries()) {
    const link = card.querySelector('a[href*="/video/BV"]')
    const bvid = link?.pathname.match(/\/video\/(BV[0-9A-Za-z]{10})(?:\/|$)/)?.[1]
    const title = text(card,'.bili-video-card__info--tit, h3')
    const author = text(card,'.bili-video-card__info--author')
    const date = card.querySelector('.bili-video-card__info--date, time')
    const printed = [date?.dateTime, date?.title, date?.textContent].filter(Boolean).join(' ')
    let match = printed.match(/\b(20\d\d)[年./-]\s?(\d{1,2})[月./-]\s?(\d{1,2})(?:日|\b)/)
    if(!match && begin<=end) {
      const short = printed.match(/^\s*·?\s*(\d{1,2})月(\d{1,2})日\s*$/)
      if (short) {
        const day=Date.UTC(current,Number(short[1])-1,Number(short[2]))
        if(day>=begin && day<=end) match=['',current,short[1],short[2]]
      }
    }
    if (!bvid || !title || !match) continue
    const [, y, m, d] = match.map(Number)
    // The page provides a calendar date, not a time of day. Keep a date string.
    const stamp = new Date(Date.UTC(y,m-1,d))
    if (stamp.getUTCMonth()+1 !== m || stamp.getUTCDate() !== d || stamp.getUTCFullYear() !== y) continue
    const image = card.querySelector('.bili-video-card__image img, picture img, img')
    const pic = [image?.currentSrc, image?.getAttribute('src'), image?.dataset.src,
      card.querySelector('source')?.getAttribute('srcset')]
      .find(v => v && /\/\/[a-z0-9.-]+\.(?:hdslb|biliimg)\.com\//i.test(v)) || ''
    const stats=card.querySelectorAll('.bili-video-card__stats--left .bili-video-card__stats--item')
    const dm=stats[1]?.textContent.trim().replaceAll(',','') || ''
    const danmaku=/^\d{1,9}(?:\.\d{1,2})?[万萬亿億]?$/.test(dm)?number(dm):null
    rows.push({ position, bvid, title: title.slice(0,180), author: author.slice(0,80),
      date: stamp.toISOString().slice(0,10), pic: pic.split('@')[0].slice(0,240),
      play: number(text(card,'.bili-video-card__stats--item')), danmaku,
      duration: text(card,'.bili-video-card__stats__duration').slice(0,12) })
  }
  const normalTitle=/-哔哩哔哩_bilibili$/i.test(document.title)
  const blocked = !normalTitle && /验证码|安全验证|访问受限|出错啦|请求被拦截|412|captcha|verification/i.test(document.title)
  const empty = !cards.length && !!document.querySelector('.search-nodata-container, .search-content .no-data, .search-empty, .bili-empty, .empty-content, .search-nothing, .no-result')
  const more = [...document.querySelectorAll('.vui_pagenation--btn, .vui_pagenation button, .vui-pagination button')]
    .some(b=>/下一页|下一頁|next/i.test(b.textContent) && !b.disabled && !/disabled/.test(b.className))
  return { rows, blocked, empty, more: more || cards.length >= 40, count: cards.length }
})()
