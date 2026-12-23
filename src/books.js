'use strict'
// Paper exercises, navigation and form fields. Only app.js writes to storage.
const Books=(()=>{
  const {pad,add,shift,anchor,first,weeks,validDate,monday}=Calendar
  const {esc,repeat,names,vertical,bulk}=Views
  const plans={year:'Metai',highlights:'Metų tikslai',month:'Mėnuo',work:'Mėnesio darbai',balance:'Balansas',week:'Savaitė',day:'Diena',notes:'Užrašai'}
  const goals={values:'Vertybės',priorities:'Prioritetai',longterm:'3–5 metai',goals:'Metų tikslai',habits:'Įpročiai',review:'Apžvalga',horizon:'Kalendorius',journal:'Užrašai'}
  const labels={values:'Vertybė',priorities:'Prioritetas',longterm:'3–5 metų tikslas',goals:'Metų tikslas',habits:'Įprotis',review:'Mėnesio apžvalga',balance:'Gyvenimo balanso sritis',action:'Veiksmas',work:'Mėnesio darbas',memo:'Savaitės pastaba',notes:'Užrašai',journal:'Užrašai',goalnote:'Pastaba'}
  const kinds=['Asmeniniai','Profesiniai']
  const months='Sausio Vasario Kovo Balandžio Gegužės Birželio Liepos Rugpjūčio Rugsėjo Spalio Lapkričio Gruodžio'.split(' ')
  const month=k=>+k.slice(5,7)-1
  const rows=(s,page,slot,key=s.key)=>(s.sheets.get(page+anchor(page,key))||[]).filter(e=>slot==null||e.slot===slot)
  const isGoal=v=>Object.hasOwn(goals,v)
  const valid=v=>isGoal(v)||Object.hasOwn(plans,v)
  const calendar=v=>['month','week','year','day','horizon'].includes(v)
  const book=s=>isGoal(s.view)?0:1
  const interval=v=>['year','highlights','notes'].includes(v)||isGoal(v)&&v!=='review'?12:1
  const destination=page=>({action:'balance',memo:'work',goalnote:'highlights'})[page]||page
  const normalize=text=>text.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'')
  const types={event:'Dienos planas',priority:'Svarbiausias darbas',task:'Darbas',note:'Pastaba',leave:'Atostogos'}
  function locate(e){
    const sheet=e.type==='sheet'
    const view=sheet?destination(e.page):'day'
    const key=sheet&&['work','goals','habits'].includes(e.page)&&e.due?e.due:e.day
    const binding=isGoal(view)?'Tikslai':'Planai'
    const kind=sheet?labels[e.page]:types[e.type]
    let period=e.day
    if(sheet){
      if(e.page==='priorities')period=e.day.slice(0,4)+' · '+(Math.floor(e.slot/2)+1)+' ketv.'
      else if(interval(view)===12)period=e.day.slice(0,4)
      else period=e.day.slice(0,7)
      if(['goals','longterm','habits','work'].includes(e.page)&&e.due)period=e.due
    }else if(e.type==='leave')period+=' – '+e.until
    else if(e.time)period+=' · '+e.time
    return {key,view,caption:binding+' · '+kind+' · '+period}
  }
  function searchIndex(items){
    return items.map(e=>{
      const {key,view,caption}=locate(e)
      const haystack=normalize(caption+' '+e.title)
      return {id:e.id,title:e.title,key,view,caption,haystack,done:e.done}
    })
  }
  function search(index,query){
    const words=normalize(query).trim().split(/\s+/)
    if(!words[0])return []
    return index.filter(r=>words.every(w=>r.haystack.includes(w)))
  }
  // Keep the original spelling, including combining marks and surrogate pairs.
  function excerpt(title,query){
    const text=title.replace(/\s+/gu,' ').trim()
    const folded=normalize(text)
    const word=normalize(query).split(/\s+/).filter(w=>w&&folded.includes(w)).sort((a,b)=>b.length-a.length)[0]
    if(!word)return [text,'','']
    const start=folded.indexOf(word),end=start+word.length
    const parts=text.match(/.\p{M}*/gu)||[]
    let i=0,from=0,to=0
    for(const part of parts){
      if(i<start)from++
      if(i>=end)break
      to++
      i+=normalize(part).length
    }
    const cut=from>30?from-22:0
    return [(cut?'… ':'')+parts.slice(cut,from).join(''),parts.slice(from,to).join(''),parts.slice(to).join('')]
  }
  function selectBook(s,n){
    if(n===0)return [s.key,isGoal(s.view)?s.view:'goals']
    return [s.key,isGoal(s.view)||s.view==='year'?'month':s.view]
  }
  function navigation(s,select=false){
    // The phone list reaches both books at once.
    if(select)return [['Planai',plans],['Tikslai',goals]].map(([name,pages])=>
      `<optgroup label="${name}">${Object.entries(pages).map(([v,label])=>option(v,label,s.view)).join('')}</optgroup>`).join('')
    return Object.entries(isGoal(s.view)?goals:plans).map(([v,name])=>
      `<button data-view="${v}" aria-pressed="${v===s.view}">${name}</button>`).join('')
  }
  function period(s){
    if(interval(s.view)===12)return s.key.slice(0,4)
    return Views.period(s)
  }
  const link=(v,label)=>`<button class="cross" data-view="${v}">${label} ↗</button>`
  const head=(text,extra='')=>`<div class="leafhead"><h2>${text}</h2>${extra}</div>`
  const field=(page,slot,content,cls='',extra='')=>`<button class="field ${cls}" data-page="${page}" data-slot="${slot}" ${extra}>${content}</button>`
  const tick=e=>`<button data-check="${e.id}" aria-pressed="${e.done}" aria-label="Atlikta · ${esc(e.title)}">${e.done?'✓':''}</button>`
  const text=e=>`<span class="${e.done?'done':''}">${esc(e.title)}</span>`
  function lines(s,page,slot,min=4){
    const data=rows(s,page,slot)
    const dated=s.view!=='highlights'&&['goals','longterm','habits','work'].includes(page)
    const check=dated||page==='goals'||page==='action'
    const hint=labels[page]+(page==='priorities'?' · '+kinds[slot%2]:'')+(kinds[slot]&&['goals','longterm','habits'].includes(page)?' · '+kinds[slot]:'')
    return `<div class="writing ${check?'circles':''} ${dated?'dated':''}">`+
      data.map(e=>{
        const date=dated&&e.due?`<button class="deadline" data-day="${e.due}" title="Atverti dieną">${e.due}</button>`:''
        const goal=page==='work'&&e.goal&&rows(s,'goals').find(g=>g.id===e.goal)
        const caption=goal?`<small class="goalcontext">Tikslas · ${esc(goal.title)}</small>`:''
        return `<div class="written">${check?tick(e):''}<button data-edit="${e.id}">${text(e)}${caption}</button>${date}</div>`+
          (page==='habits'?scale(e):'')
      }).join('')+
      repeat(Math.max(1,min-data.length),i=>field(page,slot,check?'<span class="ruling" aria-hidden="true"></span>':'','empty',`aria-label="Pridėti · ${hint}" ${i?'tabindex="-1"':''}`)+(page==='habits'?scale(null,slot):''))+'</div>'
  }
  function scale(e,slot){
    return '<div class="scale">'+repeat(12,i=>{
      const attrs=e?`data-edit="${e.id}"`:`data-page="habits" data-slot="${slot}"`
      const val=e?.marks[i]??'···'
      return `<button ${attrs} data-mark="${i}" aria-label="${names[i]} · ${val} %"${e?'':' tabindex="-1"'}><small>${pad(i+1)}</small>${val} %</button>`
    })+'</div>'
  }
  function paired(s){
    const habits=s.view==='habits',annual=s.view==='goals'
    const title=habits?'Mano įpročiai, <i></i> kuriuos formuoju':annual?'Mano metų tikslai':'Mano 3–5 metų tikslai'
    const next=annual?link('highlights','Planai · Pastabos')+link('work','Mėnesio darbai'):link('goals','Metų tikslai')
    return head(title,habits?'':next)+
      '<div class="'+(habits?'leaves':'stack')+'">'+repeat(2,i=>`<section><h3>${kinds[i]}<span>Data</span></h3>${lines(s,s.view,i,habits?7:9)}</section>`)+'</div>'
  }
  function highlights(s){
    return head('Svarbiausi '+s.key.slice(0,4)+' metų tikslai',link('goals','Tikslai · Datos'))+
      '<div class="leaves">'+repeat(2,i=>`<section><h3>${kinds[i]}</h3>${lines(s,'goals',i,5)}
        <div class="jot">${vertical('Pastabos / užrašai')}${lines(s,'goalnote',i,7)}</div></section>`)+'</div>'
  }
  function priorities(s){
    return head('Mano svarbiausi prioritetai',link('goals','Metų tikslai'))+
      '<div class="leaves categories">'+kinds.map(k=>'<h3>'+k+'</h3>').join('')+'</div>'+
      repeat(4,q=>`<section class="quarter"><h4>${names[q*3]}–${names[q*3+2]}</h4><div class="leaves">`+
      repeat(2,i=>`<section aria-label="${kinds[i]}"><h3>${kinds[i]}</h3>${lines(s,'priorities',2*q+i,7)}</section>`)+'</div></section>')
  }
  function stats(s){
    const tasks=rows(s,'work'),done=tasks.filter(e=>e.done).length
    return tasks.length?`Atlikta ${done} iš ${tasks.length} · ${Math.round(done*100/tasks.length)} %`:''
  }
  function work(s){
    const list=rows(s,'goals')
    return '<div class="worktop"><div>'+head('<strong>'+months[month(s.key)]+'</strong><br> mėnesio darbai')+
      `<div class="summary">${link('goals','Metų tikslai')}${link('review','Mėnesio apžvalga')}<span>${stats(s)}</span></div></div>
      <div>${Views.grid(s,s.key,true)}</div></div>`+
      (list.length?`<details><summary>Svarbiausi metų tikslai (${list.length})</summary>${list.map(g=>`<button data-edit="${g.id}">${text(g)}</button>`).join('')}</details>`:'')+
      weeks(s.key).map(([a,b],i)=>`<section class="workweek${bulk([...rows(s,'work',i),...rows(s,'memo',i)])>9?' dense':''}"><button data-week="${a}" class="weekname">${['I','II','III','IV','V','VI'][i]} savaitė <small>${a.slice(8)}–${b.slice(8)} d.</small></button>
        ${lines(s,'work',i,12)}<div class="jot">${vertical('Pastabos / užrašai')}${lines(s,'memo',i,4)}</div></section>`).join('')
  }
  function pending(s){
    const start=monday(s.key),end=add(start,6)
    const months=[...new Set([first(start),first(end)])].filter(validDate)
    return months.map(k=>{
      const i=weeks(k).findIndex(([a])=>monday(a)===start)
      const tasks=rows(s,'work',i,k).filter(e=>!e.due)
      const memo=rows(s,'memo',i,k)
      if(!tasks.length&&!memo.length)return ''
      return `<section class="pending"><button class="cross" data-work="${k}">${names[month(k)]} · ${i+1} savaitė ↗</button>`+
        (tasks.length?'<small>Pasirinkite darbą ir skirkite jam dieną.</small>':'')+
        tasks.map(e=>`<div class="written">${tick(e)}<button data-edit="${e.id}">${text(e)}</button></div>`).join('')+
        memo.map(e=>`<button class="weeklymemo" data-edit="${e.id}"><small>Pastaba</small>${text(e)}</button>`).join('')+'</section>'
    }).join('')
  }
  function questions(key){
    const m=month(key)
    return [
      'Ar šį mėnesį aš pakankamai sąmoningai vadovavausi savo vertybėmis? Jei taip, ką man tai davė? Jei ne, kodėl joms neskyriau reikiamo dėmesio?',
      'Ar šį mėnesį man pavyko išlaikyti fokusą ties savo svarbiausiais prioritetais? Jei pavyko, ką man tai davė? Jei nepavyko, kokios konkrečios priežastys darė tam įtaką?',
      'Ar atlikau ne mažiau kaip 80 % darbų, vedančių link svarbiausių metinių tikslų įgyvendinimo, kuriuos surašiau į PLANŲ knygos skiltį „'+months[m]+' mėnesio darbai“? Jei atlikau, ar nuoširdžiai tuo pasidžiaugiau? Jei neatlikau, kas konkrečiai darė tam įtaką?',
      'Ar skyriau pakankamai dėmesio savo įpročių formavimui? Ar mane šio mėnesio progresas tenkina? Kokią įtaką šie formuojami įpročiai daro mano gyvenimui? Jei pakankamai dėmesio neskyriau, kas tai lėmė?',
      'Ar šį mėnesį skyriau pakankamai laiko poilsiui? Ar įgyvendinau tuos atostogų planus, kuriuos turėjau? Jei tai padariau, kokią įtaką tai daro mano savijautai ir efektyvumui? Jei tinkamo laiko neskyriau, kodėl?',
      'Ar mane tenkina mano kasdienis darbų planavimas? Jei netenkina, ką konkrečiai reikėtų keisti?',
      'Kokias 2–3 konkrečias pamokas aš pasiimu iš šios savianalizės?',
      m?'Ar pritaikiau praktikoje pamokas, kurias pasiėmiau po '+months[m-1].toLowerCase()+' mėnesio apžvalgos? Jei taip, kokį rezultatą man tai davė? Jei ne, kodėl to nepadariau?':'',
      'Kaip konkrečiai šias pamokas pritaikysiu praktikoje '+months[(m+1)%12].toLowerCase()+' mėnesį?'
    ]
  }
  function review(s){
    const prev=rows(s,'review',6,shift(s.key,-1))[0]
    return head('<strong>'+months[month(s.key)]+'</strong> mėnesio apžvalga',link('work',stats(s)||'Mėnesio darbai'))+
      questions(s.key).map((question,i)=>{
        if(!question)return ''
        const e=rows(s,'review',i)[0]
        const old=i===7&&prev?'<blockquote>'+esc(prev.title)+'</blockquote>':''
        const rules='<span class="answerlines" aria-hidden="true">'+repeat(10,()=>'<i></i>')+'</span>'
        return `<section class="question"><p>${question}</p>${old}`+(e?`<button class="response" data-edit="${e.id}">${rules}${text(e)}</button>`:
          field('review',i,rules,'response',`aria-label="${question}"`))+'</section>'
      }).join('')
  }
  function wheel(areas){
    const point=(i,r)=>[Math.sin(i*Math.PI/4)*r,-Math.cos(i*Math.PI/4)*r].join(' ')
    const rings=repeat(10,i=>`<circle r="${(i+1)*16}"/>`)
    const sectors=repeat(8,i=>{
      const r=(areas[i]?.score||0)*1.6
      return `<path d="M0 0 L${point(i,160)}"/>`+(r?`<path class="sector" d="M0 0 L${point(i,r)} A${r} ${r} 0 0 1 ${point(i+1,r)} Z"/>`:'')
    })
    const labels=repeat(8,i=>`<text transform="translate(${point(i+.5,177)})">${i+1}</text>`)+
      repeat(21,i=>`<text class="pct" y="${(i-10)*16}">${Math.abs(i-10)*10}%</text>`)+
      repeat(6,i=>`<text class="pct" transform="translate(${point([1,2,3,5,6,7][i],174)})">100%</text>`)
    return `<svg viewBox="-192 -192 384 384" role="img" aria-label="Gyvenimo balanso ratas, 8 sritys">${rings+sectors+labels}</svg>`
  }
  function balance(s){
    const areas=Array.from({length:8},(_,i)=>rows(s,'balance',i)[0])
    const selected=areas.filter(a=>a?.focus)
    const previous=rows(s,'balance',null,shift(s.key,-1))
    const actionList=a=>'<section class="actionlist"><h3>Gyvenimo balanso sritis <strong>'+esc(a?.title||'')+'</strong></h3>'+
      '<div class="actionlabels">Veiksmai<span>Atlikta</span></div>'+
      (a?lines(s,'action',a.slot,7):'<p class="hint">Prie pasirinktos srities pažymėkite „Šio mėnesio prioritetas“.</p><div class="guides" aria-hidden="true">'+repeat(7,()=>'<div>○</div>')+'</div>')+'</section>'
    return head('Gyvenimo balanso ratas',link('review','Mėnesio apžvalga'))+
      '<p class="hint">Įvertinkite aštuonias gyvenimo sritis nuo 0 iki 100 %. Pasirinkite dvi, kurioms šį mėnesį skirsite daugiau dėmesio.</p>'+
      '<div class="wheel"><section>'+wheel(areas)+'<div>'+repeat(8,i=>{
        const a=areas[i],old=previous.find(x=>x.slot===i)
        const inner=`<small>${i+1}</small><span>${esc(a?.title||old?.title||'Įrašyti sritį')}${a?.focus?' •':''}</span><b>${a?.score??'···'} %</b>`
        return a?`<button class="area" data-edit="${a.id}">${inner}</button>`:field('balance',i,inner,'area')
      })+'</div></section><div class="actions"><div class="actionhead">'+Views.grid(s,s.key,true)+'<strong>'+names[month(s.key)]+'</strong></div>'+
      repeat(2,i=>actionList(selected[i]))+'</div></div>'+repeat(8,i=>!areas[i]?.focus&&rows(s,'action',i).length?`<details><summary>${esc(areas[i]?.title||'Sritis '+(i+1))} · Ankstesni veiksmai</summary>${lines(s,'action',i,1)}</details>`:'')
  }
  function horizon(s){
    const y=+s.key.slice(0,4)
    const start=Math.max(1900,Math.min(2027+5*Math.floor((y-2027)/5),2195))
    return '<div class="years">'+repeat(5,i=>`<button data-year="${start+i}" aria-pressed="${start+i===y}">${start+i}</button>`)+'</div>'+Views.render({...s,view:'year'})
  }
  function render(s){
    const v=s.view
    if(v==='horizon')return horizon(s)
    if(v==='week')return pending(s)+Views.render(s)
    if(v==='year')return '<div class="yearlinks">'+link('highlights','Svarbiausi metų tikslai')+'<button data-new="leave">＋ Atostogos</button></div>'+Views.render(s)
    if(calendar(v))return Views.render(s)
    const body=()=>{
      if(v==='highlights')return highlights(s)
      if(v==='priorities')return priorities(s)
      if(v==='review')return review(s)
      if(v==='balance')return balance(s)
      if(v==='work')return work(s)
      if(v==='values')return head('Mano vertybės',link('priorities','Prioritetai'))+
        '<p class="hint">Įvardykite 4–7 vertybes, kuriomis norite vadovautis kasdien.</p>'+lines(s,v,0,14)
      if(['notes','journal'].includes(v))return head('Užrašai')+lines(s,v,0,16)
      return paired(s)
    }
    return `<article class="leaf ${v}">${body()}</article>`
  }
  const option=(val,label,chosen)=>`<option value="${val}" ${chosen===val?'selected':''}>${esc(label)}</option>`
  const number=(name,val)=>`<input type="number" name="${name}" min="0" max="100" step="1" value="${val??''}" inputmode="numeric">`
  function fields(s,e){
    const {day,page,slot}=e
    const year=day.slice(0,4)
    const choices=(arr)=>'<label>Skiltis<select name="slot">'+arr.map((label,i)=>option(i,label,slot)).join('')+'</select></label>'
    if(['goals','longterm','habits'].includes(page)){
      const habit=page==='habits'
      const max=page==='longterm'?'2199':year
      const group=rows(s,page,slot,day)
      const position=group.indexOf(e)
      const rank=!habit&&e.id&&group.length>1?'<label>Vieta sąraše<select name="rank">'+group.map((g,i)=>option(i,String(i+1),position)).join('')+'</select></label>':''
      return choices(kinds)+rank+`<label>${habit?'Pradedu formuoti':'Įgyvendinimo data'}<input name="due" type="date" min="${year}-01-01" max="${max}-12-31" required value="${e.due||''}"></label>`+
        (habit?'<p>Įpročio formavimas, %</p><div class="marks">'+repeat(12,i=>`<label>${pad(i+1)}${number('pct'+i,e.marks?.[i])}</label>`)+'</div>':'')
    }
    if(page==='priorities')return choices(Array.from({length:8},(_,i)=>names[3*Math.floor(i/2)]+' – '+names[3*Math.floor(i/2)+2]+' · '+kinds[i%2]))
    if(page==='work'){
      const spans=weeks(day)
      const list=rows(s,'goals',null,day)
      return choices(spans.map(([a,b],i)=>(i+1)+' savaitė · '+a.slice(8)+'–'+b.slice(8)+' d.'))+
        `<label>Metų tikslas<select name="goal"><option value="">Nesusieta</option>${list.map(g=>option(g.id,g.title,e.goal)).join('')}</select></label>
        <label>Skirti dienai (nebūtina)<input name="due" type="date" min="${spans[slot][0]}" max="${spans[slot][1]}" value="${e.due||''}"></label>`
    }
    if(page==='balance')return `<label>Įvertinimas, %${number('score',e.score)}</label>
      <label class="focusbox"><input type="checkbox" name="chosen" ${e.focus?'checked':''}> Šio mėnesio prioritetas</label>`
    return ''
  }
  function collect(e,f,items){
    const next={...e,title:f.title.value.trim()}
    if(f.slot)next.slot=Number(f.slot.value)
    if(f.due)next.due=f.due.value
    if(e.page==='work')next.goal=f.goal.value
    if(e.page==='balance'){
      if(f.score.value==='')throw Error('Įrašykite įvertinimą nuo 0 iki 100 %.')
      next.score=Number(f.score.value)
      next.focus=f.chosen.checked
      if(next.focus&&items.filter(a=>a.type==='sheet'&&a.page==='balance'&&a.day===e.day&&a.focus&&a.id!==e.id).length>=2)
        throw Error('Jau pasirinktos dvi sritys. Pirmiausia panaikinkite vienos iš jų žymą.')
    }
    if(e.page==='habits')next.marks=Array.from({length:12},(_,i)=>f['pct'+i].value===''?null:Number(f['pct'+i].value))
    return next
  }
  function prompt(e){
    if(e.page==='review')return questions(e.day)[e.slot]
    if(e.page==='balance')return 'Srities pavadinimas'
    if(e.page==='action')return 'Ką konkrečiai padarysiu, kad įvertinimas pakiltų 10 %?'
    return labels[e.page]
  }
  function primary(s){
    const v=s.view
    if(v==='highlights')return {page:'goals',slot:0}
    if(calendar(v))return {new:'event'}
    let slot=0
    if(v==='priorities')slot=2*Math.floor(month(s.key)/3)
    if(v==='work')slot=weeks(s.key).findIndex(([a,b])=>a<=s.key&&s.key<=b)
    if(v==='balance'||v==='review'){
      const list=v==='review'?questions(s.key):Array(8).fill(true)
      slot=list.findIndex((q,i)=>q&&!rows(s,v,i).length)
      if(slot<0)return null
    }
    return {page:v,slot}
  }
  return {navigation,book,valid,calendar,selectBook,interval,period,render,fields,collect,prompt,labels,primary,rows,destination,questions,searchIndex,search,excerpt}
})()

