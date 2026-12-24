// Coordinates in the source image use pixels. Normalized cloth coordinates
// start at the far left cushion and run across and down the table.
const Vision = (() => {
  const clamp = (x, low, high) => Math.max(low, Math.min(x, high));
  const distance = (a,b) => Math.hypot(a[0]-b[0], a[1]-b[1]);
  function projective(q) {
    const [[x0,y0],[x1,y1],[x2,y2],[x3,y3]] = q;
    const sx=x0-x1+x2-x3, sy=y0-y1+y2-y3;
    const a=x1-x2, b=x3-x2, c=y1-y2, d=y3-y2;
    const g=(sx*d-b*sy)/(a*d-b*c), h=(a*sy-sx*c)/(a*d-b*c);
    const A=x1-x0+g*x1, B=x3-x0+h*x3, C=y1-y0+g*y1, D=y3-y0+h*y3;
    return {
      at(u,v) {
        const z=1+g*u+h*v;
        return [(A*u+B*v+x0)/z,(C*u+D*v+y0)/z];
      },
      uv(x,y) {
        const a=A-g*x, b=B-h*x, c=C-g*y, d=D-h*y;
        return [((x-x0)*d-(y-y0)*b)/(a*d-b*c),(a*(y-y0)-c*(x-x0))/(a*d-b*c)];
      }
    };
  }
  function valid(q,w,h) {
    return q && q.length===4 && q.every(([x,y],i)=>{
      const b=q[(i+1)%4],c=q[(i+2)%4];
      return x>=0 && y>=0 && x<w && y<h && (b[0]-x)*(c[1]-y)-(b[1]-y)*(c[0]-x)>w*h*.018;
    });
  }
  // Robust line fits ignore pocket openings, score graphics and short occlusions.
  function fit(points, tolerance) {
    if(points.length<10) return null;
    let best=0, line;
    for(let k=0;k<42;k++){
      const [x1,y1]=points[Math.floor(points.length*((k*13)%43)/86)];
      const [x2,y2]=points[Math.floor(points.length*(.5+((k*7)%43)/86))];
      if(x2===x1) continue;
      const m=(y2-y1)/(x2-x1), b=y1-m*x1;
      let count=0;
      for(const [x,y] of points) if(Math.abs(y-m*x-b)<tolerance) count++;
      if(count>best){best=count;line=[m,b];}
    }
    if(best<points.length*.40) return null;
    let n=0,sx=0,sy=0,sxy=0,sxx=0;
    for(const [x,y] of points) {
      if(Math.abs(y-x*line[0]-line[1])>tolerance) continue;
      n++;sx+=x;sy+=y;sxy+=x*y;sxx+=x*x;
    }
    const m=(n*sxy-sx*sy)/(n*sxx-sx*sx);
    return [m,(sy-m*sx)/n];
  }
  function green(r,g,b){return g>42 && g>r*1.24+5 && g>b*1.12+4;}
  function table({data,width:w,height:h}){
    const step=3, W=Math.ceil(w/step), H=Math.ceil(h/step);
    const mask=new Uint8Array(W*H), queue=new Int32Array(W*H);
    let biggest=0, bounds;
    for(let y=0;y<H;y++)for(let x=0;x<W;x++){
      const j=4*(y*step*w+x*step);
      mask[y*W+x]=green(data[j],data[j+1],data[j+2]);
    }
    for(let i=0;i<mask.length;i++){
      if(!mask[i]) continue;
      let start=0,end=1, l=W,r=0,t=H,b=0;
      queue[0]=i;mask[i]=0;
      while(start<end){
        const p=queue[start++], x=p%W, y=(p/W)|0;
        l=Math.min(l,x); r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);
        for(const j of [p-W,p+W,p-1,p+1])if(mask[j]){mask[j]=0;queue[end++]=j;}
      }
      if(end>biggest){biggest=end;bounds=[l*step,t*step,r*step,b*step];}
    }
    if(biggest<W*H*.055) return null;
    const [l,t,r,b]=bounds, bw=r-l,bh=b-t;
    if(bw<190 || bh<145 || bw/bh<.80 || bw/bh>2.5) return null;
    const at=(x,y)=>data[4*(y*w+x)+1];
    function edge(x,y,dx,dy,span,offset) {
      let count=0;
      for(let i=0;i<span;i++,x+=dx,y+=dy){
        const k=4*(y*w+x);
        if(!green(data[k],data[k+1],data[k+2])) {count=0;continue;}
        if(++count<3) continue;
        x-=2*dx;y-=2*dy;
        // Cushion lips are detected by the change of light at their inner edge.
        const depth=Math.round(offset);
        let pos=depth, high=0;
        for(let u=Math.round(depth*.50);u<=depth*1.45;u++){
          const diff=at(x+dx*(u+2),y+dy*(u+2))-at(x+dx*(u-2),y+dy*(u-2));
          const score=diff-Math.abs(u-depth)*1.1;
          if(score>high){high=score;pos=u;}
        }
        return dx?x+pos*dx:y+pos*dy;
      }
      return null;
    }
    const sides=[[],[],[],[]];
    for(let y=Math.ceil(t+.09*bh);y<b-.09*bh;y+=4){
      const L=edge(l,y,1,0,bw*.4,bw*.027),R=edge(r,y,-1,0,bw*.4,bw*.027);
      if(L!=null)sides[0].push([y,L]);
      if(R!=null)sides[1].push([y,R]);
    }
    for(let x=Math.ceil(l+.27*bw);x<r-.27*bw;x+=4){
      const T=edge(x,t,0,1,bh*.4,bh*.034),B=edge(x,b,0,-1,bh*.4,bh*.022);
      if(T!=null)sides[2].push([x,T]);
      if(B!=null)sides[3].push([x,B]);
    }
    const [L,R,T,B]=sides.map(a=>fit(a,Math.max(3,bw*.007)));
    if(!L||!R||!T||!B || Math.max(Math.abs(T[0]),Math.abs(B[0]))>.12) return null;
    function cross([m,c],[k,d]){
      const x=(m*d+c)/(1-m*k);
      return [x,k*x+d];
    }
    const q=[cross(L,T),cross(R,T),cross(R,B),cross(L,B)];
    const taper=distance(q[0],q[1])/distance(q[2],q[3]);
    if(!valid(q,w,h)|| taper<.48||taper>1.04||L[0]>.05||R[0]<-.05||Math.abs(L[0]+R[0])>.18) return null;
    if(distance(q[0],q[1])<bw*.40||distance(q[2],q[3])<bw*.70) return null;
    return q;
  }
  // Validate a manually locked camera independently of auto-detection.
  function matches(frame,q) {
    const {width:w,height:h,data}=frame,map=projective(q);
    const cloth=(u,v)=>{
      const [x,y]=map.at(u,v);
      if(x<0||y<0||x>w-1||y>h-1)return false;
      const k=4*(Math.round(y)*w+Math.round(x));
      return green(data[k],data[k+1],data[k+2]);
    };
    let inside=0,outside=0;
    for(let i=1;i<=12;i++){
      const f=i/13;
      for(let j=1;j<=10;j++)if(cloth(f,j/11))inside++;
      for(const [u,v] of [[-.075,f],[1.075,f],[f,-.09],[f,1.07]])if(cloth(u,v))outside++;
    }
    return inside>=104 && outside<18;
  }
  function colour(r,g,b) {
    if(r>155 && g>165 && b>145 && Math.max(r,g,b)-Math.min(r,g,b)<75)return 1;
    if(r>115 && g>85 && b<g*.73 && r>g*.95)return 3;
    if(r>155 && b>68 && b>g*1.07 && r>g*1.22)return 7;
    if(r>49&&r<165&&r>1.33*g&&g>r*.23&&g>b*1.13)return 5;
    if(r>72 && r>1.48*g && r>1.4*b){
      if(r<166 && g>r*.24 && g>b*1.25)return 5;
      return 2;
    }
    if(b>65 && b>g*1.2 && b>r*1.25)return 6;
    if(g>61 && g>r*1.5 && b>g*.54 && b>r*1.15 && g>b*.96)return 4;
    if(Math.max(r,g,b)<46)return 8;
    return 0;
  }
  const names=['','white','red','yellow','green','brown','blue','pink','black'];
  function balls(frame,q,extras=[]) {
    const {width:w,height:h}=frame,map=projective(q);
    let data=frame.data;
    const classes=new Uint8Array(w*h);
    const left=Math.max(1,Math.floor(Math.min(...q.map(p=>p[0]))));
    const right=Math.min(w-2,Math.ceil(Math.max(...q.map(p=>p[0]))));
    const top=Math.max(1,Math.floor(Math.min(...q.map(p=>p[1]))));
    const bottom=Math.min(h-2,Math.ceil(Math.max(...q.map(p=>p[1]))));
    // Estimate exposure from the brightest cloth-interior highlights, not
    // the white TV graphics. This preserves recognition in dim broadcasts.
    const hist=new Uint32Array(256);
    let sampleCount=0;
    for(let j=1;j<180;j++)for(let i=1;i<180;i++){
      const [x,y]=map.at(i/180,j/180),z=4*(Math.round(y)*w+Math.round(x));
      hist[Math.max(data[z],data[z+1],data[z+2])]++;sampleCount++;
    }
    let bright=255,remaining=sampleCount*.00065;
    while(bright>0&&remaining>hist[bright])remaining-=hist[bright--];
    if(bright<235&&bright>110){
      const gain=Math.min(1.65,250/bright);
      const lut=Uint8ClampedArray.from({length:256},(_,i)=>i*gain);
      const raw=data;data=new Uint8ClampedArray(raw.length);
      for(let y=top;y<=bottom;y++)for(let k=(y*w+left)*4;k<=(y*w+right)*4;k+=4){
        data[k]=lut[raw[k]];data[k+1]=lut[raw[k+1]];data[k+2]=lut[raw[k+2]];
      }
    }
    for(let y=top;y<=bottom;y++) for(let x=left;x<=right;x++){
      const j=y*w+x,k=j*4;
      classes[j]=colour(data[k],data[k+1],data[k+2]);
    }
    const spots=[],counts=new Int16Array(9);
    for(let y=top;y<=bottom;y+=2){
      const v=map.uv(w/2,y)[1];
      const width=distance(map.at(0,v),map.at(1,v));
      const radius=width*26.25/1778;
      const offsets=[],rim=[];
      for(let i=0;i<16;i++){
        const a=i*Math.PI/8;
        const idx=t=>Math.round(Math.sin(a)*radius*t)*w+Math.round(Math.cos(a)*radius*t);
        offsets.push(idx(.43),idx(.78));rim.push(idx(1.24));
      }
      for(let x=left;x<=right;x+=2){
        const index=y*w+x, id=classes[index];
        if(!id)continue;
        const [u,v]=map.uv(x,y+radius*.57);
        if(u<.008||u>.992||v<.004||v>.996)continue;
        counts.fill(0);
        for(const delta of offsets) counts[classes[index+delta]||0]++;
        let kind=id;
        for(let k=1;k<=8;k++)if(counts[k]>counts[kind])kind=k;
        if(counts[7]>=9 && counts[7]+counts[2]>=17)kind=7;
        if(counts[5]>=7 && counts[5]+counts[2]>=17)kind=5;
        const hits=counts[kind]+((kind===5||kind===7)?counts[2]:0);
        if(hits<(kind===4?14:17))continue;
        let outside=0,clear=0;
        for(const delta of rim){
          if(classes[index+delta]===kind) outside++;
          if(classes[index+delta]===0)clear++;
        }
        const score=hits-outside*.88+clear*.29;
        if(score<(kind===2?17:19) || (kind===8 && (clear<7||u<.026||u>.974||v<.02||v>.98)))continue;
        spots.push({kind,x,y,radius,score});
      }
    }
    // Specular peaks resolve adjacent reds whose silhouettes merge in perspective.
    // Match the red area around each peak before accepting it as a ball.
    for(let y=top;y<=bottom;y++){
      for(let x=left;x<=right;x++){
        const index=y*w+x;
        if(classes[index]!==1)continue;
        let n=0, sx=0, sy=0;
        const peak=[index];
        classes[index]=0;
        while(peak.length){
          const j=peak.pop();
          n++;sx+=j%w;sy+=Math.floor(j/w);
          for(const k of [j-1,j+1,j-w,j+w]){
            if(classes[k]===1){classes[k]=0;peak.push(k);}
          }
        }
        const cx=sx/n,cy=sy/n;
        const [u,v]=map.uv(cx,cy);
        if(u<=0||u>=1||v<=0||v>=1)continue;
        const radius=distance(map.at(0,v),map.at(1,v))*26.25/1778;
        if(n>radius*radius*.34 || n<2)continue;
        const by=cy+radius*.52;
        let red=0,pink=0,brown=0;
        for(let i=0;i<24;i++){
          const ang=i*Math.PI/12;
          const c=classes[Math.round(by+radius*.69*Math.sin(ang))*w+Math.round(cx+radius*.69*Math.cos(ang))];
          if(c===2)red++;
          if(c===7)pink++;
          if(c===5)brown++;
        }
        if(red>=13&&pink<4&&brown<4)spots.push({kind:2,x:cx,y:by,radius,score:37+red/10,peak:true});
      }
    }
    // Examine chroma in the interior rather than the cloth-tinted rim or
    // the specular reflection. Assign the unique warm colours globally.
    function warm(p){
      const r=p.radius;
      let brown=0,pink=0,red=0,n=0;
      for(let j=-4;j<=5;j++)for(let i=-5;i<=5;i++){
        if(i*i+j*j>28)continue;
        const k=4*(Math.round(p.y+r*j/8)*w+Math.round(p.x+r*i/8));
        const R=data[k],G=data[k+1],B=data[k+2];
        if(R<60||G>R*.82||B>R*1.08)continue;
        n++;
        if(G>=R*.225&&G>B*1.25&&G-B>10&&R<225)brown++;
        if(R>138&&B>R*.16&&G>R*.10&&B>G*.75&&G<R*.62)pink++;
        if(G<R*.14&&B<R*.175)red++;
      }
      p.brown=(brown-.62*red)/Math.max(48,n);
      p.pink=(pink-.46*red)/Math.max(48,n);
    }
    // Look for small cyan/blue discs missed by the initial colour mask.
    // Compare to a ring of nearby cloth, adapting to green lighting.
    const alt=[];
    for(let y=top;y<=bottom;y+=2){
      const v=map.uv(w/2,y)[1],radius=distance(map.at(0,v),map.at(1,v))*26.25/1778;
      const ring=[.62,1.42].map(scale=>Array.from({length:16},(_,i)=>
        4*(Math.round(radius*scale*Math.sin(i*Math.PI/8))*w+Math.round(radius*scale*Math.cos(i*Math.PI/8)))));
      for(let x=left;x<=right;x+=2){
        const k=4*(y*w+x),R=data[k],G=data[k+1],B=data[k+2];
        if(B<42||B<1.15*R||B<G*.39)continue;
        const [u,v]=map.uv(x,y+radius*.60);
        if(u<.009||u>.991||v<.006||v>.994)continue;
        let cloth=0,delta=0,bright=0,blue=0,greenish=0,inside=0;
        for(const off of ring[1]){
          const z=k+off,g=data[z+1],b=data[z+2];
          if(g>50&&g>data[z]*1.32&&g>b*1.16){cloth++;delta+=b-g;bright+=g;}
        }
        if(cloth<10)continue;
        delta/=cloth;bright/=cloth;
        if(B-G<delta+17&&G>bright-28)continue;
        for(const off of ring[0]){
          const z=k+off,r=data[z],g=data[z+1],b=data[z+2];
          if(b>52&&b>g*1.12&&b>r*1.24)blue++;
          if(g>39&&g>r*1.4&&b>r*1.09&&b>g*.36&&b<g*1.14&&(b-g>delta+18||(g<bright-29&&b-g>delta+10)))greenish++;
          if(b-g>delta+19)inside++;
        }
        if(blue<9&&(greenish<10||inside<9))continue;
        alt.push({kind:blue>=9?6:4,x,y,radius,score:Math.max(blue,greenish)+inside*.45+cloth*.29});
      }
    }
    spots.push(...alt);
    spots.sort((a,b)=>b.score-a.score);
    const clustered=[];
    for(const p of spots){
      if(clustered.some(c=>Math.hypot(c.x-p.x,c.y-p.y)<p.radius*(p.peak && c.peak ? .93 : 1.32)))continue;
      clustered.push(p);
      if(clustered.length>=64)break;
    }
    const warmSet=clustered.filter(p=>[2,5,7].includes(p.kind));
    for(const p of warmSet){warm(p);p.kind=2;}
    for(const [key,kind,threshold] of [['brown',5,.25],['pink',7,.22]]){
      const best=warmSet.filter(p=>p.kind===2).sort((a,b)=>b[key]-a[key])[0];
      if(best&&best[key]>=threshold)best.kind=kind;
    }
    const kept=[];
    for(const spot of clustered){
      const {kind,x,y,radius}=spot;

      const duplicate=kind!==2 ? kept.some(p=>p.kind===kind) : kept.filter(p=>p.kind===2).length>=15;
      const [u,v]=map.uv(x,y+radius*.60);
      const candidate={...spot,type:names[kind],u:clamp(u,.0148,.9852),v:clamp(v,.0074,.9926)};
      if(duplicate){
        if(spot.score>=23&&extras.length<8&&!extras.some(p=>Math.hypot(p.x-x,p.y-y)<radius*1.35))extras.push(candidate);
      }else kept.push(candidate);
    }
    for(let i=extras.length-1;i>=0;i--){
      const e=extras[i];
      if(kept.some(p=>Math.hypot(p.x-e.x,p.y-e.y)<e.radius*1.32))extras.splice(i,1);
    }
    // Refine the centre used for motion only, to avoid mistaking two
    // identical quantized detections on the 2px search grid for a stop.
    for(const p of kept){
      const rad=p.radius;
      let weight=0,sx=0,sy=0;
      for(let j=Math.floor(p.y-rad);j<=p.y+rad;j++)for(let i=Math.floor(p.x-rad);i<=p.x+rad;i++){
        const d2=((i-p.x)**2+(j-p.y)**2)/(rad*rad);
        if(d2>1.05)continue;
        const k=4*(j*w+i),r=data[k],g=data[k+1],b=data[k+2];
        const a=p.type==='green'?Math.max(0,b-.44*g):p.type==='black'?Math.max(0,82-Math.max(r,g,b)):
          p.type==='white'?Math.min(r,g,b):p.type==='blue'?Math.max(0,b-.78*g):Math.max(0,r-.6*g);
        weight+=a;sx+=i*a;sy+=j*a;
      }
      if(weight>1){
        const [u,v]=map.uv(sx/weight,sy/weight+rad*.60);
        p.fx=u;p.fy=v;
      }
    }
    return kept;
  }
  return {table,balls,projective,valid,distance,matches};
})();
