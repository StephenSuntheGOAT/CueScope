'use strict';
const liveLog=(()=>{
  let tracker,rows,serial,enabled=false,region,epoch=0,error='',base=null;
  let stableCount=0;
  const controls=new Set(),tasks=[];
  const latest=()=>rows.at(-1);
  const name=(r,side)=>r.score?.[side]||(side==='left'?'Left player':'Right player');
  const active=r=>r.score?.side?name(r,r.score.side):r.pending?'Detecting…':'Turn unknown';
  const score=r=>r.score?[r.score.l??'–',r.score.r??'–'].join(' : '):'– : –';
  function time(){
    return mode==='video'?new Date(video.currentTime*1000).toISOString().slice(11,19):new Date().toLocaleTimeString('en-GB',{hour12:false});
  }
  function strip(r,box){
    const t=document.createElement('canvas');
    const x=Math.round(r.w*box.x),y=Math.round(r.h*box.y);
    const w=Math.min(r.w-x,Math.round(box.w*r.w)),h=Math.min(r.h-y,Math.round(box.h*r.h));
    t.width=Math.min(1680,Math.max(720,w*1.4));t.height=Math.max(1,Math.min(520,Math.round(h*t.width/w)));
    t.getContext('2d').drawImage(r.pix,x,y,w,h,0,0,t.width,t.height);
    return t.toDataURL('image/jpeg',.95);
  }
  function defaultArea(r){
    const q=r.q,xs=q.map(p=>p[0]),ys=q.map(p=>p[1]);
    const b=Math.max(...ys),ht=b-Math.min(...ys),w=Math.max(...xs)-Math.min(...xs);
    return {x:Math.max(0,(Math.min(...xs)-.19*w)/r.w),y:Math.min(.97,(b+.02*ht)/r.h),w:Math.min(1,1.38*w/r.w),h:Math.min(.25,.16*ht/r.h)};
  }
  function images(r,scorePixels){
    const table=document.createElement('canvas'),q=r.q,xs=q.map(p=>p[0]),ys=q.map(p=>p[1]);
    const l=Math.floor(Math.min(...xs)),top=Math.floor(Math.min(...ys));
    table.width=Math.ceil(Math.max(...xs))-l;table.height=Math.ceil(Math.max(...ys))-top;
    const g=table.getContext('2d');g.fillStyle='#182923';g.fillRect(0,0,table.width,table.height);
    g.beginPath();q.forEach(([x,y])=>g.lineTo(x-l,y-top));g.closePath();g.clip();g.drawImage(r.pix,-l,-top);
    const grid=document.createElement('canvas'),cols=5,step=116;
    grid.width=cols*step;grid.height=Math.max(1,Math.ceil(r.points.length/cols))*step;
    const c=grid.getContext('2d');c.fillStyle='#14251f';c.fillRect(0,0,grid.width,grid.height);
    c.font='bold 20px Arial';c.textAlign='center';c.fillStyle='white';
    r.points.forEach((p,i)=>{
      const x=i%cols*step,y=Math.floor(i/cols)*step,d=p.radius*2.75;
      c.fillText(String(i+1),x+58,y+20);
      c.drawImage(table,p.x-l-d/2,p.y-top-d/2,d,d,x+14,y+24,88,88);
    });
    return {image:table.toDataURL('image/jpeg',.92),grid:grid.toDataURL('image/jpeg',.95),
      band:strip({...r,pix:scorePixels},region||defaultArea(r)),count:r.points.length};
  }
  function recalc(){
    rows.forEach((r,i)=>{r.state=Rally.resolve(r,i?rows[i-1]:base);});
    render();
  }
  function render(){
    const r=latest(),s=r?.score;

    $('history').disabled=!r;
    $('history').textContent='History'+(r?' · '+serial:'');
    $('who').textContent=r?active(r):'—';
    $('turnLabel').textContent='At the table';
    $('intentLabel').textContent='Shot outlook';
    $('onball').textContent=r?(r.state.estimated?'Likely · ':'')+Rally.labels[r.state.target]:'—';
    $('onball').disabled=!r;
    $('candidate').textContent=r?.state.target==='colour'&&r.state.line.candidate?'Suggested path · '+Rally.labels[r.state.line.candidate]:'';
    $('lastplayer').textContent=r?.state.previousPlayer?'Last shot · '+r.state.previousPlayer:'Last shot';
    $('lastshot').textContent=r?r.state.outcome:'—';
    $('style').textContent=r?r.state.line.label:'—';
    $('frameScore').textContent=r?score(r):'– : –';
    $('match').textContent=s?[name(r,'left'),Number.isInteger(s.ml)&&Number.isInteger(s.mr)?'Match '+s.ml+'–'+s.mr:'vs',name(r,'right')].join('  '):'Frame score';
    const absent=r&&Rally.reds(r.balls)>0?['green','blue','pink','brown','yellow','black'].filter(t=>!r.balls.some(p=>p.type===t)):[];
    $('logic').textContent=r?[...(absent.length?['Unconfirmed '+absent.map(t=>Rally.labels[t]).join(', ')+'. Check for obstructions']:[]),r.state.why,r.state.line.detail].join('. '):'Waiting for the first settled position';
    $('watch').setAttribute('aria-pressed',enabled);
    $('watch').textContent=enabled?'DeepSeek on':'Enable DeepSeek';
    $('area').disabled=!r;
    $('retry').disabled=!r||r.pending||!enabled;
    $('aiStatus').textContent=!enabled?'Local tracking only':error||(r?.pending?'DeepSeek reading table and scoreboard…':r?.resultText?r.resultText:r?.demo?'Example · Select Analyse again to review':'Waiting for full table');
    $('at').textContent=r?'Position · '+r.time:'';
    globalThis.Dashboard?.show(r,rows,recalc);
    $('notice').textContent=enabled?'Sharing or importing sends cropped table, ball and scoreboard images to DeepSeek. Share only the match window.':'Auto-review off. Manual review asks before sending an image.';
  }
  function stop(){
    epoch++;for(const c of controls)c.abort();controls.clear();tasks.length=0;
    error='';stableCount=0;
    rows.forEach(r=>r.pending=false);
  }
  function reset(){
    if($('dialog').open)$('dialog').close();
    globalThis.Dashboard?.storeConfig?.();
    $('modalBody').replaceChildren?.();
    rows=[];base=null;stop();region=null;serial=0;tracker=new Rally.Tracker();
    render();
  }
  function refresh(){
    if(!current?.local||!latest()||latest().local!==current.local)return;
    current.balls=latest().balls;
    updateLegend();drawRaw();showOutput();
  }
  function runTasks(){
    if(stableCount>=2||!tasks.length)return;
    const task=tasks.shift();
    stableCount++;request(task,epoch);
  }
  async function request({row,payload},id){
    const control=new AbortController();
    controls.add(control);
    const timeout=setTimeout(()=>control.abort(),34000);
    try{
      const res=await Desktop.post('/analyze',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal:control.signal});
      if(id!==epoch)return;
      if(!res.headers.get('content-type')?.includes('application/json'))throw Error('Check your sign-in and try again');
      const d=await res.json();
      if(id!==epoch)return;
      if(!res.ok||!d.result)throw Error(d.error||'Detection failed');
      const data=d.result;
      row.rawReview=data;
      const valid=Array.isArray(data.colors)&&data.colors.length===row.points.length&&data.colors.some(c=>c!=='unknown'&&c!=='none');
      const ref=valid?{points:row.points,colors:data.colors}:null;
      const h=row.hud;
      if(!row.manual)row.score=row.late?{...data,...row.late}:h?{...data,...h,left:h.left||data.left,right:h.right||data.right,side:h.side||data.side}:data;
      const corrected=BallFusion.apply(row.local,row.extras,ref);
      const keep=h&&(corrected.changes>1||corrected.balls.length!==row.local.length||row.local.some(b=>b.type!=='red'&&!corrected.balls.some(c=>c.type===b.type)));
      row.balls=keep?row.local:corrected.balls;
      row.resultText=(row.demo?'Example with known previous shot · ':'')+(keep?'Review disagrees · Local positions kept':valid?'DeepSeek reviewed · '+corrected.changes+' changes':'Uncertain colours · Local data kept')+(!row.score.side?' · Turn marker missing':'');
      if(row===latest()){
        error='';
        refresh();
      }
    }catch(e){
      if(id!==epoch)return;
      row.resultText=e.name==='AbortError'?'DeepSeek timed out':e.message;
      if(row===latest())error=row.resultText+' · Select Analyse again';
    }finally{
      clearTimeout(timeout);controls.delete(control);
      if(id===epoch){
        row.pending=false;stableCount--;recalc();runTasks();
      }
    }
  }
  function enqueue(r){
    if(!enabled||r.pending||r.lab)return;
    if(region&&(region.width!==r.w||region.height!==r.h))region=null;
    const payload=images(r,r.pix),prev=rows.at(-2);
    if(prev&&!r.gap)payload.prev={l:prev.score?.l,r:prev.score?.r,reds:Rally.reds(prev.balls),on:prev.state?.target,side:prev.score?.side};
    if(tasks.length>=5){const missed=tasks.shift();missed.row.pending=false;missed.row.resultText='Queue full · Local data kept';}
    error='';r.pending=true;
    tasks.push({row:r,payload});runTasks();
  }
  // Read only the scoreboard again if it visibly settled after a shot.
  // Never create a second shot record, even when the API replies out of order.
  function lateScore(frame,now){
    const r=latest();
    if(!enabled||!r||r.hud||r.manual||r.checked||r.demo||!r.mark||r.w!==frame.width||r.h!==frame.height)return;
    const elapsed=now-r.mark;
    if(elapsed<240||elapsed>7000||now-(r.checkedAt||0)<140)return;
    r.checkedAt=now;
    const box=region||defaultArea(r);
    const thumb=document.createElement('canvas');thumb.width=240;thumb.height=20;
    const g=thumb.getContext('2d');
    const sample=source=>{
      g.drawImage(source,r.w*box.x,r.h*box.y,r.w*box.w,r.h*box.h,0,0,240,20);
      return g.getImageData(0,0,240,20).data;
    };
    const delta=(a,b)=>{
      let n=0;for(let k=1;k<a.length;k+=4)if(Math.abs(a[k]-b[k])>58)n++;
      return n;
    };
    r.baseline??=sample(r.pix);
    const next=sample(raw),n=delta(r.baseline,next);
    const fixed=r.bar&&delta(next,r.bar)<9;r.bar=next;
    if(n<10||n>630||!fixed)return;
    r.checked=true;
    const id=epoch,control=new AbortController();
    controls.add(control);
    const timer=setTimeout(()=>control.abort(),31000);
    Desktop.post('/score',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({image:strip({...r,pix:raw},box)}),signal:control.signal})
      .then(res=>res.ok?res.json():null).then(body=>{
        const b=body?.result;
        if(!b||r.manual||id!==epoch||!rows.includes(r)||![b.l,b.r].every(Number.isInteger))return;
        const old=r.score;
        if(old&&(b.l<old.l||b.r<old.r))return;
        r.late={l:b.l,r:b.r,...(b.side?{side:b.side}:{})};
        r.score={...b,...old,...r.late};recalc();
      }).catch(()=>{}).finally(()=>{controls.delete(control);clearTimeout(timer);});
  }
  function snapshot(shot,pix){
    const extras=shot.extras||[],local=shot.local||shot.balls;
    return {pix,w:pix.width,h:pix.height,q:shot.q,local,extras,points:[...local,...extras],balls:local,id:serial};
  }
  function record(shot,result){
    error='';
    const pix=document.createElement('canvas');
    pix.width=shot.frame.width;pix.height=shot.frame.height;pix.getContext('2d').putImageData(shot.frame,0,0);
    const demo=mode==='sample';serial++;
    const r={...snapshot(shot,pix),gap:result.gap,demo,time:time(),mark:shot.stamp,
      hud:result.hud,reds:result.reds,nativeTarget:result.target,reason:result.reason,score:demo?{left:'Wu Yize',right:'Judd Trump',side:'right',l:0,r:36,ml:2,mr:6}:result.hud||null};
    if(rows.length>=16)base=rows.shift();
    if(base)base.pix=null;
    rows.push(r);
    if(enabled&&!demo)enqueue(r);
    recalc();
  }
  $('watch').onclick=()=>{
    stop();enabled=!enabled;
    if(enabled&&latest()&&!latest().lab)enqueue(latest());
    render();
  };
  $('retry').onclick=()=>{
    if(!latest())return;
    enqueue(latest());render();
  };
  $('area').onclick=()=>{
    const r=latest();if(!r)return;
    const id=epoch,box={...(region||defaultArea(r))};
    modal('Scoreboard crop','<p>Include both names, frame scores and the turn marker. DeepSeek will also receive the cropped table and enlarged ball images.</p><img id="band" alt="Scoreboard selection">'+
      [['x','Left'],['y','Top'],['w','Width'],['h','Height']].map(([k,n])=>'<label class="slider">'+n+'<input type="range" id="crop'+k+'" min="'+('xy'.includes(k)?0:2)+'" max="'+('xy'.includes(k)?98:100)+'" step="0.1" value="'+(box[k]*100)+'"></label>').join('')+
      '<p class="explain">This crop stays fixed until the source or resolution changes.</p><button id="agree" class="primary">Apply crop</button>');
    function update(){
      for(const k of 'xywh')box[k]=Number($('crop'+k).value)/100;
      $('band').src=strip(r,box);
    }
    for(const k of 'xywh')$('crop'+k).oninput=update;
    update();
    $('agree').onclick=()=>{
      $('dialog').close();
      if(id!==epoch||!latest())return;
      stop();region={...box,width:r.w,height:r.h};
      if(enabled)enqueue(latest());render();
    };
  };
  $('onball').onclick=()=>{
    const row=latest();
    modal('Confirm the ball on','<p>Use the referee’s decision to override the target after a free ball, replay or during the colours.</p><div id="choices"></div>');
    for(const key of ['','red','colour','yellow','green','brown','blue','pink','black']){
      const b=document.createElement('button');b.textContent=Rally.labels[key]||'Automatic';
      b.onclick=()=>{row.override=key;recalc();$('dialog').close();};$('choices').append(b);
    }
  };
  $('history').onclick=()=>{
    modal('History','<div id="hist"></div><p class="explain">Live history keeps the latest 16 positions. Replay shows all positions up to this point. The opening position precedes the first shot.</p>');
    for(const r of [...rows].reverse()){
      const el=document.createElement('details'),title=document.createElement('summary');
      title.textContent='#'+r.id+'  '+r.time+'  '+active(r)+'  '+score(r);
      if(globalThis.Dashboard)title.textContent+=Dashboard.suffix(r);
      el.append(title);
      const desc=document.createElement('p');
      desc.textContent='Last shot '+r.state.outcome+' · On '+Rally.labels[r.state.target]+' · '+r.state.line.label+' · Reds left '+(r.reds??Rally.reds(r.balls))+'. '+r.state.why+'. '+r.state.line.detail;
      const img=new Image();img.alt='Saved position';
      el.append(desc,img);
      const canvas=r.pix;
      el.ontoggle=()=>{if(el.open&&!img.src)img.src=(r.lab?Reconstruction.replay(r.id-1):canvas).toDataURL('image/jpeg',.88);};
      $('hist').append(el);
      if(r===latest())el.open=true;
    }
  };
  function replay(list){
    rows=list;serial=rows.length;base=null;recalc();
  }
  return {reset,record,render,lateScore,replay,gap:()=>tracker.gap(),observe:(...args)=>tracker.observe(...args)};
})();
