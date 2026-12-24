'use strict';
// The session token belongs to this window only. No key is written to storage.
const Desktop=(()=>{
  let secret=location.hash.slice(1);
  if(secret){
    history.replaceState(null,'',location.pathname);
    sessionStorage.setItem('cuescope.session',secret);
  }else secret=sessionStorage.getItem('cuescope.session')||'';
  const post=(path,opts={})=>fetch(path,{...opts,method:'POST',headers:{'Content-Type':'application/json','X-CueScope':secret}});
  let ready=false,done=false;
  const actions=()=>document.getElementById('watch');
  async function refresh(update) {
    if(done)return;
    const state=document.getElementById('keyState');
    try{
      const response=await post(update?'/key':'/session',update?{body:JSON.stringify(update)}:{});
      const info=await response.json();
      if(!response.ok)throw Error(info.error);
      ready=info.ready;
      state.textContent=(ready?'Session key available':'No key set')+' · '+info.model;
      document.getElementById('keyClear').disabled=!ready;
      document.getElementById('quit').hidden=info.headless;
      actions().disabled=!ready;
      return true;
    }catch(e){
      state.textContent=e instanceof TypeError?'Local service unavailable. Reopen CueScope.':e.message;
      return false;
    }
  }
  window.addEventListener('DOMContentLoaded',()=>{
    const get=id=>document.getElementById(id);
    const input=get('keyValue');
    get('keySave').onclick=async()=>{
      const key=input.value.trim();input.value='';
      if(!key){input.focus();return}
      if(await refresh({key}))message('Key set for this session. Enable DeepSeek to review live input.');
    };
    get('keyClear').onclick=async()=>{
      if(actions().getAttribute('aria-pressed')==='true')actions().click();
      input.value='';
      if(await refresh({key:''}))message('Session key cleared.');
    };
    input.onkeydown=e=>{if(e.key==='Enter')get('keySave').click()};
    get('dialog').addEventListener('close',()=>{input.value=''});
    get('quit').onclick=async()=>{
      if(!window.confirm('Stop CueScope and discard this live session?'))return;
      done=true;clearSource('lab');sessionStorage.removeItem('cuescope.session');
      await post('/quit').catch(()=>{});
      document.body.replaceChildren();
      const title=document.createElement('h2');
      title.textContent='CueScope stopped. Close this window to finish.';
      document.body.append(title);
      window.close();
    };
    refresh();
    setInterval(()=>refresh(),30000);
  });
  window.addEventListener('pagehide',()=>{
    if(!done)post('/leave',{keepalive:true}).catch(()=>{});
  });
  window.addEventListener('pageshow',e=>{if(e.persisted)refresh()});
  return {post,available:()=>ready};
})();
