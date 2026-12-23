'use strict'
const Calendar = (() => {
  const pad = n => String(n).padStart(2,'0')
  const iso = date => date.toISOString().slice(0,10)
  const date = key => new Date(key+'T00:00:00Z')
  const today = (now = new Date()) => [now.getFullYear(),pad(now.getMonth()+1),pad(now.getDate())].join('-')
  const add = (key,n) => iso(new Date(+date(key)+86400000*n))
  const weekday = key => (date(key).getUTCDay()+6)%7
  const monday = key => add(key,-weekday(key))
  const first = key => key.slice(0,7)+'-01'
  function shift(key, months, wanted = Number(key.slice(8))) {
    const d = date(first(key))
    d.setUTCMonth(d.getUTCMonth()+months+1,0)
    d.setUTCDate(Math.min(wanted,d.getUTCDate()))
    return iso(d)
  }
  function week(key) {
    const thu = add(monday(key),3)
    return 1+Math.floor((date(thu)-date(thu.slice(0,4)+'-01-01'))/604800000)
  }
  const holidays = new Map()
  function holiday(key) {
    const y = +key.slice(0,4)
    if (!holidays.has(y)) {
      // Gregorian Easter, Meeus/Jones/Butcher
      const floor = Math.floor, a=y%19, b=floor(y/100), c=y%100
      const h=(19*a+b-floor(b/4)-floor((b-floor((b+8)/25)+1)/3)+15)%30
      const l=(32+2*(b%4)+2*floor(c/4)-h-c%4)%7
      const easter=add(y+'-03-22',h+l-7*floor((a+11*h+22*l)/451))
      const sunday = m => add(y+m,6-weekday(y+m)).slice(5)
      holidays.set(y,{
        '01-01':'Naujieji metai','02-16':'Lietuvos valstybės atkūrimo diena',
        '03-11':'Lietuvos nepriklausomybės atkūrimo diena',
        [easter.slice(5)]:'Šv. Velykos',[add(easter,1).slice(5)]:'Antroji Velykų diena',
        '05-01':'Tarptautinė darbo diena',[sunday('-05-01')]:'Motinos diena',
        [sunday('-06-01')]:'Tėvo diena','06-24':'Joninės','07-06':'Karaliaus Mindaugo karūnavimo diena',
        '08-15':'Žolinė','11-01':'Visų Šventųjų diena','11-02':'Vėlinės',
        '12-24':'Šv. Kūčios','12-25':'Šv. Kalėdos','12-26':'Antroji Kalėdų diena'
      })
    }
    const label=holidays.get(y)[key.slice(5)] || ''
    return key.endsWith('-05-01') && weekday(key)===6 ? 'Darbo ir Motinos diena' : label
  }
  const validDate = s => typeof s==='string' && /^(19|20|21)\d\d-\d\d-\d\d$/.test(s) && isFinite(date(s)) && iso(date(s))===s
  const yearStart=k=>k.slice(0,4)+'-01-01'
  function weeks(k){
    const result=[],start=first(k),end=add(shift(start,1),-1)
    for(let d=monday(start);d<=end;d=add(d,7))
      result.push([d<start?start:d,add(d,6)>end?end:add(d,6)])
    return result
  }
  const monthly=['work','memo','balance','action','review']
  const anchor=(page,k)=>monthly.includes(page)?first(k):yearStart(k)
  const percent=n=>Number.isInteger(n)&&n>=0&&n<=100
  const validId=id=>typeof id==='string'&&/^[a-z0-9-]{1,60}$/i.test(id)
  // Before the volumes were joined, notes for July to December were kept under July 1.
  const sheetDay=e=>e.page==='notes'&&e.day.endsWith('-07-01')?yearStart(e.day):e.day
  function checkSheet(e,unique){
    const {page,slot,day,due}=e
    const limits={values:1,priorities:8,goals:2,longterm:2,habits:2,review:9,work:6,memo:6,balance:8,action:8,notes:1,journal:1,goalnote:2}
    if(typeof page!=='string'||!Object.hasOwn(limits,page)||anchor(page,day)!==sheetDay(e)||
      !Number.isInteger(slot)||slot<0||slot>=limits[page])throw Error('Skiltis')
    if(page==='balance'||page==='review'){
      const field=day+page+slot
      if(unique.has(field)||page==='review'&&slot===7&&day.endsWith('-01-01'))throw Error('Laukas')
      unique.add(field)
    }
    if(page==='balance'){
      const focus=day+'focus'
      if(!percent(e.score)||typeof e.focus!=='boolean'||e.title.length>60)throw Error('Balansas')
      if(e.focus){
        if(unique.has(focus+'2'))throw Error('Sritys')
        unique.add(focus+(unique.has(focus+'1')?'2':'1'))
      }
    }
    if(['goals','longterm','habits'].includes(page)&&(!validDate(due)||due<day||page!=='longterm'&&yearStart(due)!==day))throw Error('Data')
    if(page==='habits'&&(!Array.isArray(e.marks)||e.marks.length!==12||!e.marks.every(n=>n===null||percent(n))))throw Error('Įprotis')
    if(page==='work'||page==='memo'){
      const range=weeks(day)[slot]
      if(!range||page==='work'&&due!==''&&(!validDate(due)||due<range[0]||due>range[1]))throw Error('Savaitė')
    }
    if(page==='work'&&e.goal!==''&&!validId(e.goal))throw Error('Tikslas')
  }
  function pack(items){
    return items.some(e=>['sheet','leave'].includes(e.type))?{version:2,books:true,items}:{version:1,items}
  }
  // Calendar projections share their source ID. They never enter a backup twice.
  function index(items){
    const byDay=new Map(), sheets=new Map()
    function put(map,key,e){
      if(!map.has(key))map.set(key,[])
      map.get(key).push(e)
    }
    for(const e of items){
      if(e.type==='sheet'){
        put(sheets,e.page+sheetDay(e),e)
        if(['work','goals','longterm'].includes(e.page)&&e.due)
          put(byDay,e.due,{...e,day:e.due,type:e.page==='work'?'task':'priority',title:(e.page==='work'?'':'Tikslas · ')+e.title})
      }else if(e.type==='leave'){
        for(let d=e.day;d<=e.until;d=add(d,1))put(byDay,d,{...e,day:d,type:'note',vacation:true,title:'Atostogos · '+e.title})
      }else put(byDay,e.day,e)
    }
    for(const rows of byDay.values())rows.sort((a,b)=>(a.time||'z').localeCompare(b.time||'z'))
    return {byDay,sheets}
  }
  function validate(data) {
    const ids = new Set()
    const unique=new Set()
    const books=data?.version===2&&data.books===true
    if((!books&&data?.version!==1)||!Array.isArray(data.items))throw Error('Formatas')
    for(const e of data.items) {
      if(!e || !validId(e.id) || ids.has(e.id)
        || !validDate(e.day) || !(['event','priority','task','note'].includes(e.type)||books&&['sheet','leave'].includes(e.type))
        || typeof e.title!=='string' || !e.title.trim() || e.title.length>2000
        || typeof e.done!=='boolean' || typeof e.time!=='string'
        || !(e.type==='event' ? /^([01]\d|2[0-3]):[0-5]\d$/.test(e.time) : e.time==='')) throw Error('Įrašas')
      if(e.type==='sheet')checkSheet(e,unique)
      if(e.type==='leave'&&(!validDate(e.until)||e.until<e.day||e.until>add(e.day,365)))throw Error('Atostogos')
      ids.add(e.id)
    }
    return data.items
  }
  return {pad,today,add,weekday,monday,first,shift,week,holiday,validDate,validate,yearStart,weeks,anchor,pack,index}
})()
if(typeof module!=='undefined') module.exports=Calendar
