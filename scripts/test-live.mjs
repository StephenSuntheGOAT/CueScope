import assert from 'node:assert/strict';
import '../worker/rally.js';
// Native HTTP routing, API access and origin validation live in main_test.go.
const {Tracker,resolve}=globalThis.Rally;
const track=new Tracker();
const a=['white','red','red','yellow','green','brown','blue','pink','black'].map((type,i)=>({type,u:.1+i/20,v:.1+i/12}));
const move=(balls,u)=>balls.map(b=>b.type==='white'?{...b,u}:b);
let clock=0;
const tick=b=>track.observe(b,clock+=150);
const wait=b=>Array.from({length:10},()=>tick(b));
const count=seq=>seq.filter(s=>s.commit).length;
assert.equal(count(wait(a)),1);
assert.equal(count(wait([...a].reverse())),0);
assert.equal(count(wait(move(a,.103))),0);
assert.equal(count(Array.from({length:20},(_,i)=>tick(move(a,.1+.03*i)))),0);
const b=move(a.slice(0,1).concat(a.slice(2)),.7);
assert.equal(count(wait(b)),1);
assert.equal(count(wait(b.slice(1))),0);
assert.equal(count(wait(b.slice(0,-1))),0);
track.gap();
assert.equal(count(wait(b)),0);
track.gap();
assert.equal(wait(a).find(s=>s.commit)?.gap,true);
const row=(balls,n,side='right',prev=null,l=0,gap=false)=>{
  const r={balls,score:{l,r:n,side},gap};r.state=resolve(r,prev);return r;
};
const first=row(a,35),red=row(b,36,'right',first);
assert.equal(first.state.target,'unknown');
assert.equal(red.state.target,'colour');
assert.equal(red.state.outcome,'Attack · Red +1');
const black=row(move(b,.5),43,'right',red);
assert.equal(black.state.target,'red');
const safety=row(b,43,'left',black);
assert.equal(safety.state.outcome,'Safety · Turn change');
assert.equal(safety.state.target,'red');
assert.equal(row(b,43,'left',black,4).state.outcome,'Possible foul');
assert.equal(row(b,43,'right',black,0,true).state.outcome,'Gap in play');
assert.equal(row(b,35,'right',first).state.outcome,'Unconfirmed');
assert.equal(row(b,43,'left',black,4).state.lastKind,null);
assert.equal(row(b,43,'right',black,0,true).state.lastKind,null);
assert.equal(row(b,35,'right',first).state.lastKind,null);
const last=row(b.filter(x=>x.type!=='red'),44,'right',black);
assert.equal(last.state.target,'colour');
const lastC=row(last.balls,50,'right',last);
assert.equal(lastC.state.target,'yellow');
const clear=row(lastC.balls.filter(x=>x.type!=='yellow'),52,'right',lastC);
assert.equal(clear.state.target,'green');
console.log('Passed stability, motion, occlusion, cuts, deductions, score delay, fouls, clearance');
// No wall-clock hold. A repeated frame mid-motion cannot trigger a record.
for(const fps of [15,24,30,60]){
  for(const mm of [.4,.7,1,1.5,3,5,15]){
    const tr=new Tracker(),commits=[];
    for(let i=0;i<90;i++){
      const position=Math.max(0,Math.min(i-10,70));
      const result=tr.observe(move(a,.1+position*mm/1778),i*1000/fps);
      if(result.commit)commits.push(i);
    }
    assert.ok(commits.length===2&&commits[0]===1&&commits[1]>=81&&commits[1]<=82,JSON.stringify({fps,mm,commits}));
  }
}
const repeat=new Tracker(),marks=[];
[0,0,0,20,40,40,60,80,80,80].forEach((d,i)=>{
  if(repeat.observe(move(a,.1+d/1778),i*33).commit)marks.push(i);
});
assert.deepEqual(marks,[1,9]);
console.log('Passed variable frame rates, slow rolls and duplicate frames');
