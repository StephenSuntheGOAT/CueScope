import assert from 'node:assert/strict';
import '../worker/rally.js';
import '../worker/replay.js';
import '../worker/forecast.js';
const ball=(type,x,y)=>({type,u:x/1778,v:y/3569});
const base=[ball('white',890,460),ball('red',890,2090)];
const free=Forecast.safety(base,'red',1,0);
const blocked=Forecast.safety([...base,ball('blue',890,850)],'red',1,0);
const edge=Forecast.safety([...base,ball('blue',940,850)],'red',1,0);
assert.equal(free.seen,1);assert.equal(free.full,1);
assert.equal(blocked.seen,0);
assert.equal(edge.full,0);assert.equal(edge.seen,1);
assert.ok(blocked.foul>free.foul);
assert.equal(Forecast.safety([base[0]],'red',1,0),null);
assert.equal(LabFrames.length,LabQuads.length);
let prev,changes=0,cur;
for(const [i,[t,l,r,side,reds,nativeTarget,reason,gap,positions]] of LabFrames.entries()){
  const row={t,score:{l,r,side},reds,nativeTarget,reason,gap,balls:positions.map(([type,x,y])=>ball(type,x,y))};
  row.state=Rally.resolve(row,prev);
  const f=Forecast.calculate(row),d=f.def;
  assert.ok(d&&d.success>=0&&d.success<=1);
  assert.ok(Math.abs((1-d.foul)*(1-d.reply)-d.success)<1e-10);
  for(const v of [f.scored,f.continuation??0,f.twenty,f.locked,f.p])assert.ok(v>=0&&v<=1);
  if(f.choices)assert.ok(Math.abs(f.choices.delta-f.choices.safety+f.choices.attack)<1e-10);
  if(reason==='Turn change'){
    console.log('Switch',i,t,side,'P(no score)',(1-f.scored).toFixed(3),'safety',d.success.toFixed(3),'left win',f.p.toFixed(3),'choices',f.choices);
    changes++;cur=row;
  }
  prev=row;
}
assert.equal(changes,4);
const win=reply=>{
  const f=Forecast.calculate(cur,{action:'safety',reply});
  return cur.score.side==='left'?f.p:1-f.p;
};
const tough=win(.02),easy=win(.88);
console.log('Same layout and forced safety, striker win',tough,easy);
assert.ok(tough>easy+.04);
console.log('Passed: angular visibility, foul risk, attack versus safety, probability bounds, all replay rows and next-turn propagation.');
