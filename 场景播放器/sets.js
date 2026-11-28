'use strict';
// Right-handed room coordinates in metres. Furniture keeps its origin when the camera cuts.
class Room {
  constructor(wall,floor) {
    this.parts=[];this.objects={};this.name='';this.origin=[0,0,0];this.turn=0;this.clear=wall;
    this.add('floor',[0,0,0],()=>{this.box(0,-.12,-1,16,.23,18,floor);
      for(let x=-7;x<=7;x+=.62)this.box(x,.004,-1,.012,.008,18,'#977558');});
  }
  add(name,origin,build,yaw=0){
    this.name=name;this.origin=origin;this.turn=yaw;this.objects[name]=origin;build();this.name='';
  }
  face(points,color,shade=1){
    this.parts.push({group:this.name,points,color,shade,origin:this.origin,turn:this.turn});
  }
  box(x,y,z,w,h,d,color){
    const a=x-w/2,b=x+w/2,c=y-h/2,e=y+h/2,f=z-d/2,g=z+d/2;
    this.face([[a,c,g],[b,c,g],[b,e,g],[a,e,g]],color,1);
    this.face([[b,c,f],[a,c,f],[a,e,f],[b,e,f]],color,.82);
    this.face([[a,c,f],[a,c,g],[a,e,g],[a,e,f]],color,.88);
    this.face([[b,c,g],[b,c,f],[b,e,f],[b,e,g]],color,.79);
    this.face([[a,e,g],[b,e,g],[b,e,f],[a,e,f]],color,1.10);
    this.face([[a,c,f],[b,c,f],[b,c,g],[a,c,g]],color,.70);
  }
  cylinder(x,y,z,r,h,col,n=12){
    const ring=Array.from({length:n},(_,i)=>[x+r*Math.cos(i*2*Math.PI/n),y,z+r*Math.sin(i*2*Math.PI/n)]);
    const top=ring.map(([a,b,c])=>[a,b+h,c]);this.face(top,col,1.09);
    ring.forEach((p,i)=>{const j=(i+1)%n;this.face([p,ring[j],top[j],top[i]],col,.86+.13*Math.sin(i*2*Math.PI/n));});
  }
  wall(color){
    this.add('walls',[0,0,0],()=>{this.box(0,2.1,-4.15,14,4.2,.2,color);this.box(-6.9,2.1,.6,.18,4.2,9.6,color);
      this.box(6.9,2.1,.6,.18,4.2,9.6,color);
      this.box(0,.13,-3.99,14,.24,.08,'#655342');this.box(0,4.01,-4.0,14,.13,.10,'#d3b589');});
    this.add('ceiling',[0,0,0],()=>this.box(0,4.21,.7,14,.15,10,'#d6c9ac'));
  }
  window(x,width,train=false){
    this.add('window',[x,1.05,-3.9],()=>{
      const h=2.13;this.box(0,h/2,0,width,h,.12,'#6b5440');this.box(0,h/2,.075,width-.14,h-.14,.04,'#a9ced0');
      for(let i=0;i<9;i++){
        const xx=-width*.46+i*width*.108,height=.45+(i*17%9)/14;
        if(train)this.face([[xx,.12,.107],[xx+width*.12,height,.107],[xx+width*.24,.12,.107]],i%2?'#9db9a1':'#8fa89c');
        else{
          this.box(xx+width*.043,height/2+.08,.12,width*.089,height,.05,i%2?'#99b4b6':'#8ca6a9');
          for(let j=0;j<Math.floor(height/.16);j++)for(let k=0;k<2;k++){
            if((i+j+k)%4)this.box(xx+width*(.021+k*.040),.19+j*.16,.15,.043,.056,.006,'#b5caca');
          }
        }
      }
      this.box(0,h/2,.17,.065,h,.07,'#795f43');this.box(0,h*.50,.17,width,.055,.07,'#795f43');this.box(0,-.02,.20,width+.20,.10,.48,'#af8255');
      if(!train){
        for(let i=0;i<5;i++)this.box(0,h-.10-i*.115,.22,width+.05,.046,.15,'#d9be8c');
        for(const x of [-width*.38,width*.38])this.box(x,h-.32,.23,.016,.57,.03,'#ac9b78');
        this.box(width*.46,h-.60,.24,.012,1.13,.018,'#968565');
        this.cylinder(width*.46,h-1.22,.24,.024,.08,'#947554',8);
      }
    });
  }
  bookcase(x,w,boxes=false){
    this.add('shelf'+x,[x,0,-3.64],()=>{
      this.box(0,1.55,-.13,w,3.12,.35,'#705341');
      for(const side of [-1,1])this.box(side*(w-.07)/2,1.55,.04,.09,3.12,.60,'#ad8056');
      const colors=boxes?['#806675','#9d7963','#8e976f','#746652','#b49569']:['#476b68','#ab7453','#99865f','#6d7282','#ab9b77'];
      for(let row=0;row<4;row++){const y=.24+row*.71;this.box(0,y,0,w,.065,.65,'#bf9260');
        const n=Math.floor(w/(boxes?.57:.27));
        for(let i=0;i<n;i++){const xx=-w/2+.12+(i+.5)*(w-.24)/n,c=colors[(i*3+row)%5];
          if(boxes){for(let t=0;t<3;t++){this.box(xx,y+.115+t*.173,.09,.49,.15,.49,c);this.box(xx,y+.116+t*.173,.342,.17,.036,.01,'#d5c5a2');}}
          else{const h=.36+((i*7+row*3)%8)*.034;this.box(xx,y+h/2+.035,.06,.20,h,.4,c);this.box(xx,y+.15,.268,.14,.035,.018,'#dbca9f');}
        }}
    });
  }
  table(key,pos,w,d,h){
    this.add(key,pos,()=>{this.box(0,h,0,w,.14,d,'#b6875c');this.box(0,h-.105,0,w-.08,.07,d-.06,'#79513b');
      for(const a of [-1,1])for(const b of [-1,1])this.box(a*(w/2-.11),h*.48,b*(d/2-.1),.12,h,.12,'#795a43');});
  }
  bench(key,x,z,w,color){
    this.add(key,[x,0,z],()=>{this.box(0,.33,0,w-.18,.40,.8,'#654a3e');this.box(0,.55,0,w,.20,.97,color);
      this.box(0,.94,-.40,w,.78,.20,color);for(const e of [-1,1])this.box(e*(w/2-.08),.77,0,.18,.44,.96,color);});
  }
}
function createRoom(key){
  const room=new Room(key==='station'?'#c1d4ce':'#d1b997',key==='station'?'#aaa18a':'#ad8b69');
  const r=room;
  if(key==='office'){
    r.wall('#73938a');r.window(-2.62,4.1);r.bookcase(1.30,2.15);r.bench('sofa',-2.65,-2.28,2.4,'#57776b');
    r.add('doorframe',[3.16,0,-3.99],()=>{
      r.box(.73,1.4,0,1.59,2.82,.10,'#443d32');
      for(const x of [-.045,1.50])r.box(x,1.44,.10,.12,2.88,.19,'#8c694f');
      r.box(.73,2.83,.1,1.67,.13,.20,'#98704d');});
    r.add('certificate',[-.14,2.52,-3.97],()=>{r.box(0,0,0,.73,.58,.09,'#775a47');r.box(0,0,.065,.63,.48,.035,'#e7d5ae');
      for(let i=0;i<5;i++)r.box(0,.13-i*.058,.09,.38-i*.024,.01,.008,'#b3a487');});
    r.add('plant',[2.71,0,-2.58],()=>{r.cylinder(0,0,0,.22,.40,'#ac785a');r.cylinder(0,.40,0,.028,.72,'#69805b');
      for(let i=0;i<12;i++){const a=i*2.39,x=Math.cos(a),z=Math.sin(a),y=.60+(i%5)*.12;
        r.face([[0,y,0],[x*.32+.09,y+.12,z*.30],[x*.46,y+.27,z*.43],[x*.22-.08,y+.19,z*.24]],i%2?'#63816a':'#829778');}});
    // Separate cushions and piping stay attached to the sofa when it moves.
    r.add('sofa',r.objects.sofa,()=>{
      for(const x of [-.53,.53]){
        r.box(x,.68,-.035,.99,.115,.74,'#67877a');
        r.box(x,.70,.338,.92,.015,.016,'#839a84');
        r.box(x,1.02,-.281,.99,.58,.07,'#658375');
        for(const offset of [-.20,.20])r.box(x+offset,1.04,-.24,.028,.026,.016,'#58766c');
      }
    });
    r.add('rug',[-2.0,.022,-1.09],()=>{r.box(0,0,0,3.5,.018,1.68,'#9e7962');r.box(0,.013,0,3.34,.012,1.52,'#b39372');});
    r.add('lamp',[-1.14,.97,1.06],()=>{
      r.cylinder(0,0,0,.17,.032,'#365750');r.cylinder(0,.033,0,.136,.018,'#697f68');
      r.cylinder(0,.051,0,.035,.039,'#a78d5e');r.cylinder(0,.09,0,.022,.36,'#b49762');
      r.box(.062,.455,0,.16,.032,.035,'#9f8254');
      // Folded green banker's shade with its warm paper lining visible underneath.
      const arc=[[-.132,.449],[-.13,.522],[-.095,.579],[-.047,.604],[.043,.604],[.101,.578],[.131,.527],[.133,.461]];
      const palette=['#385a51','#527a65','#688b73','#7b977c','#688d77','#507360','#3d6256'];
      for(let i=1;i<arc.length;i++){
        const [z0,y0]=arc[i-1],[z1,y1]=arc[i];
        r.face([[-.19,y0,z0],[.29,y0,z0],[.29,y1,z1],[-.19,y1,z1]],palette[i-1]);
      }
      for(const x of [-.19,.29])r.face(arc.map(([z,y])=>[x,y,z]),'#607e65');
      r.face([[-.19,.45,-.133],[.29,.45,-.133],[.29,.461,.133],[-.19,.461,.133]],'#e1d2a4');
    });
    r.add('files',[1.20,.98,.91],()=>{for(let j=0;j<3;j++){r.box(j*.014,j*.044,0,.42,.039,.59,j%2?'#79938a':'#d0b78f');r.box(j*.014,j*.044+.023,0,.39,.009,.55,'#ebdbb9');}});
    r.add('door',[3.16,0,-3.95],()=>{r.box(.71,1.38,.06,1.42,2.76,.12,'#765942');
      r.box(.71,1.38,.14,1.30,2.60,.10,'#b38961');for(const yy of [.73,1.91])r.box(.71,yy,.205,.96,.87,.04,'#9f7752');
      r.box(1.18,1.22,.247,.10,.19,.035,'#c6a065');r.box(1.12,1.23,.287,.19,.05,.06,'#e8c884');});
    r.table('desk',[.00,0,1.13],3.2,1.42,.88);
  }else if(key==='nursery'){
    r.wall('#657a70');r.window(-2.3,3.2,true);r.bookcase(2.3,2.8);r.table('desk',[0,0,-.25],3.6,1.6,.8);
    r.add('basket',[0,.88,-.2],()=>{r.cylinder(0,0,0,.59,.12,'#8b7455');r.cylinder(0,.13,0,.54,.03,'#d1ba92');});
  }else if(key==='train'){
    r.wall('#9b7355');r.window(0,4.60,true);r.bench('seat',0,-3.0,4.85,'#883f3f');
    r.bench('sideSeat',-4.05,-.8,1.80,'#883f3f');r.add('rack',[0,3.41,-3.4],()=>{
      for(let j=0;j<4;j++)r.box(0,0,j*.09,5.5,.032,.04,'#c2a067');
      for(let i=-2;i<=2;i++)r.box(i*1.20,0,.15,.055,.07,.46,'#9f8058');});r.table('desk',[1.54,0,-1.0],1.15,.72,.67);
  }else if(key==='station'){
    r.wall('#a98969');
    r.add('platform',[0,0,0],()=>{r.box(-.80,.04,-.5,6,.07,15,'#b6ad96');r.box(2.08,.09,-.45,.08,.02,15,'#e5cca0');
      for(let i=-5;i<=5;i++){r.box(i,3.86,-3.78,.065,1.00,.12,'#576e66');r.box(i*.96,4.28,-1,.075,.09,6,'#628178');}
      r.box(0,3.39,-3.78,13,.14,.16,'#47655e');});
    r.add('pillar',[.65,0,-1.9],()=>{r.box(0,1.85,0,.99,3.7,.86,'#a3654d');
      for(let j=0;j<15;j++){const y=.12+j*.24;r.box(0,y,.435,.99,.018,.012,'#c39471');
        for(const x of (j%2?[-.25,.25]:[0]))r.box(x,y+.115,.438,.012,.215,.016,'#c39471');}
      r.box(0,.1,0,1.12,.2,1,'#8c7860');r.box(0,3.62,0,1.15,.14,1.02,'#b18d69');});
  }else if(key==='shop'){
    r.wall('#75624e');r.bookcase(-3.85,3.3,true);r.bookcase(-.2,3.5,true);r.bookcase(3.17,2.65,true);r.table('desk',[0,0,-.45],5.40,1.34,1.0);
    r.add('lamps',[0,0,-3.25],()=>{for(const x of [-2.1,1.62]){r.cylinder(x,3.33,0,.02,.64,'#8b724d');r.cylinder(x,3.08,0,.24,.21,'#f1c67c');}});
  }else if(key==='news'){
    r.wall('#8a9c99');r.add('kiosk',[0,0,-2.15],()=>{
      r.box(0,1.3,-.56,4.8,2.6,.2,'#ad926e');for(const x of [-2.4,2.4])r.box(x,1.46,0,.12,2.9,1.3,'#586f60');
      r.box(0,2.89,0,5.2,.20,2.0,'#526f62');for(let i=0;i<12;i++)r.box(-2.39+i*.437,2.73,.89,.43,.21,.12,i%2?'#658676':'#809888');
      r.box(0,.65,.12,4.8,1.22,1.22,'#8c7055');r.box(0,1.32,.27,5.0,.12,1.55,'#b99871');
      for(let j=0;j<4;j++)for(let i=0;i<5;i++)r.box(-1.65+j*.91,1.41+i*.026,.34,.73,.022,.54,i%2?'#c8bda6':'#e2d4b7');});
  }else return null;
  return room;
}
const roomCache=new Map(), shadeCache=new Map();
function paperTint(hex,light){
  const key=hex+light;if(shadeCache.has(key))return shadeCache.get(key);
  const num=parseInt(hex.slice(1),16),[r,g,b]=[16,8,0].map(s=>Math.min(255,Math.round(((num>>s)&255)*light)));const col=(255<<24)|(b<<16)|(g<<8)|r;shadeCache.set(key,col);return col;
}
const minus=(a,b)=>a.map((v,i)=>v-b[i]),dot=(a,b)=>a.reduce((sum,x,i)=>sum+x*b[i],0);
const normalized=v=>v.map(x=>x/Math.hypot(...v));
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
// Interpolate reciprocal depth across each scanline so overlapping walls, props,
// and the swinging door occlude each other correctly from any chosen camera.
const surfaceCache=new Map();
const paperGrain=new Uint8Array(1280*720);
for(let i=0,seed=29;i<paperGrain.length;i++){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;paperGrain[i]=seed>>>28;
}
function paintSurfaces(queue,bg,officeLight,left=0,top=0,w=1280,h=720){
  const buffer=new ImageData(w,h),colors=new Uint32Array(buffer.data.buffer);
  const depth=new Float32Array(w*h);
  const rgb=parseInt(bg.slice(1),16);colors.fill((255<<24)|((rgb&255)<<16)|(rgb&65280)|(rgb>>16));
  for(const {xy,color} of queue){
    const y0=Math.max(top,Math.ceil(Math.min(...xy.map(p=>p[1]))-.5));
    const y1=Math.min(top+h,Math.ceil(Math.max(...xy.map(p=>p[1]))-.5));
    for(let y=y0;y<y1;y++){
      const sy=y+.5;let x0=Infinity,x1=-Infinity,z0=0,z1=0;
      for(let i=0,j=xy.length-1;i<xy.length;j=i++){
        const a=xy[j],b=xy[i];if((a[1]>sy)===(b[1]>sy))continue;
        const t=(sy-a[1])/(b[1]-a[1]),x=a[0]+t*(b[0]-a[0]),z=a[2]+t*(b[2]-a[2]);
        if(x<x0){x0=x;z0=z;}if(x>x1){x1=x;z1=z;}
      }
      if(x0>=x1)continue;
      const start=Math.max(left,Math.ceil(x0-.5)),end=Math.min(left+w,Math.ceil(x1-.5));
      const slope=(z1-z0)/(x1-x0);let z=z0+(start+.5-x0)*slope;
      for(let i=(y-top)*w+start-left,limit=(y-top)*w+end-left;i<limit;i++,z+=slope){
        if(z>depth[i]){depth[i]=z;colors[i]=color;}
      }
    }
  }
  // Project daylight through the actual office window onto the furniture and floor.
  // Working in room coordinates keeps the light in place when the camera moves.
  const light=officeLight,windowWeight=v=>Math.min(1,Math.max(0,v*3));
  for(let y=top;y<top+h;y++)for(let x=left;x<left+w;x++){
    const i=(y-top)*w+x-left,n=colors[i];
    const grain=(paperGrain[y*1280+x]-7)*.28+2.4*(1-x/1280);
    let warmth=0,ambient=0;
    if(light&&depth[i]){
      const z=1/depth[i],u=(x+.5-640)/light.lens,v=(360-y-.5)/light.lens;
      const coord=k=>light.eye[k]+z*(light.front[k]+u*light.right[k]+v*light.up[k]);
      const wx=coord(0),wy=coord(1),wz=coord(2),travel=wz-light.window[2];
      const atX=wx-light.window[0]-.76*travel,atY=wy-light.window[1]+.40*travel;
      if(travel>.27&&atY>0&&atY<2.13&&Math.abs(atX)<2.05){
        const pane=windowWeight(2.05-Math.abs(atX))*windowWeight(atY)*windowWeight(2.13-atY);
        const mullion=Math.min(1,.17+Math.abs(atX)*4,.24+Math.abs(atY-1.07)*6);
        warmth=pane*mullion*(atY>1.55?.76+.24*Math.cos((atY-1.55)*54):1);
      }
      ambient=Math.max(-9,Math.min(6,2.6*(wy-1.6)-.65*(wx-light.window[0])));
    }
    const channel=(shift,dye)=>Math.max(0,Math.min(255,((n>>>shift)&255)+grain+ambient+warmth*dye))|0;
    colors[i]=(255<<24)|(channel(16,4)<<16)|(channel(8,21)<<8)|channel(0,33);
  }
  return buffer;
}

