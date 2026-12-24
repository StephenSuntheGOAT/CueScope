'use strict';
const $=id=>document.getElementById(id);
const icons={
  settings:'<path d="M3 6h5m4 0h9M3 12h10m4 0h4M3 18h3m4 0h11"/><circle cx="10" cy="6" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="8" cy="18" r="2"/>',
  chart:'<path d="M2 18l6-8 5 4 9-10M2 21h20"/>',
  back:'<path d="M5 5v14M19 5L9 12l10 7z" fill="currentColor"/>',
  next:'<path d="M19 5v14M5 5l10 7-10 7z" fill="currentColor"/>',
  help:'<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.55 2.55 0 1 1 4.1 2c-1.2.8-1.6 1-1.6 2.5M12 17v.1"/>',
  screen:'<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8m-4-4v4M12 14V6m-3 3 3-3 3 3"/>',
  upload:'<path d="M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4M12 15V3M7 8l5-5 5 5"/>',
  video:'<rect x="2" y="5" width="14" height="14" rx="2"/><path d="m16 10 6-4v12l-6-4z"/>',
  table:'<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M8 5v14M8 9a3 3 0 0 0 0 6"/><circle cx="16" cy="12" r="1.3"/>',
  corners:'<path d="M9 3H3v6m12-6h6v6M9 21H3v-6m12 6h6v-6"/><rect x="8" y="8" width="8" height="8" rx="1"/>',
  download:'<path d="M4 16v4h16v-4M12 3v12m-5-5 5 5 5-5"/>',
  rotate:'<path d="M3 10a9 9 0 1 1 2 8M3 4v6h6"/>',
  expand:'<path d="M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6"/>',
  balls:'<circle cx="12" cy="6" r="4"/><circle cx="6" cy="16" r="4"/><circle cx="18" cy="16" r="4"/>',
  spark:'<path d="m10 4 2.5 7 6.5 2-6.5 2.5L10 22l-2-6.5L1 13l7-2zM19 2v6m-3-3h6"/>',
  list:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M3 14h18M10 4v16"/>',
  shield:'<path d="m12 2 8 3v7q-1 7-8 10-7-3-8-10V5zM8 12l3 3 5-6"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>',stop:'<rect x="5" y="5" width="14" height="14" rx="2"/>',
  pause:'<path stroke-width="4" d="M8 5v14M16 5v14"/>',play:'<path d="m6 4 13 8-13 8z"/>'
};
const icon=name=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">'+icons[name]+'</svg>';
document.querySelectorAll('[data-icon]').forEach(e=>e.insertAdjacentHTML('afterbegin',icon(e.dataset.icon)));
const palette={white:['Cue ball','#fffff5'],red:['Red','#ea2932'],yellow:['Yellow','#ffcf2d'],green:['Green','#13a376'],brown:['Brown','#a46336'],blue:['Blue','#3185ff'],pink:['Pink','#ff89ae'],black:['Black','#2b3039']};
const raw=document.createElement('canvas'),ctx=raw.getContext('2d',{willReadFrequently:true});
const original=$('input'),src=original.getContext('2d'),out=$('out'),draw=out.getContext('2d');
const video=$('video'),sample=new Image();
const work=document.createElement('canvas');
const warped=work.getContext('2d');
work.width=1200;work.height=598;
const W=1456,H=W*1778/3569,X=(1600-W)/2,Y=(900-H)/2;
let mode='sample',stream=null,blob=null,paused=false,calibrating=false,drag=-1;
let quad=null,locked=null,editing=null,seen=null,current=null,miss=false;
let selected='',photo=false,reversed=false,timer,noticeTimer,requestId=0,reviewing=false;
function message(text){
  $('toast').textContent=text;$('toast').hidden=false;
  clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>$('toast').hidden=true,4300);
}
function status(text,ok=false){
  $('state').textContent=text;$('state').classList.toggle('ok',ok);
}
function storeConfig(){if($('config')?.parentElement!==$('storage'))$('storage').append($('config'));}
$('dialog').addEventListener('close',storeConfig);
$('settings').onclick=()=>{modal('Detection settings','');$('modalBody').append($('config'));};
function modal(title,html){
  storeConfig();
  $('modalTitle').textContent=title;$('modalBody').innerHTML=html;
  if(!$('dialog').open)$('dialog').showModal();
}
$('close').onclick=()=>$('dialog').close();
$('how').onclick=()=>modal('Guide','<p><b>Match replay</b><br>The replay reconstructs each layout from measured positions. It opens at position 11 before three consecutive safeties. Press Play to step through the 31 settled positions at 2.5-second intervals. Replay returns to the start. The change in win probability is measured in percentage points (pp). Hidden reds count towards the score but do not appear on the map.</p><p><b>Share a broadcast</b><br>In desktop Chrome or Edge, share the tab or window showing the match. Keep all four cushions visible. You can also import a video or still image.</p><p><b>Table alignment</b><br>Use an end-on view of the full table. The dotted outline follows the inside of the cushions. The far end appears on the left of the map. Choose “Photo” to check the projection. To adjust the corners, choose “Align table” and drag each handle to the inner cushion intersection.</p><p><b>Live tracking and DeepSeek</b><br>The broadcast keeps playing while the detector compares successive frames. The map updates once the balls settle in a new layout. Slow rolls need more frames. During cuts or cue-ball obstructions, the last confirmed position stays on screen.</p><p><b>How shots are read</b><br>Local tracking is on by default. To send cropped table, numbered ball and scoreboard images to DeepSeek, set a session key and select Enable DeepSeek in Detection settings. A delayed score may trigger one extra scoreboard check without a new position. Choose “Scoreboard crop” to adjust the crop. Click Ball on to correct the target. A pot counts as attack. A scoreless change of player counts as safety, including a missed pot. The outlook estimates the upcoming shot separately.</p><p><b>DeepSeek review</b><br>Only the previewed crop is sent for this manual review. API charges may apply.</p>');
function ball(g,x,y,r,type,tint){
  const colour=tint||palette[type][1];
  g.save();g.shadowColor='#06190888';g.shadowOffsetY=r*.28;g.shadowBlur=r*.35;
  const fill=g.createRadialGradient(x-r*.28,y-r*.35,r*.1,x,y,r);
  fill.addColorStop(0,colour);fill.addColorStop(.52,colour);fill.addColorStop(1,type==='white'?'#cbcfbd':type==='green'?'#005437':'#111b1b');
  g.fillStyle=fill;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill();g.shadowColor='transparent';
  const shine=g.createRadialGradient(x-r*.28,y-r*.43,0,x-r*.28,y-r*.43,r*.56);
  shine.addColorStop(0,'#ffffffed');shine.addColorStop(.25,'#ffffff75');shine.addColorStop(1,'#fff0');
  g.fillStyle=shine;g.fill();g.restore();
}
function rect(g,x,y,w,h,r,c){g.fillStyle=c;g.beginPath();g.roundRect(x,y,w,h,r);g.fill();}
function stroke(g,points,c,width=1){
  g.strokeStyle=c;g.lineWidth=width;g.beginPath();points.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.stroke();
}
const backdrop=document.createElement('canvas');backdrop.width=1600;backdrop.height=900;
function makeBoard(){
  const g=backdrop.getContext('2d');
  g.clearRect(0,0,1600,900);
  g.shadowBlur=25;g.shadowColor='#17362d55';g.shadowOffsetY=10;
  rect(g,X-49,Y-49,W+98,H+98,48,'#261b15');g.shadowColor='transparent';
  rect(g,X-44,Y-44,W+88,H+88,42,'#997653');
  rect(g,X-41,Y-41,W+82,H+82,39,'#503428');
  rect(g,X-28,Y-28,W+56,H+56,23,'#081f1b');
  rect(g,X-23,Y-23,W+46,H+46,19,'#23815c');
  rect(g,X-20,Y-20,W+40,H+40,16,'#075339');
  const felt=g.createRadialGradient(800,420,30,800,450,885);
  felt.addColorStop(0,'#21774d');felt.addColorStop(.75,'#156341');felt.addColorStop(1,'#125038');
  rect(g,X,Y,W,H,6,felt);
  const pixels=g.getImageData(X,Y,W,H);
  for(let i=0;i<pixels.data.length;i+=4){
    const n=(Math.random()-.5)*8;
    for(let k=0;k<3;k++)pixels.data[i+k]+=n;
  }
  g.putImageData(pixels,X,Y);
  const line=X+737/3569*W;
  g.lineWidth=2.2;g.strokeStyle='#d3f1d591';
  g.beginPath();g.moveTo(line,Y);g.lineTo(line,Y+H);g.moveTo(line,450+292*W/3569);
  g.arc(line,450,292*W/3569,Math.PI/2,Math.PI*1.5);g.stroke();
  for(const [x,y] of [[line,450],[line,450+292*W/3569],[line,450-292*W/3569],[800,450],[X+.75*W,450],[X+W-324*W/3569,450]]){
    g.fillStyle='#e9f7ca8f';g.beginPath();g.arc(x,y,3,0,7);g.fill();
  }
  for(const x of [X,800,X+W])for(const y of [Y,Y+H]){
    const cx=x===800?x:x+(x<800?-7:7),cy=y+(y<450?-10:10);
    const brass=g.createLinearGradient(cx-42,cy-40,cx+32,cy+37);
    brass.addColorStop(0,'#546e7b');brass.addColorStop(.4,'#afc9cf');brass.addColorStop(1,'#52697b');
    rect(g,cx-40,cy-36,80,72,29,brass);
    g.fillStyle='#0a1916';g.beginPath();g.arc(cx,cy,30,0,7);g.fill();
    g.fillStyle='#030908';g.beginPath();g.arc(cx,cy,24,0,7);g.fill();
  }
}
makeBoard();
let focused=true,routeData=null;
$('zoom').onclick=()=>{focused=!focused;$('zoom').textContent=focused?'Full view':'Table crop';drawRaw();};
$('paths').onchange=()=>showOutput();
function drawRaw(){
  if(mode==='lab'&&focused&&quad){
    const xs=quad.map(p=>p[0]),ys=quad.map(p=>p[1]),w=Math.min(raw.width,(Math.max(...xs)-Math.min(...xs))*1.19),
      h=Math.min(raw.height,(Math.max(...ys)-Math.min(...ys))*1.30);
    original.width=Math.round(w);original.height=Math.round(h);
    const l=Math.max(0,(Math.min(...xs)+Math.max(...xs)-w)/2),top=Math.max(0,Math.min(...ys)-.066*h);
    src.drawImage(raw,l,top,w,h,0,0,w,h);
    if(selected&&current)for(const ball of current.balls.filter(b=>b.type===selected)){
      src.beginPath();src.arc(ball.x-l,ball.y-top,ball.radius*1.55,0,Math.PI*2);src.strokeStyle='#ecff8a';src.lineWidth=1.6;src.stroke();
    }
    return;
  }
  if(original.width!==raw.width||original.height!==raw.height){original.width=raw.width;original.height=raw.height;}
  src.drawImage(raw,0,0);
  const q=calibrating?editing:quad;
  if(!q)return;
  const ratio=raw.width/740;
  src.save();src.fillStyle='#07171726';src.beginPath();src.rect(0,0,raw.width,raw.height);
  q.forEach(([x,y],i)=>i?src.lineTo(x,y):src.moveTo(x,y));src.closePath();src.fill('evenodd');
  src.setLineDash([5*ratio,5*ratio]);stroke(src,[...q,q[0]],'#a8ffd7ce',1.2*ratio);
  src.setLineDash([]);
  for(let i=0;i<4;i++){
    const [x,y]=q[i];
    if(calibrating){
      src.fillStyle='#effff9';src.beginPath();src.arc(x,y,9*ratio,0,7);src.fill();
      src.strokeStyle='#0a8562';src.lineWidth=3*ratio;src.stroke();
    }else{
      const toward=p=>[x+(p[0]-x)*17*ratio/Vision.distance(p,q[i]),y+(p[1]-y)*17*ratio/Vision.distance(p,q[i])];
      stroke(src,[toward(q[(i+3)%4]),q[i],toward(q[(i+1)%4])],'#bbffcf',3*ratio);
    }
  }
  if(selected&&!calibrating&&current&&quad&&!miss){
    for(const b of current.balls.filter(b=>b.type===selected)){
      src.beginPath();src.arc(b.x,b.y,b.radius*1.48,0,7);src.strokeStyle='#ecff8a';src.lineWidth=2*ratio;src.stroke();
    }
  }
  src.restore();
}
// Inverse sampling maps each pixel of the rectified table back to the broadcast.
function rectify(frame,q){
  const map=Vision.projective(q),img=warped.createImageData(work.width,work.height);
  let offset=0;
  for(let j=0;j<work.height;j++)for(let i=0;i<work.width;i++){
    const [x,y]=map.at(1-j/work.height,i/work.width);
    const k=4*(Math.round(y)*frame.width+Math.round(x));
    img.data[offset++]=frame.data[k];img.data[offset++]=frame.data[k+1];img.data[offset++]=frame.data[k+2];img.data[offset++]=255;
  }
  warped.putImageData(img,0,0);
}
function overlayRoute(){
  const key=$('routeKey');key.textContent='';
  const choice=$('paths').value,def=routeData?.def;
  if(!routeData||photo||choice==='none'||current?.provisional)return;
  const xy=([u,v])=>[X+v*W/3569,Y+(1-u/1778)*H];
  const path=(points,color,dashed)=>{
    if(!points||points.length<2)return;
    const q=points.map(xy);
    draw.save();draw.lineCap='round';draw.lineJoin='round';
    draw.setLineDash(dashed?[12,12]:[]);stroke(draw,q,color,4);
    draw.setLineDash([]);const [x,y]=q.at(-1);
    draw.strokeStyle=color;draw.lineWidth=3;draw.beginPath();draw.arc(x,y,11,0,Math.PI*2);draw.stroke();draw.restore();
  };
  if(choice==='defence'||choice==='auto'&&routeData.defend&&def?.trace){
    if(!def?.trace){key.textContent='No safety path available';return;}
    path(def.trace.white,'#efffffda',true);path(def.trace.object,'#ffd076',false);key.textContent='Safety · Cue / object ball';
  }else if(routeData.geometry){
    const {start,g,o,hole}=routeData.geometry;
    path([start,g],'#f2fffedd',true);path([o,hole],'#ffda8a',false);key.textContent='Attack · Cue / object ball';
  }else key.textContent='No clear direct pot';
}
function showOutput(){
  draw.clearRect(0,0,1600,900);$('routeKey').textContent='';
  draw.save();
  if(reversed){draw.translate(1600,900);draw.rotate(Math.PI);}
  draw.drawImage(backdrop,0,0);
  if(current){
    if(photo){
      if(!current.rectified){rectify(current.frame,current.q);current.rectified=true;}
      draw.drawImage(work,X,Y,W,H);
    }
    overlayRoute();
    for(const b of current.balls){
      const x=X+b.v*W, y=Y+(1-b.u)*H;
      if(!photo)ball(draw,x,y,26.25*W/3569,b.type);
      if(selected===b.type){
        draw.beginPath();draw.arc(x,y,20,0,7);draw.strokeStyle='#edff94';draw.lineWidth=3;draw.stroke();
      }
    }
  }
  draw.restore();
  for(const id of ['review','coords','download','rotate'])$(id).disabled=!current||calibrating||(id==='review'&&reviewing);
}
function updateLegend(){
  const balls=current?.balls||[];
  $('total').textContent=current?'Total '+balls.length+' balls':'';
  for(const [key,[label]] of Object.entries(palette)){
    const btn=$('item-'+key),count=balls.filter(b=>b.type===key).length;
    btn.querySelector('strong').textContent=current?count:'–';
    btn.disabled=!count;btn.classList.toggle('on',selected===key);btn.setAttribute('aria-pressed',selected===key);
    if(selected===key&&!count)selected='';
  }
  const selectedBalls=balls.filter(b=>b.type===selected);
  $('position').textContent=selectedBalls.length===1?palette[selected][0]+'   X '+Math.round(selectedBalls[0].u*1778)+' · Y '+Math.round(selectedBalls[0].v*3569)+' mm':selected?palette[selected][0]+' · '+selectedBalls.length+' balls':'Select a ball to highlight it in both views';
}
for(const [key,[label,c]] of Object.entries(palette)){
  const btn=document.createElement('button');btn.title=label;btn.className='ballItem';btn.id='item-'+key;
  btn.innerHTML='<span class="orb" style="--c:'+c+'"></span><strong>–</strong>';
  btn.onclick=()=>{selected=selected===key?'':key;updateLegend();drawRaw();showOutput();};
  $('legend').appendChild(btn);
}
let broadcast=new Broadcast.Session();
function markMissing(text){
  broadcast.gap();
  miss=true;liveLog.gap();status(text);
  $('outHint').hidden=false;
  $('outHint').textContent=current?'Last settled position ·  '+current.time:'Waiting for a settled table';
}
function processFrame(still=false){
  seen=ctx.getImageData(0,0,raw.width,raw.height);
  const found=Vision.table(seen);
  quad=found;
  if(locked){
    const aligned=!found||found.every((p,i)=>Vision.distance(p,locked[i])<raw.width*.075);
    quad=still||(aligned&&Vision.matches(seen,locked))?locked:null;
  }
  if(!quad){
    markMissing('Full table not visible');drawRaw();return;
  }

  if(!still&&!Vision.matches(seen,quad)){
    markMissing('Obstruction or camera change');drawRaw();return;
  }
  const readout=Broadcast.hud(seen,quad);
  const hud=readout?.side||broadcast.lock||still?readout:null;
  if(!still&&broadcast.lock&&!hud){
    markMissing('Cut or missing scoreboard · Paused');drawRaw();return;
  }
  const extras=[],balls=Broadcast.detect(seen,quad,Vision,extras,!!hud);
  const map=Vision.projective(quad);
  function bare(p,dx,dy){
    const [x,y]=map.at(p.u+dx/1778,p.v+dy/3569);
    const radius=Vision.distance(map.at(0,p.v),map.at(1,p.v))*26.25/1778;
    // Inspect the former ball, not a hand, cue or shadow at its position.
    let clear=0,total=0;
    for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++){
      if(i*i+j*j>10)continue;
      const k=4*(Math.round(y+radius*(j*.22-.6))*seen.width+Math.round(x+radius*i*.22));
      const R=seen.data[k],G=seen.data[k+1],B=seen.data[k+2];total++;
      if(G>54&&G>R*1.48&&G>B*1.55)clear++;
    }
    return clear>=total*.88;
  }
  const now=performance.now(),result=hud?(still?{commit:true,balls,hud}:broadcast.observe(balls,hud,now)):liveLog.observe(balls,now,still,bare);
  if(result.preview){
    if(!current?.provisional){
      current={frame:seen,q:quad,local:balls,extras,balls,stamp:now,time:'Checking score',provisional:true};
      updateLegend();showOutput();
    }
    $('outHint').hidden=false;$('outHint').textContent='Preview · Previous odds held';
    miss=true;status(result.wait);drawRaw();return;
  }
  miss=!!result.wait;
  $('outHint').hidden=!miss;
  if(miss)$('outHint').textContent=current?'Last settled position · '+current.time:'Waiting for balls to settle';
  if(!result.commit){
    if(!hud&&result.same)liveLog.lateScore?.(seen,now);
    status(result.wait||'Position unchanged',!miss);
    drawRaw();return;
  }
  const stable=result.balls||balls;
  current={frame:seen,q:quad,local:stable,extras,balls:stable,stamp:now,time:new Date().toLocaleTimeString('en-GB',{hour12:false})};
  liveLog.record(current,result);
  status(locked?'Table aligned':still?'Table detected':'Settled · Updated',true);
  updateLegend();drawRaw();showOutput();
}
function capture(source,still){
  const width=source.videoWidth||source.naturalWidth, height=source.videoHeight||source.naturalHeight;
  if(!width||!height)return;
  const ratio=Math.min(1,1280/width,960/height);
  const w=Math.round(width*ratio),h=Math.round(height*ratio);
  if(w!==raw.width||h!==raw.height){
    raw.width=original.width=w;raw.height=original.height=h;locked=null;liveLog.gap();
  }
  ctx.drawImage(source,0,0,w,h);
  processFrame(still);
}
let frameRequest=null,frameEpoch=0,lastDecoded=-1;
function stopFrames(){
  frameEpoch++;
  if(frameRequest!==null)video.cancelVideoFrameCallback?.(frameRequest);
  frameRequest=null;clearTimeout(timer);lastDecoded=-1;
}
function tick(){
  if(paused||calibrating||!['live','video'].includes(mode))return;
  const epoch=frameEpoch;
  const next=(_,info)=>{
    if(epoch!==frameEpoch||paused||calibrating)return;
    frameRequest=null;
    tick();
    const frame=info?.presentedFrames??(video.getVideoPlaybackQuality?.().totalVideoFrames||video.currentTime);
    if(video.readyState<2||frame===lastDecoded)return;
    lastDecoded=frame;
    try{capture(video,false);}
    catch(e){status('Cannot read this frame');}
  };
  if(typeof video.requestVideoFrameCallback==='function')frameRequest=video.requestVideoFrameCallback(next);
  else timer=setTimeout(next,16);
}
function pauseIcon(){
  $('pause').innerHTML=icon(paused?'play':'pause');
  $('pause').title=paused?'Resume detection':'Freeze frame';
  $('pause').setAttribute('aria-label',$('pause').title);
}
function clearSource(next){
  globalThis.Dashboard?.leave();routeData=null;stopFrames();requestId++;
  $('transport').hidden=next!=='lab';$('state').hidden=$('at').hidden=next==='lab';$('zoom').hidden=next!=='lab';$('adjust').hidden=next==='lab';
  if(stream)stream.getTracks().forEach(t=>{t.onended=null;t.stop();});
  stream=null;video.pause();video.onended=null;video.onerror=null;video.srcObject=null;video.removeAttribute('src');video.load();
  if(blob)URL.revokeObjectURL(blob);
  broadcast=new Broadcast.Session();blob=null;mode=next;locked=null;miss=false;liveLog.reset();quad=null;seen=null;current=null;paused=false;selected='';
  if(calibrating)endEdit();
  status('Loading footage');
  $('auto').hidden=true;$('outHint').hidden=true;
  $('source').textContent={live:'Screen capture',video:'Local video',photo:'Image',sample:'Example',lab:'Reconstruction'}[mode];
  $('source').classList.toggle('live',mode==='live');
  $('pause').hidden=!['live','video'].includes(mode);$('stop').hidden=mode==='sample'||mode==='lab';pauseIcon();
  updateLegend();showOutput();src.clearRect(0,0,original.width,original.height);
}
function demo(){
  clearSource('sample');
  if(sample.naturalWidth)capture(sample,true);
}
sample.onload=()=>{if(mode==='sample')demo();};
window.addEventListener('DOMContentLoaded',()=>{Dashboard.open(10);sample.src=Reconstruction.example().toDataURL();});
$('original').onclick=demo;
$('stop').onclick=demo;
async function playInput(){
  const id=requestId;
  video.onended=()=>{paused=true;stopFrames();pauseIcon();status('Video ended');};
  video.onerror=()=>{if(id===requestId){demo();message('Cannot decode this video. Try MP4 or WebM.');}};
  try{
    await video.play();if(id===requestId)tick();
  }catch(e){if(id===requestId){demo();message('Cannot play this source. Choose another file.');}}
}
$('share').onclick=async()=>{
  if(!navigator.mediaDevices?.getDisplayMedia){
    message('Open in Chrome or Edge on desktop, or import a file.');return;
  }
  try{
    const media=await navigator.mediaDevices.getDisplayMedia({video:{frameRate:{ideal:60}},audio:false});
    clearSource('live');stream=media;
    media.getVideoTracks()[0].onended=()=>{demo();message('Sharing stopped');};
    video.srcObject=media;status('Connecting to broadcast');playInput();
  }catch(e){
    message(e.name==='NotAllowedError'?'Screen sharing cancelled. Check browser and system recording permissions.':'Check browser and system screen recording permissions.');
  }
};
$('upload').onclick=()=>$('file').click();
$('file').onchange=()=>{
  const file=$('file').files[0];$('file').value='';
  if(!file)return;
  if(file.type.startsWith('image/')){
    clearSource('photo');blob=URL.createObjectURL(file);
    const img=new Image(), id=requestId;
    img.onload=()=>{if(requestId===id)capture(img,true);};
    img.onerror=()=>{if(requestId===id){demo();message('Cannot open image. Choose a different file.');}};
    img.src=blob;
  }else if(file.type.startsWith('video/')){
    clearSource('video');blob=URL.createObjectURL(file);video.src=blob;playInput();
  }else message('Choose an image or video');
};
$('pause').onclick=()=>{
  if(calibrating)return;
  paused=!paused;pauseIcon();stopFrames();
  if(paused){
    if(mode==='video')video.pause();

    status('Frame frozen',!!current);
  }else{if(mode==='video'){if(video.ended)video.currentTime=0;video.play();}liveLog.gap();tick();}
};
$('adjust').onclick=()=>{
  if(!seen)return;
  if(calibrating){
    if(!Vision.valid(editing,raw.width,raw.height)){message('The four corners must form a convex shape');return;}
    locked=editing;endEdit();liveLog.gap();processFrame(mode==='sample'||mode==='photo');resume();return;
  }
  calibrating=true;stopFrames();
  if(mode==='video')video.pause();
  editing=(quad||[[.28,.09],[.72,.09],[.85,.88],[.15,.88]].map(([x,y])=>[x*raw.width,y*raw.height])).map(p=>[...p]);
  original.style.cursor='crosshair';original.style.touchAction='none';
  $('inputHint').textContent='Drag the handles to the inner cushion corners';$('inputHint').hidden=false;
  $('adjust').textContent='Apply alignment';$('auto').hidden=false;$('auto').textContent='Cancel';$('pause').disabled=true;
  status('Align table');drawRaw();showOutput();
};
function endEdit(){
  calibrating=false;drag=-1;original.style.cursor='';original.style.touchAction='';
  $('inputHint').hidden=true;$('adjust').innerHTML=icon('corners')+'Align table';
  $('auto').hidden=!locked;$('auto').textContent='Auto-detect';$('pause').disabled=false;
}
function resume(){if(!paused&&['live','video'].includes(mode)){if(mode==='video')video.play();liveLog.gap();tick();}}
$('auto').onclick=()=>{
  if(calibrating){endEdit();drawRaw();showOutput();status(current?'Alignment cancelled':'Full table not visible',!!current);resume();}
  else{locked=null;$('auto').hidden=true;processFrame(mode==='photo'||mode==='sample');}
};
function point(e){
  const r=original.getBoundingClientRect(), ratio=Math.min(r.width/raw.width,r.height/raw.height);
  return [(e.clientX-r.left-r.width/2)/ratio+raw.width/2,(e.clientY-r.top-r.height/2)/ratio+raw.height/2];
}
original.onpointerdown=e=>{
  if(!calibrating)return;
  const loc=point(e);
  const distances=editing.map(p=>Vision.distance(p,loc));drag=distances.indexOf(Math.min(...distances));
  if(distances[drag]>raw.width*.09){drag=-1;return;}
  original.setPointerCapture(e.pointerId);
};
original.onpointermove=e=>{
  if(drag<0)return;
  const [x,y]=point(e);
  editing[drag]=[Math.max(0,Math.min(raw.width-1,x)),Math.max(0,Math.min(raw.height-1,y))];
  drawRaw();
};
original.onpointerup=original.onpointercancel=()=>drag=-1;
for(const id of ['photo','plan'])$(id).onclick=()=>{
  photo=id==='photo';$('photo').setAttribute('aria-pressed',photo);$('plan').setAttribute('aria-pressed',!photo);showOutput();
};
$('rotate').onclick=()=>{reversed=!reversed;showOutput();};
$('expand').onclick=async()=>{
  try{await $('outputView').requestFullscreen();}catch{message('Open in a browser to use full screen.');}
};
function save(url,name){
  const a=document.createElement('a');a.href=url;a.download=name;a.click();
}
$('download').onclick=()=>save(out.toDataURL(),'CueScope-'+(photo?'corrected':'positions')+'.png');
$('coords').onclick=()=>{
  const rows=current.balls.map(b=>[palette[b.type][0],Math.round(b.u*1778),Math.round(b.v*3569)]);
  modal('Ball positions','<p>Coordinates in mm start at the far left inside corner. X runs to the right and Y towards the camera.</p><table><thead><tr><th>Ball</th><th>X</th><th>Y</th></tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table><button class="primary" id="csv">Export CSV</button>');
  $('csv').onclick=()=>save('data:text/csv;charset=utf-8,'+encodeURIComponent('\ufeffBall,X_mm,Y_mm\n'+rows.map(r=>r.join(',')).join('\n')),'CueScope.csv');
};
$('review').onclick=()=>{
  if(!current)return;
  if(!Desktop.available()){message('Set your session key in Detection settings first.');return;}
  const shot=current, temp=document.createElement('canvas');
  temp.width=shot.frame.width;temp.height=shot.frame.height;temp.getContext('2d').putImageData(shot.frame,0,0);
  const xs=shot.q.map(p=>p[0]),ys=shot.q.map(p=>p[1]),l=Math.floor(Math.min(...xs)),t=Math.floor(Math.min(...ys));
  const crop=document.createElement('canvas');crop.width=Math.ceil(Math.max(...xs))-l;crop.height=Math.ceil(Math.max(...ys))-t;
  const g=crop.getContext('2d');g.fillStyle='#14231d';g.fillRect(0,0,crop.width,crop.height);g.beginPath();
  shot.q.forEach(([x,y])=>g.lineTo(x-l,y-t));g.closePath();g.clip();g.drawImage(temp,-l,-t);
  const image=crop.toDataURL('image/jpeg',.91);
  modal('DeepSeek review','<img id="checkFrame" alt="Frame for review"><p>Send this crop to DeepSeek to check the reds, colours and obstructions. API charges apply.</p><button id="send" class="primary">Send frame</button>');
  $('checkFrame').src=image;
  $('send').onclick=async()=>{
    const btn=$('send');reviewing=true;$('review').disabled=true;btn.disabled=true;btn.textContent='Reviewing…';
    try{
      const res=await Desktop.post('/review',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({image})});
      const data=await res.json();
      if(!res.ok)throw Error(data.error);
      const answer=document.createElement('p');answer.style.whiteSpace='pre-wrap';answer.textContent=data.result;
      btn.replaceWith(answer);
    }catch(err){
      btn.textContent='Retry';btn.disabled=false;
      const info=btn.previousElementSibling;if(info)info.textContent=err.message||'Review unavailable';
    }finally{reviewing=false;$('review').disabled=!current||calibrating;}
  };
};
