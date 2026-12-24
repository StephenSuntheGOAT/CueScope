'use strict';
// Replay only. Render one camera-like view from physical ball positions.
// Imported frames and screen captures never use these coordinates.
const Reconstruction=(()=>{
  const quad=[[324,56],[956,56],[1070,646],[210,646]];
  const projection=Vision.projective(quad);
  const point=(x,y)=>projection.at(x/1778,y/3569);
  const knownExample=[['white',1378,1494],['yellow',99,1377],['green',1181,737],
    ['brown',889,737],['blue',985,1785],['pink',876,2677],['black',889,3245],
    ['red',910,2731],['red',848,2785],['red',833,2838],['red',814,2891],
    ['red',800,2960],['red',644,2916],['red',971,2788],['red',942,2849]];
  function make(positions) {
    const canvas=document.createElement('canvas');
    canvas.width=1280;canvas.height=728;
    const g=canvas.getContext('2d');
    const bg=g.createLinearGradient(0,0,0,728);
    bg.addColorStop(0,'#151d20');bg.addColorStop(1,'#07100e');
    g.fillStyle=bg;g.fillRect(0,0,1280,728);
    function rim(margin,fill,offset=0) {
      const points=[[-margin,-margin],[1778+margin,-margin],[1778+margin,3569+margin],[-margin,3569+margin]];
      g.fillStyle=fill;g.beginPath();
      for(const [x,y] of points)g.lineTo(...point(x,y).map((v,i)=>v+(i?offset:0)));
      g.closePath();g.fill();
    }
    rim(98,'#0b090a',18);rim(94,'#976c48',3);rim(92,'#38201d');
    rim(80,'#592f26');rim(74,'#502b24');rim(45,'#0e231a');
    rim(39,'#1b8d4d');rim(29,'#06532c');rim(14,'#033f24');
    const cloth=g.createRadialGradient(644,265,110,644,264,640);
    cloth.addColorStop(0,'#158748');cloth.addColorStop(.8,'#0d733f');cloth.addColorStop(1,'#075a34');
    rim(0,cloth);
    const line=(xy)=>stroke(g,xy.map(([x,y])=>point(x,y)),'#d4edd786',1.5);
    line([[0,737],[1778,737]]);
    line(Array.from({length:121},(_,i)=>[889+292*Math.cos(i*Math.PI/120),737-292*Math.sin(i*Math.PI/120)]));
    for(const x of [0,1778])for(const y of [0,1784.5,3569]){
      const [u,v]=point(x,y),r=Vision.distance(point(0,y),point(1778,y))*34/1778;
      g.save();g.translate(u,v);g.scale(1,.76);
      g.fillStyle='#b38c59';g.beginPath();g.arc(x?1.15*r:-1.15*r,y===0?-r:y===3569?r:0,1.33*r,0,Math.PI*2);g.fill();
      g.shadowColor='#0009';g.shadowBlur=5;g.fillStyle='#071210';
      g.beginPath();g.arc(x?r*.42:-r*.42,y===0?-r*.46:y===3569?r*.46:0,1.23*r,0,Math.PI*2);g.fill();
      g.restore();
    }
    for(const [type,x,y] of [...positions].sort((a,b)=>a[2]-b[2])){
      const [u,v]=point(x,y),r=Vision.distance(point(0,y),point(1778,y))*26.25/1778;
      const ink=positions===knownExample ? {red:'#cf0a10',black:'#08090b',brown:'#7f3e0a'}[type] : undefined;
      ball(g,u,v-.6*r,r,type,ink);
    }
    return canvas;
  }
  return {quad,make,example:()=>make(knownExample),replay:i=>make(LabFrames[i][8])};
})();
