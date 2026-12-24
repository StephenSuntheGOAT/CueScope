import fs from 'node:fs';
import {spawn} from 'node:child_process';
import {pathToFileURL} from 'node:url';
const wk=process.cwd()+'/worker/';
await import(pathToFileURL(wk+'rally.js'));
let source=f=>fs.readFileSync(wk+f+'.js','utf8');
const Vision=Function(source('vision')+';return Vision')();
const app=source('app');Function(source('broadcast'))();
const [video,out='scan.jsonl',rate='5',offset='0',duration='86400']=process.argv.slice(2);
if(!video)throw Error('Usage: node scripts/scan.mjs video.mp4 output.jsonl [fps] [start seconds] [duration seconds]');
const fps=Number(rate);
const tracking=new Rally.Tracker(),ctx={getImageData:()=>frame};let frame,t=0,line={},start=performance.now();
const log={gap(){tracking.gap();},record(s,r){line.commit=true;line.result={...r,balls:s.balls};},observe(b,...more){line.b=b.map(p=>[p.type,Math.round(p.x),Math.round(p.y),Math.round(p.u*1778),Math.round(p.v*3569)]);const result=tracking.observe(b,...more);line.reason=result.wait;return result;}};
const handle=Function('Vision','ctx','raw','liveLog','performance','report',`
  let broadcast=new Broadcast.Session();let seen,current,miss,quad,locked;
  function drawRaw(){}function updateLegend(){}function status(x){report(x,quad)}function $(){return {}}
  function showOutput(){}
  ${app.slice(app.indexOf('function markMissing('),app.indexOf('function capture(source'))}
  return processFrame;
`)(Vision,ctx,{width:1280,height:720},log,{now:()=>t*1000/fps},(x,q)=>{line.status=x;line.q=q?.map(p=>p.map(Math.round))});
const outStream=fs.createWriteStream(out);
const ff=spawn('ffmpeg',['-v','error','-threads','2','-ss',offset,'-i',video,'-t',duration,'-vf','fps='+rate+',scale=1280:720','-an','-f','rawvideo','-threads','1','-pix_fmt','rgba','pipe:1'],{stdio:['ignore','pipe','inherit']});
const data=Buffer.alloc(1280*720*4);let ptr=0;
for await (const chunk of ff.stdout){
 let pos=0;
 while(pos<chunk.length){
 const n=Math.min(data.length-ptr,chunk.length-pos);chunk.copy(data,ptr,pos,pos+n);ptr+=n;pos+=n;if(ptr!==data.length)continue;
 frame={width:1280,height:720,data};line={t:t/fps+Number(offset)};handle();outStream.write(JSON.stringify(line)+'\n');t++;ptr=0;
 }
}
outStream.end();if(!t||ff.exitCode)process.exitCode=1;console.log(t,(performance.now()-start)/1000);
