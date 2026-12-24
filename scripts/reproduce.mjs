// Offline reproduction of the tables in the manuscript. No network calls.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import '../worker/rally.js';
import '../worker/replay.js';
import '../worker/forecast.js';
const original=globalThis.Forecast;
const verify=process.argv.includes('--check');
function output(name,text){
  const path=new URL('../docs/'+name,import.meta.url);
  if(!verify){fs.writeFileSync(path,text);return;}
  // Some math library implementations differ by a few ulps. Test every
  // numeric field to an absolute tolerance and compare strings exactly.
  const old=fs.readFileSync(path,'utf8');
  const close=(x,y,at)=>{
    if(typeof x==='number'&&typeof y==='number'){
      assert.ok(Math.abs(x-y)<1e-9,at+' changed');return;
    }
    if(x&&y&&typeof x==='object'&&typeof y==='object'){
      assert.deepEqual(Object.keys(x),Object.keys(y),at);
      for(const k of Object.keys(x))close(x[k],y[k],at+'.'+k);
    }else assert.equal(x,y,at);
  };
  const parse=s=>name.endsWith('.json')?JSON.parse(s):s.trimEnd().split(/\r?\n/).map(line=>
    line.split(',').map(x=>x!==''&&Number.isFinite(Number(x))?Number(x):x));
  close(parse(old),parse(text),name);
}

let source=fs.readFileSync(new URL('../worker/forecast.js',import.meta.url),'utf8');
function hook(where,extra){
  assert.equal(source.split(where).length,2);
  source=source.replace(where,extra+where);
}
hook('const core=run', 'log.features={congestion,free,access:[...access.values()]};');
hook('if(visitPoints>=20)', 'if(N===5000)log.visits.push(visitPoints);');
hook('return {p:(wins', 'log.runs.push({bias,N,action,wins,locked,points,twenty});');
const instrument=Function('log',source+';return Forecast;');
const data=[];
let prev;
for(const [i,[time,l,r,side,reds,nativeTarget,reason,gap,pos]] of LabFrames.entries()){
  const row={score:{l,r,side},reds,nativeTarget,reason,gap,
    balls:pos.map(([type,x,y])=>({type,u:x/1778,v:y/3569}))};
  row.state=Rally.resolve(row,prev);prev=row;
  const log={runs:[],visits:[]},model=instrument(log),f=model.calculate(row);
  assert.deepEqual(f,original.calculate(row));
  const q=model.quality(row.state,f);
  const {visits,runs,features}=log,sorted=visits.sort((a,b)=>a-b);
  const histogram={};
  for(const v of visits)histogram[v]=(histogram[v]||0)+1;
  const quantiles=[.1,.5,.9].map(u=>sorted[Math.ceil(u*visits.length)-1]);
  // Independently recover the displayed quantities from their definitions.
  const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-10,'Position '+(i+1)+' discrepancy');
  const base=runs[0];
  assert.equal(base.N,5000);
  near(f.p,(base.wins+.5)/(base.N+1));
  near(f.points,visits.reduce((a,b)=>a+b,0)/base.N);
  near(f.twenty,visits.filter(n=>n>=20).length/base.N);
  near(f.locked,base.locked/base.N);
  near(f.scored,f.paths[0].attack*f.paths[0].pot);
  near(f.def.success,(1-f.def.foul)*(1-f.def.reply));
  if(q)near(q.value,q.kind==='attack'?f.scored*(1+f.continuation)/2:1-f.scored);
  const raw=model.route(row.balls,row.state.target);
  data.push({id:i+1,time,l,r,side,reds,pos,state:row.state,q,f,raw,runs,features,histogram,quantiles});
}
output('positions.json',JSON.stringify(data,null,2)+'\n');
const headers='id,time_s,left,right,turn,reds,seen_reds,on,previous,quality_0_1,congestion,attack,pot_if_attack,score,continue,expected_points,p20,go_clear,p_left,p_right,odds_left,odds_right,lo,hi,safety_success,error,reply,force_attack,force_safety,q10,q50,q90';
const lines=data.map(({id,time,l,r,side,reds,pos,state,q,f,features,quantiles})=>[
 id,time,l,r,side,reds,pos.filter(b=>b[0]==='red').length,state.target,q?.kind,q?.value,features.congestion,
 f.paths[0].attack,f.paths[0].pot,f.scored,f.continuation,f.points,f.twenty,f.locked,
 f.p,1-f.p,1/f.p,1/(1-f.p),f.lo,f.hi,f.def.success,f.def.foul,f.def.reply,
 f.choices?.attack,f.choices?.safety,...quantiles].join(','));
output('positions.csv',[headers,...lines].join('\n')+'\n');
console.log(data.length,'rows agree with the original forecast.');
// Adjacent settled states only. The last state has no observed successor.
let loss=0, positives=0, lossFlat=0;
const labels={attack:[0,0],either:[0,0],safety:[0,0]};
for(let i=0;i+1<data.length;i++){
  const {f,l,r}=data[i],next=data[i+1];
  const y=Number(next.l+next.r>l+r);
  assert.equal(next.q.kind,y?'attack':'safety');
  const a=f.paths[0].attack;
  labels[a>.66?'attack':a<.34?'safety':'either'][y]++;
  positives+=y;
  loss+=(y-f.scored)**2;
}
const count=data.length-1,rate=positives/count;
lossFlat=rate*(1-rate);
console.log({labels,count,positives,brier:loss/count,inSampleConstant:lossFlat});
