'use strict';
globalThis.Rally=(()=>{
  const order=['yellow','green','brown','blue','pink','black'];
  const labels={white:'Cue ball',red:'Red',colour:'Any colour',yellow:'Yellow',green:'Green',brown:'Brown',blue:'Blue',pink:'Pink',black:'Black',unknown:'Unconfirmed'};
  const pos=b=>[b.u*1778,b.v*3569];
  const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  const reds=a=>a.filter(b=>b.type==='red').length;
  const white=a=>a.find(b=>b.type==='white');
  const present=(a,t)=>a.some(b=>b.type===t);
  // Align a small common camera drift in cloth coordinates, then pair by
  // position. A change of a colour label alone never constitutes a new shot.
  function align(a,b,sx,sy){
    const median=xs=>xs.sort((x,y)=>x-y)[xs.length>>1];
    const pairs=[];
    a.forEach((p,i)=>b.forEach((q,j)=>{
      const x=(q.u-p.u)*1778,y=(q.v-p.v)*3569;
      if(Math.abs(x)<85&&Math.abs(y)<140)pairs.push({i,j,x,y});
    }));
    function pair(dx,dy,ex,ey){
      const used=new Set(),map=new Map();
      for(const item of pairs)item.d=((item.x-dx)/ex)**2+((item.y-dy)/ey)**2;
      for(const item of pairs.sort((p,q)=>p.d-q.d)){
        if(item.d>1)break;
        if(used.has(item.j)||map.has(item.i))continue;
        map.set(item.i,item);used.add(item.j);
      }
      return {map,used};
    }
    const near=[...pair(0,0,48,85).map.values()];
    const enough=near.length>=Math.max(3,Math.min(a.length,b.length)*.5);
    const dx=enough?median(near.map(p=>p.x)):0,dy=enough?median(near.map(p=>p.y)):0;
    const {map,used}=pair(dx,dy,sx,sy);
    return {map,dx,dy,old:a.filter((_,i)=>!map.has(i)),fresh:b.filter((_,i)=>!used.has(i))};
  }
  class Tracker{
    constructor(){this.last=null;this.cut=false;this.tick=null;this.window=[];}
    gap(){this.cut=!!this.last;this.window=[];}
    observe(balls,now,still=false,bare=null){
      if(this.tick!==null&&now-this.tick>1550)this.gap();
      this.tick=now;
      if(!still&&(!balls.length||!white(balls))){
        this.window=[];return {wait:'Waiting for the cue ball'};
      }
      let observed=0;
      if(!still){
        const history=this.window;
        const prior=history.at(-1);
        history.push({balls,now});
        if(history.length>7)history.shift();
        if(!prior)return {wait:'Comparing positions'};
        // Compare only distinct decoded frames. On a clear stop, use the
        // very next observation. A repeated display frame during a roll
        // needs another observation to avoid logging a moving ball.
        const compare=f=>{
          const m=align(balls,f.balls,14,22);
          if(m.old.length||m.fresh.length)return {shift:Infinity,m};
          const vectors=[];
          for(const [i,{j}] of m.map){
            const a=balls[i],b=f.balls[j];
            vectors.push([((b.fx??b.u)-(a.fx??a.u))*1778,((b.fy??b.v)-(a.fy??a.v))*3569]);
          }
          const offset=k=>vectors.length<3?0:vectors.map(p=>p[k]).sort((a,b)=>a-b)[vectors.length>>1];
          const dx=offset(0),dy=offset(1);
          const shift=Math.max(...vectors.map(v=>Math.hypot(v[0]-dx,v[1]-dy)));
          return {shift,m,vectors:vectors.map(([x,y])=>[x-dx,y-dy])};
        };
        const lastStep=compare(prior);
        if(lastStep.shift>3.2)return {wait:'In motion'};
        const earlier=history.at(-3);
        const across=earlier?compare(earlier):null;
        if(across&&across.shift>3.8)return {wait:'Checking for movement'};
        // A steady sub-pixel roll still has a direction. Compare its last
        // two displacement vectors after removing shared camera drift.
        if(across&&lastStep.vectors.some(([x,y],i)=>{
          const [u,v]=across.vectors[i],a=Math.hypot(x,y),b=Math.hypot(u-x,v-y);
          return a>.14&&b>.14&&x*(u-x)+y*(v-y)>.86*a*b;
        }))return {wait:'Slow roll'};
        const samples=[lastStep];
        if(across)samples.push(across);
        // If positions have drifted slightly, inspect the recent trend.
        // Large displacements before a sharp stop are outside this test.
        if(lastStep.shift>.45||across?.shift>.65){
          if(!across)return {wait:'Checking slight movement'};
          for(let k=4;k<=history.length;k++){
            const before=compare(history.at(-k));
            if(before.shift>12)break;
            if(before.shift>4.2&&before.shift>across.shift+1)return {wait:'Slow roll'};
            samples.push(before);
          }
        }
        observed=now-history.at(-1-samples.length).now;
        const types=balls.map((b,i)=>{
          const votes=new Map([[b.type,1]]);
          for(let k=0;k<samples.length;k++){
            const type=history.at(-2-k).balls[samples[k].m.map.get(i).j].type;
            votes.set(type,1+(votes.get(type)||0));
          }
          return [...votes].sort((a,b)=>b[1]-a[1])[0][0];
        });
        const unique=types.filter(t=>t!=='red');
        if(unique.length===new Set(unique).size)balls=balls.map((p,i)=>({...p,type:types[i]}));
      }

      const prev=this.last;
      if(prev){
        const m=align(prev,balls,23,35);
        const cueShift=m.old.some(p=>p.type==='white')&&m.fresh.some(p=>p.type==='white');
        // Newly visible balls are not movement. Missing points count only
        // when their old locations have clearly turned into bare cloth.
        const vacated=m.old.filter(p=>bare?bare(p,m.dx,m.dy):m.fresh.length>0);
        const missingColours=reds(prev)>0&&order.some(t=>present(prev,t)&&!present(balls,t));
        if(!cueShift&&(!m.old.length||!vacated.length||(!m.fresh.length&&missingColours))){
          if(!m.old.length&&!m.fresh.length)this.cut=false;
          return {same:true};
        }
        if(!still&&bare&&cueShift&&!vacated.some(p=>p.type==='white'))return {wait:'Waiting for clear view'};
        if(!still&&missingColours&&reds(balls)>0&&m.old.some(p=>order.includes(p.type)&&!present(balls,p.type)&&!bare?.(p,m.dx,m.dy))){
          return {wait:'Waiting for colours'};
        }
      }
      const gap=this.cut;
      this.last=balls;this.cut=false;
      return {commit:true,gap,balls,observed};
    }
  }
  function resolve(row,prev){
    const a=row.balls, r=reds(a),old=prev?.balls, missing=order.filter(t=>!present(a,t));
    const k=order.findIndex(t=>present(a,t));
    const clear=k>=0&&order.slice(k).every(t=>present(a,t))?order[k]:'unknown';
    const p=prev?.score,s=row.score;
    let target='unknown',outcome='Unconfirmed',why='No preceding shot available';
    if(!r&&k>0&&clear!=='unknown'){target=clear;why='Inferred from remaining colours';}
    if(r===15&&!missing.length){target='red';why='All 15 reds remain';}
    const delta=old?reds(old)-r:0;
    const validScores=p&&s&&[p.l,p.r,s.l,s.r].every(Number.isInteger);
    const dx=validScores?s.l-p.l:null,dy=validScores?s.r-p.r:null;
    const inc=validScores?Math.max(dx,dy):null;
    const who=inc>0?(dx>dy?'left':'right'):null;
    const switched=p?.side&&s?.side&&s.side!==p.side;
    const mismatch=validScores&&(dx<0||dy<0||(dx>0&&dy>0)||inc>7||
      ['ml','mr','left','right'].some(i=>p[i]!=null&&s[i]!=null&&p[i]!==s[i]));
    const absent=old?order.filter(t=>present(old,t)&&!present(a,t)):[];
    if(row.gap||mismatch||delta<0||delta>1){
      why=row.gap?'Missing footage · Shot count unknown':'Score or ball count inconsistent';
      outcome='Gap in play';
    }else if(old){
      const before=prev.state.target;
      if(inc>=4&&p.side&&p.side!==who){
        outcome='Possible foul';why='Opponent awarded points. Check for a free ball or replay';target='unknown';
      }else if(inc&&((p.side&&p.side!==who)||switched||(s.side&&who!==s.side))){
        outcome='Check score';why='Turn marker conflicts with the score';target='unknown';
      }else if(delta===1&&(!validScores||inc===1)&&!switched&&before!=='colour'&&!missing.length){
        outcome=inc===1?'Attack · Red potted':'Possible red';target='colour';why=inc===1?'One fewer red and one point scored':'Inferred from red count only';
      }else if(delta===0&&inc>=2&&inc<=7&&before!=='red'&&(!p.side?inc<4||before==='colour'||absent.length===1:true)&&
          (r>0?missing.length===0:absent.length===1?order[inc-2]===absent[0]:before==='colour'&&!missing.length)){
        outcome='Attack · +'+inc+' pts';target=r?'red':clear;why='Inferred from colour value and remaining balls';
      }else if(inc===0&&delta===0&&!absent.length&&switched){
        outcome='Safety · Turn change';why='No score and a change of player count as safety';target=r?'red':before==='colour'?'yellow':clear;
      }else if(!validScores&&delta===0&&absent.length===1&&!r&&clear!=='unknown'&&absent[0]===order[k-1]){
        outcome='Possible colour';target=clear;why='Inferred from clearance order';
      }else if(!validScores&&!delta&&r&&before==='colour'&&!missing.length){
        target='red';why='Red follows a colour while reds remain';outcome='Check points';
      }else{
        why='Insufficient evidence. Check the score';
      }
    }
    if(s?.target&&labels[s.target]&&s.target!=='unknown'){target=s.target;why='Target shown on scoreboard';}
    if(row.demo){target='colour';outcome='Attack · Red potted';why='Example starts after a confirmed red';}
    let estimated=false;
    if(target==='unknown'&&s?.likely&&labels[s.likely]&&!row.override&&outcome!=='Possible foul'){
      const possible=r?s.likely==='colour'||s.likely==='red':s.likely==='colour'||present(a,s.likely);
      if(possible){target=s.likely;estimated=true;why='DeepSeek estimate without a confirmed prior shot';}
    }
    if(row.nativeTarget&&row.reason){
      target=row.nativeTarget;estimated=!!row.gap;why='Score and layout · '+row.reason;
      if(row.reason==='Turn change')outcome='Safety · Turn change';
      else if(row.reason==='Red potted'||row.reason==='Colour potted')outcome='Attack · '+row.reason;
    }
    if(row.override){estimated=false;target=row.override;why='Manual target';}
    const line=route(a,target);
    const compatible=!row.override&&s?.intent&&(!s.likely||s.likely===target||target==='colour'&&order.includes(s.likely));
    if(compatible){
      line.label={attack:'Attack',safety:'Safety',both:'Either'}[s.intent]||line.label;
      line.detail='DeepSeek estimate'+(s.reason?' · '+s.reason:'')+(target==='unknown'?'':'. Geometry · '+line.detail);
    }
    if(target==='unknown'&&r&&!s?.intent&&white(a)){
      const redLine=route(a,'red'),colourLine=route(a,'colour');
      line.detail='If red, '+redLine.label+'. If colour, '+colourLine.label+'. ';
      if(redLine.label===colourLine.label)line.label=redLine.label;
    }
    // Classify the completed shot separately from the next-shot forecast.
    // Prefer continuous scoreboard evidence when the pack hides reds.
    let lastKind=null,points=null;
    if(row.demo){lastKind='attack';points=1;}
    else if(!row.gap&&!mismatch&&validScores&&p.side&&s.side){
      const before=prev.state?.target;
      if(switched&&inc===0){
        lastKind='safety';points=0;
        outcome='Safety · Turn change';
      }else if(!switched&&who===p.side&&inc>0&&inc<=7&&
        (inc===1?before==='red'||before==='unknown':before==='colour'||before===order[inc-2]||before==='unknown'&&inc<4)){
        lastKind='attack';points=inc;
        outcome='Attack · '+labels[inc===1?'red':order[inc-2]]+' +'+inc;
      }
    }
    if(!lastKind&&/^(Attack|Safety)/.test(outcome))outcome='Check score';
    const previousSide=prev&&!row.gap&&!mismatch?p?.side:null;
    const previousPlayer=previousSide?p[previousSide]||(previousSide==='left'?'Left player':'Right player'):null;
    return {target,outcome,why,line,previousPlayer,estimated,lastKind,points};
  }
  // Nominal pocket centers, 52.5 mm balls. This tests geometry, not pot probability.
  function route(balls,target){
    const cue=white(balls),unknown={label:'Unknown',detail:'Confirm the cue ball and legal target first.'};
    if(!cue||!target||target==='unknown')return unknown;
    const start=pos(cue),diam=52.5, pockets=[0,1778].flatMap(x=>[0,1784.5,3569].map(y=>[x,y]));
    const targets=balls.filter(b=>target==='colour'?order.includes(b.type):b.type===target);
    if(!targets.length)return unknown;
    let best=Infinity,detail='',candidate=null,geometry=null,count=0;
    for(const obj of targets){
      const o=pos(obj),obs=balls.filter(b=>b!==cue&&b!==obj).map(pos);
      let clearance;
      function blocked(a,b){
        const x=b[0]-a[0],y=b[1]-a[1];
        return obs.some(p=>{
          const t=Math.min(1,Math.max(0,((p[0]-a[0])*x+(p[1]-a[1])*y)/(x*x+y*y||1)));
          clearance=Math.min(clearance,dist(p,[a[0]+x*t,a[1]+y*t])-diam);
          return clearance<-1;
        });
      }
      for(const hole of pockets){
        const d=dist(o,hole);if(!d)continue;
        const ux=(hole[0]-o[0])/d,uy=(hole[1]-o[1])/d,g=[o[0]-diam*ux,o[1]-diam*uy];
        if(g[0]<26||g[1]<26||g[0]>1752||g[1]>3543)continue;
        const l=dist(start,g);if(!l)continue;
        const cos=((g[0]-start[0])*ux+(g[1]-start[1])*uy)/l;
        clearance=Infinity;
        if(cos<=0||blocked(start,g)||blocked(o,hole))continue;
        const angle=Math.acos(Math.min(1,cos))*180/Math.PI;
        count++;
        const rear=obs.reduce((risk,p)=>{
          const rx=p[0]-start[0],ry=p[1]-start[1],dx=(start[0]-g[0])/l,dy=(start[1]-g[1])/l;
          const along=rx*dx+ry*dy,side=Math.abs(rx*dy-ry*dx);
          return along>0&&along<330&&side<38?Math.max(risk,(1-side/38)*Math.exp(-along/190)):risk;
        },0);
        const rail=Math.max(0,Math.min(o[0],1778-o[0],o[1],3569-o[1])-26.25);
        const squeeze=1.55*Math.exp(-Math.max(0,clearance)/12);
        const cost=squeeze+.35*(l/1500)**2+1.10*l/1000+1.22*d/1000+3.1*(angle/65)**1.7+.65*Math.exp(-rail/37)+1.4*rear;
        // Compare expected points plus the option to continue the visit.
        const p=1/(1+Math.exp(cost-5.15));
        const difficulty=target==='colour'?1.8-p*(12+order.indexOf(obj.type))/12:cost/4.2;
        if(difficulty<best){
          best=difficulty;candidate=obj.type;geometry={angle,l,d,rail,rear,clearance,squeeze,start,o,g,hole};
          detail=labels[obj.type]+' · Cut angle '+Math.round(angle)+'°, cue travel '+(l/1000).toFixed(2)+' m, pocket distance '+(d/1000).toFixed(2)+' m';
        }
      }
    }
    return {candidate,geometry,count,label:best<=1?'Attack':best<=1.4?'Either':'Safety',detail:detail||'No clear direct pot'};
  }
  return {Tracker,resolve,route,labels,reds};
})();

