import assert from 'node:assert/strict';
import '../worker/replay.js';
import '../worker/rally.js';
import '../worker/forecast.js';
import '../worker/audit.js';
const outcomes={attack:0,safety:0};
let prev, seen=0, colors=0, old=0, now=0;
assert.equal(MatchAudit.length,LabFrames.length);
for(const [i,[t,l,r,side,reds,nativeTarget,reason,gap,positions]] of LabFrames.entries()){
  const x=MatchAudit[i],y=MatchAudit[i+1];
  const row={score:{l,r,side},reds,nativeTarget,reason,gap,balls:positions.map(([type,u,v])=>({type,u:u/1778,v:v/3569}))};
  row.state=Rally.resolve(row,prev);prev=row;
  const f=Forecast.calculate(row),q=Forecast.quality(row.state,f);
  if(i===0)assert.equal(q,null);
  else {
    const prior=MatchAudit[i-1],points=l+r-prior.l-prior.r;
    assert.equal(q.kind,points>0?'attack':'safety');
    assert.equal(row.state.points,points);
    assert.equal(q.next,f.scored);
    assert.ok(q.value>=0&&q.value<=1);
    outcomes[q.kind]++;
    if(points){
      assert.equal(q.pair,f.scored*f.continuation);
      assert.ok(Math.abs(q.value-f.scored*(1+f.continuation)/2)<1e-10);
    }else{
      assert.equal(q.value,1-f.scored);
      assert.notEqual(side,prior.side);
    }
  }
  assert.deepEqual([t,l,r,side,reds,row.state.target],[x.time,x.l,x.r,x.side,x.reds,x.on]);
  assert.equal(f.p.toFixed(3),x.now[1]);
  assert.equal(row.state.line.candidate,x.now[0]);
  assert.ok(f.continuation>0&&f.continuation<1);
  if(f.over)assert.ok(f.locked===1&&f.points>0&&f.scored>0);
  if(Rally.reds(row.balls)!==reds)seen++;
  if(x.on==='colour'&&y){
    colors++;
    const color=['','','yellow','green','brown','blue','pink','black'][y.l+y.r-l-r];
    old+=Number(x.old[0]===color);now+=Number(x.now[0]===color);
  }
}
for(const k of ['a','b']){
  const pairs=MatchAudit.filter(x=>x[k]),n=pairs.length;
  const count=fn=>pairs.filter(x=>fn(x,x[k])).length;
  const secs=pairs.map(x=>x[k].sec).sort((x,y)=>x-y);
  console.log(k,{n,score:count((x,z)=>x.l===z.l&&x.r===z.r),side:count((x,z)=>x.side===z.side),target:count((x,z)=>x.on===z.on),attack:count((x,z)=>z.intent==='attack'),safety:count((x,z)=>z.intent==='safety'),median:(secs[(n-1)>>1]+secs[n>>1])/2,maximum:secs.at(-1)});
}
console.log({seen,colors,old,now});


assert.deepEqual(outcomes,{attack:26,safety:4});
console.log('Confirmed shot outcomes',outcomes);
const mock={paths:[{}],scored:.8,continuation:.5};
const attack={target:'red',lastKind:'attack'};
assert.equal(Forecast.quality(attack,{...mock,continuation:null}).value,.8);
assert.equal(Forecast.quality({...attack,target:'unknown'},mock),null);
assert.equal(Forecast.quality({lastKind:null},mock),null);
assert.equal(Forecast.quality(attack,{error:'Unavailable'}),null);
