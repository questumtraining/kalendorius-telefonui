'use strict'
// Phone edition without an account. Entries stay in this browser's own storage on the phone.
;(()=>{
  const standalone=navigator.standalone===true||matchMedia('(display-mode:standalone)').matches
  const apple=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)
  const store='davinci.planai.v1'
  if(!location.hash&&(standalone||matchMedia('(max-width:720px)').matches))history.replaceState(null,'','#day/'+Calendar.today())
  globalThis.PlannerHost={
    place:'Šiame įrenginyje',
    getItem:k=>localStorage.getItem(k),
    setItem:(k,v)=>localStorage.setItem(k,v),
    // A Home Screen app has no download list, so hand the copy to the share sheet there.
    async download(json,name){
      const file=new File([json],name,{type:'application/json'})
      if(apple&&navigator.canShare?.({files:[file]})){
        try{await navigator.share({files:[file]});return}
        catch(e){if(e.name==='AbortError')return}
      }
      const link=document.createElement('a')
      link.href=URL.createObjectURL(file)
      link.download=name
      link.click()
      setTimeout(()=>URL.revokeObjectURL(link.href),60000)
    }
  }
  // After load, so an update can never mix old and new files in one page. It shows at the next opening.
  if('serviceWorker' in navigator)addEventListener('load',()=>navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).catch(()=>{}))
  if(standalone)navigator.storage?.persist?.().catch(()=>{})

  addEventListener('DOMContentLoaded',()=>{
    const steps=document.querySelector('#install'),open=document.querySelector('#addhome'),add=document.querySelector('#installnow')
    let prompt=null
    if(standalone)return void(open.hidden=true)
    document.body.classList.toggle('apple',apple)
    open.onclick=()=>steps.showModal()
    steps.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>steps.close())
    // Android and desktop browsers can add it with one press. Safari on iPhone has no such button.
    addEventListener('beforeinstallprompt',e=>{e.preventDefault();prompt=e;document.body.classList.add('oneclick')})
    add.onclick=async()=>{if(!prompt)return;prompt.prompt();await prompt.userChoice;prompt=null;steps.close()}
    let used=false
    try{used=localStorage.getItem(store)!==null}catch{}
    // Safari and the Home Screen app keep separate entries, so ask before anything is written here.
    if(!used&&(apple||matchMedia('(max-width:720px)').matches))steps.showModal()
  })
})()
