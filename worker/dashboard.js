'use strict';
globalThis.Dashboard=(()=>{
  const pct=p=>!Number.isFinite(p)?'—':p<.001&&p>0?'<0.1%':p>.999&&p<1?'>99.9%':(100*p).toFixed(1)+'%';
  const price=p=>!Number.isFinite(p)?'—':p<.001?'>1000':p>.995?'<1.01':(1/p).toFixed(2);
  const put=(id,text)=>$(id).textContent=text;
  function result(row){
    if(!row)return {error:'Waiting for the table'};
    const key=JSON.stringify([row.score,row.reds,row.state.target,row.state.estimated,row.gap,row.balls.map(b=>[b.type,b.u,b.v])]);
    if(row.key!==key){row.key=key;row.f=Forecast.calculate(row);}
    return row.f;
  }
  function suffix(row){
    const f=result(row);
    return f.error?'':'  Left win '+pct(f.p)+' / '+price(f.p);
  }
  const clock=t=>new Date(t*1000).toISOString().slice(14,19);
  let index=0,playing=0,request=0,records=[],lastShown=null,lastKind=null,selectedTab=null;
  function animate(el,x){
    if(el.textContent===x)return;
    el.textContent=x;
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
      el.getAnimations?.().forEach(anim=>anim.cancel());
      el.animate?.([{opacity:.68,transform:'translateY(2px)'},{opacity:1,transform:'translateY(0)'}],{duration:250,easing:'ease-out'});
    }
  }
  function chart(rows,s){
    const area=$('plot'),list=rows.map(r=>({row:r,p:result(r).p}));
    put('chartL',s?.left||'Left');put('chartR',s?.right||'Right');
    if(!list.some(a=>isFinite(a.p))){area.textContent='Waiting for score and positions';return;}
    const w=400,x=i=>6+388*i/Math.max(1,list.length-1),y=p=>93-85*p;
    let svg='<svg viewBox="0 0 400 100" preserveAspectRatio="none" role="img" aria-label="Frame win probability by settled position">';
    for(let n=0;n<=4;n++)svg+='<path d="M0 '+y(n/4)+'H400" stroke="#aaa99f" stroke-width=".7" stroke-dasharray="3 4"/>';
    for(const [i,value] of list.entries())if(i%3===0)svg+='<path d="M'+x(i)+' 6V94" stroke="#d5d5ca" stroke-width=".6"/>';
    for(let k=0;k<2;k++){
      const col=k?'#e24624':'#143a30';
      let path='',dots='';
      list.forEach(({p,row},i)=>{
        if(!isFinite(p))return;
        const xx=x(i),yy=y(k?1-p:p);
        path+=!i||row.gap||!isFinite(list[i-1].p)?'M':'L';path+=xx+' '+yy;
        dots+='<circle cx="'+xx+'" cy="'+yy+'" r="'+(i===list.length-1?4.5:2.2)+'" fill="'+col+'"><title>'+row.time+' · '+pct(k?1-p:p)+'</title></circle>';
      });
      svg+='<path d="'+path+'" stroke="'+col+'" fill="none" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>'+dots;
    }
    area.innerHTML=svg+'</svg>';
    area.onpointermove=e=>{
      const pos=(e.clientX-area.getBoundingClientRect().left)/area.clientWidth;
      const i=Math.max(0,Math.min(list.length-1,Math.round(pos*(list.length-1)))),item=list[i];
      area.title=item.row.time+'  '+pct(item.p)+' / '+pct(1-item.p);
    };
  }
  function qualityPanel(r,f){
    const d=f.def,state=r?.state,kind=state?.lastKind,grade=Forecast.quality(state,f);
    const sim=selectedTab==='out',attack=kind==='attack';
    const available=!!d&&!f.over;
    $('received').setAttribute('aria-pressed',!sim);
    $('proposed').setAttribute('aria-pressed',sim);
    $('received').onclick=()=>{selectedTab='in';qualityPanel(r,f);};
    $('proposed').onclick=()=>{selectedTab='out';qualityPanel(r,f);};
    const title=sim?'Safety preview':attack?'Attack quality':kind==='safety'?'Safety quality':'Shot quality';
    put('qualityTitle',title);
    const q=sim?(available?d.success:null):grade?.value;
    const meter=$('defPct').closest('.meter');
    meter.style.setProperty('--fill',100*(q||0)+'%');
    animate($('defPct'),!Number.isFinite(q)?'—':!sim&&attack?(q*100).toFixed(1):pct(q));
    put('defName',sim?'Safety success':attack?'Points out of 100':kind?'No scoring reply':'Last shot');
    let metrics,note;
    const choice=f.choices;
    const compare=!choice?'':Math.abs(choice.delta)<.025?'Similar win chances':(choice.delta>0?'Safety':'Attack')+' leads by '+(100*Math.abs(choice.delta)).toFixed(1)+' pp';
    if(sim&&available){
      metrics=[['Error or foul',pct(d.foul)],['Reply scores',pct(d.reply)],['Paths tested',d.attempts],['Visible targets',d.seen+' / '+d.legal]];
      note=compare||d.label+' · '+(d.trace?'View path':'Prior estimate');
    }else if(!sim&&grade&&attack){
      metrics=[['Next pot',pct(grade.next)],['Next two pots',pct(grade.pair)],['Expected points',f.points.toFixed(1)],['Direct paths',state.line.count??'—']];
      note=(state.previousPlayer||'Last shot')+' · +'+state.points+' · '+(state.line.candidate?Rally.labels[state.line.candidate]+' next':'No direct pot');
    }else if(!sim&&grade){
      metrics=[['Reply scores',pct(grade.next)],['Conceded',f.points.toFixed(1)+' pts'],['Nearest target',d?(d.min/1000).toFixed(2)+' m':'—'],['Visible targets',d?d.seen+' / '+d.legal:'—']];
      note=(state.previousPlayer||'Last shot')+' · '+(d?.label||'Turn change');
    }else{
      const opening=r?.lab&&r.id===1;
      metrics=[['Status',sim&&f.over?'Frame clear':opening?'Opening':'Pending'],['Ball on',Rally.labels[state?.target]||'—'],['Direct paths',state?.line?.count??'—']];
      note=sim?'No safety estimate available':opening?'Waiting for the first shot':kind?'Waiting for a clear layout':'No confirmed result yet';
    }
    const table=$('defData');table.replaceChildren();
    for(const [label,n] of metrics){
      const line=document.createElement('div'),val=document.createElement('b');
      val.textContent=n;line.append(label,val);table.append(line);
    }
    put('defWhy',note+' ↗');
    $('defWhy').title=note+' · How the rating works';
    $('defWhy').onclick=()=>{
      const attackInfo='<p><b>Attack quality</b><br>A pot counts as an attack. We rate the position left for the same player on a scale of 0 to 100. The score is the average of the chance of potting the next ball and the chance of potting both of the next two balls in succession, multiplied by 100. With only one ball left, we use its probability alone.</p>'+
        (!sim&&attack&&grade?'<p><b>This position</b><br>Next pot '+pct(grade.next)+(grade.pair==null?'':'. Two in a row '+pct(grade.next)+' × '+pct(f.continuation)+' ≈ '+pct(grade.pair))+'. Position rating '+(100*grade.value).toFixed(1)+' / 100. Expected points cover the rest of the visit, excluding the ball just potted.</p>':'');
      const safetyInfo='<p><b>Safety quality</b><br>A scoreless change of player counts as a safety, including a missed attack. Quality is the chance the incoming player fails to score on the next shot. Expected loss covers all points the opponent is expected to score during that visit.</p>';
      const preview='<p><b>Safety preview</b><br>Simulate tests a safety for the player now at the table. The model samples 31 contact directions per legal target and checks one-cushion escapes if blocked. Shortlisted shots are tested with five aim offsets and three speeds. Success is the chance of avoiding an error multiplied by the chance of no scoring reply after a legal handover.</p><p>Visibility is a geometric estimate. Secondary collisions, spin, hidden reds and multi-cushion routes can change the actual leave.</p>';
      const alternatives=choice?'<p><b>Frame win chance for the current player</b><br>Attack '+pct(choice.attack)+' · Safety '+pct(choice.safety)+'. Each option uses 2,500 simulations. Differences under 2.5 percentage points are treated as close.</p>':'';
      modal(title,(sim?preview:'')+(attack?attackInfo+safetyInfo:safetyInfo+attackInfo)+(!sim?preview:'')+alternatives+
        (available&&d.trace?'<button id="showSafety" class="primary">Show safety path</button>':''));
      if($('showSafety'))$('showSafety').onclick=()=>{$('paths').value='defence';showOutput();$('dialog').close();};
    };
  }
  function show(r,rows,recalc){
    const f=result(r),s=r?.score,p=f.p,prev=rows.at(-2),prior=prev&&result(prev).p;
    if(r!==lastShown||r?.state?.lastKind!==lastKind)selectedTab=null;lastShown=r;lastKind=r?.state?.lastKind;
    const max=f.min===f.max?f.max:f.min+'–'+f.max;
    put('edition',r?.lab?'SHANGHAI MASTERS / FINAL':'SNOOKER / '+(mode==='video'?'VIDEO':mode==='live'?'LIVE':'ANALYSIS'));
    put('ln',s?.left||'Left player');put('rn',s?.right||'Right player');
    $('ln').closest('.player').classList.toggle('active',s?.side==='left');
    $('rn').closest('.player').classList.toggle('active',s?.side==='right');
    put('scoreBig',(s?.l??'–')+' : '+(s?.r??'–'));
    animate($('lp'),pct(p));animate($('rp'),pct(1-p));
    put('lo','Fair odds  '+price(p));put('ro','Fair odds  '+price(1-p));
    const delta=p-prior;
    for(const [k,v] of [['ld',delta],['rd',-delta]]){
      put(k,Number.isFinite(v)&&!r.gap?(v>=0?'+':'−')+Math.abs(v*100).toFixed(1)+' pp':'');
      $(k).title='Change since the prior position in percentage points';
    }
    $('leftbar').style.width=100*(p??.5)+'%';$('leftbar').parentElement.style.opacity=f.error?.16:1;
    const path=f.paths?.length===1?f.paths[0]:null,geo=r?.state?.line.geometry;
    routeData=r?{geometry:geo,def:f.def,defend:path?.attack<.5}:null;
    if(r&&path)put('style',path.attack>.66?'Attack':path.attack<.34?'Safety':'Either');
    if(r&&current)showOutput();
    put('rail',f.error?'—':f.cueGap<5?'On cushion':Math.round(f.cueGap)+' mm');put('ceiling',f.error?'—':max+' pts');
    put('intentLabel','Shot outlook');
    const stats=$('indicators');
    const values=[['Score now',f.scored],['Pot again',f.continuation],['Expected pts',f.points],['Score 20+',f.twenty],['Attack',path?.attack],[f.over?'Clear lead':'Go clear',f.locked]];
    values.forEach(([key,v],i)=>{
      let item=stats.children[i];
      if(!item){item=document.createElement('div');item.innerHTML='<span></span><strong>—</strong><em></em>';stats.append(item);}
      item.firstElementChild.textContent=key;
      const text=f.error?'—':f.over&&i===5?(f.diff>0?'Left':'Right'):i===2?v.toFixed(1):pct(v);
      animate(item.children[1],text);
      item.lastElementChild.style.width=(!f.error&&Number.isFinite(v)?Math.min(1,i===2?v/Math.max(1,f.max):v)*100:0)+'%';
    });
    chart(rows,s);qualityPanel(r,f);
    put('range',f.error||('Left win range '+pct(f.lo)+' – '+pct(f.hi)+'   ·   '+rows.length+' positions'));
    const mismatch=!f.error&&f.reds!==Rally.reds(r.balls);
    const warn=f.error||(r.gap?'Gap in footage · Check target':mismatch?'Reds seen '+Rally.reds(r.balls)+' / inferred '+f.reds+' balls':f.marginal?'Check player or target':'');
    put('risk',[warn,'5,000 runs · Uncalibrated estimates · Model odds only'].filter(Boolean).join('  |  '));
    put('health',r?.lab?('Replay · '+($('watch').getAttribute('aria-pressed')==='true'?'DeepSeek on for live input':'DeepSeek off')):r?.demo?'Example':$('aiStatus').textContent);
    if(r?.lab){$('area').disabled=$('retry').disabled=true;put('aiStatus','Replay uses saved positions. No automatic DeepSeek requests.');}
    $('inspect').onclick=()=>{
      modal('Table details','<p id="explain"></p><p id="extra"></p><p id="diag"></p><p class="explain">Table 3,569 × 1,778 mm. Clustered reds have a neighbour within 88 mm. Blocked balls have no direct path to a pocket. Bank shots are excluded.</p>');
      put('explain',$('logic').textContent);put('diag',$('position').textContent);
      put('extra',f.error||['Cue to cushion '+Math.round(f.cueGap)+' mm','Reds left '+f.reds+' balls','Clustered reds '+pct(f.coverage),'Blocked reds '+f.blocked+' balls','Blocked colours '+(f.dead.map(k=>Rally.labels[k]).join(', ')||'None'),'Near cushions '+f.tied+' balls','Direct paths '+(r.state.line.count??'—'),'Pot if attacking '+pct(path?.pot),geo?.rear>.1?'Restricted backswing':''].filter(Boolean).join(' · '));
    };

    $('fix').disabled=!r;
    $('fix').onclick=()=>{
      modal('Edit this position','<form id="fixform"><div id="fields"></div><p class="explain">Changes apply to the selected position. Use Ball on to correct the target. Editing the red count does not move balls on the map.</p><button class="primary">Update</button></form>');
      for(const [id,title,value,max] of [['left','Left name',s?.left],['right','Right name',s?.right],['l','Left score',s?.l,300],['r','Right score',s?.r,300],['reds','Reds left',r.reds??Rally.reds(r.balls),15],['side','Player at table',s?.side]]){
        const el=document.createElement('label'),inp=document.createElement(id==='side'?'select':'input');
        if(id==='side')for(const [v,n] of [['','Unconfirmed'],['left','Left'],['right','Right']])inp.add(new Option(n,v));
        else if(max){inp.type='number';inp.min=0;inp.max=max;inp.required=true;}
        else inp.maxLength=48;
        inp.value=value??'';inp.name=id;el.append(title,inp);$('fields').append(el);
      }
      $('fixform').onsubmit=e=>{
        e.preventDefault();
        if(!rows.includes(r)){message('Position no longer in history');return;}
        const d=Object.fromEntries(new FormData(e.currentTarget));
        r.manual=true;r.reds=Number(d.reds);
        r.score={...r.score,l:Number(d.l),r:Number(d.r),side:d.side||null,left:d.left.trim(),right:d.right.trim()};
        recalc();$('dialog').close();
      };
    };
  }
  $('method').onclick=()=>modal('Reading the numbers',`<p><b>Frame forecast</b><br>The model calculates scoring and continuation from conditional probabilities. For each settled position, it simulates 5,000 paths using the score, turn, legal target and remaining balls. Fair decimal odds equal 1 ÷ win probability. No bookmaker prices are used.</p>
    <p><b>Current shot</b><br>The model checks the cue path, six pockets, distance, cut angle, cushions and obstructions. Score now includes the choice to attack. Pot again is the chance of scoring again after a pot. Each hidden red adds a 7% chance of an extra opening, up to three reds. Colour selection weights pot probability by the points on offer plus 10 points for continuing the visit.</p>
    <p><b>Later visits</b><br>The model samples position and points from clusters, open paths, cushions and available colours. Misses and safeties pass the turn. Safety leaves affect the reply. Visit points count until the turn or frame ends. A player ahead by more than the opponent can score without fouls is clear, but penalties can still change the outcome.</p>
    <p><b>Sensitivity</b><br>Equal skill is assumed. An unknown turn is split evenly. An unknown target with reds left starts at 68% red and 32% colour. Sensitivity shifts pot rates four percentage points in opposite directions and runs 1,500 paths each way. This range is not a confidence interval. Independent calibration, free balls, respots after special rulings and player tendencies remain limitations.</p>
    <p><b>Detection</b><br>Use an end-on full-table view with a clear scoreboard. Supported red scoreboards are read locally. Other layouts use DeepSeek or manual entry. A single frame may not establish the previous shot.</p>`);
  function stopPlay(){clearInterval(playing);playing=0;$('run').innerHTML=icon('play');$('run').title='Play positions';}
  function leave(){request++;stopPlay();records=[];lastShown=null;}
  async function move(i){
    if(mode!=='lab')return;
    const id=++request;
    i=Math.max(0,Math.min(LabFrames.length-1,i));
    const img=Reconstruction.replay(i);
    if(id!==request||mode!=='lab')return;
    index=i;
    raw.width=img.width;raw.height=img.height;ctx.drawImage(img,0,0);
    seen=ctx.getImageData(0,0,raw.width,raw.height);
    quad=Reconstruction.quad.map(p=>[...p]);
    const row=records[i],map=Vision.projective(quad);
    for(const b of row.balls){
      [b.x,b.y]=map.at(b.u,b.v);b.radius=Vision.distance(map.at(1,b.v),map.at(0,b.v))*26.25/1778;
    }
    row.q=quad;row.w=raw.width;row.h=raw.height;
    current={frame:seen,q:quad,local:row.balls,balls:row.balls,time:row.time};miss=false;
    $('timeline').value=i;$('timeline').style.background='linear-gradient(to right,var(--a) '+(100*i/(records.length-1))+'%,#cfcec6 0)';
    put('clock',row.time);put('counter',(i+1)+' / '+records.length);
    $('back').disabled=!i;$('next').disabled=i===records.length-1;
    if(i===records.length-1)stopPlay();
    drawRaw();updateLegend();liveLog.replay(records.slice(0,i+1));
  }
  function open(i=0){
    clearSource('lab');
    records=LabFrames.map(([t,l,r,side,reds,nativeTarget,reason,gap,positions],idx)=>({
      t,time:clock(t),id:idx+1,lab:true,score:{l,r,side,left:'Judd Trump',right:'Kyren Wilson'},reds,nativeTarget,reason,gap,
      balls:positions.map(([type,u,v])=>({type,u:u/1778,v:v/3569}))
    }));
    move(i);
  }
  $('replay').onclick=()=>{if(mode==='lab'){stopPlay();move(0);}else open();};
  $('run').onclick=()=>{
    if(playing){stopPlay();return;}
    if(index===records.length-1)move(0);
    $('run').innerHTML=icon('pause');$('run').title='Pause replay';
    playing=setInterval(()=>{if(!$('dialog').open)move(index+1);},2500);
  };
  $('back').onclick=()=>{stopPlay();move(index-1);};
  $('next').onclick=()=>{stopPlay();move(index+1);};
  $('timeline').oninput=e=>{stopPlay();move(+e.target.value);};
  $('export').onclick=()=>{
    const lines=records.map((r,i)=>{
      r.state=Rally.resolve(r,records[i-1]);const f=result(r),s=r.score,q=Forecast.quality(r.state,f);
      return [r.t,s.l,s.r,s.side,r.state.target,Rally.reds(r.balls),r.reds,f.p,f.p==null?'':1-f.p,f.p?1/f.p:'',f.p?1/(1-f.p):'',f.locked,r.gap?1:0,f.scored,f.twenty,f.def?.success,f.def?.reply,f.def?.foul,f.def?.seen,f.cueGap,f.choices?.attack,f.choices?.safety,r.state.lastKind,r.state.points,q?.value,q?.next,q?.pair].join(',');
    });
    save('data:text/csv;charset=utf-8,'+encodeURIComponent('seconds,left,right,side,on,visible_reds,inferred_reds,p_left,p_right,fair_left,fair_right,over_this_visit,gap,p_score,p_20,safety_success,reply_score_if_legal,safety_error,visible_targets,rail_mm,striker_win_attack,striker_win_safety,previous_action,previous_points,quality_fraction,next_score_probability,next_two_pots_probability\n'+lines.join('\n')),'CueScope-experiment.csv');
  };
  return {show,suffix,open,leave,storeConfig};
})();
