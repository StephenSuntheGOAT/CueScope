// Supply a 1280 x 728 RGBA capture of Reconstruction.example() for the optical motion check.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import '../worker/rally.js';
import '../worker/broadcast.js';
const source=f=>fs.readFileSync('worker/'+f+'.js','utf8');
const Vision=Function(source('vision')+';return Vision')();
const app=source('app');
const frame={width:1280,height:728,data:fs.readFileSync(process.argv[2])};
assert.equal(frame.data.length,1280*728*4);
const cue=Vision.balls(frame,Vision.table(frame)).find(b=>b.type==='white');
const track=new Rally.Tracker(),renders=[],snapshots=[];
let now=0,image=frame;
const log={observe:(...x)=>track.observe(...x),gap:()=>track.gap(),record(s){snapshots.push(s.stamp)}};
const ctx={getImageData:()=>image};
const redraw=Function('Vision','ctx','raw','liveLog','performance','render',`
  let broadcast=new Broadcast.Session();let seen,current,miss,quad,locked;
  function drawRaw(){}function updateLegend(){}function status(){}function $(){return {}}
  function showOutput(){render(current.balls)}
  ${app.slice(app.indexOf('function markMissing('),app.indexOf('function capture(source'))}
  return processFrame;
`)(Vision,ctx,frame,log,{now:()=>now},balls=>renders.push(balls.find(b=>b.type==='white')?.u));
for(let i=0;i<60;i++){
  now=i*1000/30;
  const shift=Math.min(220,Math.max(0,(i-16)*10)),data=Buffer.from(frame.data);
  for(let j=Math.round(cue.y)-18;j<=Math.round(cue.y)+18;j++){
    const k=4*(1280*j+Math.round(cue.x)-18);
    frame.data.copy(data,k,k+4*40,k+4*77);
    frame.data.copy(data,k-shift*4,k,k+4*37);
  }
  image={...frame,data};
  redraw();
}
const positions=new Set(renders.filter(Number.isFinite)).size;
console.log({frames:renders.length,distinctCuePositions:positions,stableRecordsMs:snapshots});
assert.equal(renders.length,2);
assert.equal(positions,2);
assert.equal(snapshots.length,2);
const stoppedAt=38*1000/30;
assert.ok(snapshots[1]>=stoppedAt && snapshots[1]-stoppedAt<70);
console.log('Simulated 30 fps, confirmation after stop (ms)',snapshots[1]-stoppedAt);

const scheduler=Function('video','capture','setTimeout','clearTimeout',`
  let paused=false,calibrating=false,mode='live',timer;
  function status(){}
  ${app.slice(app.indexOf('let frameRequest='),app.indexOf('function pauseIcon()'))}
  return {start:tick,stop:stopFrames};
`);
for(const native of [true,false]){
  let next,draws=0,cancelled=0;
  const schedule=fn=>{next=fn;return 123};
  const cancel=id=>{if(id===123)cancelled++};
  const video={readyState:3,currentTime:0};
  if(native)Object.assign(video,{requestVideoFrameCallback:schedule,cancelVideoFrameCallback:cancel});
  const s=scheduler(video,()=>draws++,schedule,cancel);
  s.start();
  for(const k of [1,2,2,3,4]){
    video.currentTime=k/30;
    next(0,native?{presentedFrames:k}:undefined);
  }
  assert.equal(draws,4);
  s.stop();assert.equal(cancelled,1);
  next(0,{presentedFrames:5});assert.equal(draws,4);
}
console.log('Verified decoded-frame callback, fallback and pause cancellation');
