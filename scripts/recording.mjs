// Convert the output from scan.mjs to data for the separate experiment viewer.
// No source images, video or future outcomes enter the detector or the simulation.
import fs from 'node:fs';
const entries=fs.readFileSync(process.argv[2],'utf8').trim().split('\n').map(JSON.parse).filter(x=>x.result?.hud);
const rows=entries.map(({t,result:r})=>[
 t,r.hud.l,r.hud.r,r.hud.side,r.reds,r.target,r.reason,r.gap,r.balls.map(b=>[b.type,Math.round(1778*b.u),Math.round(3569*b.v)])
]);
if(!rows.length)throw new Error('No native scoreboard readings');
fs.writeFileSync('worker/replay.js',"'use strict';\nglobalThis.LabFrames=[\n"+rows.map(r=>JSON.stringify(r)).join(',\n')+'\n];\nglobalThis.LabQuads='+JSON.stringify(entries.map(r=>r.q))+';\n');
console.log(rows.length,'snapshots');
