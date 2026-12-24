import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import '../worker/rally.js';
let now=0;
const elements=new Map();
function $(id){
  if(!elements.has(id))elements.set(id,{setAttribute(){},close(){}});
  return elements.get(id);
}
const document={createElement:()=>({
  getContext(){return {putImageData(){},drawImage(){},fillRect(){},beginPath(){},lineTo(){},closePath(){},clip(){},fillText(){},getImageData(){return {data:new Uint8Array(8640)}}}},
  toDataURL(){return 'data:image/jpeg;base64,/9j/'}
})};
const requests=[],waits=[];
const ctx={document,$,mode:'live',raw:{width:1000,height:600},modal(){},message(){},miss:false,performance:{now:()=>now},Rally,BallFusion,AbortController,setTimeout,clearTimeout,current:null,quad:true,showOutput(){},updateLegend(){},drawRaw(){},fetch:async(url,req)=>{
  assert.equal(url,'/analyze');
  requests.push(JSON.parse(req.body));
  return new Promise(resolve=>waits.push(result=>resolve(Response.json({result}))));
}};
ctx.Desktop={post:ctx.fetch};
const log=vm.runInNewContext(readFileSync('worker/live.js','utf8')+';liveLog',ctx);
const balls=['white','red','red','yellow','green','brown','pink','blue','black'].map((type,i)=>({type,u:.2+i*.07,v:.3+i*.06,x:200+i*50,y:200+i*30,radius:9}));
const q=[[200,10],[800,10],[900,500],[100,500]];
const shot=b=>({frame:{width:1000,height:600},q,local:b,extras:[],balls:b,stamp:now});
const record=b=>{ctx.current=shot(b);log.record(ctx.current,{gap:false})};
const later=()=>new Promise(r=>setImmediate(r));
log.reset();
assert.equal(requests.length,0);
$('watch').onclick();record(balls);

assert.equal(requests.length,1);
for(const k of ['image','grid','band'])assert.ok(requests[0][k]);
const corrected=balls.map(b=>b.type);corrected[6]='blue';corrected[7]='pink';
waits.shift()({colors:corrected,side:'right',right:'Trump',l:0,r:35,likely:'red',intent:'attack'});
await later();
assert.equal($('who').textContent,'Trump');
assert.equal($('style').textContent,'Attack');
assert.equal(ctx.current.balls.find(b=>b.x===500).type,'blue');
assert.equal(ctx.current.balls.find(b=>b.x===550).type,'pink');
const left=balls.filter((_,i)=>i!==1);
record(left);
assert.equal(requests[1].prev.r,35);
waits.shift()({colors:left.map(b=>b.type),side:'right',right:'Trump',l:0,r:36});
await later();
assert.equal($('onball').textContent,'Any colour');
let clock=0;
const memo=b=>{
 const outcome=log.observe(b,clock+=120);
 if(outcome.commit)record(outcome.balls);
};
log.observe(left,clock,true);
for(let k=0;k<30;k++)memo(left.map(b=>({...b,u:b.u+.004*Math.cos(k),v:b.v+.003*Math.sin(k)})));
log.gap();
for(let k=0;k<20;k++)memo(left.map(b=>({...b,u:b.u+.013,v:b.v-.011})).reverse());
for(let k=0;k<20;k++)memo(left.map(b=>({...b,type:b.type==='brown'?'red':b.type})));
for(let k=0;k<20;k++)memo(left.filter(b=>b.type!=='blue'));
for(let k=0;k<20;k++)memo(left);
assert.equal(requests.length,2,'No API calls for cuts, shaking, missing balls, or colour changes');
for(let k=0;k<15;k++)memo(left.map(b=>b.type==='white'?{...b,u:b.u+k*.018}:b));
assert.equal(requests.length,2,'No API calls during motion');
for(let k=0;k<16;k++)memo(left.map(b=>b.type==='white'?{...b,u:b.u+.28}:b));
assert.equal(requests.length,3,'One API call at rest');
waits.pop()({colors:left.map(b=>b.type),side:'left',left:'Wu',l:0,r:36,intent:'safety'});
await later();

assert.equal($('who').textContent,'Wu');
assert.equal($('lastshot').textContent,'Safety · Turn change');
assert.equal($('style').textContent,'Safety');
$('watch').onclick();
record(balls);await later();
assert.equal(requests.length,3);
$('watch').onclick();log.reset();
waits.shift()({side:'right',right:'old stream',l:0,r:36});
await later();
assert.equal($('who').textContent,'—');
assert.equal($('history').disabled,true);
console.log('Passed automatic 3-image dispatch, colour swap, cut/occlusion/jitter deduplication, rest-only, stale responses, attack/safety, stop and reset');