function physicalProp(id,anchor,cue){
  if(!['phone','bills','bottle','note','letter','paper','menu','wand','coins','monitor'].includes(id))return null;
  const r=Object.create(Room.prototype);r.parts=[];r.objects={};
  r.add(id,anchor,()=>{
    if(id==='phone'){
      r.box(0,.019,0,.235,.038,.453,'#253535');r.box(0,.042,0,.209,.009,.418,'#d7e5d8');
      r.box(0,.049,-.192,.055,.008,.006,'#485f57');r.box(-.024,.050,-.098,.132,.008,.077,'#91b4a0');
      r.box(.039,.050,.019,.103,.008,.058,'#b5c7b5');
    }else if(id==='bills'){
      for(let j=0;j<3;j++)r.box(-.13+j*.013,.008+j*.008,0,.70,.009,.49,j%2?'#caba97':'#f3e3ba');
      r.box(-.28,.033,-.15,.18,.006,.025,'#6f776a');for(let i=0;i<6;i++){
        r.box(-.12,.034,-.065+i*.042,.57,.008,.004,'#b9a485');r.box(.076,.035,-.08+i*.042,.061+.011*(i%3),.008,.008,'#888578');}
      r.box(.31,.035,.017,.20,.065,.32,'#465d54');r.box(.31,.071,-.077,.16,.009,.066,'#b4c5ac');
      for(let j=0;j<4;j++)for(let i=0;i<3;i++)r.box(.251+i*.057,.074,-.014+j*.043,.035,.012,.025,'#d3c9aa');
    }else if(id==='bottle'){
      r.cylinder(0,0,0,.075,.16,'#8eb8a1');r.cylinder(0,.16,0,.044,.055,'#a3c5a7');r.cylinder(0,.214,0,.046,.027,'#ac8053');r.box(0,.086,.073,.090,.058,.007,'#eee0b7');
    }else if(id==='wand'){
      r.face([[-.37,.017,.085],[-.28,.023,.035],[.38,.023,-.091],[.393,.019,-.088],[-.27,.016,.065],[-.36,.015,.107]],'#80543b');
      r.box(-.25,.031,.056,.014,.024,.038,'#af8a59');
    }else if(id==='coins'){
      for(let i=0;i<5;i++)r.cylinder((i%3)*.073-.09,.006+Math.floor(i/3)*.015,Math.floor(i/3)*.08,.041,.013,'#d8ae61');
    }else if(id==='monitor'){
      r.box(0,.025,0,.37,.044,.17,'#425047');r.box(0,.16,0,.075,.26,.051,'#505e56');
      r.box(0,.41,0,.68,.37,.04,'#324440');r.box(0,.41,.025,.62,.31,.01,'#aac2b4');
    }else{
      const width=id==='paper'?.68:.48;
      r.box(0,.009,0,width,.015,.46,'#ecddba');r.box(-width*.15,.023,-.15,width*.5,.008,.026,'#646b5c');
      for(let j=0;j<7;j++)r.box(-.012,.026,-.075+j*.036,width*(j%3?.81:.64),.006,.005,'#a79c83');
      if(cue.effect==='smile'){
        for(const x of [.14,.18])r.cylinder(x,.034,.125,.008,.003,'#795c43');
        for(let i=0;i<7;i++)r.cylinder(.129+i*.010,.036,.147+.019*Math.sin(i*Math.PI/6),.006,.003,'#795c43');}
      if(cue.effect==='flecks')for(let i=0;i<6;i++)r.cylinder(.04+i*.019,.034,(i%3)*.022,.01,.008,'#fff9e7');
    }
  },id==='phone'?.16:id==='bills'?-.12:0);
  return r.parts;
}

