'use strict';
const setBuilders=(()=>{

// Printed paper is mapped onto a physical face. It shares the depth buffer with every prop.
const stockCache=new Map();
function stock(id,w,h,paint){
  if(typeof document==='undefined')return null;
  if(stockCache.has(id))return stockCache.get(id);
  const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
  const g=canvas.getContext('2d',{willReadFrequently:true});
  paint(g,w,h);
  const tex={w,h,data:new Uint32Array(g.getImageData(0,0,w,h).data.buffer)};
  stockCache.set(id,tex);return tex;
}
function printFace(r,x,y,z,w,h,base,ink){
  r.face([[x-w/2,y-h/2,z],[x+w/2,y-h/2,z],[x+w/2,y+h/2,z],[x-w/2,y+h/2,z]],base);
  r.parts.at(-1).print=ink;
}
function noise(i){const n=Math.sin(i*127.13+71.93)*43758.5453;return n-Math.floor(n);}
function fill(g,color,x,y,w,h){g.fillStyle=color;g.fillRect(x,y,w,h);}
function cut(g,points,color){g.fillStyle=color;g.beginPath();points.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();g.fill();}
function surface(kind,base,accent){
  return stock([kind,base,accent].join('/'),360,192,(g,w,h)=>{
    fill(g,base,0,0,w,h);
    if(kind==='brick'||kind==='stone'){
      const rows=kind==='stone'?18:10,unit=w/(kind==='stone'?14:6),dh=h/rows;
      for(let j=0;j<rows;j++)for(let i=-1;i<=w/unit;i++){
        const x=(i+(j%2)*.5)*unit,y=j*dh,k=(i+2)*37+j*131;
        g.globalAlpha=.26+noise(k)*.58;
        cut(g,[[x+1,y+2],[x+unit-2,y+1],[x+unit-1,y+dh-4],[x+unit-3,y+dh-1],[x+2,y+dh-2]],accent);
        g.globalAlpha=.13;fill(g,'#fff1bc',x+3,y+2,unit-8,1.4);
      }
    }else if(kind==='wood'){
      for(let i=0;i<95;i++){
        const x=noise(i)*w,y=noise(i+233)*h;
        g.globalAlpha=.12+noise(i+130)*.26;
        cut(g,[[x-50,y],[x+18,y-1.3],[x+65,y+noise(i)*2],[x+12,y+.6]],accent);
      }
      for(let j=1;j<4;j++){g.globalAlpha=.45;fill(g,accent,0,j*48,w,1.3);}
    }else if(kind==='cloth'){
      for(let i=0;i<w;i+=8){g.globalAlpha=i%40?.25:.60;fill(g,accent,i,0,i%40?1:4,h);}
      for(let i=0;i<h;i+=8){g.globalAlpha=i%32?.20:.55;fill(g,'#a2a19b',0,i,w,i%32?1:3);}
    }else if(kind==='slate'){
      for(let j=0;j<6;j++)for(let i=-1;i<9;i++){
        const x=i*46+(j%2)*23,y=j*32;g.globalAlpha=.3+.6*noise(i+23*j);
        cut(g,[[x,y],[x+45,y],[x+44,y+27],[x+39,y+31],[x+2,y+30]],accent);
      }
    }
    g.globalAlpha=1;
  });
}
function framed(r,x,y,z,w,h,wood,back,ink){
  r.box(x,y,z,w+.10,h+.10,.09,wood);r.box(x,y,z+.051,w+.024,h+.024,.024,'#c2a57b');
  printFace(r,x,y,z+.067,w,h,back,ink);
}
function lettering(main,sub,bg,fg){
  return stock([main,sub,bg,fg].join('·'),576,192,(g,w,h)=>{
    fill(g,bg,0,0,w,h);g.strokeStyle=fg;g.lineWidth=2;g.strokeRect(8,8,w-16,h-16);
    g.textAlign='center';g.textBaseline='middle';g.fillStyle=fg;
    g.font='bold '+(main.length<4?130:main.length<7?88:56)+'px Georgia, "Songti SC", serif';
    g.fillText(main,w/2,sub?77:99,w-34);
    if(sub){g.font='23px Georgia, serif';g.fillText(sub,w/2,151,w-35);}
  });
}
function rod(r,a,b,radius,col,sides=7){
  const axis=normalized(minus(b,a)),u=normalized(cross(axis,Math.abs(axis[1])>.91?[1,0,0]:[0,1,0])),v=cross(axis,u);
  const ring=p=>Array.from({length:sides},(_,i)=>p.map((n,k)=>n+radius*(u[k]*Math.cos(i*2*Math.PI/sides)+v[k]*Math.sin(i*2*Math.PI/sides))));
  const low=ring(a),high=ring(b);r.face(high,col,1.04);r.face(low,col,.86);
  for(let i=0;i<sides;i++){let j=(i+1)%sides;r.face([low[i],low[j],high[j],high[i]],col,.82+.20*(1+Math.cos(i*2*Math.PI/sides)));}
}
function molding(r,x,y,z,w,h,c){
  for(const sign of [-1,1]){
    r.box(x+sign*w/2,y,z,.042,h,.046,c);r.box(x,y+sign*h/2,z,w+.04,.043,.046,c);
  }
}
function floorBoards(r,w,d,base,accent){
  r.add('floor',[0,.022,0],()=>{
    for(let i=0;i<Math.ceil(w/.38);i++)for(let j=-1;j<Math.ceil(d/2.7);j++){
      const x=-w/2+i*.38,z=-d/2+(j+((i*7)%3)/3)*2.7;
      const y=.001,light=.89+noise(i*29+j)*.17;
      r.face([[x,y,z],[x+.374,y,z],[x+.374,y,z+2.68],[x,y,z+2.68]],base,light);
      for(let k=0;k<3;k++){
        const xx=x+.04+noise(i*5+j+k)*.29,zz=z+.16+noise(i+7*k)*.6;
        r.face([[xx,y+.001,zz],[xx+.005,y+.001,zz+.2],[xx-.003,y+.001,zz+1.1]],accent,light);
      }
    }
  });
}
function lantern(r,x,y,z,scale=1){
  const s=scale; r.cylinder(x,y-.28*s,z,.105*s,.05*s,'#6a5334');
  r.cylinder(x,y-.23*s,z,.14*s,.34*s,'#ffe7a7',8);r.cylinder(x,y+.11*s,z,.18*s,.055*s,'#a48b53',8);
  r.cylinder(x,y+.165*s,z,.10*s,.08*s,'#8b7043');
  for(let i=0;i<4;i++){const a=i*Math.PI/2+.7;
    r.cylinder(x+.137*s*Math.cos(a),y-.22*s,z+.137*s*Math.sin(a),.012*s,.35*s,'#9a7950',5);}
}
function landscape(night=false){
  return stock('highlands-'+night,720,400,(g,w,h)=>{
    const sky=g.createLinearGradient(0,0,0,h);sky.addColorStop(0,night?'#263347':'#829ba6');sky.addColorStop(.68,night?'#66747b':'#efd6ab');fill(g,sky,0,0,w,h);
    if(night){g.fillStyle='#efe3a9';g.beginPath();g.arc(185,88,26,0,7);g.fill();for(let i=0;i<40;i++)fill(g,'#b9c6b6',noise(i)*w,noise(i+80)*167,2,2);}
    for(let j=0;j<4;j++){
      const y=197+j*35,points=[[0,h]];for(let x=-10;x<w+32;x+=25)points.push([x,y+28*Math.sin(x/88+j)+noise(x+j)*16]);points.push([w,h]);
      cut(g,points,(night?['#646d79','#515f69','#3f505a','#344751']:['#acb6b0','#96a79e','#809588','#667e70'])[j]);
      if(j===1&&!night){
        for(const [x,ht,wd] of [[424,63,15],[442,82,13],[462,60,17],[482,46,12],[501,50,15],[521,36,10]]){
          fill(g,'#757f80',x,221-ht*.69,wd,ht);cut(g,[[x-2,221-ht*.69],[x+wd/2,211-ht],[x+wd+2,221-ht*.69]],'#65737b');
        }fill(g,'#798483',430,207,100,31);cut(g,[[373,267],[425,224],[457,215],[512,222],[569,247],[574,270]],'#7d8c82');
      }
    }
    cut(g,[[0,286],[162,270],[368,293],[478,280],[720,299],[720,321],[393,310],[178,336],[0,317]],night?'#677f81':'#acbdaf');
    for(let i=0;i<63;i++){const x=noise(i+334)*w,y=335+noise(i+441)*95,ht=14+noise(i)*56;cut(g,[[x,y-ht],[x+ht*.24,y],[x-ht*.26,y]],night?'#273d40':'#516f61');}
  });
}
function finishOffice(r){
  floorBoards(r,13,13,'#ba9877','#997d60');
  r.add('poster',[.03,2.17,-3.92],()=>{
    const art=stock('office-print',190,240,(g,w,h)=>{
      fill(g,'#eee2c7',0,0,w,h);cut(g,[[8,201],[61,37],[91,22],[70,151],[132,73],[183,56],[166,218],[15,225]],'#d9c5a2');
      cut(g,[[47,192],[61,131],[75,117],[70,87],[91,102],[115,69],[108,107],[120,134],[150,161],[139,181],[120,164],[120,220],[51,223]],'#a59072');
      cut(g,[[82,102],[90,71],[102,66],[95,36],[111,64],[133,48],[118,76],[111,98],[100,106]],'#beab8e');
      for(let i=0;i<5;i++)fill(g,'#ad9774',18,18+i*5,36-i*4,1);});
    framed(r,0,0,0,1.04,1.37,'#494745','#e8dab9',art);
  });
  r.add('plant',[.02,0,-3.05],()=>{
    r.cylinder(0,0,0,.28,.39,'#926b50');r.cylinder(0,.34,0,.31,.12,'#b48961');
    for(let j=0;j<4;j++){
      const x=(j-1.5)*.10,y=1.32+noise(j)*.42,z=(j%2)*.16;
      rod(r,[0,.4,0],[x,y,z],.019,'#706349');
      for(let i=0;i<10;i++){
        const a=i*2.4+j,dx=Math.cos(a),dz=Math.sin(a),reach=.3+noise(i+j)*.24;
        const mid=[x+dx*.22,y+.16,z+dz*.22],tip=[x+dx*reach,y-.19+noise(i)*.20,z+dz*reach];
        const edge=[mid[0]+dz*.05,mid[1]+.014,mid[2]-dx*.05];
        r.face([[x,y,z],mid,tip,edge],i%2?'#617f55':'#8f9d68');
        r.face([[x,y,z],[mid[0]-dz*.043,mid[1],mid[2]+dx*.043],tip,mid],'#537656');
      }
    }
  });
  r.add('desk',r.objects.desk,()=>{
    r.box(.94,.46,0,.85,.70,1.19,'#835f46');
    for(let i=0;i<3;i++){r.box(.94,.23+i*.22,.61,.79,.19,.055,'#a8815a');r.box(.94,.25+i*.22,.66,.19,.034,.042,'#cead71');}
    r.box(0,.964,0,1.48,.015,.73,'#626e65');
  });
  r.add('chair',[.12,0,.21],()=>{r.cylinder(0,.04,0,.31,.05,'#5b6058');r.cylinder(0,.08,0,.055,.46,'#676c62');r.box(0,.54,0,.67,.11,.58,'#576368');r.box(0,.87,-.25,.66,.59,.10,'#627077');molding(r,0,.88,-.18,.57,.44,'#737d7e');});
  r.add('lamp',r.objects.lamp,()=>{
    const joints=[[-.02,.06,0],[.16,.72,-.03],[-.25,.85,-.02]];
    for(let i=0;i<2;i++)for(const dz of [-.028,.028])rod(r,joints[i].map((n,k)=>k===2?n+dz:n),joints[i+1].map((n,k)=>k===2?n+dz:n),.017,'#52605b');
    r.cylinder(-.25,.76,-.02,.15,.088,'#435652',10);
  });
}
function buildCarriage(r){
  const trim='#674433',brass='#b29862';
  r.clear='#776456';floorBoards(r,4,7,'#927454','#695545');
  r.add('walls',[0,0,-2.64],()=>{
    r.box(0,1.55,0,4.45,3.1,.14,'#9c7456');
    for(const side of [-1,1]){
      r.box(side*2.15,1.50,2.46,.15,3.0,5.0,'#936c4d');
      for(let z=.15;z<4.7;z+=.85){
        r.box(side*2.05,1.63,z,.075,2.54,.083,trim);
        r.box(side*2.03,2.24,z+.43,.07,.09,.80,'#c19d70');
      }
    }
    for(const y of [.12,.84,2.42,2.68])r.box(0,y,.09,4.27,.092,.12,trim);
    for(let x=-1.96;x<2.1;x+=.32)r.box(x,.42,.09,.021,.67,.024,'#74533e');
  });
  r.add('ceiling',[0,0,0],()=>{
    for(let i=-4;i<4;i++){
      const x=i*.55,y=2.95-.055*x*x,n=x+.55;
      r.face([[x,y,-2.62],[n,2.95-.055*n*n,-2.62],[n,2.95-.055*n*n,3],[x,y,3]],i%2?'#d7c7ab':'#dfcfb2');
    }
  });
  r.add('window',[0,0,-2.48],()=>{
    framed(r,0,1.62,0,1.90,1.34,'#533c31','#b6c6b0',landscape());
    molding(r,0,1.62,.084,1.77,1.21,'#b49365');
    r.box(0,2.01,.10,1.80,.037,.04,brass);r.box(0,.90,.1,2.12,.09,.22,trim);
    for(const side of [-1,1]){
      for(let i=0;i<5;i++)r.box(side*(1.0+i*.057),1.64,.14+(i%2)*.034,.078,1.55,.07,i%2?'#8a6254':'#af8067');
      r.box(side*1.10,1.48,.22,.29,.057,.06,brass);
    }
  });
  const tweed=surface('cloth','#41535a','#747e83');
  for(const [side,id] of [[-1,'seat'],[1,'sideSeat']]){
    r.add(id,[side*1.53,0,-.50],()=>{
      r.box(0,.29,0,2.93,.44,.71,'#604737');
      for(let i=0;i<3;i++){
        const x=(i-1)*.95;
        r.box(x,.53,0,.94,.20,.77,'#52636a');printFace(r,x,.53,.389,.92,.18,'#4b6067',tweed);
        r.box(x,1,-.35,.95,.82,.17,'#48575d');printFace(r,x,1,-.258,.925,.80,'#42545b',tweed);
        for(const xx of [-.25,.23])r.box(x+xx,1.02,-.249,.038,.035,.018,'#35484c');
        r.box(x,1.41,-.34,.94,.034,.16,'#a09880');
      }
      for(const x of [-1.49,1.49]){r.box(x,.71,0,.12,.28,.79,trim);r.box(x,.87,0,.15,.075,.80,'#946d4d');}
    },-side*Math.PI/2);
  }
  r.add('rack',[0,2.32,-.48],()=>{
    for(const side of [-1,1]){
      for(let j=0;j<6;j++)rod(r,[side*(1.47+j*.082),0,-1.58],[side*(1.47+j*.082),0,1.55],.013,brass,5);
      for(let j=-1.5;j<=1.6;j+=.16)r.box(side*1.71,.001,j,.51,.024,.020,'#88764f');
      for(const z of [-1.48,0,1.48]){rod(r,[side*1.47,-.015,z],[side*2.04,-.31,z],.026,brass);r.box(side*1.74,.07,z,.60,.036,.054,brass);}
      rod(r,[side*1.46,.10,-1.6],[side*1.46,.10,1.6],.023,brass);
    }
  });
  r.add('luggage',[-1.70,2.35,-.94],()=>{
    for(let i=0;i<2;i++){let z=i*.84;r.box(0,.16,z,.46,.31,.75,i?'#747565':'#83553c');
      for(const dz of [-.25,.25]){r.box(0,.321,z+dz,.47,.017,.045,brass);r.box(.236,.16,z+dz,.018,.31,.045,'#b18e60');}}
  });
  r.add('lamps',[0,0,-2.33],()=>{for(const x of [-1.59,1.59]){r.box(x,2.22,0,.19,.27,.11,brass);lantern(r,x,2.29,.11,.66);}});
  r.table('desk',[0,0,-2.12],.70,.40,.73);
}
function arch(r,cx,y,cz,rad,width,depth,col){
  for(let i=0;i<16;i++){
    const a=Math.PI*i/16,b=Math.PI*(i+1)/16;
    const ring=(t,rr,z)=>[cx+rr*Math.cos(t),y+rr*Math.sin(t),cz+z];
    const panel=[ring(a,rad,0),ring(b,rad,0),ring(b,rad+width,0),ring(a,rad+width,0)];
    r.face(panel,col,1-(i%2)*.045);r.face([ring(a,rad,0),ring(b,rad,0),ring(b,rad,-depth),ring(a,rad,-depth)],col,.74);
  }
}
function buildTerminus(r,magic){
  r.parts=r.parts.filter(part=>part.group!=='floor');
  r.clear='#acc0bd';const iron='#455851';
  r.add('platform',[0,0,0],()=>{
    r.box(-2.8,-.20,-4,8,.48,29,'#968f7f');
    for(let j=0;j<17;j++)for(let i=0;i<8;i++){
      const x=-6.8+i+.48,z=8-j*1.6;
      r.box(x,.047,z,.987,.013,1.58,['#b5ad99','#bab19d','#ada894'][(j*5+i)%3]);
    }
    r.box(1.02,.065,-4,.17,.024,28,'#dfc9a1');
    for(let z=-18;z<9;z+=.63)r.box(2.95,-.55,z,2.08,.12,.24,'#685b50');
    for(const x of [2.23,3.66])r.box(x,-.45,-4,.09,.17,29,'#77786e');
  });
  r.add('roof',[0,0,0],()=>{
    for(let k=0;k<15;k++){
      const a=k*Math.PI/15,b=(k+1)*Math.PI/15;
      const pt=(t,z)=>[8.3*Math.cos(t),4.5+2.97*Math.sin(t),z];
      r.face([pt(a,8),pt(b,8),pt(b,-24),pt(a,-24)],k%3?'#ccd9ce':'#b3c3bd');
      rod(r,pt(a,8),pt(a,-24),.043,iron,5);
      for(let z=-22;z<=8;z+=3.4)rod(r,pt(a,z),pt(b,z),.069,iron,6);
    }
    for(let z=-21;z<=8;z+=3.4){
      rod(r,[-8,4.60,z],[8,4.6,z],.058,iron);
      for(let j=-4;j<4;j++){const x=j*2;rod(r,[x,4.61,z],[x+1,5.40,z],.026,iron);rod(r,[x+1,5.40,z],[x+2,4.61,z],.026,iron);}
    }
  });
  r.add('arcade',[-4.8,0,-14],()=>{
    for(let j=0;j<7;j++){
      const z=j*3.5;r.box(-1.54,1.6,z,.68,3.2,.72,'#998168');
      r.box(-1.54,3.14,z,.84,.21,.86,'#b39b78');
      rod(r,[-1.54,3.3,z],[-1.54,4.6,z+1.55],.10,iron);rod(r,[-1.54,3.3,z],[-1.54,4.6,z-1.55],.10,iron);
    }
    r.box(4.8,2.27,-3.70,17,4.55,.35,'#a58b70');
    for(let x=-2;x<14;x+=3.4){
      r.box(x,1.42,-3.48,2.76,2.84,.10,'#737a73');
      arch(r,x,2.34,-3.39,1.35,.22,.22,'#c0a287');
      for(let k=-2;k<=2;k++)r.box(x+k*.46,2,-3.36,.04,2.0,.055,iron);
    }
  });
  r.add('outerWall',[7.45,0,-5],()=>{
    r.box(0,2.41,0,.22,5.5,29,'#998d76');
    for(let j=-4;j<=4;j++){
      const z=j*3.13;r.box(-.14,2.05,z,.12,3.70,2.78,'#84938e');
      for(let k=-2;k<=2;k++)r.box(-.22,2.07,z+k*.49,.04,3.66,.038,'#65746f');
      r.box(-.22,2.15,z,.05,.052,2.8,'#64736c');r.box(-.2,3.94,z,.12,.13,3.02,'#bfae8c');
    }
    r.box(-.14,.35,0,.19,.63,29,'#8b816a');
  });
  r.add('trackbed',[0,-.62,-4],()=>r.box(0,0,0,27,.11,38,'#67655a'));
  r.add('clock',[-3.92,3.29,-1.60],()=>{
    rod(r,[0,.39,0],[0,1.61,0],.027,iron);
    rod(r,[0,0,-.07],[0,0,.07],.41,'#545749',28);
    const dial=stock('rail-clock',240,240,(g,w,h)=>{
      fill(g,'#565c50',0,0,w,h);g.fillStyle='#eee2c3';g.beginPath();g.arc(120,120,110,0,Math.PI*2);g.fill();
      g.translate(120,120);g.strokeStyle='#454c42';
      for(let i=0;i<60;i++){g.rotate(Math.PI/30);g.lineWidth=i%5?1:4;g.beginPath();g.moveTo(0,-99);g.lineTo(0,i%5?-95:-86);g.stroke();}
      g.lineWidth=5;g.beginPath();g.moveTo(-35,-52);g.lineTo(0,0);g.lineTo(69,-37);g.stroke();
    });
    printFace(r,0,0,.079,.57,.57,'#d9cdae',dial);
  });
  r.add('trolley',[-2.10,0,-2.81],()=>{
    for(const x of [-.26,.26]){
      rod(r,[x-.035,.15,0],[x+.035,.15,0],.115,iron,12);
      rod(r,[x,.20,.31],[x,.94,.34],.022,iron);
    }
    rod(r,[-.26,.94,.34],[.26,.94,.34],.025,iron);
    r.box(0,.23,-.08,.65,.064,.91,iron);
    r.box(0,.43,-.15,.58,.34,.71,'#92694b');r.box(0,.62,-.16,.55,.062,.70,'#775543');
    for(const x of [-.20,.20]){r.box(x,.65,-.16,.040,.014,.70,'#c4ab7a');r.box(x,.45,.212,.040,.37,.014,'#c4ab7a');}
  },.18);
  if(!magic){
    r.add('pillar',[.65,0,-1.9],()=>{
      const brick=surface('brick','#998c77','#715c47');
      r.box(0,2.02,0,1.24,4.04,1.35,'#907962');printFace(r,0,2.02,.681,1.24,4.04,'#96816a',brick);
      r.face([[-.625,.0,-.675],[-.625,.0,.675],[-.625,4.04,.675],[-.625,4.04,-.675]],'#8a745d');r.parts.at(-1).print=brick;
      for(const y of [.11,.32,3.68,3.91])r.box(0,y,0,1.38,.14,1.46,y<1?'#545c56':'#b9a17d');
      arch(r,1.80,3.5,.68,1.25,.24,1.4,'#a88b6b');
      r.box(3.15,1.47,0,.64,4.02,1.35,'#a78b6b');
      printFace(r,3.15,1.47,.683,.64,4.02,'#9a8269',brick);
      for(const [y,w] of [[-.47,.88],[.12,.77],[3.35,.82],[3.51,.89]])r.box(3.15,y,0,w,.16,1.49,'#95816a');
      r.box(2.09,5.19,.01,3.08,.18,1.48,'#aa9576');
      for(let i=0;i<16;i++){
        const a=Math.PI*i/16,b=Math.PI*(i+1)/16;
        const x=1.8+1.48*Math.cos(a),xx=1.8+1.48*Math.cos(b);
        r.face([[x,3.5+1.48*Math.sin(a),.66],[xx,3.5+1.48*Math.sin(b),.66],[xx,5.12,.66],[x,5.12,.66]],'#ac9373');
      }
    });
    for(const [id,x,n,z] of [['nine',-2.70,'9',-2.5],['ten',2.37,'10',-2.8]]){
      r.add(id,[x,2.88,z],()=>{r.box(0,.65,0,.025,1.36,.025,iron);framed(r,0,0,0,.75,.52,iron,'#ded7bf',lettering(n,'','#d8d4bf','#343d39'));});
    }
  }else{
    r.add('engine',[3.04,-.40,-4.58],()=>{
      const claret='#923f33',black='#37403e',gold='#ccac71';
      rod(r,[0,1.70,-2.46],[0,1.70,1.07],.79,claret,22);
      for(const z of [-2.20,-1.27,-.30,.64])rod(r,[0,1.70,z],[0,1.70,z+.054],.80,gold,22);
      rod(r,[0,1.70,.90],[0,1.70,1.47],.805,black,24);
      rod(r,[0,1.70,1.46],[0,1.70,1.53],.67,'#464b45',24);rod(r,[0,1.70,1.53],[0,1.70,1.59],.54,'#313b38',24);
      r.cylinder(0,2.40,1.04,.20,.47,black);r.cylinder(0,2.84,1.04,.26,.085,black);r.cylinder(0,2.38,-.51,.24,.27,'#ba9460');
      r.box(0,1.02,-.47,1.93,.18,4.48,black);r.box(0,.79,1.76,2.03,.21,.16,'#a04438');
      for(const side of [-1,1]){
        for(let j=0;j<3;j++){
          const z=.65-j*1.14,ax=side*.88;rod(r,[ax-.06,.54,z],[ax+.06,.54,z],.50,'#303937',18);
          rod(r,[ax,.54,z],[ax+side*.09,.54,z],.418,claret,16);
          for(let k=0;k<8;k++){const a=k*Math.PI/4;rod(r,[ax+side*.105,.54,z],[ax+side*.105,.54+.37*Math.cos(a),z+.37*Math.sin(a)],.026,'#be8e66',5);}
        }
        rod(r,[side*1.006,.46,.71],[side*1.006,.46,-1.67],.052,'#b7ae91');
        rod(r,[side*.75,.76,1.75],[side*.75,.76,1.99],.13,black,12);
        rod(r,[side*.79,1.82,-2.42],[side*.79,1.82,1.27],.025,gold);
      }
      r.box(0,1.43,-3.0,1.93,1.54,1.09,claret);
      for(const x of [-.81,.81])r.box(x,2.36,-2.71,.16,.91,.18,claret);
      r.box(0,2.88,-3,2.15,.16,1.60,black);
      for(let j=0;j<3;j++){
        const z=-6-j*4.30;r.box(0,1.36,z,2.06,2.10,4.22,'#813e35');r.box(0,2.48,z,2.17,.23,4.31,'#505452');
        for(let k=0;k<4;k++)r.box(-1.045,1.79,z-1.48+k*.94,.032,.70,.72,'#a3b5ac');
      }
    });
    r.add('platformSign',[-1.98,3.34,-2.70],()=>{
      for(const x of [-.84,.84])r.box(x,.97,0,.025,1.94,.032,iron);
      framed(r,0,0,0,2.25,.85,'#504336','#913d33',lettering('9 ¾','HOGWARTS EXPRESS','#883b32','#f3dab0'));
    });
  }
}
function buildWandShop(r){
  r.clear='#443e36';r.wall('#665944');floorBoards(r,13,14,'#927151','#66523e');
  const palette=['#85594d','#6d695a','#a88660','#655957','#89795c','#657475','#8a6c66'];
  // Boxes lie lengthways, some with their narrow printed ends toward the customer.
  function cabinet(name,pos,width,height,yaw=0){
    r.add(name,pos,()=>{
      r.box(0,height/2,-.20,width,height,.26,'#483b32');
      for(const x of [-width*.5,0,width*.5])r.box(x,height/2,.07,.092,height,.56,'#8b684a');
      for(let row=0;row<6;row++){
        const h=.18+row*(height-.30)/6;r.box(0,h,.075,width+.12,.079,.61,'#a07b53');
        for(let side=0;side<2;side++){
          let x=-width/2+.10+side*width/2,limit=x+width/2-.15,n=0;
          while(x+.19<limit){
            const seed=row*91+side*41+n*7+width*17;
            const w=Math.min(limit-x,.24+.37*noise(seed)),count=2+Math.floor(noise(seed+4)*3);
            for(let j=0;j<count;j++){
              const c=palette[Math.floor(noise(seed+11*j)*palette.length)],z=.035+noise(seed+j)*.065,y=h+.11+j*.132;
              r.box(x+w/2,y,z,w-.015,.11,.43,c);r.box(x+w/2,y+.056,z,w+.006,.024,.46,'#a78b6b');
              r.box(x+w/2,y,z+.221,w*.38,.050,.009,'#e2cba3');r.box(x+w/2,y+.005,z+.228,w*.23,.009,.003,'#8b765b');
            }x+=w+.015;n++;
          }
        }
      }
      for(const [y,w] of [[.12,width+.12],[height-.01,width+.15],[height+.07,width+.23]])r.box(0,y,.05,w,.10,.64,'#8e6a49');
    },yaw);
  }
  cabinet('shelf-3.85',[-3.95,0,-3.58],3.22,3.83);
  cabinet('shelf-0.2',[-.84,0,-3.70],2.83,3.87);
  cabinet('shelf3.17',[3.76,0,-2.75],2.44,3.82,-.49);
  r.add('passage',[1.48,0,-3.86],()=>{
    r.box(0,1.48,-.12,1.65,2.96,.06,'#443931');molding(r,0,1.53,.15,1.57,2.87,'#a37d54');
    for(let i=0;i<7;i++){
      const z=1.47-i*.225,y=.08+i*.15;
      r.box(0,y/2,z,1.39,y,.226,'#70543f');r.box(0,y+.012,z,1.43,.035,.252,'#a98459');
    }
    for(const x of [-.68,.68]){
      rod(r,[x,.76,1.45],[x,1.66,.10],.033,'#9a7958');
      for(let j=0;j<4;j++)r.box(x,.43+j*.28,1.45-j*.45,.035,.70,.036,'#8c7155');
    }
    for(const x of [-.64,.64])r.box(x,2.23,.10,.032,1.21,.043,'#a08459');
  });
  r.add('ladder',[-3.28,0,-2.70],()=>{
    for(const x of [-.25,.25])rod(r,[x,.05,.46],[x,3.40,-.26],.04,'#a68052');
    for(let i=0;i<11;i++)rod(r,[-.23,.23+i*.278,.42-i*.059],[.23,.23+i*.278,.42-i*.059],.032,'#c39b69');
  },.19);
  r.add('desk',[0,0,-.45],()=>{
    r.box(0,.51,0,3.90,.98,1.04,'#604a38');r.box(0,1,0,4.11,.16,1.24,'#a17d57');r.box(0,.10,.03,4.04,.14,1.15,'#77553c');
    for(let i=-1;i<=1;i++){
      const x=i*1.23;framed(r,x,.53,.54,1.03,.63,'#795b41','#79583e',surface('wood','#805e45','#513e34'));
      molding(r,x,.53,.629,.87,.48,'#9d7955');
    }
  });
  r.add('wandCase',[.86,1.085,-.39],()=>{
    r.box(0,.035,0,.94,.07,.23,'#65453b');r.box(0,.074,0,.89,.018,.19,'#ac8990');
    r.box(0,.16,-.12,.93,.23,.035,'#865f4c');r.box(0,.15,-.096,.85,.16,.012,'#bfa285');
    rod(r,[-.38,.097,.015],[.36,.097,-.026],.017,'#63452e',7);
  },.12);
  r.add('lamps',[0,0,0],()=>{
    for(const [x,y,z] of [[-1.32,1.52,-.55],[1.28,2.56,-3.43],[-3.64,2.73,-2.80]]){
      lantern(r,x,y,z,.93);
      if(y<2){r.cylinder(x,1.08,z,.14,.046,'#947448');r.cylinder(x,1.11,z,.03,.25,'#b69a67');}
      else rod(r,[x,y+.2,z],[x,4.05,z],.011,'#7c684d');
    }
  });
  r.lights=[{group:'lamps',at:[-1.32,1.59,-.55]},{group:'lamps',at:[1.28,2.56,-3.43]},{group:'lamps',at:[-3.64,2.73,-2.80]}];
}
function broadsheet(index){
  return stock('edition'+index,240,300,(g,w,h)=>{
    fill(g,index%2?'#d9ccaf':'#e3d4b4',0,0,w,h);const ink='#655f50';
    g.fillStyle=ink;g.textAlign='center';g.font='bold 30px Georgia';g.fillText('Daily Prophet',120,39,219);
    fill(g,ink,10,45,w-20,3);fill(g,ink,10,52,w-20,1);
    const px=index%2?17:111;fill(g,'#b3a88e',px,64,109,96);
    cut(g,[[px,151],[px+25,121],[px+46,125],[px+58,100],[px+66,106],[px+83,78],[px+90,119],[px+109,131],[px+109,156]],'#7e7c6b');
    for(let i=0;i<3;i++)for(let j=0;j<37;j++){
      const x=13+i*73,y=65+j*6;if(y<167&&x+67>px&&x<px+109)continue;
      fill(g,ink,x,y,45+noise(i*39+j)*21,j%8===0?2.2:1.1);
    }
    g.strokeStyle='#aa9877';g.beginPath();g.moveTo(3,175);g.lineTo(236,180);g.stroke();
  });
}
function buildVillage(r,key,captions){
  r.clear='#87909b';
  r.add('street',[0,.042,0],()=>{
    r.box(0,-.05,-6,24,.11,30,'#777775');
    for(let j=0;j<44;j++)for(let i=0;i<30;i++){
      const x=(i-15+(j%2)*.5)*.50,z=6-j*.38,n=i*27+j*109;
      r.face([[x+.02,.009,z],[x+.46,.009,z-.012],[x+.49,.009,z-.31],[x+.42,.009,z-.36],[x+.025,.009,z-.34]],
        ['#a19b8b','#96968b','#a6a090','#a8a395','#98978e'][Math.floor(noise(n)*5)]);
    }
  });
  const wood='#4a4840';
  r.add('hills',[0,0,-16],()=>{
    printFace(r,0,6.8,0,76,15,'#a3a6a7',stock('village-evening',840,380,(g,w,h)=>{
      const sky=g.createLinearGradient(0,0,0,h);sky.addColorStop(0,'#87909b');sky.addColorStop(.62,'#d8bea4');sky.addColorStop(1,'#bbb3a0');fill(g,sky,0,0,w,h);
      for(let i=0;i<30;i++){
        const x=noise(i+99)*w,y=30+noise(i+41)*185,l=8+noise(i)*69;g.globalAlpha=.08+noise(i+3)*.12;
        cut(g,[[x-5,y+5],[x+l*.30,y-4],[x+l*.75,y-2],[x+l,y+1],[x+l*.52,y+5]],'#ffdfbe');
      }g.globalAlpha=1;
      for(let j=0;j<3;j++){
        const pts=[[0,h]];for(let x=0;x<=w+16;x+=16)pts.push([x,208+j*36+27*Math.sin(x/80+.9*j)+13*Math.sin(x/35)]);
        pts.push([w,h]);cut(g,pts,['#a7a39d','#939b92','#818d80'][j]);
      }
    }));
  });
  function house(id,x,z,w,h,paint,shop=false,yaw=0){
    r.add(id,[x,0,z],()=>{
      const ht=h+.80+w*.25,d=2.8;
      r.box(0,h/2,-d/2,w,h,d,'#ae9e88');printFace(r,0,h/2,.003,w,h,'#b0a08a',surface('stone','#b9a995','#928779'));
      r.face([[-w/2,h,0],[w/2,h,0],[.12,ht,0]],'#c5b7a2');
      for(const side of [-1,1]){
        const e=side*(w/2+.18);r.face([[e,h-.09,.22],[.12,ht+.10,.22],[.12,ht+.10,-d],[e,h-.09,-d]],'#62646a');r.parts.at(-1).print=surface('slate','#5c6269','#74777a');
        rod(r,[e,h-.09,.22],[.12,ht+.1,.22],.078,wood,5);
        r.box(side*(w/2-.063),h*.51,.06,.112,h,.15,wood);
      }
      r.box(0,h-.03,.058,w,.12,.15,wood);r.box(.12,h+(ht-h)*.49,.056,.085,ht-h,.13,wood);
      r.box(w*.28,ht-.24,-1.29,.41,1.17,.46,'#9c8170');r.box(w*.28,ht+.40,-1.29,.52,.15,.58,'#725f55');
      const wind=(x,y,ww,hh)=>{
        framed(r,x,y,.09,ww,hh,paint,'#c4ac7c',surface('wood','#d6bb87','#a6815a'));
        r.box(x,y,.19,.045,hh,.038,wood);r.box(x,y+.03,.19,ww,.046,.039,wood);
        r.box(x,y-hh/2-.045,.17,ww+.18,.073,.25,paint);
      };
      wind(0,h+.28,w*.21,.52);
      for(const sign of [-1,1]){
        const edge=sign*w*.40;
        rod(r,[edge,h+.04,.078],[sign*w*.18,h+.62,.078],.041,wood,5);
        r.box(edge,h-.25,.077,.07,.43,.14,wood);
      }
      const doorX=shop?w*.29:0;
      r.box(doorX,1,.10,.78,1.98,.15,paint);molding(r,doorX,1.02,.21,.63,1.82,wood);
      r.box(doorX,.075,.30,.99,.12,.51,'#827969');r.box(doorX,.14,.19,.95,.065,.32,'#a19680');
      for(let j=0;j<3;j++)r.box(doorX-.22+j*.22,.57,.202,.018,.65,.013,wood);
      wind(doorX,1.47,.47,.62);r.box(doorX+.24,.92,.25,.046,.075,.047,'#bb9f68');
      if(shop){
        // The cornice, glazing bars and projecting shop sign cast separate shadows.
        r.box(0,2.46,.18,w*.96,.10,.44,'#64644e');r.box(0,2.53,.13,w,.051,.50,'#a08e65');
        for(const sx of [-1,1]){r.box(sx*w*.46,1.24,.20,.13,2.20,.24,paint);r.box(sx*w*.46,.22,.22,.21,.28,.31,wood);}
        rod(r,[-w*.40,2.85,0],[-w*.40,2.85,.99],.029,'#544f41');
        rod(r,[-w*.40,2.63,.08],[-w*.40,2.85,.83],.022,'#5e5847');
        for(const dz of [.53,.86])r.box(-w*.40,2.69,dz,.019,.34,.019,'#62594b');
        r.box(-w*.40,2.46,.69,.075,.34,.55,paint);
        r.box(-w*.40,2.47,.69,.083,.024,.42,'#dac28c');
        lantern(r,w*.44,1.93,.38,.65);
        const center=-w*.17; r.box(center,1.04,.29,w*.51,1.69,.56,paint);
        for(let j=0;j<3;j++)wind(center+(j-1)*w*.15,1.20,w*.125,.95);
        // Projecting display window with luminous panes, reveals and slender wand silhouettes.
        for(let j=0;j<4;j++){
          const xx=center+(j-1.5)*w*.118;framed(r,xx,1.2,.59,w*.11,.99,paint,'#e0c18b',stock('wand-window'+j,94,210,(g,w,h)=>{
            const sky=g.createLinearGradient(0,0,w,h);sky.addColorStop(0,'#8c9181');sky.addColorStop(.61,'#e0bb82');sky.addColorStop(1,'#9f7754');fill(g,sky,0,0,w,h);
            fill(g,'#615646',0,150,w,3);
            for(let k=0;k<5;k++)fill(g,k%2?'#a48a66':'#806d54',k*21,158+noise(k)*15,20,5);
            cut(g,[[0,35],[66,0],[90,0],[0,73]],'#c9bda0');
          }));
          rod(r,[xx-.15,.87,.666],[xx+.16,1.51,.666],.014,'#785a39');
        }
        r.box(center,1.88,.36,w*.55,.15,.82,wood);r.box(center,.62,.34,w*.54,.11,.76,paint);
        framed(r,0,2.12,.14,w*.85,.32,wood,'#4d5549',lettering(captions.shop?.streetSign||'WANDS','','#445345','#ead2a0'));
      }else for(const sx of [-1,1]){
        const cx=sx*w*.31;wind(cx,1.38,w*.23,.90);
        for(const edge of [-1,1]){
          const xx=cx+edge*w*.142;r.box(xx,1.38,.107,w*.048,.97,.085,paint);
          for(let j=0;j<6;j++)r.box(xx,1.04+j*.13,.167,w*.044,.019,.034,wood);
        }
      }
    },yaw);
  }
  house('gableLeft',-5,-3.6,2.97,3.45,'#5e736c',false,.24);
  house('gableFar',-2.90,-7.7,3.45,3.18,'#83655d',false,.12);
  house('gableRear',1.05,-9.1,3.75,3.43,'#63757b');
  house('shopFront',key==='news'?4.24:-.14,key==='news'?-4.65:-3.12,3.79,3.18,'#516b61',true,-.14);
  house('gableEast',6.7,-5.4,3.0,3.72,'#7d6056',false,-.25);
  house('gableWest',-7.55,-2.4,2.54,3.10,'#726449',false,.32);
  r.add('streetLamp',[key==='news'?-2.37:2.32,0,-2.75],()=>{
    r.cylinder(0,0,0,.15,.19,'#485347');r.cylinder(0,.19,0,.084,.25,'#5e6655');
    r.cylinder(0,.44,0,.04,1.94,'#526050');
    lantern(r,0,2.56,0,1.05);r.cylinder(0,2.86,0,.032,.11,'#5d5e4d');
  });
  if(key==='shopExterior')return;
  r.add('kiosk',[0,0,-2.15],()=>{
    r.box(0,.63,.06,3.70,1.19,1.24,'#56665a');r.box(0,1.29,.17,3.90,.14,1.49,'#ae8c65');
    for(let j=0;j<3;j++){const x=(j-1)*1.18;framed(r,x,.67,.696,1.02,.78,'#4b594f','#647164',surface('wood','#76806d','#4c5d54'));}
    r.box(0,1.92,-.50,3.60,1.34,.12,'#826b50');
    for(const side of [-1,1]){
      for(const z of [-.46,.64])r.box(side*1.81,1.48,z,.105,2.88,.12,'#4c5f55');
      rod(r,[side*1.80,2.21,.64],[side*1.43,2.65,.64],.035,'#a9936a');
    }
    for(let i=0;i<10;i++){
      const x=-2.02+i*.407,c=i%2?'#708376':'#c9bda2';
      r.face([[x,2.53,.97],[x+.409,2.53,.97],[x+.409,2.97,-.78],[x,2.97,-.78]],c);
      r.face([[x,2.53,.97],[x+.407,2.53,.97],[x+.407,2.38,.99],[x+.32,2.33,.99],[x+.10,2.33,.99],[x,2.37,.99]],c,.90);
    }
  });
  r.add('prints',[0,0,-2.15],()=>{
    for(let j=0;j<6;j++)framed(r,-1.49+j*.58,1.96,-.41,.48,.68,'#917b5b','#ddd0b5',broadsheet(j%3));
    for(let j=0;j<4;j++){
      const x=-1.33+j*.86,h=1.38;
      for(let i=0;i<=4;i++)r.box(x+i*.007,h+i*.019,.52,.68,.018,.54,i%2?'#c1b399':'#dfd1b2');
      r.face([[x-.34,h+.105,.79],[x+.34,h+.105,.79],[x+.34,h+.105,.25],[x-.34,h+.105,.25]],'#d6c9aa');r.parts.at(-1).print=broadsheet(j%3);
    }
  });
  r.add('signboard',[.24,2.76,-1.30],()=>{
    for(const x of [-.69,.69])r.box(x,.25,0,.027,.51,.035,'#51493c');
    framed(r,0,0,0,1.89,.46,'#56483a','#735344',lettering(captions.sign?.caption||'PRESS','','#624a3b','#f0dca6'));
  });
}
function buildNursery(r){
  r.clear='#34464a';r.wall('#48575a');floorBoards(r,13,12,'#877356','#635941');
  r.add('window',[-1.48,1.12,-3.92],()=>{
    framed(r,0,.76,0,2.16,1.51,'#5b493c','#405362',landscape(true));
    molding(r,0,.76,.1,2.06,1.43,'#7c7560');r.box(0,.76,.13,.06,1.46,.06,'#82745c');r.box(0,.86,.13,2.11,.04,.06,'#82745c');
    r.box(0,-.03,.15,2.41,.10,.33,'#8a7957');
    for(const s of [-1,1])for(let j=0;j<4;j++)r.box(s*(1.01+j*.071),.68,.18+(j%2)*.04,.10,1.80,.08,j%2?'#67716b':'#849082');
  });
  r.add('panelling',[0,0,-3.91],()=>{
    r.box(0,.47,0,13.4,.91,.11,'#6b6250');r.box(0,.95,.03,13.5,.09,.17,'#97846a');
    for(let x=-6.1;x<6.3;x+=.56)r.box(x,.45,.075,.034,.86,.039,'#86785e');
  });
  r.add('supplyCabinet',[1.61,0,-3.30],()=>{
    r.box(0,.25,.10,1.58,.46,.67,'#685744');r.box(0,.29,.465,1.38,.29,.028,'#917752');
    for(const x of [-.41,.41])r.cylinder(x,.29,.495,.037,.041,'#b49a69',8);
    r.box(0,1.13,-.22,1.57,2.20,.10,'#514a40');
    for(const x of [-.78,.78])r.box(x,1.14,.17,.105,2.28,.72,'#897257');
    for(const y of [.15,.84,1.48,2.25])r.box(0,y,.13,1.65,.074,.69,'#9c8260');
    for(let i=0;i<5;i++){
      const x=-.58+i*.276,h=.23+noise(i)*.22;
      r.cylinder(x,.88,.14,.105,h,i%2?'#9da99a':'#b3996b');r.cylinder(x,.88+h,.14,.065,.08,'#806e54');
      r.box(x,1.01,.25,.102,.080,.006,'#e1d2ad');
    }
    for(let i=0;i<4;i++)r.box(-.32+i*.014,1.56+i*.079,.13,.72,.07,.38,i%2?'#a9afa0':'#c0b39b');
  });
  r.add('desk',[0,0,-.36],()=>{
    r.box(0,.84,0,2.43,.12,1.16,'#a28762');r.box(0,.72,0,2.32,.17,1.02,'#817053');
    for(const x of [-1.04,1.04])for(const z of [-.45,.45])r.box(x,.36,z,.12,.72,.12,'#76654d');
  });
  r.add('basket',[0,.90,-.28],()=>{
    const ring=(i,rad,y)=>[Math.cos(i*Math.PI/16)*rad,y,Math.sin(i*Math.PI/16)*rad*.81];
    for(let i=0;i<32;i++){
      const j=i+1;r.face([ring(i,.46,.01),ring(j,.46,.01),ring(j,.65,.18),ring(i,.65,.18)],i%2?'#a17a4f':'#c49b65');
      for(let k=0;k<4;k++)rod(r,ring(i,.51+.035*k,.05+.04*k),ring(j,.51+.035*k,.05+.04*k),.015,k%2?'#d0a66e':'#ae8658',5);
      r.face([ring(i,.65,.185),ring(j,.65,.185),ring(j,.47,.15),ring(i,.47,.15)],i%3?'#c8b28e':'#dfc9a4');
    }
    r.cylinder(0,.104,0,.47,.050,'#ded0aa',20);
    r.face([[-.52,.19,.13],[-.17,.16,.20],[-.12,.195,.49],[-.36,.115,.51]],'#e0c49b');
  });
  r.add('heatLamp',[-.91,.90,-.52],()=>{
    r.cylinder(0,0,0,.17,.06,'#877146');r.cylinder(0,.06,0,.035,.82,'#b69b66');
    rod(r,[0,.86,0],[.19,1.00,0],.035,'#a38e61');rod(r,[.19,1,0],[.41,.91,0],.035,'#a38e61');
    r.cylinder(.41,.73,0,.15,.16,'#c49e69');r.cylinder(.41,.716,0,.16,.026,'#ffdda1');
  });
  r.lights=[{group:'heatLamp',at:[-.50,1.57,-.51]}];
}

return {finishOffice,buildNursery,buildCarriage,buildTerminus,buildWandShop,buildVillage};
})();
