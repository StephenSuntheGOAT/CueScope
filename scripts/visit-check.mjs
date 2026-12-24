// Independent finite summation under the baseline visit model in Sections 13-15.
// Works on the saved, known-turn, red/colour observations in this paper.
// There is no simulation or frame recursion in this verification.
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const docs=name=>new URL('../docs/'+name,import.meta.url);
const records=JSON.parse(readFileSync(docs('positions.json'),'utf8'));
const clip=(x,a,b)=>Math.max(a,Math.min(x,b));
function exact({side,reds,l,r,f,features,state}){
  assert.ok(['left','right'].includes(side));
  assert.ok(['red','colour'].includes(state.target));
  const lead=(side==='left'?1:-1)*(l-r), n0=reds;
  const {free,congestion:K}=features;
  const total=free.reduce((a,[,w])=>a+w,0);
  const colours=free.map(([y,w])=>[y,w/total]);
  const names=['','','yellow','green','brown','blue','pink','black'];
  const hist=Array(8*n0+35).fill(0);
  let n=n0, phase=state.target==='red'?0:1, level=[1], clear=0;
  // level[b] is the surviving probability of b points and v consecutive pots.
  // After v pots, the target phase and red count do not depend on colour values.
  for(let v=0;level.length;v++){
    assert.ok(v<110);
    const clump=K*n/Math.max(1,n0);
    const block=phase===1?f.dead.length/3:+f.dead.includes(names[phase]);
    const keep=clip((phase===1?.94:phase===0?.90:.88)-.23*clump-.11*block
      -.035*Math.min(3,f.tied)+.04*(v>=2),.42,.98);
    const path=f.paths[0];
    const score=v===0?path.attack*clip(path.pot,.015,.997)
      :keep*.985*(.958-.06*clump)+(1-keep)*.58*(.43-.13*clump);
    const choices=phase===0?[[1,1]]:phase>1?[[phase,1]]
      :v===0&&path.value?[[path.value,1]]:colours;
    const replyMax=phase<2?8*n+27:28-phase*(phase-1)/2;
    const next=[];
    for(const [b,mass] of level.entries()){
      if(!mass)continue;
      const trailing=lead+b<-(replyMax+7*(phase===1));
      const stop=trailing?mass:mass*(1-score);
      hist[b]+=stop;
      // A strict lead over the reply ceiling stays clear along successful pots.
      if(lead+b>replyMax)clear+=stop;
      if(trailing)continue;
      for(const [y,weight] of choices){
        const prob=mass*score*weight;
        if(phase===7){
          hist[b+y]+=prob;
          if(lead+b+y>0)clear+=prob;
        }else next[b+y]=(next[b+y]||0)+prob;
      }
    }
    level=next;
    if(phase===0){n--;phase=1;}
    else if(phase===1)phase=n>0?0:2;
    else phase++;
  }
  const sum=a=>a.reduce((t,x)=>t+x,0);
  assert.ok(Math.abs(sum(hist)-1)<1e-12);
  assert.ok(Math.abs(1-hist[0]-f.scored)<1e-12);
  const mean=sum(hist.map((p,i)=>p*i)),variance=sum(hist.map((p,i)=>p*(i-mean)**2));
  return {mean,clear,twenty:sum(hist.slice(20)),variance};
}
const out=['position,mean_exact,mean_mc,p20_exact,p20_mc,clear_exact,clear_mc,mean_mc_se'];
for(const row of records){
  const {mean,clear,twenty,variance}=exact(row);
  out.push([row.id,mean,row.f.points,twenty,row.f.twenty,clear,row.f.locked,Math.sqrt(variance/5000)]
    .map((x,i)=>i?x.toFixed(9):x).join(','));
}
const bytes=out.join('\n')+'\n';
if(process.argv.includes('--check')){
  assert.equal(readFileSync(docs('visit-check.csv'),'utf8').replaceAll('\r',''),bytes);
}else writeFileSync(docs('visit-check.csv'),bytes);
console.log(out[0]+'\n'+out[11]);