function renderRoom(g,key,scene,cue,doorFraction=0){
  if(!roomCache.has(key))roomCache.set(key,createRoom(key));const room=roomCache.get(key);if(!room)return null;
  const layout=scene.layouts?.[key]||{};
  const shifted=(name,local)=>local.map((v,i)=>v+(layout[name]?.[i]||0));
  let eye=[.0,1.93,5.6],aim=[.1,1.48,-2.3],lens=934;
  const shot=cue.shot;
  if(shot==='door'&&key==='office'){eye=[1.05,1.92,.95];aim=shifted('door',[3.72,1.39,-3.80]);lens=870;}
  if(shot==='pillar'){eye=[-1.4,1.6,2.9];aim=shifted('pillar',[.64,1.56,-1.90]);lens=cue.effect==='rush'?1520:910;}
  if(shot==='window'){eye=[1.35,1.65,.25];aim=shifted('window',[0,2.09,-3.86]);lens=830;}
  const desk=room.objects.desk, deskY=key==='office'?.96:key==='shop'?1.08:key==='train'?.75:.89;
  const tableAnchor=desk?shifted('desk',[desk[0],deskY,desk[2]]):key==='news'?shifted('kiosk',[0,1.39,-1.66]):[0,1.0,-1.15];
  const propAnchor=shifted(cue.prop,tableAnchor);
  if(cue.effect==='drop')propAnchor[1]=.19;
  const objectParts=physicalProp(cue.prop,propAnchor,cue);
  if(shot==='object'||(cue.prop==='bills'&&!cue.survey)){eye=[propAnchor[0]+.22,propAnchor[1]+.78,propAnchor[2]+.80];aim=propAnchor;lens=790;}
  if(shot==='side'){eye=[-3.4,1.9,3.65];aim=[0,1.45,-2.1];}
  if(shot==='overhead'){eye=[.15,7.5,1.5];aim=[0,0,-1];lens=670;}
  const front=normalized(minus(aim,eye)),right=normalized(cross(front,[0,1,0])),up=cross(right,front);
  const toCamera=p=>{const rel=minus(p,eye);return [dot(rel,right),dot(rel,up),dot(rel,front)];};
  const pixel=p=>[640+lens*p[0]/p[2],360-lens*p[1]/p[2]];
  const project=p=>{const v=toCamera(p);return v[2]>.09?[...pixel(v),v[2]]:null;};
  const queue=[];
  function submit(points,color){
    let poly=points.map(toCamera);const clipped=[];let prev=poly.at(-1);
    for(const v of poly){
      if((v[2]>.15)!==(prev[2]>.15)){const t=(.15-prev[2])/(v[2]-prev[2]);clipped.push(prev.map((a,i)=>a+t*(v[i]-a)));}
      if(v[2]>.15)clipped.push(v);prev=v;
    }
    if(clipped.length<3)return;const xy=clipped.map(p=>[...pixel(p),1/p[2]]);
    if(xy.every(p=>p[0]<0)||xy.every(p=>p[0]>1280)||xy.every(p=>p[1]<0)||xy.every(p=>p[1]>720))return;
    queue.push({depth:clipped.reduce((v,p)=>v+p[2],0)/clipped.length,xy,color});
  }
  function transformed(p,org,angle){const co=Math.cos(angle),si=Math.sin(angle);
    return [org[0]+co*p[0]+si*p[2],org[1]+p[1],org[2]-si*p[0]+co*p[2]];}
  const cacheKey=JSON.stringify([key,layout,eye,aim,lens,cue.prop,cue.effect]);
  function drawParts(parts,loose=false,angle=0){
    for(const part of parts){
      if(shot==='overhead'&&part.group==='ceiling')continue;
      const org=loose?part.origin:shifted(part.group,part.origin);
      submit(part.points.map(p=>transformed(p,org,part.turn+angle)),paperTint(part.color,part.shade));
    }
  }
  let base=surfaceCache.get(cacheKey);
  if(!base){
    const light=key==='office'?{eye,lens,front,right,up,window:shifted('window',room.objects.window)}:null;
    const door=key==='office'?room.parts.filter(p=>p.group==='door'):[];
    drawParts(door.length?room.parts.filter(p=>p.group!=='door'):room.parts);
    if(objectParts)drawParts(objectParts,true);
    const scenery=door.length?queue.slice():[];
    const start=queue.length;drawParts(door);
    base={image:paintSurfaces(queue,room.clear,light),scenery,closed:queue.slice(start),door,light,tiles:new Map()};
    if(surfaceCache.size>=10)surfaceCache.delete(surfaceCache.keys().next().value);
    surfaceCache.set(cacheKey,base);
  }
  g.putImageData(base.image,0,0);
  if(doorFraction&&base.door.length){
    // Only the swept area needs new pixels. Keep the original room depth and lighting.
    let tile=base.tiles.get(doorFraction);
    if(!tile){
      queue.length=0;drawParts(base.door,false,-1.30*doorFraction);
      const points=[...base.closed,...queue].flatMap(poly=>poly.xy);
      const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
      const x=Math.max(0,Math.floor(Math.min(...xs))),y=Math.max(0,Math.floor(Math.min(...ys)));
      const w=Math.min(1280,Math.ceil(Math.max(...xs)))-x,h=Math.min(720,Math.ceil(Math.max(...ys)))-y;
      if(w>0&&h>0){
        const image=paintSurfaces([...base.scenery,...queue],room.clear,base.light,x,y,w,h);
        tile={image,x,y};base.tiles.set(doorFraction,tile);
      }
    }
    if(tile)g.putImageData(tile.image,tile.x,tile.y);
  }
  return {room,project,anchor:propAnchor,lens,hasProp:!!objectParts};
}
