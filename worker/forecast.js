'use strict';
// Frame-level stochastic scoring model. All probabilities below are
// explicit provisional priors, not estimates fitted to the demonstration.
globalThis.Forecast=(()=>{
  const names=['yellow','green','brown','blue','pink','black'];
  const clip=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
  const dist=(a,b)=>Math.hypot((a.u-b.u)*1778,(a.v-b.v)*3569);
  const railGap=b=>Math.max(0,Math.min(b.u*1778,(1-b.u)*1778,b.v*3569,(1-b.v)*3569)-26.25);
  // Geometric availability ignores the white's current location. Inspect
  // both the ghost-ball contact and the full corridor to each pocket.
  function space(b,a){
    let best=0;
    const dx=(c,p)=>(c.u-p.u)*1778,dy=(c,p)=>(c.v-p.v)*3569;
    for(const u of [0,1])for(const v of [0,.5,1]){
      const x=dx({u,v},b),y=dy({u,v},b),l=Math.hypot(x,y)||1;
      const gx=b.u*1778-52.5*x/l,gy=b.v*3569-52.5*y/l;
      if(gx<26||gx>1752||gy<26||gy>3543)continue;
      if(a.some(c=>{
        if(c===b||c.type==='white')return false;
        const m=dx(c,b),n=dy(c,b),t=clip((m*x+n*y)/(l*l));
        return Math.hypot(m-t*x,n-t*y)<51||Math.hypot(m+52.5*x/l,n+52.5*y/l)<51;
      }))continue;
      best=Math.max(best,Math.exp(-l/4300)*(1-.55*Math.exp(-railGap(b)/26)));
    }
    return best;
  }
  function route(a,target){
    const plan=Rally.route(a,target);
    if(!plan.geometry)return {pot:.08,attack:.10,detail:plan.detail};
    const {angle,l,d,rail}=plan.geometry;
    const cue=a.find(b=>b.type==='white');
    const z=5.15-plan.geometry.squeeze-.35*(l/1500)**2-1.4*plan.geometry.rear-.72*Math.exp(-railGap(cue)/24)-1.10*l/1000-1.22*d/1000-3.1*(angle/65)**1.7-.65*Math.exp(-rail/37);
    const pot=clip(1/(1+Math.exp(-z)),.025,.994);
    return {pot,value:names.indexOf(plan.candidate)+2,attack:clip((pot-.12)/.65,.05,.985),detail:plan.detail};
  }
  const D=52.5,R=D/2,B=[1778,3569],xy=b=>[b.u*1778,b.v*3569];
  const add=(p,d,t)=>[p[0]+t*d[0],p[1]+t*d[1]];
  const gap=(x,y)=>Math.hypot(x[0]-y[0],x[1]-y[1]);
  const unit=(x,y)=>[(y[0]-x[0])/gap(x,y),(y[1]-x[1])/gap(x,y)];
  const hit=(x,v,o)=>{
    const dx=o[0]-x[0],dy=o[1]-x[1],h=dx*v[0]+dy*v[1];
    const disc=D*D-(dx*v[1]-dy*v[0])**2;
    return h<=0||disc<0?Infinity:Math.max(0,h-Math.sqrt(disc));
  };
  // Sample the angular interval for legal first contact. A blocked centre
  // alone is insufficient to establish a snooker.
  function safety(a,target,reds,clump){
    const cue=a.find(p=>p.type==='white'),c=xy(cue);
    const obs=a.filter(p=>p!==cue).map(p=>({b:p,o:xy(p)}));
    const legal=obs.filter(p=>target==='colour'?names.includes(p.b.type):p.b.type===target);
    if(!legal.length)return null;
    const clear=(x,v,t,skip)=>!obs.some(p=>p!==skip&&hit(x,v,p.o)<t-1);
    const contacts=[],banks=[];
    let seen=0,full=0,bestWidth=0,min=Infinity;
    for(const obj of legal){
      const o=obj.o,l=gap(c,o),theta=Math.atan2(o[1]-c[1],o[0]-c[0]),alpha=Math.asin(Math.min(1,D/l));
      let n=0;
      min=Math.min(min,l);
      for(let j=-15;j<=15;j++){
        const h=theta+j/15*.997*alpha,v=[Math.cos(h),Math.sin(h)],t=hit(c,v,o);
        if(!isFinite(t)||!clear(c,v,t,obj))continue;
        const p=add(c,v,t);
        if(p.some((x,i)=>x<R-2||x>B[i]-R+2))continue;
        n++;
        if(j%5===0||Math.abs(j)===13||Math.abs(j)===11||n===1)contacts.push({obj,h,t,cut:Math.abs(j/15)});
      }
      seen+=Number(n>0);full+=Number(n===31);bestWidth=Math.max(bestWidth,n/31);
    }
    if(!seen){
      for(const obj of legal)for(let k=0;k<2;k++)for(const rail of [R,B[k]-R]){
        const mirror=[...obj.o];mirror[k]=2*rail-mirror[k];
        const v=unit(c,mirror),t=(rail-c[k])/v[k],p=add(c,v,t);
        if(!(t>0&&t<gap(c,mirror)-D)||p[1-k]<75||p[1-k]>B[1-k]-75||!k&&Math.abs(p[1]-1784.5)<65)continue;
        if(clear(c,v,t,null)&&clear(p,unit(p,obj.o),gap(p,obj.o)-D,obj))banks.push({obj,h:Math.atan2(v[1],v[0]),t,k,rail,cut:0});
      }
    }
    const cushion=Math.exp(-railGap(cue)/28);
    const foul=clip(!seen?(banks.length?.17:.40):.013+.021*cushion+.078*(1-bestWidth)**2+.010*min/3000,.012,.55);
    const next=reds?'red':target==='colour'?'yellow':target;
    // Post-impact travel is proportional to squared velocity with a
    // restitution loss at each rail. Stop at first secondary collision
    // and discount the reliability of that counterfactual.
    function roll(p,d,length,object){
      const points=[p];let busy=false,pocket=false;
      for(let i=0;i<5&&length>.1;i++){
        let k=-1,t=length;
        for(let j=0;j<2;j++){
          if(Math.abs(d[j])<1e-7)continue;
          const s=((d[j]>0?B[j]-R:R)-p[j])/d[j];
          if(s>=0&&s<t){k=j;t=s;}
        }
        for(const q of obs)if(q!==object){
          const s=hit(p,d,q.o);
          if(s<t){k=-2;t=s;}
        }
        p=add(p,d,t);points.push(p);if(k===-2)busy=true;
        if(k<0)break;
        if(p[1-k]<62||p[1-k]>B[1-k]-62||k===0&&Math.abs(p[1]-1784.5)<48){pocket=true;break;}
        length=(length-t)*.61;d=[...d];d[k]*=-1;
      }
      return {p,points,busy,pocket};
    }
    function trial(option,travel,aim){
      const {obj,h,k,rail}=option;
      let v=[Math.cos(h+aim),Math.sin(h+aim)],x=c;
      if(k!==undefined){
        const t=(rail-c[k])/v[k];
        if(!clear(c,v,t,null))return {risk:1,miss:true};
        x=add(c,v,t);v[k]*=-1;
      }
      const t=hit(x,v,obj.o);
      if(!isFinite(t)||!clear(x,v,t,obj))return {risk:1,miss:true};
      const contact=add(x,v,t);
      if(contact.some((z,i)=>z<R-2||z>B[i]-R+2))return {risk:1,miss:true};
      const normal=unit(contact,obj.o),cos=normal[0]*v[0]+normal[1]*v[1];
      const w=add(v,normal,-cos),size=Math.hypot(...w);
      const white=roll(contact,size>.001?w.map(a=>a/size):[0,0],travel*size*size,obj);
      const object=roll(obj.o,normal,travel*cos*cos,obj);
      if(white.pocket)return {risk:1,miss:true};
      if(object.pocket||gap(white.p,object.p)<D-2)return {risk:.55,invalid:true};
      const move=(p,z)=>({...p,u:z[0]/1778,v:z[1]/3569});
      const after=a.map(p=>p===cue?move(p,white.p):p===obj.b?move(p,object.p):p);
      const reply=route(after,next),busy=white.busy||object.busy;
      const risk=clip(reply.attack*reply.pot*(busy?.64:1)+(busy?.18:0));
      return {risk,busy,white:[c,...(k===undefined?[]:[x]),...white.points],object:object.points};
    }
    const attempts=[];
    // Use different contact fractions and different object balls.
    const pool=seen?contacts:banks;
    const sampleCount=Math.min(pool.length,32);
    for(let j=0;j<sampleCount;j++){
      const option=pool[Math.floor(j*pool.length/sampleCount)];
      for(const travel of [540,1730,3650]){
        const out=trial(option,travel,0);
        if(!out.miss&&!out.invalid)attempts.push({option,travel,out});
      }
    }
    const shortlist=attempts.sort((a,b)=>a.out.risk-b.out.risk+.55*(a.option.cut**6-b.option.cut**6)).slice(0,12);
    for(const v of attempts.filter(x=>x.option.cut<=.67).slice(0,5))if(!shortlist.includes(v))shortlist.push(v);
    let best=null;
    for(const {option,travel,out} of shortlist){
      let misses=0,risk=0,live=0;
      const sigma=(.0024+.0016*cushion)*(seen?1:2);
      for(const da of [-1.6,-.65,0,.65,1.6])for(const dv of [-.15,0,.15]){
        const r=trial(option,travel*(1+dv),sigma*da);
        if(r.miss)misses++;
        else{risk+=r.risk;live++;}
      }
      const error=clip(foul+(1-foul)*misses/15);
      const reply=clip(.81*risk/Math.max(1,live)+.19*(.38-.16*clump));
      const success=(1-error)*(1-reply);
      if(!best||success>best.success)best={success,foul:error,reply,trace:out};
    }
    if(!best){
      const reply=seen?.39:.54;
      best={success:(1-foul)*(1-reply),foul,reply,trace:null};
    }
    return {...best,seen,full,legal:legal.length,bestWidth,min,banks:banks.length,attempts:attempts.length,
      label:!seen?(banks.length?'One-cushion escape':'Blocked'):full?'Full ball visible':'Partial ball only'};
  }

  function calculate(row,scenario=null){
    const s=row.score,a=row.balls,side=s?.side;
    if(!Number.isInteger(s?.l)||!Number.isInteger(s?.r))return {error:'Waiting for scores'};
    if(!a.some(p=>p.type==='white'))return {error:'Cue ball missing'};
    const reds=row.reds??Rally.reds(a);
    const colors=names.filter(n=>a.some(p=>p.type===n));
    const target=row.state.target;
    const at=names.indexOf(target);
    const first=reds>0?0:at>=0?at:names.indexOf(colors[0]);
    if((!reds&&target==='red')||(reds&&at>=0&&colors.length&&!colors.includes(target)))return {error:'Check target and red count'};
    if(!reds&&(first<0||!names.slice(first).every(n=>colors.includes(n))))return {error:'Check clearance order'};
    if(reds&&colors.length<4)return {error:'Too few colours visible'};
    const rs=a.filter(b=>b.type==='red');
    const coverage=rs.filter(b=>rs.some(x=>x!==b&&dist(b,x)<88)).length/Math.max(1,rs.length);
    const tied=a.filter(b=>b.type!=='white'&&Math.min(b.u*1778,(1-b.u)*1778,b.v*3569,(1-b.v)*3569)<53).length;
    const access=new Map(a.map(b=>[b,b.type==='white'?0:space(b,a)]));
    const blocked=rs.filter(b=>access.get(b)===0).length;
    const congestion=clip(.44*coverage+.32*blocked/Math.max(1,rs.length)+.24*tied/Math.max(1,a.length-1));
    const dead=colors.filter(t=>access.get(a.find(b=>b.type===t))===0);
    const cueGap=railGap(a.find(p=>p.type==='white'));
    const options=target!=='unknown'?[target]:reds?['red','colour']:first===0?['yellow','colour']:[names[first]];
    const paths=options.map(t=>{
      const path=route(a,t),def=safety(a,t,reds,congestion);
      if(def&&scenario?.reply!=null){
        def.reply=clip(scenario.reply);
        def.success=(1-def.foul)*(1-def.reply);
      }
      // Adjust willingness to attack for the available fallback and score.
      const need=(side==='left'?-1:side==='right'?1:0)*(s.l-s.r);
      const fallback=def?.success??.6;
      if(path.value)path.attack=clip(path.attack+.23*(.65-fallback)+.12*clip(need/(8*reds+27),-.7,.9),.03,.988);
      // When a missing red could obstruct the intended line, lower
      // confidence without inventing a location for it.
      if(path.value&&t==='red'&&rs.length<reds){
        const g=row.state.line?.geometry||Rally.route(a,t).geometry;
        if(g){
          const cluster=rs.filter(b=>gap(xy(b),g.o)<205).length;
          const uncertainty=clip((reds-rs.length)*Math.max(0,cluster-1)/4*clip((34-g.clearance)/20));
          path.pot*=1-.47*uncertainty;
          path.attack*=1-.63*uncertainty;
        }
      }
      // Marginalize a possible unobserved red instead of implying a
      // certain safety from an incomplete image. No invented ball coordinates.
      if(t==='red'&&rs.length<reds&&!scenario?.action){
        const hidden=1-Math.pow(.93,Math.min(3,reds-rs.length));
        const mixed=(1-hidden)*path.attack+hidden*.57;
        path.pot=((1-hidden)*path.attack*path.pot+hidden*.57*.47)/mixed;
        path.attack=mixed;
      }
      if(scenario?.action==="safety")path.attack=0;
      return {...path,def};
    });
    const free=colors.map(t=>{
      const b=a.find(x=>x.type===t);
      const room=rs.filter(r=>dist(b,r)<95).length;
      return [names.indexOf(t)+2,(.055+access.get(b))*Math.exp(.46*(names.indexOf(t)+2)-.9*room)];
    });
    const weight=free.reduce((a,b)=>a+b[1],0);
    const sum=k=>k>=8?0:28-k*(k-1)/2;
    const remaining=(n,phase)=>phase<2?8*n+27+(phase===1?7:0):sum(phase);
    const phaseFor=t=>(t==='colour'||(reds&&names.includes(t)))?1:t==='red'?0:names.indexOf(t)+2;
    const ceilings=options.map(t=>remaining(reds,phaseFor(t)));
    const keepChance=(phase,clump,visit)=>clip((phase===1?.94:phase===0?.90:.88)-.23*clump-.11*(phase===1?dead.length/3:phase>=2&&dead.includes(names[phase-2])?1:0)-.035*Math.min(3,tied)+.04*(visit>=2),.42,.98);
    const diff=s.l-s.r;
    const leaderAtTable=side==='left'&&diff>0||side==='right'&&diff<0;
    const over=Math.abs(diff)>Math.max(...options.map(t=>remaining(reds,phaseFor(t)===1&&leaderAtTable?0:phaseFor(t))));
    function run(bias,N,action){
      let rng=3269871;
      const uni=()=>((rng=(Math.imul(1664525,rng)+1013904223)>>>0)/4294967296);
      const chooseColour=()=>{
        let u=uni()*weight;
        for(const [v,w] of free){u-=w;if(u<=0)return v;}
        return 5;
      };
      let wins=0,points=0,continues=0,locked=0,scored=0,twenty=0,eligible=0;
      for(let trial=0;trial<N;trial++){
        const index=options.length===1?0:(uni()<.68?0:1),path=paths[index];
        let n=reds,phase=phaseFor(options[index]),lead=diff;
        let player=side==='left'?1:side==='right'?-1:uni()<.5?1:-1;
        const starter=player;let crossed=false;
        let visit=0,firstVisit=true,table=0,won=null,visitPoints=0,replyRisk=null;
        for(let shot=0;shot<110;shot++){
          // A free choice of colour expires at handover. Track the
          // mathematical lead separately from the ongoing visit.
          const replyMax=remaining(n,phase===1?0:phase);
          if(firstVisit&&!crossed&&starter*lead>replyMax){locked++;crossed=true;}
          const surplus=Math.abs(lead)-(player*lead>0?replyMax:remaining(n,phase));
          if(surplus>0&&(!firstVisit||player*lead<0)){
            // A player behind can still win through penalty points.
            const comeback=.105*Math.pow(.19,Math.ceil(surplus/4)-1)*Math.exp(-.08*surplus);
            won=(lead>0)!==(uni()<comeback);break;
          }
          const clump=congestion*(n/Math.max(1,reds));
          let pot,attack;
          if(shot===0){pot=path.pot;attack=action==="attack"?1:action==="safety"?0:path.attack;}
          else if(replyRisk!==null){
            // Conditional on a defensive shot, reproduce its estimated
            // scoring risk as P(attempt) times P(pot given attempt).
            attack=.12+.88*Math.sqrt(replyRisk);
            pot=replyRisk/attack;
            replyRisk=null;
          }else if(visit){
            const keep=keepChance(phase,clump,visit);
            const good=uni()<keep;
            pot=good?.958-.06*clump:.43-.13*clump;
            attack=good?.985:.58;
          }else{
            const open=uni()<(table===1?.62:table===-1?.12+.18*(1-clump):.33);
            attack=open?.92:.31;
            pot=open?.86-.11*clump:.39-.10*clump;
          }
          pot=clip(pot+player*bias,.015,.997);
          const tryPot=uni()<attack;
          if(firstVisit&&visit===1)eligible++;
          if(tryPot&&uni()<pot){
            const value=phase===0?1:phase===1?(shot===0&&path.value?path.value:chooseColour()):phase;
            lead+=player*value;visit++;
            if(firstVisit){points+=value;visitPoints+=value;if(visit===1)scored++;if(visit===2)continues++;}
            if(phase===0){n--;phase=1;}
            else if(phase===1)phase=n?0:2;
            else if(phase===7){
              if(firstVisit&&!crossed&&lead*starter>0)locked++;
              won=lead===0?uni()<.5:lead>0;break;
            }else phase++;
          }else{
            const defending=shot===0&&!tryPot&&path.def;
            const foul=uni()<(tryPot?.019:defending?defending.foul:table===-1?.09:.034);
            if(foul)lead-=player*Math.max(4,phase);
            if(defending)replyRisk=foul?.52:defending.reply;
            if(phase===1)phase=n?0:2;
            firstVisit=false;visit=0;player=-player;table=tryPot?1:-1;
          }
        }
        if(visitPoints>=20)twenty++;
        if(won??(lead===0?uni()<.5:lead>0))wins++;
      }
      return {p:(wins+.5)/(N+1),locked:locked/N,points:points/N,scored:scored/N,twenty:twenty/N,continuation:eligible?continues/eligible:null};
    }
    const core=run(0,5000),alt=[run(-.04,1500).p,core.p,run(.04,1500).p];
    // Integrate the next-shot mixture exactly, even if only one or two
    // of the simulated visits happened to convert the first shot.
    let numerator=0,denominator=0,firstScore=0;
    options.forEach((t,i)=>{
      const phase=phaseFor(t),n=reds-Number(phase===0);
      const mass=(options.length===1?1:i===0?.68:.32)*paths[i].attack*clip(paths[i].pot,.015,.997);
      firstScore+=mass;
      if(phase===7)return;
      const next=phase===0?1:phase===1?(n?0:2):phase+1;
      const clump=congestion*n/Math.max(1,reds),keep=keepChance(next,clump,1);
      numerator+=mass*(keep*.985*(.958-.06*clump)+(1-keep)*.58*(.43-.13*clump));
      denominator+=mass;
    });
    core.scored=firstScore;
    core.continuation=denominator>0?numerator/denominator:null;
    let choices=null;
    if(!scenario&&side&&paths.length===1&&paths[0].value&&paths[0].def?.trace&&!over){
      const perspective=p=>side==='left'?p:1-p;
      const attack=perspective(run(0,2500,'attack').p),safety=perspective(run(0,2500,'safety').p);
      choices={attack,safety,delta:safety-attack};
    }
    return {...core,choices,def:options.length===1?paths[0].def:null,lo:Math.min(...alt),hi:Math.max(...alt),reds,diff,blocked,dead,cueGap,over,max:Math.max(...ceilings),min:Math.min(...ceilings),coverage,tied,
      marginal:!side||options.length>1||reds!==rs.length||!!row.gap||!!row.state.estimated,paths};
  }
  // A rating uses the position left after the shot. No future observations.
  function quality(state,f){
    const kind=state?.lastKind;
    if(!kind||!Number.isFinite(f.scored)||state.target==='unknown'||f.paths?.length!==1)return null;
    const next=f.scored;
    if(kind==='safety')return {kind,value:1-next,next};
    const pair=Number.isFinite(f.continuation)?next*f.continuation:null;
    return {kind,value:pair===null?next:(next+pair)/2,next,pair};
  }
  return {calculate,safety,route,quality};
})();
