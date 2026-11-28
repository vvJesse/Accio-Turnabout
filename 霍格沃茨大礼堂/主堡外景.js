'use strict';

// Exterior elevation from the author's aerial view, looking from the entrance bridge.
function buildCastleExterior({T,mats,section,overhead,geo,polygon,arch,border,promontory}){
  const tau=2*Math.PI;
  const towerStone='#c3ae8a',stoneLight='#d9c9a7',shadowStone='#908476',roof='#405069',ridge='#637186';
  const keep=section('主堡大圆塔',overhead),back=section('主堡后翼与尖塔',overhead);
  const east=section('主堡东翼与高架廊',overhead),bell=section('礼堂山墙钟塔',overhead);
  let seed=2083;
  function random(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;}
  function masonry(key,rows,cols,slates){
    const c=document.createElement('canvas');c.width=c.height=512;const g=c.getContext('2d');
    const h=c.height/rows,w=c.width/cols;
    g.fillStyle=slates?'#8c8991':'#afa99d';g.fillRect(0,0,c.width,c.height);
    for(let j=0;j<rows;j++){
      const shift=(j%2)*w*.5;
      const edges=Array.from({length:cols+1},(_,i)=>i*w+(i===0||i===cols?0:(random()-.5)*w*.46));
      for(let i=0;i<cols;i++){
        const grey=Math.floor((slates?187:220)+random()*(slates?40:19));
        const x=edges[i]-shift,size=edges[i+1]-edges[i];
        g.fillStyle='rgb('+[grey,grey-1,grey-3].join(',')+')';
        for(const off of [0,c.width]){
          g.fillRect(x+off+1,j*h+.8,size-1.35,h-1.25);
          g.fillStyle='rgba(250,249,241,.22)';g.fillRect(x+off+1,j*h+1,size-1.5,1);
          g.fillStyle='rgb('+[grey,grey-1,grey-3].join(',')+')';
        }
      }
    }
    const pixels=g.getImageData(0,0,c.width,c.height);
    for(let i=0;i<pixels.data.length;i+=4){
      const q=(random()-.5)*12;for(let j=0;j<3;j++)pixels.data[i+j]+=q;
    }
    g.putImageData(pixels,0,0);
    const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=4;
    mats[key]=new T.MeshStandardMaterial({map:t,roughness:.89,side:T.DoubleSide});mats[key].name=key;
  }
  masonry('castleAshlar',15,7,false);masonry('castleSlate',21,12,true);

  function surface(vertices,uv,indices){
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();return g;
  }
  // Connect horizontal profiles so the eave flares before the roof draws into its spire.
  function revolve(part,x,z,profile,mat,color){
    const segments=36,v=[],uv=[],faces=[],tile=mat==='castleSlate'?4.1:4.8;
    const repeat=Math.max(1,Math.round(tau*profile[0][1]/tile));
    let run=0;
    profile.forEach(([y,r],j)=>{
      if(j)run+=Math.hypot(y-profile[j-1][0],r-profile[j-1][1]);
      for(let i=0;i<=segments;i++){
        const a=tau*i/segments;v.push(r*Math.sin(a),y,r*Math.cos(a));uv.push(i*repeat/segments,run/tile);
        if(i<segments&&j<profile.length-1){
          const n=j*(segments+1)+i,m=n+segments+1;faces.push(n,n+1,m,m,n+1,m+1);
        }
      }
    });
    part.piece(surface(v,uv,faces),mat,color,[x,0,z]);
  }
  function turretWindow(part,w,h,glazed=true){
    const surround=geo('keep-window-trim',()=>polygon(arch(1,1,.69),.08));
    part.piece(surround,'stone','#a99b85',[0,0,0],[w,h,1]);
    part.piece(surround,'stone','#4a4949',[0,.10*h,.05],[w*.78,h*.82,1]);
    if(glazed){
      part.piece(surround,'glass','#7a8b96',[0,.14*h,.10],[w*.59,h*.70,.60]);
      part.block(0,h*.46,.17,w*.057,h*.64,.04,shadowStone);
      part.block(0,h*.43,.17,w*.56,.060,.035,shadowStone);
    }
    part.block(0,.025,.10,w*1.07,.12,.24,stoneLight);
  }
  function dormer(part,x,z,y,a,w,h){
    part.inside([x,y,z],[0,a,0],()=>{
      const outline=[[-w/2,0],[w/2,0],[w*.49,h*.60],[0,h],[-w*.49,h*.60]];
      part.piece(polygon(outline,w*.64),'stone','#a4937b',[0,0,-w*.59]);
      part.inside([0,.06,w*.06],[0,0,0],()=>turretWindow(part,w*.70,h*.70));
      for(const sign of [-1,1]){
        part.beam([sign*w*.59,h*.56,w*.105],[0,h*1.08,w*.105],w*.11,w*.17,ridge,'metal');
        const cap=[[0,h*1.05,-w*.55],[sign*w*.57,h*.60,-w*.55],[sign*w*.57,h*.60,w*.10],[0,h*1.05,w*.10]];
        const slope=geo('dormer-slate-'+w+'-'+h+'-'+sign,()=>surface(cap.flat(),[0,0,1,0,1,1,0,1],[0,1,2,0,2,3]));
        part.piece(slope,'castleSlate',roof,[0,0,0]);
      }
    });
  }
  function corbels(part,x,z,y,r,n,size){
    part.jar(x,y+.13*size,z,r+size*.39,r+.06,size*.53,stoneLight,'stone',36);
    for(let i=0;i<n;i++){
      const a=tau*(i+.5)/n;
      part.inside([x+r*Math.sin(a),y,z+r*Math.cos(a)],[0,a,0],()=>{
        part.block(0,-.22*size,.10*size,.31*size,.62*size,.34*size,shadowStone);
        part.block(0,-.03*size,.15*size,.40*size,.23*size,.41*size,stoneLight);
      });
    }
  }
  function tower(part,x,z,r,base,wallTop,spire,major=false){
    const h=wallTop-base;
    const levels=major?[[0,1.03],[.08,1.015],[.32,.915],[.35,1.005],[.58,1.026],[.62,1.11],[.94,1.15],[1,1.265]]:
      [[0,1.025],[.13,1],[.77,.94],[.87,.99],[1,1.055]];
    const radial=y=>{
      const t=(y-base)/h;
      for(let j=1;j<levels.length;j++)if(t<=levels[j][0]){
        const [f,q]=levels[j-1],[ff,qq]=levels[j];return r*(q+(qq-q)*(t-f)/(ff-f));
      }
      return r*levels[levels.length-1][1];
    };
    revolve(part,x,z,levels.map(([f,q])=>[base+f*h,q*r]),'castleAshlar',major?towerStone:'#ad9c85');
    for(const f of major?[.34,.615,.985]:[.86,.99]){
      const y=base+f*h,rad=radial(y);corbels(part,x,z,y,rad,major?34:Math.max(12,Math.floor(r*7)),major?.87:.52);
    }
    for(const [row,f] of (major?[.19,.285,.425,.53,.73,.86]:[.32,.62,.79]).entries()){
      const count=major?(f>.7?11:9):7;
      for(let i=0;i<count;i++){
        const a=tau*(i+(row%2)*.5)/count+.12,y=base+f*h,radius=radial(y);
        part.inside([x+radius*Math.sin(a),y,z+radius*Math.cos(a)],[0,a,0],()=>{
          if(major&&f>.80)turretWindow(part,.47,.97,false);
          else{part.block(0,.22,.015,major?.21:.14,major?.56:.43,.07,'#544e4a');part.block(0,.48,.055,major?.32:.21,.075,.10,stoneLight);}
        });
      }
    }
    const eave=r*(major?1.30:1.15),p=[[0,1],[.035,1.024],[.10,.89],[.27,.66],[.49,.44],[.70,.26],[.90,.094],[1,.018]];
    revolve(part,x,z,p.map(([f,q])=>[wallTop+spire*f,eave*q]),'castleSlate',roof);
    for(const [j,f] of (major?[.0,.10,.28]:[0,.11]).entries()){
      const rad=eave*(j===0?1.015:j===1?.89:.65);
      part.jar(x,wallTop+f*spire+.06,z,rad*.995,rad+.04,.105,ridge,'metal',36);
    }
    if(r>=1.4){
      const n=major?9:6,rr=eave*.87;
      for(let i=0;i<n;i++){
        const a=tau*i/n+.17;
        dormer(part,x+rr*Math.sin(a),z+rr*Math.cos(a),wallTop+spire*.095,a,major?.92:.60,major?1.58:1.04);
      }
    }
    part.jar(x,wallTop+spire+.47,z,.024,.064,.94,'#524b44','metal',8);
    part.block(x,wallTop+spire+.64,z,.38,.042,.045,'#5d554a','metal');
  }
  function hippedWing(part,x,z,w,d,y,eave,peak){
    part.block(x,(y+eave)/2,z,w,eave-y,d,'#ad9b84');
    for(const h of [y+.3,eave*.58,eave-.23])part.block(x,h,z,w+.24,.18,d+.26,'#b9ad96');
    const a=w/2+.36,b=d/2+.38,short=Math.min(a*.74,b*.65);
    const p=[[-a,eave,-b],[a,eave,-b],[a,eave,b],[-a,eave,b],[0,peak,-b+short],[0,peak,b-short]];
    for(const face of [[0,3,5,4],[2,1,4,5],[1,0,4],[3,2,5]]){
      const v=[],uv=[];for(const id of face){
        const [xx,yy,zz]=p[id];v.push(xx,yy,zz);uv.push((face.length===4?zz:xx)/4.1,(yy-eave)/3.4);
      }
      part.piece(surface(v,uv,face.length===4?[0,1,2,0,2,3]:[0,1,2]),'castleSlate',roof,[x,0,z]);
    }
    part.block(x,peak,z,.14,.15,(b-short)*2,ridge,'metal');
    for(const side of [-1,1]){
      for(let i=1;i<=4;i++){
        const zz=z-d/2+i*d/5;part.inside([x+side*w/2,eave-3.45,zz],[0,side*Math.PI/2,0],()=>turretWindow(part,1.03,2.15));
      }
      for(let j=1;j<=3;j++){
        const xx=x-w/2+j*w/4;part.inside([xx,eave-3.47,z+side*d/2],[0,side<0?Math.PI:0,0],()=>turretWindow(part,1.08,2.2));
      }
      for(let j=0;j<3;j++)dormer(part,x+side*(a-.64),z+(j-1)*d*.225,eave+.86,side*Math.PI/2,.89,1.56);
    }
  }
  // The tower has its own rock shelf beyond the portrait stair hall.
  promontory([[8.4,35.7],[14,28],[22,26.8],[26.7,34.5],[25.7,40.0],[22.1,44.4],[16.1,48.7],[12,47.8],[9.4,45.1]]);
  promontory([[20,6],[35,4],[42,8],[46.5,16],[46.4,28],[43.1,35.8],[36,37.2],[28.1,36.8],[22.8,33],[21.7,25.6]]);
  promontory([[31.7,38.2],[38,35.2],[47.2,35.6],[51.8,41.6],[50.4,49.3],[44.7,53.3],[37.6,52.8],[32.4,48.9]]);
  tower(keep,14.6,41.35,4.85,-1.35,22.8,14.4,true);
  hippedWing(back,34.5,24.7,13.5,18.6,-1.1,14.1,24.9);
  for(const t of [[28.2,33.0,2.32,15.6,11.5],[39.5,33.1,3.06,17.4,17.8],[28.3,16.5,2.10,18.4,11.5],[40.3,17.1,2.65,19.4,14.4],[43.3,26.6,1.82,14.8,9.2]])
    tower(back,t[0],t[1],t[2],-1.25,t[3],t[4]);
  hippedWing(east,40.8,43.4,10.3,12.8,-1.1,9.8,16.1);
  for(const t of [[36.3,47.6,2.12,10.35,6.65],[45.2,38.5,2.42,12.5,8.66],[35.7,38.7,1.62,10.6,6.7]])
    tower(east,t[0],t[1],t[2],-1.2,t[3],t[4]);

  // The abutments are founded on separate shelves. The arched opening passes fully through.
  const left=18.1,right=37.9,span=right-left,mid=(left+right)/2,depth=2.26;
  const deck=2.10,soffit=1.28,foot=-9.80,spring=-3.15,opening=10.6;
  const curve=arch(opening,soffit-spring,1.70);
  const front=[[-span/2,foot],[-opening/2,foot],...curve.slice(1,-1).map(([xx,yy])=>[xx,spring+yy]),[opening/2,foot],[span/2,foot],[span/2,deck],[-span/2,deck]];
  east.inside([mid,0,40.3],[0,0,0],()=>{
    east.piece(polygon(front,depth),'stone','#a99880',[0,0,-depth/2]);
    for(const side of [-1,1]){
      const zz=side*(depth/2+.09);border(east,curve.slice(1,-1).map(([xx,yy])=>[xx,yy+spring]),zz,.32,.21,'#c2b297');
      east.block(0,deck+.29,zz,span,.61,.23,'#ac9b83');east.block(0,deck+.63,zz,span,.13,.34,'#d6dbe0');
      for(let i=-4;i<=4;i++)east.block(i*1.97,deck+.35,zz,.28,.82,.39,'#b5a48c');
    }
  });

  // Slender belfry rising on the ridge behind the gable on the courtyard axis.
  tower(bell,0,19.4,1.09,7.02,14.5,6.52);
  for(const s of [-1,1])tower(bell,s*1.34,20.0,.49,8.55,13.3,3.5);
  for(const group of [keep,back,east,bell])group.finish();
}
