'use strict';
(()=>{
  const data=MatchAudit,colors=['','Red','Yellow','Green','Brown','Blue','Pink','Black'];
  const ball=k=>k==='colour'?'Colour':Rally.labels[k]||'—';
  const person=k=>k==='left'?'T':k==='right'?'W':'—';
  const call=k=>({attack:'Attack',safety:'Safety',both:'Either'})[k]||'—';
  const verdict=p=>p>.66?'Attack':p<.34?'Safety':'Either';
  const time=t=>new Date(1000*t).toISOString().slice(14,19);
  const pct=x=>+x>=.999?'≥99.9%':(+x*100).toFixed(1)+'%';
  const score=x=>person(x.side)+' '+(x.l??'—')+':'+(x.r??'—');
  const read=x=>x?score(x)+' '+ball(x.on)+' / '+call(x.intent):'Not captured';
  const correct=(x,y)=>y&&score(x)===score(y)&&x.on===y.on;
  const count=test=>data.filter(test).length;
  const rows=data.map((x,i)=>{
    const [t,l,r,side,n,on,,,balls]=LabFrames[i],next=data[i+1];
    const points=next?next.l+next.r-x.l-x.r:0;
    const label=points?'Attack':next&&x.side!==next.side?'Safety':'—';
    const outcome=points?'Potted '+colors[points]+' +'+points:({
      10:'Thin contact',11:'Return to baulk',12:'Split pack, missed',15:'Middle pocket miss',30:'Miss, handshake'
    })[i];
    const delta=i?100*(x.now[1]-data[i-1].now[1]):null;
    const seen=Rally.reds(balls.map(([type])=>({type})));
    const raw=x.b||x.extra;
    const choice=on==='colour'?ball(x.now[0]):ball(on);
    const bad=label!=='—'&&label!==verdict(x.now[2])||points&&choice!==colors[points];
    const before=verdict(x.old[2])+' '+ball(x.old[0]),after=verdict(x.now[2])+' '+choice;
    const values=[time(t),score(x)+' '+ball(x.on),score({side,l,r})+' '+ball(on),read(x.a),read(raw)+(x.b?'':' *'),seen+' / '+x.reds,before+' → '+after,(label==='—'?'':label+' · ')+outcome,pct(x.now[1]),delta==null?'—':(delta>0?'+':'')+delta.toFixed(1),pct(x.old[1])];
    return {values,predicted:verdict(x.now[2]),details:[x.time,x.a?.sec,raw?.sec,raw?.agree,balls.length,x.old[2],x.now[2],x.now[3],x.now[4],x.now[1],x.old[1],x.source,x.a?.colors.join('|'),raw?.colors.join('|'),balls.map(b=>b[0]).join('|'),x.extra?read(x.extra):''],label,bad,flags:[false,!correct(x,{l,r,side,on}),!correct(x,x.a)||label!=='—'&&call(x.a?.intent)!==label,!correct(x,raw)||label!=='—'&&call(raw?.intent)!==label,seen!==n,bad,false,false,false,false]};
  });
  const titles=['Time','Reference','Local','DeepSeek A','DeepSeek B','Reds seen / est.','Outlook · old → new','Result','Trump win','Δ pp','Old win'];
  $('audit').onclick=()=>{
    const stat=k=>count(x=>x[k]&&x.on===x[k].on)+' / '+count(x=>x[k]);
    const tally=rows.filter(r=>r.label!=='—');
    modal('Shot review / Shanghai Masters final','<div id="report"><div class="summary"></div><div class="hint"></div><div class="scroll"><table><thead><tr></tr></thead><tbody></tbody></table></div><p></p><button id="csvReview" class="primary">Export review CSV ↓</button> <button id="filter">Differences only</button></div>');
    const report=$('report');
    report.querySelector('.summary').textContent='Ball on · A '+stat('a')+'   B '+stat('b')+'  Rules '+count((x,i)=>LabFrames[i][5]===x.on)+' / '+rows.length;
    report.querySelector('.hint').textContent='T = Trump, W = Wilson. Select a time to view the table before that shot. Red text marks discrepancies or missing reads. A and B used the same images. A dash means no call. * indicates a retest. Δ shows the change in Trump’s win probability in percentage points.';
    const head=report.querySelector('tr'),body=report.querySelector('tbody');
    titles.forEach(k=>{const th=document.createElement('th');th.textContent=k;head.append(th);});
    rows.forEach(({values,flags},i)=>{
      const tr=body.insertRow();
      tr.dataset.diff=flags.some(Boolean)?'yes':'no';
      values.forEach((s,j)=>{
        const td=tr.insertCell();
        if(j===0){
          const b=document.createElement('button');b.textContent=s;
          b.onclick=()=>{$('dialog').close();Dashboard.open(i);};td.append(b);
        }else{
          td.textContent=s;if(flags[j-1])td.className='bad';
        }
      });
    });
    report.querySelector('p').textContent='Outcome matches '+tally.filter(r=>r.label===r.predicted).length+' / '+tally.length+'. Pots count as attacks and scoreless handovers as safeties, including missed pots. The final shot has no following layout. Both versions use identical positions. One frame cannot validate win probabilities.';
    $('filter').onclick=e=>{
      const active=e.target.textContent==='Differences only';
      for(const tr of body.rows)tr.hidden=active&&tr.dataset.diff==='no';
      e.target.textContent=active?'Show all':'Differences only';
    };
    $('csvReview').onclick=()=>{
      const lines=[[...titles,'Seconds','A latency (s)','B latency (s)','B colour agreements','Local candidates','Old attack probability','New attack probability','Pot if attacking','Expected points','New Trump win','Old Trump win','Source','A colours','B colours','Local colours','Retest'],...rows.map(r=>[...r.values,...r.details])];
      save('data:text/csv;charset=utf-8,'+encodeURIComponent('\uFEFF'+lines.map(line=>line.map(x=>'"'+String(x??'').replaceAll('"','""')+'"').join(',')).join('\r\n')),'CueScope-review.csv');
    };
  };
})();
