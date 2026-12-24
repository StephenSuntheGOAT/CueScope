'use strict';
globalThis.Broadcast=(()=>{
  // Visual glyph descriptors. No timestamps, scores or shot sequence are stored.
  const templates={"names":["111110111100000000000000000000000111000011001000110110001101110000110110001000110010001101100011011100001111100011001100110010011000110111100111111000110011001111100110001101111001111111111000110010001101100011011010010111100000001100100011011000110110111101111000000011001000110111001101100110011110000000000000000000001000000000000000000000","000000000000000000001000000100000000001101110110110100001100100110011011001111011101101111000011000001000110111011110111010011110000110000010001101110110101110100111100000011000100011011111101110111001111100000011001000110110111011001110011111000000010010001101101110110001000111110001100100110011011001100000000000000000000110000011000000000"],"digits":["00001100000111111110111000011111100001111110000111111000011111100001111110000111111000011111100001111110000111111000011101110011100011111100","00011111111111111111111111111100011111110001111111000111111100011111110001111111000111111100011111110001111111000111111100011111110001111111","00111110000111111110111000011111000001110000001110000001110000001110000011110000001111000001110000001110000000111000000011111111110111111111","00001100000111111110111000011101100001110000000111000000011100000011100000111110000000111100000001110000000111110000011111110011110011111110","00000011100000001110000000111001110011100110001110011000111011100011101111011110111111111100000011100000001110000000111000000011100000001110","01111111110111111110011000000011111111001111001110010000011100000001110000000111000000011100000001110000000111111000011101110011100011111100","00001100000111111110111000011111100001101110110000111111111011110011101110000111111000011111100001111110000111111000011101110011100011111100","01111111101111111111000000011000000011100000001110000001110000000111000000111000000011100000011110000001110000000111000000111000000111100000","00001100000111111110111000011011100001111110000111011100111001111111100111111110011000011111100001111110000111111000011101110011100011111100","00001100000111111110111000011111100001111110000111111000011111100001111111001111011111111100011101110000000111111000011101110011100011111100"]};
  function glyph(f,x0,x1,y0,y1,word=false){
    const {width:w,data:d}=f;
    const lit=(x,y)=>d[4*(w*y+x)+1]>147;
    let l=x1,r=x0,t=y1,b=y0,prev=-1;
    const boxes=[];
    for(let x=x0;x<x1;x++){
      let n=0;
      for(let y=y0;y<y1;y++)if(lit(x,y))n++;
      if(n>=2){
        if(!word&&prev>=0&&x>prev+1){boxes.push([l,r]);l=x;}
        l=Math.min(l,x);r=x;prev=x;
      }
    }
    if(prev<0)return [];
    boxes.push([l,r]);
    if(!word&&boxes.length===1&&r-l>(y1-y0)*1.02){
      const m=Math.floor((r+l)/2);
      boxes.splice(0,1,[l,m],[m+1,r]);
    }
    // A narrow numeral can touch its neighbour near the cap line.
    // Cut at a narrow valley only when the box exceeds one digit.
    if(!word&&boxes.length===1&&r-l>=(y1-y0)*.77){
      let min=Infinity,split=-1;
      for(let x=l+Math.ceil((r-l)*.32);x<r-(r-l)*.26;x++){
        let height=0;
        for(let y=y0;y<y1;y++)height+=Number(lit(x,y));
        const cost=height+.04*Math.abs(x-(l+r)/2);
        if(cost<min){min=cost;split=x;}
      }
      if(min<3.6)boxes.splice(0,1,[l,split],[split+1,r]);
    }
    return boxes.map(([l,r])=>{
      t=y1;b=y0;
      for(let y=y0;y<y1;y++)for(let x=l;x<=r;x++)if(lit(x,y)){t=Math.min(t,y);b=Math.max(b,y);}
      const W=word?38:10,H=word?9:14;
      let bits='';
      for(let i=0;i<H;i++)for(let j=0;j<W;j++)bits+=lit(l+Math.floor((j+.5)*(r-l+1)/W),t+Math.floor((i+.5)*(b-t+1)/H))?'1':'0';
      return bits;
    });
  }
  const diff=(a,b)=>{let n=0;for(let i=0;i<a.length;i++)if(a[i]!==b[i])n++;return n/a.length;};
  function hud(f,q){
    const {width:w,height:h,data:d}=f;
    const cx=(q[2][0]+q[3][0]+q[0][0]+q[1][0])/4;
    const foot=(q[2][1]+q[3][1])/2,s=(q[2][0]-q[3][0])/610;
    const red=(x,y)=>{const k=4*(w*y+x);return d[k]>88&&d[k]>d[k+1]*1.6&&d[k]>d[k+2]*1.55;};
    let first=-1,last=0;
    for(let y=Math.round(foot+9*s);y<Math.min(h,foot+75*s);y++){
      let n=0;
      for(let j=-320;j<=320;j+=10)if(red(Math.round(cx+s*j),y))n++;
      if(n>38){if(first<0||y-last>2)first=y;last=y;}
    }
    if(first<0||last-first<18*s||last-first>45*s)return null;
    const yy=Math.round((first+last)/2);
    let l=Math.max(0,Math.round(cx-363*s)),r=Math.min(w-1,Math.round(cx+363*s));
    while(l<cx&&!red(l,yy))l++;
    while(r>cx&&!red(r,yy))r--;
    if(r-l<632*s)return null;
    const scale=(r-l)/680,X=x=>Math.round((l+r)/2+scale*(x-639.5)),Y=y=>Math.round(yy+scale*(y-637));
    const scan=(a,b,word=false)=>glyph(f,X(a),X(b),Y(624),Y(651),word);
    const read=boxes=>{
      if(boxes.length<1||boxes.length>3)return null;
      let value=0;
      for(const bits of boxes){
        const scores=templates.digits.map((t,i)=>[diff(bits,t),i]).sort((a,b)=>a[0]-b[0]);
        if(scores[0][0]>.22||scores[1][0]-scores[0][0]<.018)return null;
        value=10*value+scores[0][1];
      }
      return value<=155?value:null;
    };
    function arrow(x){
      let n=0;
      for(let i=-4;i<=4;i++)for(let j=-5;j<=5;j++){
        const k=4*(w*Y(638+j)+X(x+i));
        if(d[k]>197&&d[k+1]>127&&d[k+2]<d[k+1]*.78)n++;
      }
      return n>24;
    }
    const names=[scan(345,430,true)[0],scan(848,942,true)[0]];
    const known=names.every((bits,i)=>bits&&diff(bits,templates.names[i])<.27);
    const a=arrow(320),b=arrow(960);
    const left=read(scan(484,569)),right=read(scan(711,795));
    if(left===null||right===null)return null;
    return {l:left,r:right,side:a!==b?(a?'left':'right'):null,left:known?'Judd Trump':null,right:known?'Kyren Wilson':null,local:true,known};
  }
  function discs(frame,q,V){
    const {data:d,width:w}=frame,map=V.projective(q);
    const xmin=Math.floor(Math.min(...q.map(p=>p[0]))),xmax=Math.ceil(Math.max(...q.map(p=>p[0])));
    const ymin=Math.floor(Math.min(...q.map(p=>p[1]))),ymax=Math.ceil(Math.max(...q.map(p=>p[1])));
    const pool=[];
    // Search for a specular reflection above a coloured body with a dark
    // contact shadow below. These three regions survive TV colour shifts.
    for(let y=ymin-10;y<=ymax;y++){
      const v0=map.uv((xmin+xmax)*.5,y)[1],radius=V.distance(map.at(0,v0),map.at(1,v0))*26.25/1778;
      const mid=[],low=[],hi=[],rim=[];
      for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
        const off=(x,y)=>4*(Math.round(x*radius)+w*Math.round(y*radius));
        mid.push(off(i*.22,j*.19+.08));
        hi.push(off(i*.20,j*.12-.58));
        low.push(off(i*.27,j*.1+.9));
        rim.push(off(i*.29,j*.11-1.37));
      }
      for(let x=xmin;x<=xmax;x++){
        const z=4*(w*y+x),R=d[z],G=d[z+1],B=d[z+2];
        if(G>R*1.65&&G>B*2.1&&G>116&&d[z-4*w*Math.round(radius*.56)+2]<108)continue;
        const [u,v]=map.uv(x,y+.62*radius);
        if(u<.008||u>.992||v<.003||v>.998)continue;
        let shine=0,high=0;
        for(const o of hi){
          const a=z+o;
          if(d[a+1]>137&&d[a]+d[a+2]>225||d[a+1]>205&&d[a+2]>142)shine++;
          if(d[a+1]+d[a+2]>385)high++;
        }
        if(shine<2&&high<3)continue;
        let dark=0,cloth=0,r=0,g=0,b=0;
        for(const o of low)if(d[z+o+1]<97)dark++;
        for(const o of rim)if(d[z+o+1]>d[z+o]*1.4&&d[z+o+1]>d[z+o+2]*1.35)cloth++;
        for(const o of mid){r+=d[z+o];g+=d[z+o+1];b+=d[z+o+2];}
        r/=25;g/=25;b/=25;
        let type='',strength=0;
        if(r>166&&g>174&&b>125&&Math.abs(g-r)<48&&high>=12&&dark>=4&&shine>=22){type='white';strength=(r+g+b)/22;}
        else if(r>145&&g>108&&b<g*.57&&r>g*.96&&dark>3){type='yellow';strength=(r-b)/10;}
        else if(r<92&&g>70&&b>91&&b>g*.87&&b>r*1.5&&high>=5&&dark>4){type='blue';strength=(b-g*.55)/4;}
        else if(g>98&&g>r*1.8&&b<g*.78&&high>=4&&dark>=6&&b>25&&cloth>12){type='green';strength=(b-r)/3;}
        else if(r<46&&g<52&&b<55&&dark>13&&high>=3){type='black';strength=(110-r-g-b)/4;}
        else if(r>75&&r>g*1.45&&r>b*1.3&&b<g*.74&&g>r*.27&&dark>6&&cloth>=11){type='brown';strength=(g-b)/2;}
        else if(r>126&&r>g*1.44&&b>57&&b>g*.92&&b>r*.31&&dark>7){type='pink';strength=b/4;}
        else if(r>76&&g<55&&r>g*3.1&&b<r*.52&&dark>6&&shine>2){type='red';strength=(r-g)/6;}
        if(!type)continue;
        if(type==='white'){
          // A glove is often brighter than the cue ball but spreads outside
          // a ball-sized disc. Also reject a dark sleeve crossing the rim.
          let pale=0,sleeve=0;
          for(let i=0;i<24;i++){
            const a=i*Math.PI/12,k=z+4*(Math.round(Math.cos(a)*1.45*radius)+w*Math.round(Math.sin(a)*1.45*radius));
            if(d[k]>161&&d[k+1]>152&&d[k+2]>110)pale++;
            if(Math.max(d[k],d[k+1],d[k+2])<65)sleeve++;
          }
          if(pale>1||sleeve>5)continue;
          let glove=0;
          for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++){
            if(i*i+j*j<4)continue;
            const k=z+4*(Math.round(radius*i)+w*Math.round(radius*j));
            if(d[k]>167&&d[k+1]>159&&d[k+2]>123)glove++;
          }
          if(glove>=3)continue;
        }
        const score=strength+Math.min(shine,14)*.9+Math.min(dark,16)*.95+cloth*.17;
        pool.push({u,v,x,y,radius,type,score,shine,dark,cloth});
      }
    }
    pool.sort((a,b)=>b.score-a.score);
    const found=[],types=new Set();
    for(const a of pool){
      if(types.has(a.type)&&a.type!=='red'||a.score<24||a.type==='red'&&found.filter(p=>p.type==='red').length>=15)continue;
      if(found.some(p=>Math.hypot(p.x-a.x,p.y-a.y)<a.radius*1.34))continue;
      found.push(a);types.add(a.type);
    }
    return found;
  }
  const cue=a=>a.find(b=>b.type==='white');
  const count=a=>a.filter(b=>b.type==='red').length;
  const distance=(b,c)=>Math.hypot(1778*(b.u-c.u),3569*(b.v-c.v));
  const changed=(a,b)=>a.l!==b.l||a.r!==b.r||a.side!==b.side;
  const steady=(a,b)=>{
    const unit=(a.radius+b.radius)*.5;
    return Math.hypot(a.x-b.x,a.y-b.y)<=.37*unit||distance(a,b)<12;
  };
  function inspect(a,b){
    const unmatched=b.filter(p=>!a.some(q=>distance(p,q)<36));
    return unmatched;
  }
  class Session{
    constructor(){this.lock=false;this.buffer=[];this.last=null;this.recent=null;}
    gap(){this.buffer=[];this.recent=null;}
    observe(balls,hud,now){
      const wait=reason=>({wait:reason});
      if(!hud||!hud.side||!cue(balls)){
        this.gap();return wait('Waiting for the table and turn marker');
      }
      this.lock=true;
      const prev=this.last;
      if(hud.known)this.names=[hud.left,hud.right];
      else if(this.names)[hud.left,hud.right]=this.names;
      if(prev&&!changed(prev.hud,hud)&&distance(cue(prev.balls),cue(balls))<31&&inspect(prev.balls,balls).length<2){
        this.gap();return {same:true};
      }
      if(prev&&(hud.l<prev.hud.l||hud.r<prev.hud.r)&&!(hud.l===0&&hud.r===0)){
        this.gap();return wait('Checking scoreboard');
      }
      const current={balls,hud,now};
      if(this.watch&&now-this.watch.now<600){
        const a=cue(balls),b=cue(this.watch.balls);
        if(Math.hypot(a.x-b.x,a.y-b.y)>2.4&&distance(a,b)>9)this.rollingUntil=now+560;
      }
      if(this.anchor&&now-this.anchor.now<440){
        const a=cue(balls),b=cue(this.anchor.balls);
        if(Math.hypot(a.x-b.x,a.y-b.y)>3&&distance(a,b)>10)this.rollingUntil=now+500;
      }
      if(!this.anchor||now-this.anchor.now>=250)this.anchor=current;
      this.watch=current;
      const windowMs=now<this.rollingUntil?310:115;
      this.buffer.push(current);
      while(this.buffer.length>3&&now-this.buffer[1].now>=windowMs)this.buffer.shift();
      if(this.buffer.length<3||now-this.buffer[0].now<windowMs-10)return wait('Comparing positions');
      for(const f of this.buffer.slice(0,-1)){
        if(!steady(cue(balls),cue(f.balls))||Math.hypot(cue(f.balls).x-cue(balls).x,cue(f.balls).y-cue(balls).y)>2.3&&distance(cue(f.balls),cue(balls))>7)return wait('Cue ball moving');
        const moving=balls.some(b=>!['red','white'].includes(b.type)&&f.balls.some(a=>a.type===b.type&&!steady(b,a)&&distance(b,a)>36));
        if(moving||(inspect(f.balls,balls).length&&inspect(balls,f.balls).length)||inspect(f.balls,balls).length>1||inspect(balls,f.balls).length>1)return wait('Balls moving');
      }
      if(changed(this.buffer.at(-2).hud,hud))return wait('Checking score');
      if(count(balls)&&['green','brown','pink','yellow','black','blue'].some(t=>!balls.some(b=>b.type===t)))return wait('Waiting for colours to be respotted or visible');
      if(prev){
        const moved=distance(cue(prev.balls),cue(balls))>=31;
        if(!moved&&(!inspect(balls,prev.balls).length||!changed(prev.hud,hud)))return {same:true};
        if(!changed(prev.hud,hud))return {preview:true,balls,wait:'Settled · Waiting for score'};
      }
      const dl=prev?hud.l-prev.hud.l:0,dr=prev?hud.r-prev.hud.r:0;
      const inc=dl+dr, n=count(balls);
      let reds=n,target=null,reason='',gap=false;
      if(hud.l===0&&hud.r===0&&n>=12){reds=15;target='red';reason='Opening estimate';}
      else if(prev&&prev.reds>0&&dl>=0&&dr>=0&&!((dl>0)&&(dr>0))){
        const same=prev.hud.side===hud.side;
        if(same&&inc===1){reds=prev.reds-1;target='colour';reason='Red potted';}
        else if(same&&prev.target==='colour'&&inc>=3&&inc<=8&&n===prev.reds-1&&prev.reds<=8&&this.buffer.every(f=>count(f.balls)===n)&&now-prev.now>19000){
          reds=prev.reds-1;target='colour';gap=true;reason='Possible missed colour and red';
        }
        else if(same&&inc>=2&&inc<=7&&prev.target!=='red'){
          const kind=['yellow','green','brown','blue','pink','black'][inc-2];
          const obj=balls.find(p=>p.type===kind);
          const spots=[[.338,.206],[.662,.206],[.5,.206],[.5,.5],[.5,.75],[.5,.91]];
          const [u,v]=spots[inc-2];
          if(obj&&distance(obj,{u,v})>100&&!balls.some(p=>p!==obj&&distance(p,{u,v})<78))return wait('Checking respot');
          reds=prev.reds;target='red';reason='Colour potted';
        }
        else if(!same&&inc===0){reds=prev.reds;target='red';reason='Turn change';}
        else if(same&&inc>=3&&inc<=8&&prev.target==='red'&&n<prev.reds){
          reds=prev.reds-1;gap=true;reason='Broadcast gap · Inferred from ball count';
        }else if(same&&inc>=3&&inc<=8&&prev.target==='colour'&&n<prev.reds){
          reds=prev.reds-1;gap=true;reason='Broadcast gap · Inferred from ball count';
        }else gap=true;
        if(Math.abs(reds-n)>2)return wait('Waiting for the pack to clear');
      }
      let nKeep=reds;
      if(reds>0&&n>reds)balls=balls.filter(p=>p.type!=='red'||--nKeep>=0);
      this.last={balls,hud,reds,target,reason,now};this.buffer=[];
      return {commit:true,balls,hud,reds,target,reason,gap};
    }
  }
  // Compare both lighting models by completeness, independent of overlay or names.
  function detect(frame,q,V,extras,preferSpecular=false){
    const a=preferSpecular?discs(frame,q,V):V.balls(frame,q,extras);
    const rank=b=>new Set(b.filter(p=>p.type!=='red').map(p=>p.type)).size+Number(!!cue(b))*3;
    if(rank(a)===10||(!count(a)&&cue(a)&&a.length<=7))return a;
    const other=[],b=preferSpecular?V.balls(frame,q,other):discs(frame,q,V);
    if(rank(b)<=rank(a)||count(b)+3<count(a))return a;
    extras.splice(0,extras.length,...other);return b;
  }
  return {glyph,hud,discs,detect,Session};
})();
