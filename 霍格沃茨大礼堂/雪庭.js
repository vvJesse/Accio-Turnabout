'use strict';

// The in-game Great Hall entrance, and a winter view across the same precinct:
// https://m.wandoujia.com/apps/8076569/8333950434034805392.html
// https://www.9game.cn/news/5724756.html
function winterCourt(images) {
  const gateZ=28.64, sill=-.32, stairZ=30.35, tread=.40, rise=.15, count=3;
  const ground=sill-count*rise, half=7.18, end=48.5, bridgeEnd=61.5, opening=3.86;
  const hingeX=opening/2-.055,hingeZ=gateZ-.43;
  const leafAngle=side=>-side*(side<0?1.86:1.78);
  function blocksLeaf(x,z){
    if(z<hingeZ-2.14||z>hingeZ+.15)return false;
    return [-1,1].some(side=>{
      const angle=leafAngle(side),dx=-side*Math.cos(angle),dz=side*Math.sin(angle);
      const px=x-side*hingeX,pz=z-hingeZ,t=Math.max(0,Math.min(opening/2-.068,px*dx+pz*dz));
      return Math.hypot(px-t*dx,pz-t*dz)<.18;
    });
  }
  const views={
    snowDoor:{eye:[.61,1.37,23.70],aim:[-.12,1.43,30.6],fov:56},
    snowCourt:{eye:[-2.17,1.26,43.10],aim:[0,3.17,28.64],fov:58},
    snowFlight:{eye:[-8.1,18.2,77.5],aim:[5.4,7.4,32],fov:52},
    snowValley:{eye:[-7.7,6.3,52.4],aim:[-26.5,4.6,35.7],fov:55}
  };
  const snowStart=gateZ-.04, bridgeHalf=2.46;
  function ease(a,b,value){
    const t=Math.min(1,Math.max(0,(value-a)/(b-a)));return t*t*(3-2*t);
  }
  function noise2(x,z){
    const cell=(i,j)=>{let n=Math.imul(i,1597334677)^Math.imul(j,3812015801);n=Math.imul(n^(n>>>16),2246822519);return ((n^(n>>>13))>>>0)/4294967296;};
    const i=Math.floor(x),j=Math.floor(z),u=ease(0,1,x-i),v=ease(0,1,z-j);
    return (1-v)*((1-u)*cell(i,j)+u*cell(i+1,j))+v*((1-u)*cell(i,j+1)+u*cell(i+1,j+1));
  }
  function snowEdge(x){
    const jamb=Math.exp(-((Math.abs(x)-1.66)**2)/.22);
    return snowStart-.035-.34*jamb+.12*Math.sin(2.1*x+.6)+.12*(noise2(x*5.7,17)-.5);
  }
  function snowHeight(x,z){
    const front=z-snowEdge(x);
    const drift=(cx,cz,rx,rz)=>Math.exp(-(((x-cx)/rx)**2+((z-cz)/rz)**2));
    const ridge=noise2(.99*x+.59*z,.26*z-.18*x);
    const cross=.81*x+.54*z,along=.83*z-.56*x;
    const crest=Math.pow(.5+.5*Math.sin(3.4*cross+3.6*noise2(.58*x,.53*z)+.26*along),3);
    const wind=.089*crest*(.23+noise2(.43*x,.48*z))+.12*((ridge-.43)*1.6)+.034*(noise2(2.2*x+.60*z,.94*z)-.45);
    const buried=sill+(ground-sill)*ease(stairZ-.15,stairZ+count*tread+1.36,z);
    const deep=.47+.44*drift(-5.9,34.4,2.15,3.35)+.48*drift(3.7,43.1,2.9,2.75)
      +.23*drift(-.9,39.2,3.3,2.4)+.16*drift(-1.1,54.4,2.4,3.7)+wind;
    const apron=.12+.09*noise2(x*.95,z*.68)+.21*drift(-1.85,30.2,.85,1.31)+.16*drift(2.2,30.6,1.05,1.17);
    const bank=.27*drift(-6.65,41.0,1.24,4.30)+.23*drift(6.88,36.9,1.47,3.08);
    const depth=apron+(deep+bank-apron)*ease(30.0,33.25,z);
    return buried+.008+(front>0?depth*(1-Math.exp(-front/(.23+.41*noise2(x*1.16,8)))):0);
  }
  function floorAt(x,z){
    if(z>=28.14 && z<29.15 && Math.abs(x)<opening/2-.24)return snowHeight(x,z);
    if(z>=29.15 && z<stairZ+count*tread && Math.abs(x)<3.75)return snowHeight(x,z);
    if(z>=stairZ+count*tread && z<end-.22 && Math.abs(x)<half-.40)return snowHeight(x,z);
    if(z>=end-.22 && z<bridgeEnd-.36 && Math.abs(x)<1.95)return snowHeight(x,z);
    return null;
  }
  function build({T,scene,overhead,batch,arch,border,polygon,geo,faceted,wall,mats}){
    function section(name,parent=scene){const group=new T.Group();group.name=name;parent.add(group);return batch(group);}
    mats.winterDistance=new T.MeshBasicMaterial({side:T.DoubleSide,fog:false});mats.winterDistance.name='winterDistance';
    function surfaceMap(image,srgb=false){
      const tex=new T.CanvasTexture(image);tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.anisotropy=4;
      if(srgb)tex.colorSpace=T.SRGBColorSpace;return tex;
    }
    mats.powder=new T.MeshStandardMaterial({
      map:surfaceMap(images.color,true),normalMap:surfaceMap(images.normal),normalScale:new T.Vector2(.66,.66),
      roughnessMap:surfaceMap(images.rough),roughness:.98,side:T.DoubleSide
    });
    mats.powder.name='powder';
    // Windblown grains taper across the actual stone sill. UVs span the three stones together.
    const dustWidth=3.84,dustNear=gateZ-.566,dustFar=gateZ+.365;
    const dustCanvas=document.createElement('canvas');dustCanvas.width=1024;dustCanvas.height=256;
    const ctxDust=dustCanvas.getContext('2d'),dustPixels=ctxDust.createImageData(1024,256);
    let seed=1277;
    function randomGrain(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
    for(let iy=0;iy<256;iy++)for(let ix=0;ix<1024;ix++){
      const x=((ix+.5)/1024-.5)*dustWidth,z=dustNear+(iy+.5)*(dustFar-dustNear)/256;
      const d=z-snowEdge(x),cluster=noise2(x*26+z*5,z*34),flakes=randomGrain();
      const fingers=.044*(2*noise2(x*12,z*6)-1)+.036*(cluster-.5);
      const cover=ease(-.21,.023,d+fingers);
      const density=Math.max(0,Math.min(1,cover*1.19+.26*(cluster-.59)));
      const grain=ease(.12,.91,density+(flakes-.5)*.76);
      const vivid=216+28*randomGrain(),i=4*(iy*1024+ix);
      dustPixels.data[i]=vivid-7;dustPixels.data[i+1]=vivid+1;dustPixels.data[i+2]=vivid+9;
      dustPixels.data[i+3]=255*Math.min(1,grain*cover+cover*cover*.44);
    }
    ctxDust.putImageData(dustPixels,0,0);
    const dustMap=new T.CanvasTexture(dustCanvas);dustMap.colorSpace=T.SRGBColorSpace;dustMap.anisotropy=4;
    mats.frost=new T.MeshStandardMaterial({map:dustMap,transparent:true,depthWrite:false,roughness:.94,side:T.DoubleSide});
    mats.frost.name='frost';

    const face=section('礼堂外门和门楼'),yard=section('雪庭与廊桥'),snow=section('庭院积雪'),horizon=section('冬季山谷'),high=section('门楼屋顶与远塔',overhead);
    const stone='#948e88',shadow='#686776',trim='#b5ada1',slate='#49566c',snowTop='#ffffff';
    // The back of the foyer wall faces the court. Its two solid wings leave the portal open.
    const wing=(14.52-opening)/2;
    for(const sign of [-1,1]){
      face.inside([sign*(opening+wing)/2,sill,gateZ],[0,Math.PI,0],()=>wall(face,wing,6.35,true));
      face.inside([sign*(opening+wing)/2,sill,gateZ+.36],[0,0,0],()=>wall(face,wing,6.35,false));
    }
    const mouth=arch(opening,4.85,3.12);
    face.piece(polygon(mouth.slice(1,-1).concat([[opening/2,6.51],[-opening/2,6.51]]),.42),'stone',stone,[0,sill,gateZ-.04]);
    for(const depth of [-.25,.44])for(const [w,h,z,col] of [[0,0,0,shadow],[.28,.22,.065,trim],[.55,.43,.115,stone]]){
      const pts=arch(opening+w,4.85+h,3.12+h*.32);
      face.inside([0,sill,gateZ+depth],[0,0,0],()=>border(face,pts,z,.135,.19,col));
    }
    // The deep masonry reveal is continuous around the arch and into the dry sill.
    const jambPalette=['#90867b','#a19889','#948a7e','#a69b88'];
    for(const side of [-1,1]){
      for(let j=0;j<7;j++){
        const h=3.12/7;
        face.block(side*(opening/2+.15),sill+h*(j+.5),gateZ+.035,.37,h-.009,.78,jambPalette[(j+(side+1))%4]);
      }
      face.block(side*(opening/2+.17),sill+.14,gateZ+.04,.47,.28,.89,'#81796d');
      face.block(side*(opening/2+.155),sill+3.10,gateZ+.04,.49,.12,.87,'#aea391');
    }
    const outer=arch(opening+.66,5.17,3.12);
    function mix2(a,b,t){return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];}
    for(let k=1;k<mouth.length-2;k++){
      const points=[mix2(mouth[k],mouth[k+1],.012),mix2(mouth[k],mouth[k+1],.988),
        mix2(outer[k],outer[k+1],.988),mix2(outer[k],outer[k+1],.012)];
      face.piece(polygon(points,.78),'stone',jambPalette[(k+1)%4],[0,sill,gateZ-.355]);
    }
    // Three dressed stones mark the thickness of the doorway on the sheltered side.
    for(const [i,x] of [-1.28,0,1.28].entries()){
      face.block(x,sill-.046,gateZ-.10,1.271,.113,.94,['#847e73','#8c8478','#92887a'][i]);
      const a=x-.6355,b=x+.6355,y=sill+.0116;
      const dust=new T.BufferGeometry();
      dust.setAttribute('position',new T.Float32BufferAttribute([a,y,dustNear,b,y,dustNear,a,y,dustFar,b,y,dustFar],3));
      const ua=a/dustWidth+.5,ub=b/dustWidth+.5;
      dust.setAttribute('uv',new T.Float32BufferAttribute([ua,1,ub,1,ua,0,ub,0],2));
      dust.setIndex([0,2,1,1,2,3]);dust.computeVertexNormals();face.piece(dust,'frost','#ffffff',[0,0,0]);

    }
    for(const side of [-1,1]){
      const leaf=new T.Group();leaf.name=side<0?'外门左扇':'外门右扇';
      leaf.position.set(side*hingeX,sill,hingeZ);leaf.rotation.y=leafAngle(side);scene.add(leaf);
      const panel=batch(leaf),w=opening/2-.068;
      function crown(u){
        const px=opening/2-u;
        for(let j=6;j<mouth.length-1;j++){const a=mouth[j],b=mouth[j+1];
          if(px<=b[0]&&b[0]>a[0])return a[1]+(b[1]-a[1])*(px-a[0])/(b[0]-a[0])-.058;
        }
        return 3.06;
      }
      const right=u=>-side*u;
      // The backing closes the fine joints between the oak boards.
      const outline=[[right(0),.072],[right(w),.072],...Array.from({length:17},(_,i)=>{const u=w*(1-i/16);return [right(u),crown(u)];})];
      panel.piece(polygon(outline,.095),'wood','#4b372f',[0,0,-.05]);
      for(let j=0;j<8;j++){
        const u=j*w/8+.006,v=(j+1)*w/8-.006;
        panel.piece(polygon([[right(u),.078],[right(v),.078],[right(v),crown(v)],[right(u),crown(u)]],.116),
          'wood',['#755442','#6a4d3e','#785842','#70503b'][(j+(side+1))%4],[0,0,-.06]);
      }
      for(const depth of [-1,1]){
        const z=depth*.086;
        for(const u of [.11,w-.108])panel.block(right(u),(crown(u)+.07)/2,z,.151,crown(u)-.07,.072,'#755942','wood');
        for(const y of [.21,1.65,2.98])panel.block(right(w/2),y,z,w-.13,.16,.077,'#785b45','wood');
        for(const y of [.62,2.42]){
          const strap=[[.027,-.074],[.17,-.087],[.29,-.050],[1.16,-.040],[1.31,0],[1.16,.040],[.29,.050],[.17,.087],[.027,.074]].map(([u,h])=>[right(u),y+h]);
          panel.piece(polygon(strap,.031),'metal','#514842',[0,0,depth>0?.117:-.149]);
          for(const u of [.15,.42,1.08])panel.piece(faceted,'metal','#827567',[right(u),y,depth*.15],[.051,.051,.033]);
          panel.jar(0,y,0,.065,.065,.215,'#514a44','metal',12);
        }
        const latch=right(w-.29);
        panel.block(latch,1.29,z,.16,.26,.105,'#544a3f','metal');
        panel.piece(faceted,'metal','#9c896d',[latch,1.35,depth*.17],[.08,.066,.085]);
        panel.piece(geo('gate-pull',()=>new T.TorusGeometry(.091,.017,8,24)),'metal','#877661',[latch,1.25,depth*.18]);
      }
      for(const u of [.14,w-.14]){
        const h=crown(u)-.07;
        panel.beam([right(u),3.07,.096],[right(u),h,.096],.086,.048,'#8c6f51','wood');
      }
      panel.finish();
    }
    // High, narrow gable with recessed rose, moulded pointed canopy and lancet pinnacles.
    const profile=[[-3.66,0],[3.66,0],[3.66,1.10],[2.88,1.88],[1.54,3.26],[0,5.88],[-1.54,3.26],[-2.88,1.88],[-3.66,1.10]];
    high.piece(polygon(profile,2.12),'stone','#8b8180',[0,5.99,gateZ-1.49]);
    const ridge=profile.slice(2).map(p=>[p[0],p[1]+5.99]);
    border(high,ridge,gateZ+.70,.21,.26,shadow);border(high,ridge,gateZ+.79,.070,.21,'#d7e2f1');
    function pinnacle(s,x,y,z,r,h){
      s.jar(x,y+.10,z,r*1.13,r*1.20,.2,trim,'stone',8);
      s.jar(x,y+.27*h,z,r*.80,r*.98,h*.48,stone,'stone',8);
      s.jar(x,y+.53*h,z,r*.99,r*.95,.18,trim,'stone',8);
      s.jar(x,y+.76*h,z,.012,r*1.09,h*.50,slate,'stone',8);
      s.jar(x,y+.89*h,z,.01,r*.48,h*.24,'#c8d8ea','paper',8);
    }
    high.inside([0,sill,gateZ+.68],[0,0,0],()=>{
      for(const [w,h,y,col] of [[4.91,6.51,1.60,shadow],[4.55,6.21,1.62,trim]])border(high,arch(w,h,3.74),.04,.16,.17,col);
      const ring=geo('rose-rim',()=>new T.TorusGeometry(.62,.085,6,32));
      const disk=polygon(Array.from({length:32},(_,i)=>[.65*Math.cos(i*Math.PI/16),.65*Math.sin(i*Math.PI/16)]),.032,'rose-glazing');
      high.piece(disk,'glass','#8a8178',[0,6.92,.09]);high.piece(ring,'stone',trim,[0,6.92,.17]);
      for(let j=0;j<6;j++){const a=j*Math.PI/3;
        high.piece(ring,'stone',stone,[.30*Math.cos(a),6.92+.30*Math.sin(a),.19],[.42,.42,.68]);}
      border(high,[[-2.55,5.21],[-1.86,7.58],[0,9.78],[1.86,7.58],[2.55,5.21]],.12,.19,.20,trim);
    });
    for(const side of [-1,1]){
      const x=side*3.03;face.block(x,2.67,gateZ+.58,.53,5.98,.88,stone);face.block(x,.25,gateZ+.63,.79,1.13,1.00,trim);
      high.block(x,6.25,gateZ+.47,.49,1.60,.68,stone);pinnacle(high,x,6.99,gateZ+.50,.29,1.66);
    }
    pinnacle(high,0,11.68,gateZ-.10,.26,1.55);
    function lantern(s,x,y,z){
      s.block(x,y+.18,z-.09,.16,.39,.19,shadow,'metal');s.beam([x,y+.35,z-.07],[x,y+.38,z+.33],.052,.052,'#5a4840','metal');
      s.jar(x,y+.27,z+.32,.28,.13,.24,'#4c4650','metal',6);
      s.jar(x,y-.03,z+.32,.20,.14,.36,'#ffd28a','hot',6);
      for(const dx of [-.14,.14])s.beam([x+dx,y-.23,z+.4],[x+dx*1.20,y+.16,z+.4],.026,.028,'#4f4544','metal');
      s.jar(x,y-.27,z+.32,.175,.047,.14,'#5b4b48','metal',6);
    }
    for(const side of [-1,1])lantern(face,side*2.61,2.81,gateZ+.48);
    // Short stone apron and steps down into the snow.
    yard.block(0,sill-.18,29.45,7.95,.36,1.92,stone);
    for(let i=0;i<count;i++){
      const y=sill-(i+1)*rise;
      yard.block(0,y-.15,stairZ+(i+.5)*tread,7.9,.30,tread+.012,'#98969c');
      yard.block(0,y-.04,stairZ+i*tread+.034,7.91,.08,.065,'#b5b1b2');
    }
    const near=29.14,rows=23,row=(end-near)/rows;
    yard.block(0,ground-.46,(near+end)/2,half*2+.32,.89,end-near+.07,'#6e6d7c');
    for(let j=0;j<rows;j++){
      let x=-half;
      for(let k=0;x<half-.002;k++){
        const w=Math.min(half-x,k===0&&j%2?.69:1.39);
        yard.block(x+w/2,ground-.037,near+(j+.5)*row,w-.015,.076,row-.015,['#9b9ba2','#a4a2aa','#92969e','#9c99a1'][(j*3+k*7)%4]);
        x+=w;
      }
    }
    function ribbon(s,rows,color,material='silk'){
      const vertices=[],uv=[],indices=[];for(const [i,points] of rows.entries()){
        for(const [j,point] of points.entries()){vertices.push(...point);if(material==='powder'){
          const [x,,z]=point;uv.push((.96*x+.28*z)/1.64+.36*noise2(x*.54,z*.62),(.28*x-.96*z)/1.64+.29*noise2(z*.53,x*.61));
        }else if(material==='cliffStone'){const [x,y,z]=point;uv.push((x+z*.83)/4.1,y/4.5+.085*x);}
          else uv.push(j/(points.length-1),i/(rows.length-1));}
        if(i)for(let j=0;j<points.length-1;j++){const a=(i-1)*points.length+j,b=a+points.length;indices.push(a,b,a+1,a+1,b,b+1);}
      }
      const geom=new T.BufferGeometry();geom.setAttribute('position',new T.Float32BufferAttribute(vertices,3));geom.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geom.setIndex(indices);geom.computeVertexNormals();s.piece(geom,material,color,[0,0,0]);
    }
    // Shared vertices along the join keep the yard and bridge under one unbroken cover.
    function samples(from,to,spacing){
      const n=Math.ceil((to-from)/spacing);
      return Array.from({length:n+1},(_,i)=>from+(to-from)*i/n);
    }
    const bridgeX=samples(-bridgeHalf,bridgeHalf,.16);
    const yardX=[...samples(-half-.07,-bridgeHalf,.16).slice(0,-1),...bridgeX,...samples(bridgeHalf,half+.07,.16).slice(1)];
    function snowSheet(xs,z0,z1){
      const zs=z0===snowStart?[...samples(z0,z0+1.2,.065).slice(0,-1),...samples(z0+1.2,z1,.16)]:samples(z0,z1,.16);
      const rows=zs.map(z=>xs.map(x=>{
        const actualZ=z0===snowStart?z+(snowEdge(x)-z0)*(1-ease(z0,z0+1.2,z)):z;
        return [x,snowHeight(x,actualZ),actualZ];
      }));
      ribbon(snow,rows,snowTop,'powder');
      return rows;
    }
    function snowLip(edge){
      ribbon(snow,[edge,edge.map(([x,y,z])=>[x,ground-.09,z])],'#d4e2ee','powder');
    }
    const yardSnow=snowSheet(yardX,snowStart,end),bridgeSnow=snowSheet(bridgeX,end,bridgeEnd+.20);
    for(const rows of [yardSnow,bridgeSnow]){
      snowLip(rows.map(row=>row[0]));snowLip(rows.map(row=>row[row.length-1]));
    }
    // At the entrance the snow surface sinks into the stone and its scattered dusting.
    const yardEnd=yardSnow[yardSnow.length-1];
    snowLip(yardEnd.filter(([x])=>x<=-bridgeHalf));snowLip(yardEnd.filter(([x])=>x>=bridgeHalf));
    snowLip(bridgeSnow[bridgeSnow.length-1]);
    // Pierced Gothic stone screens: each bay has an actual opening, paired lights and a quatrefoil.
    function screen(s,width){
      const h=2.67,a=arch(width-.41,2.32,1.53),w=width/2;
      s.block(0,.23,0,width,.46,.33,'#898996');
      s.piece(polygon(a.slice(1,-1).concat([[w-.205,h],[-w+.205,h]]),.29),'stone',stone,[0,0,-.14]);
      for(const side of [-1,1])s.block(side*(w-.13),1.30,0,.26,2.60,.35,stone);
      border(s,a,.08,.084,.19,trim);
      for(const side of [-1,1])s.inside([side*(width-.45)/4,.32,0],[0,0,0],()=>border(s,arch((width-.45)/2,1.53,.91),0,.075,.15,trim));
      s.block(0,.83,0,.085,.82,.17,trim);s.block(0,2.73,0,width+.08,.16,.46,shadow);s.block(0,2.84,0,width+.08,.075,.47,'#e6efff','paper');
    }
    for(const side of [-1,1]){
      const n=8,w=(end-near)/n;
      for(let i=0;i<n;i++)yard.inside([side*half,ground,near+(i+.5)*w],[0,-side*Math.PI/2,0],()=>screen(yard,w));
      for(let i=0;i<=n;i++)pinnacle(yard,side*half,ground+2.69,near+i*w,.25,i%2===0?1.70:1.13);
      const wEnd=(half-2.42)/2;
      for(let i=0;i<2;i++)yard.inside([side*(2.42+(i+.5)*wEnd),ground,end],[0,0,0],()=>screen(yard,wEnd));
      pinnacle(yard,side*2.43,ground+2.66,end,.34,2.13);
    }
    // Rounded snow overhangs on the coping give the drift below a visible scale.
    function cappedRail(x0,z0,x1,z1,y,width){
      const length=Math.hypot(x1-x0,z1-z0),dx=(x1-x0)/length,dz=(z1-z0)/length;
      const sections=samples(0,length,.15).map(t=>{
        const x=x0+dx*t,z=z0+dz*t;
        const cover=.045+.075*noise2(x*1.3,z*1.3);
        return [-1,-.83,-.45,0,.56,.88,1].map(u=>{
          const widthAtPoint=width*(.96+.11*noise2(x*2.3+u,z*2.3-u));
          const height=cover*(1-Math.pow(Math.abs(u),2.7))-.007*Math.abs(u);
          return [x+u*widthAtPoint*dz,y+height,z-u*widthAtPoint*dx];
        });
      });
      ribbon(snow,sections,snowTop,'powder');
    }
    for(const side of [-1,1]){
      cappedRail(side*half,near,side*half,end,ground+2.875,.24);
      cappedRail(side*2.42,end,side*half,end,ground+2.875,.24);
      cappedRail(side*2.37,end,side*2.37,bridgeEnd,ground+.85,.20);
    }
    const deck=(bridgeEnd-end);
    yard.block(0,ground-.22,end+deck/2,4.91,.44,deck+.075,'#999ca7');
    for(let i=0;i<24;i++)yard.block(0,ground-.031,end+(i+.5)*deck/24,4.78,.066,deck/24-.016,'#aab1bd');
    for(const side of [-1,1]){
      yard.block(side*2.37,ground+.37,end+deck/2,.29,.78,deck,'#8e929e');yard.block(side*2.37,ground+.80,end+deck/2,.40,.10,deck,'#e3ebf7','paper');
      for(let i=0;i<=2;i++){const z=end+i*deck/2;yard.block(side*2.38,ground+.51,z,.48,1.02,.47,stone);pinnacle(yard,side*2.38,ground+1,z,.22,.76);}
    }
    for(let j=0;j<3;j++){
      const span=deck/3,w=span-.71,h=5.8;const a=arch(w,h,3.7);
      for(const x of [-2.29,2.29])yard.inside([x,ground-h-.35,end+(j+.5)*span],[0,Math.PI/2,0],()=>{
        yard.piece(polygon(a.slice(1,-1).concat([[w/2,h],[-w/2,h]]),.25),'stone','#868995',[0,0,0]);border(yard,a,.08,.19,.25,'#9696a1');
      });
      yard.block(0,ground-4,end+j*span,4.75,7.58,.85,'#7c7e87');
    }
    // Silhouettes of roofs and turrets behind the gatehouse, and the snow valley beyond the arcade.
    function tower(x,z,r,top,spire){
      high.jar(x,(top-2)/2,z,r,r*1.12,top+2,'#8c8790','stone',12);
      for(const y of [top*.44,top-.30])high.jar(x,y,z,r*1.09,r*1.08,.26,trim,'stone',12);
      for(let j=0;j<12;j+=2){let a=j*Math.PI/6;high.inside([x+r*.99*Math.sin(a),top-1.58,z+r*.99*Math.cos(a)],[0,a,0],()=>{
        high.block(0,0,0,.34,1.02,.08,'#665a58');high.block(0,-.025,.05,.15,.71,.04,'#f7ce88','hot');
      });}
      high.jar(x,top+spire*.5,z,.03,r*1.24,spire,slate,'stone',12);
      high.jar(x,top+spire*.755,z,.018,r*.596,spire*.51,'#b1c4db','paper',12);
    }
    tower(-9.8,11.5,2.40,8.0,4.95);tower(-12.9,7.1,1.34,7.2,4.10);tower(13.2,10.5,2.36,13.8,6.0);
    // A pitched outer roof covers the existing enchanted ceiling when seen from outside.
    for(const sign of [-1,1]){
      const ang=sign*Math.atan2(4.05,7.62);
      high.block(sign*3.80,10.57,0,8.70,.17,40.3,'#758295','stone',[0,0,-ang]);
      high.block(sign*3.80,10.67,-.15,8.53,.055,39.85,'#c3d2e2','silk',[0,0,-ang]);
      high.block(sign*3.52,6.72,24.42,7.36,.22,8.88,slate,'stone',[0,0,-sign*.19]);
    }
    // The upper stair hall adjoins the court. Dress both exposed elevations and its roof.
    const glass=arch(1.32,2.90,1.91);
    function window(s,x,y,z,turn){
      s.inside([x,y,z],[0,turn,0],()=>{
        s.piece(polygon(glass,.063),'stone','#474854',[0,0,.035]);border(s,glass,.115,.11,.14,trim);
        for(const side of [-1,1]){
          s.inside([side*.306,.16,.092],[0,0,0],()=>{
            const lite=arch(.49,2.23,1.63);
            s.piece(polygon(lite,.024),'glass','#c1ac88',[0,0,0]);
            border(s,lite,.039,.046,.055,shadow);s.block(0,.91,.047,.04,1.78,.04,shadow);
            s.block(0,1.07,.049,.46,.046,.035,shadow);
          });
        }
        s.block(0,-.045,.12,1.58,.13,.29,trim);
      });
    }
    for(const x of [9.55,12.25,14.95,17.65,20.15])window(face,x,4.83,35.06,0);
    for(const z of [29.10,32.55])window(face,7.88,4.90,z,-Math.PI/2);
    for(const x of [8.12,11.01,13.66,16.36,19.03,21.28]){
      face.block(x,3.90,35.12,.32,9.33,.41,stone);high.block(x,9.26,35.25,.48,.25,.56,trim);
      pinnacle(high,x,9.52,35.20,.22,1.05);
    }
    for(const sign of [-1,1]){
      const x=14.78+sign*3.35,tilt=-sign*Math.atan2(2.63,6.87);
      high.block(x,10.84,24.95,7.42,.25,20.19,slate,'stone',[0,0,tilt]);
      high.block(x,10.97,24.93,7.31,.075,20.0,'#d7e4ed','silk',[0,0,tilt]);
    }
    high.piece(polygon([[-6.82,0],[6.82,0],[0,2.70]],.30),'stone',stone,[14.77,9.50,34.88]);
    high.block(14.77,9.55,35.12,13.78,.23,.45,trim);
    for(const dx of [-.48,0,.48])high.block(14.77+dx,10.35,35.19,.17,.78,.05,'#686370');
    // Solid rock beneath the terrace and towers. The bridge crosses the gap to the far bank.
    const shelves=[];
    function promontory(outline){
      shelves.push(outline);const shelfY=-1.035-(shelves.length-1)*.036;
      const top=[],ledge=[],rock=[],foot=[];
      for(let i=0;i<outline.length;i++){
        const [a,b]=outline[i],[c,d]=outline[(i+1)%outline.length],dist=Math.hypot(c-a,d-b),n=Math.ceil(dist/1.5);
        const dx=(d-b)/dist,dz=(a-c)/dist;
        for(let j=0;j<n;j++){
          const t=j/n,x=a+(c-a)*t,z=b+(d-b)*t;
          const notch=(noise2(x*.62,z*.7)-.37)*.87;
          top.push([x,shelfY,z]);ledge.push([x+dx*notch,-1.58-.55*noise2(x,z),z+dz*notch]);
          rock.push([x+dx*(.45+notch*2),-4.3-1.8*noise2(x*.52,z*.58),z+dz*(.45+notch*2)]);
          foot.push([x+dx*(1.7+notch*2.3),-14.4-1.3*noise2(x,z),z+dz*(1.7+notch*2.3)]);
        }
      }
      for(const ring of [top,ledge,rock,foot])ring.push(ring[0]);
      const cx=outline.reduce((a,p)=>a+p[0],0)/outline.length,cz=outline.reduce((a,p)=>a+p[1],0)/outline.length;
      ribbon(horizon,[top.map(()=>[cx,shelfY-.006,cz]),top,ledge],'#ccd6da');
      ribbon(horizon,[ledge,rock,foot],'#a3abad','cliffStone');
    }
    promontory([[-17,-21],[4,-22],[15,-18],[21,5],[23,27],[22.3,37],[14.1,38.2],[9.3,41.1],[8,47.9],[6,49.1],[1.9,49.25],[-5,49.12],[-9,47.75],[-9.4,38],[-10.2,31],[-11.8,19],[-15.9,17]]);
    promontory([[-10,65.2],[-4,62.1],[-2.8,61.0],[2.7,61.0],[7.4,63.0],[12,65],[15,76],[-15,76]]);
    buildCastleExterior({T,mats,section,overhead,geo,polygon,arch,border,faceted,promontory});
    buildWinterLandscape({T,horizon,mats,shelves,images});
    for(const b of [face,yard,snow,high,horizon])b.finish();
    scene.traverse(o=>{
      if(!o.isMesh)return;
      if([mats.winterSky,mats.winterIce,mats.ridgePhoto,mats.forestedFoothill].includes(o.material)){o.castShadow=false;o.receiveShadow=false;}
      if(o.material===mats.frost||o.material===mats.powder)o.castShadow=false;
    });
  }
  return {views,floorAt,blocksLeaf,build};
}

