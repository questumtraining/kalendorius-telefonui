'use strict'
;(() => {
  const {today,add,shift,validDate,validate}=Calendar
  const $=s=>document.querySelector(s)
  const modal=$('dialog'), form=$('form'), f=form.elements
  const picker=$('#picker')
  const finder=$('#finder'),query=$('#query'),results=$('#results')
  let searchRows=[],matches=[],shown=0
  let removed=null, initial='', indexed=null, sheet=null, source=null, another=false, notice=0
  // The web edition (web/sync.js) supplies its own store and dialogs. The local app uses the browser's.
  const host=globalThis.PlannerHost
  const disk={getItem:k=>(host||localStorage).getItem(k),setItem:(k,v)=>(host||localStorage).setItem(k,v)}
  const ask=host?.ask||((text,yes)=>{if(confirm(text))yes()})
  const storage='davinci.planai.v1'
  const recovery=storage+'.recovery'
  const state={key:today(),today:today(),view:'month',byDay:new Map()}
  let items=[], raw=null, editing=null, wanted=null, blocked=false
  function report(msg){
    $('#error').hidden=!msg
    $('#error').textContent=msg
  }
  function load(){
    raw=null
    try {
      raw=disk.getItem(storage)
      items=raw===null?[]:validate(JSON.parse(raw))
      $('#original').hidden=disk.getItem(recovery)===null
      blocked=false
      report('')
    } catch {
      blocked=true
      $('#original').hidden=raw===null
      report('Nepavyko perskaityti duomenų. Įrašymas sustabdytas. Atsisiųskite pirminius duomenis ir įkelkite tinkamą kopiją arba patikrinkite naršyklės saugyklą.')
    }
  }
  function save(next,restore=false){
    try {
      if(raw!==disk.getItem(storage)){
        if(modal.open)$('#retry').hidden=false
        throw Error()
      }
      if(blocked){
        if(!restore||raw===null)throw Error()
        // Never replace an earlier recovery snapshot to make room.
        const old=disk.getItem(recovery)
        if(old!==null&&old!==raw){
          report('Jau yra ankstesnė atkūrimo kopija. Pirminiai duomenys nepakeisti.')
          return false
        }
        disk.setItem(recovery,raw)
        $('#original').hidden=false
      }
      const data=Calendar.pack(next)
      validate(data)
      const json=JSON.stringify(data)
      disk.setItem(storage,json)
      blocked=false
      raw=json
      items=next
      report('')
      return true
    } catch {
      const msg='Neišsaugota. Patikrinkite vietą naršyklėje ir ar duomenys nepasikeitė kitame lange.'
      if(modal.open) $('#editorError').textContent=msg
      else report(msg)
      return false
    }
  }
  function draw(){
    state.today=today()
    if(indexed!==items){
      indexed=items
      Object.assign(state,Calendar.index(items))
      if(finder.open)refreshSearch()
    }
    $('#undo').hidden=!removed
    const book=Books.book(state)
    $('#create').hidden=['balance','review'].includes(state.view)&&!Books.primary(state)
    $('#create').textContent=Books.calendar(state.view)?'＋ Įrašas':'＋ '+({
      highlights:'Tikslas',goals:'Tikslas',longterm:'Tikslas',values:'Vertybė',priorities:'Prioritetas',habits:'Įprotis',work:'Darbas',
      balance:'Sritis',review:'Atsakymas',notes:'Užrašas',journal:'Užrašas'
    })[state.view]
    $('#period').textContent=Books.period(state)
    document.title=['Tikslai','Planai'][book]+' · DaVinci 365®'
    document.body.dataset.book=book
    document.querySelectorAll('button[data-book]').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.book===book))
    const nav=$('nav')
    if(nav.dataset.group!==String(!book)){
      nav.dataset.group=String(!book)
      nav.innerHTML=Books.navigation(state)
      $('#section').innerHTML=Books.navigation(state,true)
    }
    $('#section').value=state.view
    if(!picker.open)$('#date').value=state.key
    $('#status').textContent=blocked?'Saugykla nepasiekiama':(host?.place||'Šioje naršyklėje')+' · Įrašų '+items.length
    document.querySelectorAll('nav button,#tabs [data-view]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.view===state.view))
    $('main').innerHTML=Books.render(state)
    document.querySelectorAll('[data-step]').forEach(b=>b.disabled=!validDate(target(+b.dataset.step)))
  }
  function go(key,view=state.view,stepping=false){
    if(!validDate(key))return
    if(!stepping)wanted=null
    state.key=key
    state.view=view
    remember(stepping)
    const resetFocus=$('main').contains(document.activeElement)
    draw()
    if(resetFocus)$('main').focus({preventScroll:true})
    window.scrollTo(0,0)
  }
  function remember(replace=false){
    const hash='#'+state.view+'/'+state.key
    if(location.hash!==hash){
      try{history[replace?'replaceState':'pushState'](null,'',hash)}catch{}
    }
  }
  function route(){
    const match=/^#([a-z]+)\/(.+)$/.exec(location.hash)
    if(match&&Books.valid(match[1])&&validDate(match[2])){
      state.view=match[1]
      state.key=match[2]
    }else{
      state.key=today()
      state.view='month'
    }
    wanted=null
    draw()
  }
  window.addEventListener('hashchange',route)
  function target(dir){
    const {view,key}=state
    if(view==='week'){
      const mon=add(Calendar.monday(key),dir*7)
      if(!validDate(mon))return mon
      return validDate(add(key,dir*7))?add(key,dir*7):'2199-12-31'
    }
    return view==='day'?add(key,dir):shift(key,dir*Books.interval(view),wanted||+key.slice(8))
  }
  function step(dir){
    if(!wanted)wanted=+state.key.slice(8)
    go(target(dir),state.view,true)
  }
  // A new appointment today starts at the next full hour.
  function nextTime(day){
    const hour=new Date().getHours()+1
    return day===today()&&hour>9&&hour<24?Calendar.pad(hour)+':00':'09:00'
  }
  function chips(){
    document.querySelectorAll('[data-kind]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.kind===f.type.value))
    document.querySelectorAll('[data-in]').forEach(b=>b.setAttribute('aria-pressed',add(today(),+b.dataset.in)===f.day.value))
  }
  function typeChange(){
    f.time.disabled=f.time.parentElement.hidden=!!sheet||f.type.value!=='event'
    f.until.disabled=f.until.parentElement.hidden=!!sheet||f.type.value!=='leave'
    f.until.min=f.day.value
    f.until.max=validDate(f.day.value)?[add(f.day.value,365),'2199-12-31'].sort()[0]:'2199-12-31'
    if(f.until.value<f.day.value)f.until.value=f.day.value
    chips()
  }
  f.day.onchange=typeChange
  function edit(e,d){
    if(d.page&&['balance','review'].includes(d.page))e=Books.rows(state,d.page,+d.slot)[0]
    source=d
    sheet=e?.type==='sheet'?e:d.page?{type:'sheet',day:Calendar.anchor(d.page,state.key),page:d.page,slot:+d.slot,time:'',done:false}:null
    editing=e
    clearComparison()
    $('#retry').hidden=true
    $('#heading').textContent=sheet?Books.labels[sheet.page]:e?'Redaguoti įrašą':'Naujas įrašas'
    $('#category').hidden=$('#dates').hidden=f.day.disabled=f.type.disabled=!!sheet
    $('#prompt').textContent=sheet?Books.prompt(sheet):'Įrašas'
    $('#extras').innerHTML=sheet?Books.fields(state,sheet):''
    if(f.rank)f.slot.onchange=()=>{f.rank.parentElement.hidden=+f.slot.value!==sheet.slot}
    f.title.maxLength=sheet?.page==='balance'?60:2000
    if(sheet?.page==='work')f.slot.onchange=()=>{
      const [a,b]=Calendar.weeks(sheet.day)[+f.slot.value]
      f.due.min=a
      f.due.max=b
      if(f.due.value<a||f.due.value>b)f.due.value=''
    }
    $('#remove').hidden=!e
    $('#editorError').textContent=''
    const old=sheet?.page==='balance'&&Books.rows(state,'balance',sheet.slot,shift(sheet.day,-1))[0]
    f.title.value=e?.title||old?.title||''
    f.type.value=sheet?'note':e?.type||d.new
    f.day.value=e?.day||d.for||state.key
    f.until.value=e?.until||f.day.value
    f.time.value=e?.time||d.time||nextTime(f.day.value)
    form.className=sheet?'':'entry'
    $('#again').hidden=!!e||['balance','review'].includes(sheet?.page)
    typeChange()
    initial=draft()
    modal.showModal()
    if(e&&d.mark!=null)f['pct'+d.mark].focus()
  }
  function clearComparison(){
    $('#collision').hidden=true
    $('#remoteText').textContent=''
    $('#replaceRemote').checked=false
    $('#replaceRemote').disabled=true
  }
  function compareSingleton(current){
    editing=sheet=current
    $('#remove').hidden=true
    $('#collision').hidden=false
    $('#remoteText').textContent=current.title+(current.page==='balance'?
      ' · '+current.score+' %'+(current.focus?' · Šio mėnesio prioritetas':''):'')
    $('#replaceRemote').disabled=false
    $('#replaceRemote').checked=false
    $('#editorError').textContent='Šis laukas jau užpildytas. Prieš išsaugodami palyginkite abi versijas.'
    $('#collision').scrollIntoView({block:'nearest'})
  }
  $('#retry').onclick=()=>{
    const comparing=!$('#collision').hidden
    clearComparison()
    load()
    removed=null
    draw()
    if(blocked){
      $('#editorError').textContent='Nepavyko atnaujinti duomenų. Juodraštis liko šiame lange.'
      return
    }
    $('#retry').hidden=true
    if(sheet&&['review','balance'].includes(sheet.page)){
      const current=Books.rows(state,sheet.page,sheet.slot,sheet.day)[0]
      if(current&&(comparing||JSON.stringify(current)!==JSON.stringify(editing))){
        compareSingleton(current)
        return
      }
    }
    if(editing){
      const current=items.find(e=>e.id===editing.id)
      if(!current||JSON.stringify(current)!==JSON.stringify(editing)){
        editing=null
        $('#remove').hidden=true
        $('#heading').textContent='Išsaugoti kaip naują įrašą'
        $('#editorError').textContent='Įrašas pasikeitė kitame lange. Išsaugosite atskirą kopiją.'
      }else{
        editing=current
        if(sheet)sheet=current
        $('#editorError').textContent=''
      }
    }else $('#editorError').textContent=''
  }
  f.type.onchange=typeChange
  $('#kinds').onclick=ev=>{
    const kind=ev.target.closest('[data-kind]')?.dataset.kind
    if(kind){f.type.value=kind;typeChange();f.title.focus()}
  }
  $('#soon').onclick=ev=>{
    const n=ev.target.closest('[data-in]')?.dataset.in
    if(n!=null){f.day.value=add(today(),+n);typeChange()}
  }
  $('#again').onclick=()=>{another=true;form.requestSubmit();another=false}
  const draft=()=>JSON.stringify(Array.from(f,x=>x.type==='checkbox'?x.checked:x.value))
  const leave=()=>draft()===initial?modal.close():ask('Uždaryti neišsaugojus pakeitimų?',()=>modal.close())
  $('.close').onclick=leave
  modal.oncancel=ev=>{ev.preventDefault();leave()}
  modal.onclose=()=>{
    if(modal.open)return
    clearComparison()
    try{if(!blocked && disk.getItem(storage)!==raw){load();draw()}}
    catch{load();draw()}
  }
  $('#remove').onclick=()=>{
    const index=items.findIndex(e=>e.id===editing?.id)
    if(editing)ask('Ištrinti šį įrašą?',()=>{
      if(!save(items.filter(e=>e.id!==editing.id)))return
      removed={entry:editing,index,key:state.key,view:state.view}
      // On a phone the undo button stays above the tab bar for a while.
      document.body.classList.add('justremoved')
      clearTimeout(notice)
      notice=setTimeout(()=>document.body.classList.remove('justremoved'),10000)
      modal.close()
      draw()
      $('#undo').focus({preventScroll:true})
    })
  }
  $('#undo').onclick=()=>{
    if(!removed)return
    const {entry,index,key,view}=removed
    if(['balance','review'].includes(entry.page)&&Books.rows(state,entry.page,entry.slot,entry.day).length){
      return report('Šioje vietoje jau yra naujas įrašas. Norėdami susigrąžinti ankstesnį tekstą, nukopijuokite jį iš čia. '+entry.title)
    }
    if(entry.focus&&Books.rows(state,'balance',null,entry.day).filter(a=>a.focus).length>=2){
      return report('Prieš atkurdami sritį, panaikinkite vieną iš dviejų mėnesio prioriteto žymų.')
    }
    const next=items.slice()
    next.splice(index,0,entry)
    if(save(next)){
      removed=null
      go(key,view)
    }
  }
  form.onsubmit=event=>{
    event.preventDefault()
    if(!$('#collision').hidden&&!$('#replaceRemote').checked){
      $('#editorError').textContent='Patvirtinkite, kurią versiją norite palikti, arba uždarykite langą.'
      $('#replaceRemote').focus()
      return
    }
    const title=f.title.value.trim()
    if(!title){$('#editorError').textContent='Įrašykite tekstą.';f.title.focus();return}
    const type=f.type.value
    const id=editing?.id||crypto.randomUUID()
    let e={id,title,type,day:f.day.value,time:type==='event'?f.time.value:'',
      done:['priority','task'].includes(type)&&!!editing?.done}
    if(type==='leave')e.until=f.until.value
    if(sheet){
      try{
        e={...Books.collect(sheet,f,items),id}
        if(['balance','review'].includes(e.page)&&Books.rows(state,e.page,e.slot,e.day).some(x=>x.id!==id)){
          $('#editorError').textContent='Šis laukas jau užpildytas kitame lange. Išsisaugokite tekstą ir iš naujo atverkite lauką.'
          return
        }
      }catch(err){$('#editorError').textContent=err.message;return}
    }
    const next=editing?items.map(x=>x.id===e.id?e:x):[...items,e]
    if(sheet&&editing&&f.rank&&e.slot===editing.slot&&f.rank.value!==f.rank.querySelector('[selected]')?.value){
      const group=Books.rows(state,e.page,e.slot,e.day)
      const i=group.findIndex(g=>g.id===e.id)
      group.splice(i,1)
      group.splice(+f.rank.value,0,e)
      let n=0
      next.forEach((g,j)=>{
        if(g.type==='sheet'&&g.page===e.page&&g.day===e.day&&g.slot===e.slot)next[j]=group[n++]
      })
    }
    if(save(next)){
      modal.close()
      wanted=null
      if(!sheet){
        state.key=e.day
        if(state.view==='year'&&type!=='leave'||state.view==='horizon')state.view='month'
      }else if(Books.calendar(state.view)){
        if(e.due)state.key=e.due
        else if(state.view==='week'&&['memo','work'].includes(e.page))state.key=Calendar.weeks(e.day)[e.slot][0]
        else {state.key=e.day;state.view=Books.destination(e.page)}
      }
      remember(true)
      draw()
      const saved=$('[data-edit="'+e.id+'"]')||$('[data-day="'+e.day+'"]')
      saved?.focus({preventScroll:true})
      saved?.scrollIntoView({block:'nearest'})
      if(another)edit(null,sheet?source:{new:e.type,for:e.day})
    }
  }
  // Swipe across the page to turn it, as in the printed book.
  let touch=null
  $('main').ontouchstart=ev=>{touch=ev.touches.length===1?[ev.touches[0].clientX,ev.touches[0].clientY]:null}
  $('main').ontouchend=ev=>{
    if(!touch)return
    const dx=ev.changedTouches[0].clientX-touch[0],dy=ev.changedTouches[0].clientY-touch[1]
    touch=null
    if(Math.abs(dx)>80&&Math.abs(dy)<45&&!String(getSelection())&&validDate(target(dx<0?1:-1)))step(dx<0?1:-1)
  }
  $('#section').onchange=ev=>go(state.key,ev.target.value)
  $('#jump').onclick=()=>{$('#date').value=state.key;picker.showModal()}
  $('#picker .close').onclick=()=>picker.close()
  $('#picker form').onsubmit=ev=>{
    ev.preventDefault()
    if(validDate($('#date').value)){picker.close();go($('#date').value,Books.calendar(state.view)?'day':state.view)}
  }
  function showResults(more=false){
    if(!more){
      matches=Books.search(searchRows,query.value)
      shown=0
      results.replaceChildren()
      results.scrollTop=0
      $('#matches').textContent=!query.value.trim()?'Ieškokite tiksluose, planuose ir užrašuose.':
        matches.length?'Rasta įrašų · '+matches.length:'Įrašų nerasta. Pabandykite trumpesnę frazę.'
    }
    const start=shown
    for(const row of matches.slice(start,start+25)){
      const b=document.createElement('button')
      b.type='button'
      b.dataset.hit=String(shown++)
      const label=document.createElement('small')
      label.textContent=row.caption
      const title=document.createElement('span')
      const [before,match,after]=Books.excerpt(row.title,query.value)
      title.append(before)
      if(match){
        const mark=document.createElement('mark')
        mark.textContent=match
        title.append(mark,after)
      }
      if(row.done)title.className='done'
      b.append(label,title)
      results.append(b)
    }
    $('#more').hidden=shown>=matches.length
    if(more)results.children[start]?.focus()
  }
  function refreshSearch(){
    searchRows=Books.searchIndex(items)
    showResults()
  }
  function openSearch(){
    refreshSearch()
    finder.showModal()
    query.focus()
    query.select()
  }
  function findEntry(row){
    if(!row)return
    finder.close()
    go(row.key,row.view)
    const hit=$('main [data-edit="'+row.id+'"]')
    if(!hit)return
    const details=hit.closest('details')
    if(details)details.open=true
    hit.classList.add('found')
    hit.onblur=()=>hit.classList.remove('found')
    hit.focus({preventScroll:true})
    hit.scrollIntoView({block:'center'})
  }
  $('#find').onclick=openSearch
  $('#finder .close').onclick=()=>finder.close()
  $('#more').onclick=()=>showResults(true)
  query.oninput=()=>showResults()
  query.onkeydown=ev=>{
    if(ev.isComposing)return
    if(ev.key==='Enter'){ev.preventDefault();findEntry(matches[0])}
    if(ev.key==='ArrowDown'){ev.preventDefault();results.firstElementChild?.focus()}
  }
  results.onkeydown=ev=>{
    const button=ev.target.closest('[data-hit]')
    if(!button||!['ArrowUp','ArrowDown'].includes(ev.key)||ev.altKey||ev.ctrlKey||ev.metaKey)return
    ev.preventDefault()
    if(ev.key==='ArrowUp')(button.previousElementSibling||query).focus()
    else if(button.nextElementSibling)button.nextElementSibling.focus()
    else if(shown<matches.length)showResults(true)
  }
  results.onclick=ev=>{
    const hit=ev.target.closest('[data-hit]')
    if(hit)findEntry(matches[Number(hit.dataset.hit)])
  }
  finder.onclose=()=>{
    if(finder.open)return
    searchRows=[]
    matches=[]
    results.replaceChildren()
    query.value=''
  }
  document.addEventListener('click',ev=>{
    const b=ev.target.closest('button')
    if(!b||modal.open||picker.open||finder.open)return
    const d=b.dataset
    if(d.book!=null)go(...Books.selectBook(state,+d.book))
    else if(d.color)setColor(d.color,true)
    else if(d.year)go(shift(state.key,(+d.year-Number(state.key.slice(0,4)))*12),'horizon')
    else if(b.id==='create')edit(null,Books.primary(state))
    else if(d.scroll){
      const section=$('.columns.chosen '+d.scroll)
      section.querySelector('button').focus({preventScroll:true})
      section.scrollIntoView({block:'start'})
    }
    // Pressing the open tab again returns to today.
    else if(d.view)go(d.view===state.view&&b.closest('#tabs')?today():state.key,d.view)
    else if(d.step)step(+d.step)
    else if('today' in d)go(today(),state.view==='year'?'day':state.view)
    else if(d.day)go(d.day,'day')
    else if(d.month)go(d.month,'month')
    else if(d.week)go(d.week,'week')
    else if(d.work)go(d.work,'work')
    else if(d.new||d.edit||d.page)edit(items.find(x=>x.id===d.edit),d)
    else if(d.check && save(items.map(x=>x.id===d.check?{...x,done:!x.done}:x))){
      draw()
      $('[data-check="'+d.check+'"]').focus({preventScroll:true})
    }
  })
  document.addEventListener('keydown',ev=>{
    if(modal.open||picker.open||finder.open||ev.target.matches('input,textarea,select')||ev.altKey||ev.ctrlKey||ev.metaKey)return
    if(ev.key==='/'&&!ev.repeat){ev.preventDefault();openSearch();return}
    if(['ArrowLeft','ArrowRight'].includes(ev.key)){ev.preventDefault();step(ev.key==='ArrowLeft'?-1:1)}
    if(ev.key==='n'&&!ev.repeat&&!$('#create').hidden) {ev.preventDefault();edit(null,Books.primary(state))}
  })
  function download(json,prefix){
    if(host?.download)return host.download(json,prefix+today()+'.json')
    const a=document.createElement('a')
    a.href=URL.createObjectURL(new Blob([json],{type:'application/json'}))
    a.download=prefix+today()+'.json'
    a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  }
  $('#backup').onclick=()=>{
    if(blocked)return report('Naudokite pirminių duomenų atsisiuntimą.')
    download(JSON.stringify(Calendar.pack(items)),'DaVinci-365-')
  }
  $('#original').onclick=()=>{
    try{
      const data=blocked?raw:disk.getItem(recovery)
      if(data!==null)download(data,'Planai-pirminiai-')
    }catch{report('Saugykla nepasiekiama.')}
  }
  $('#restore').onclick=()=>$('#file').click()
  $('#file').onchange=async ev=>{
    const file=ev.target.files[0]
    ev.target.value=''
    if(!file)return
    try {
      const snapshot=raw
      const rows=validate(JSON.parse(await file.text()))
      if(snapshot!==raw)return report('Duomenys pasikeitė. Pasirinkite kopiją dar kartą.')
      ask('Pakeisti abiejų knygų įrašus ('+items.length+') kopijos įrašais ('+rows.length+')?'+(items.some(e=>e.type==='sheet')&&!rows.some(e=>e.type==='sheet')?' Kopijoje nėra darbo knygų pratimų.':''),()=>{if(save(rows,true)){removed=null;draw()}})
    }catch{report('Netinkama kopija. Įrašai nepakeisti.')}
  }
  window.addEventListener('storage',e=>{if(!modal.open && (!e.key||e.key===storage)){removed=null;load();draw()}})
  // A planner left open overnight on today's page moves on to the new day.
  function midnight(){
    if(modal.open||document.hidden||today()===state.today)return
    state.view==='day'&&state.key===state.today?go(today(),'day',true):draw()
  }
  setInterval(midnight,30000)
  document.addEventListener('visibilitychange',midnight)
  function setColor(color,write=false){
    document.body.dataset.color=color==='gintaras'?'gintaras':'giria'
    document.querySelectorAll('button[data-color]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.color===document.body.dataset.color))
    if(write)try{disk.setItem('davinci.binding',color)}catch{report('Spalva pakeista tik šiame lange.')}
  }
  try{setColor(disk.getItem('davinci.binding'))}catch{setColor('giria')}
  load()
  route()
})()


