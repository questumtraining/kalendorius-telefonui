'use strict'
const Views = (() => {
  const {add,pad,weekday,monday,first,week,holiday,validDate}=Calendar
  const names='Sausis Vasaris Kovas Balandis Gegužė Birželis Liepa Rugpjūtis Rugsėjis Spalis Lapkritis Gruodis'.split(' ')
  const days='Pirmadienis Antradienis Trečiadienis Ketvirtadienis Penktadienis Šeštadienis Sekmadienis'.split(' ')
  const monthName=k=>names[+k.slice(5,7)-1]
  const repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('')
  const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
  // Rough line count. Print layouts let long sheets flow over several pages.
  const bulk=items=>items.reduce((n,e)=>n+e.title.split('\n').reduce((m,s)=>m+Math.ceil(s.length/40),0),0)
  const vertical=s=>'<span class="vertical">'+s+'</span>'
  const flags=(k,state)=>[holiday(k)?'holiday':'',k===state.today?'today':'',k===state.key?'selected':''].join(' ')
  const open=(k,label,cls='',count=0)=>`<button class="${cls}" data-day="${k}" aria-label="${k} ${days[weekday(k)]} ${holiday(k)}${count?`, įrašų ${count}`:''}" ${cls.split(" ").includes("today")?'aria-current="date"':''} ${validDate(k)?'':'disabled'}>${label}</button>`
  function grid(state,key,mini=false) {
    const start=monday(first(key))
    const row=(i)=>{
      const mon=add(start,i*7)
      const active=mon===monday(state.key)
      const empty=first(add(mon,6))!==first(key) && first(mon)!==first(key)
      if(empty && !mini) return '<span class="blank"></span>'+repeat(7,()=>'<span class="cell"></span>')
      const weekLink=empty?'<span></span>':`<button class="number" data-week="${mon<first(key)?first(key):mon}" aria-label="${week(mon)} savaitė">${week(mon)}${mini?'': ' savaitė'}</button>`
      return weekLink+repeat(7,j=>{
        const k=add(mon,j)
        if(first(k)!==first(key)) return '<span class="cell"></span>'
        const items=state.byDay.get(k)||[]
        const count=items.length
        const caption=holiday(k)
        const previews=items.slice(0,2).map(e=>`<span class="preview ${e.done?'done':''}">${e.time || (e.type==='priority'?'●':'○')} ${esc(e.title)}</span>`).join('')
        const info=mini?'':`<em>${caption}</em>${previews}${count>2?'<small>+'+(count-2)+'</small>':''}${count?'<b>'+count+'</b>':''}`
        return open(k,`<span class="digit">${+k.slice(8)}</span>${info}`,'cell '+flags(k,state)+(mini&&active?' active':'')+(mini&&count?' marked':'')+(items.some(e=>e.vacation)?' vacation':''),count)
      })
    }
    const titles=days.map(d=>`<span class="weekday"><strong>${d[0]}</strong><span>${d.slice(1)}</span></span>`).join('')
    return `<div class="${mini?'mini':'grid'}"><span></span>${titles}${repeat(6,row)}</div>`
  }
  function entry(e){
    const check=['priority','task'].includes(e.type)
    return `<div class="line">${check?`<button data-check="${e.id}" aria-pressed="${e.done}" aria-label="Atlikta · ${esc(e.title)}">${e.done?'✓':''}</button>`:''}
      <button data-edit="${e.id}" class="${e.done?'done':''}">${e.time?'<time>'+e.time+'</time>':''}<span>${esc(e.title)}</span></button></div>`
  }
  function list(type,label,items,n,k){
    const rows=items.filter(e=>e.type===type)
    return `<section class="list ${type}">${vertical(label)}<div>${rows.map(entry).join('')}${repeat(Math.max(1,n-rows.length),()=>`<button class="write" data-new="${type}" data-for="${k}" aria-label="Pridėti · ${label}">${type==='note'?'':'<span aria-hidden="true"></span>'}</button>`)}</div></section>`
  }
  function schedule(k,items,paired,hours){
    const events=items.filter(e=>e.type==='event')
    const slots=hours.map(i=>{
      const hour=pad(i), rows=events.filter(e=>e.time.startsWith(hour))
      if(i<6&&!rows.length)return '<div class="hour spacer" aria-hidden="true"></div>'
      const cells=repeat(2,half=>{
        const time=hour+(half?':30':':00')
        const booked=rows.filter(e=>Number(e.time.slice(3)>=30)===half)
        const addButton=`<button class="slot${half?' half':''}" data-new="event" data-for="${k}" data-time="${time}" aria-label="Pridėti ${time}"><time datetime="${time}">${i}<sup>${time.slice(3)}</sup></time></button>`
        return booked.length ? `<div class="booked">${booked.map(entry).join('')}${addButton}</div>` : addButton
      })
      return paired?`<div class="hour${rows.length?' occupied':''}">${cells}</div>`:cells
    }).join('')
    return `<div class="schedule">${slots}</div>`
  }
  function day(state){
    const k=state.key, wd=weekday(k)
    const sat=add(k,5-wd), sun=add(sat,1)
    const paired=wd>=5&&first(sat)===first(sun)&&validDate(sat)&&validDate(sun)
    const dates=paired?[sat,sun]:[k]
    // Both sides use one sequence of hour tracks, including any early bookings.
    const hours=Array.from({length:24},(_,i)=>i).filter(i=>i>=6||dates.some(d=>
      state.byDay.get(d)?.some(e=>e.type==='event'&&Number(e.time.slice(0,2))===i)))
    // A printed week uses six sheets. Each month begins on a left leaf.
    const right=wd===6||wd<5&&(wd+Math.min(5,weekday(first(k))))%2===1
    const heading=(d,end)=>`<div class="datehead${end?' right':''}${d===k?' chosen':''}">
      ${vertical(days[weekday(d)])}<button class="big" data-day="${d}" aria-label="${days[weekday(d)]} ${d}" aria-pressed="${d===k}">${d.slice(8)}</button><em>${holiday(d)}</em></div>`
    const top=heading(dates[0],!paired&&right)+`<div class="dayindex"><button data-month="${k}">${monthName(k)}</button>${grid(state,k,true)}</div>`+(paired?heading(sun,true):'')
    const quick='<div class="quick"><button data-scroll=".schedule">Laikas</button><button data-scroll=".priority">Darbai</button><button data-scroll=".note">Užrašai</button></div>'
    const columns=dates.map(d=>{
      const items=state.byDay.get(d)||[]
      return `<section class="columns${k===d?' chosen':''}" aria-label="${days[weekday(d)]} ${d}">${schedule(d,items,paired,hours)}<div>${
        list('priority','Patys svarbiausi darbai',items,paired?3:5,d)+list('task','Kiti dienos darbai',items,paired?4:5,d)+list('note','Pastabos / užrašai',items,4,d)
      }</div></section>`
    }).join('')
    const dense=dates.some(d=>bulk(state.byDay.get(d)||[])>12)
    return `<article class="page${paired?' weekend':''}${dense?' dense':''}"><div class="daytop">${top}</div>${quick}<div class="leavesOfDay" style="--hours:${hours.length}">${columns}</div></article>`
  }
  function legend(year){
    const labels=[]
    for(let d=year+'-01-01';d.startsWith(year);d=add(d,1)){
      if(holiday(d))labels.push(open(d,'<time>'+d.slice(5)+'</time>'+holiday(d)))
    }
    return '<aside class="legend" aria-label="Šventės">'+labels.join('')+'</aside>'
  }
  function agendaDay(d,i,s){
    if(!validDate(d))return ''
    const items=s.byDay.get(d)||[]
    const notes=items.filter(e=>e.type==='note')
    const tasks=items.filter(e=>e.type!=='note')
    const label='<span class="digit">'+d.slice(8)+'</span>'+days[i]+'<em>'+holiday(d)+'</em>'
    return `<section class="${flags(d,s)}">
      ${open(d,label,flags(d,s),items.length)}
      <div>${tasks.map(entry).join('')}<button class="write" data-new="task" data-for="${d}" aria-label="Pridėti darbą · ${d}"></button></div>
      <div class="memo">${notes.map(entry).join('')}<button data-new="note" data-for="${d}" aria-label="Pridėti pastabą · ${d}">＋ Pastaba</button></div>
    </section>`
  }
  function render(s){
    const k=s.key
    if(s.view==='day') return day(s)
    if(s.view==='year') return '<div class="big">'+k.slice(0,4)+'</div><div class="annual">'+repeat(12,i=>{
      const m=k.slice(0,5)+pad(i+1)+'-01'
      return `<section><button data-month="${m}">${names[i]}</button>${grid(s,m,true)}</section>`
    })+'</div>'+legend(k.slice(0,4))
    if(s.view==='week') return `<div class="spread${bulk(Array.from({length:7},(_,i)=>s.byDay.get(add(monday(k),i))||[]).flat())>30?' dense':''}"><h1>${week(k)} savaitė</h1><div class="agenda">${repeat(7,i=>agendaDay(add(monday(k),i),i,s))}</div></div>`
    return `<div class="spread"><h1>${monthName(k)}</h1>${grid(s,k)}</div>`
  }
  function period({key:k,view:v}){
    if(v==='year')return k.slice(0,4)
    if(v==='week'){
      const a=monday(k),end=add(a,6),b=validDate(end)?end:'2199-12-31'
      return a.slice(0,4)===b.slice(0,4)?a.slice(0,4)+' · '+a.slice(5)+' – '+b.slice(5):a+' – '+b
    }
    return (v==='day'?['Sausio','Vasario','Kovo','Balandžio','Gegužės','Birželio','Liepos','Rugpjūčio','Rugsėjo','Spalio','Lapkričio','Gruodžio'][+k.slice(5,7)-1]+' '+(+k.slice(8))+' d.':monthName(k))+' · '+k.slice(0,4)
  }
  return {render,period,esc,repeat,names,grid,vertical,bulk}
})()