// Keep the measured coordinates. An old inference can only relabel a matching
// candidate, never move a ball back to the position in a previous image.
globalThis.BallFusion=(()=>{
  const mm=(a,b)=>Math.hypot((a.u-b.u)*1778,(a.v-b.v)*3569);
  function apply(local,extras,ref){
    if(!ref||!ref.colors||ref.colors.length!==ref.points.length)return {balls:local,changes:0};
    const candidates=[...local,...extras],used=new Set(),pairs=[];
    candidates.forEach((b,i)=>ref.points.forEach((p,j)=>{
      const d=mm(b,p);
      if(d<29)pairs.push({i,j,d});
    }));
    const match=new Map();
    for(const {i,j} of pairs.sort((a,b)=>a.d-b.d)){
      if(!match.has(i)&&!used.has(j)){match.set(i,j);used.add(j);}
    }
    const proposed=candidates.map((b,i)=>{
      const c=ref.colors[match.get(i)];
      const certain=c&&c!=='unknown';
      return {b,i,type:certain?c:i<local.length?b.type:null,certain};
    });
    // While reds remain, an isolated 'none' or 'red' from the vision
    // service must not erase a well supported unique colour. Allow swaps
    // when the model actually locates that colour on another candidate.
    if(local.some(b=>b.type==='red')){
      for(const p of proposed.slice(0,local.length)){
        const b=p.b;
        const reliable=b.type==='brown'?b.brown>.34:b.type==='pink'?b.pink>.26:
          ['green','blue','white','yellow','black'].includes(b.type)&&b.score>=21;
        if(!reliable||p.type===b.type)continue;
        if(!proposed.some(other=>other!==p&&other.certain&&other.type===b.type)){
          p.type=b.type;p.certain=false;
        }
      }
    }
    const kept=[],counts={},chosen=new Set();
    const add=(p,type)=>{
      if(!type||!Rally.labels[type]||chosen.has(p.i)||(counts[type]||0)>=(type==='red'?15:1))return;
      counts[type]=(counts[type]||0)+1;chosen.add(p.i);
      kept.push({...p.b,type,ai:!!p.certain});
    };
    for(const p of proposed)if(p.certain&&p.type!=='none')add(p,p.type);
    for(const p of proposed)if(p.i<local.length&&p.type!=='none')add(p,p.b.type);
    if(!kept.length&&local.length)return {balls:local,changes:0};
    const changes=proposed.filter(p=>p.i<local.length?!chosen.has(p.i)||kept.some(k=>k.x===p.b.x&&k.y===p.b.y&&k.type!==p.b.type):chosen.has(p.i)).length;
    return {balls:kept,changes};
  }
  return {apply};
})();
