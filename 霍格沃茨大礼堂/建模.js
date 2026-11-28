'use strict';
// Visual references: film interiors and the surviving Leavesden set.
// https://www.harrypotter.com/fact-file/locations/the-great-hall
// https://www.wbstudiotour.co.uk/the-experience/explore-the-tour/sets/the-great-hall/
// Independent scale interpretation for the project's four-table banquet layout.
function makeGreatHall(T,scene,castle=null) {
  const {mats,random,halo}=hallSurfaces(T);
  const room=new T.Group(), overhead=new T.Group(), tables=[];
  scene.add(room,overhead);
  const shapes=new Map(),identity=new T.Matrix4(),up=new T.Vector3(0,1,0);
  const v=(p)=>new T.Vector3(...p);
  const obj=new T.Object3D();
  function transform(p=[0,0,0],s=[1,1,1],rot=[0,0,0]){
    obj.position.set(...p);obj.scale.set(...s);obj.rotation.set(...rot);obj.updateMatrix();return obj.matrix.clone();
  }
  function geo(key,build){if(!shapes.has(key))shapes.set(key,build());return shapes.get(key);}
  const cube=geo('cube',()=>new T.BoxGeometry(1,1,1));
  const faceted=geo('rock',()=>new T.IcosahedronGeometry(.5,1));
  const sharpRock=geo('chip',()=>new T.IcosahedronGeometry(.5,0));
  function cylinder(rt,rb,segments){return geo('cyl'+[rt,rb,segments],()=>new T.CylinderGeometry(rt,rb,1,segments));}
  function polygon(points,thickness=.1,key=points.join('/')+'_'+thickness) {
    return geo(key,()=>{
      const s=new T.Shape();points.forEach(([x,y],i)=>i?s.lineTo(x,y):s.moveTo(x,y));s.closePath();
      const g=new T.ExtrudeGeometry(s,{depth:thickness,bevelEnabled:false,curveSegments:10});g.computeBoundingBox();
      const {min,max}=g.boundingBox,a=g.attributes.position,uv=g.attributes.uv;
      for(let i=0;i<a.count;i++)uv.setXY(i,(a.getX(i)-min.x)/(max.x-min.x||1),(a.getY(i)-min.y)/(max.y-min.y||1));return g;
    });
  }
  function batch(root){
    const bins=new Map();let frame=identity;
    function put(geometry,m,c,M){const key=geometry.uuid+m;if(!bins.has(key))bins.set(key,{geometry,mat:m,list:[]});
      bins.get(key).list.push([new T.Matrix4().multiplyMatrices(frame,M),c]);}
    function piece(g,m,c,p,s=[1,1,1],r){put(g,m,c,transform(p,s,r));}
    function block(x,y,z,w,h,d,c,m='stone',rot){piece(cube,m,c,[x,y,z],[w,h,d],rot);}
    function jar(x,y,z,rt,rb,h,c,m='metal',n=12){piece(cylinder(rt,rb,n),m,c,[x,y,z],[1,h,1]);}
    function beam(a,b,w,d,c,m='wood'){
      const p=v(a),q=v(b),direction=q.clone().sub(p);const rot=new T.Quaternion().setFromUnitVectors(up,direction.clone().normalize());
      put(cube,m,c,new T.Matrix4().compose(p.add(q).multiplyScalar(.5),rot,new T.Vector3(w,direction.length(),d)));
    }
    function inside(p,r,fun){const old=frame;frame=old.clone().multiply(transform(p,[1,1,1],r));try{fun();}finally{frame=old;}}
    function finish(){for(const {geometry,mat,list} of bins.values()){
      const mesh=new T.InstancedMesh(geometry,mats[mat],list.length);for(let i=0;i<list.length;i++){mesh.setMatrixAt(i,list[i][0]);mesh.setColorAt(i,new T.Color(list[i][1]));}
      mesh.castShadow=!['sky','glass','hot'].includes(mat);mesh.receiveShadow=true;root.add(mesh);
    }}
    return {piece,block,jar,beam,inside,finish};
  }
  const b=batch(room),roof=batch(overhead),choose=a=>a[Math.floor(random()*a.length)];
  const floor=['#a29b82','#aaa388','#9b9987','#ada083','#8b8a7a','#aa9a7d','#9e9780'];
  const ashlars=['#b19a78','#ba9d79','#ae9577','#c3aa85','#ab9275','#b9a286','#c1a786'];
  const oak='#61402f',oakHi='#895d3e',oakDark='#422f2b',mould='#ba9f7b',lightStone='#d0b894';
  const H=8.5, halfW=7.25, end=19.8;
  b.block(0,-.14,0,14.8,.24,40.1,'#686557');
  for(let row=0;row<40;row++){let x=-halfW;let index=0;while(x<halfW-.005){
    const width=Math.min(halfW-x,index++===0&&row%2?.65:1.15+random()*.67);
    b.block(x+width/2,-.033,-end+row+.49,width-.014,.072,.984,choose(floor));x+=width;
  }}
  function masonry(s,width,height){
    s.block(0,height/2,-.22,width,height,.38,'#83745e');
    for(let j=0;j<Math.ceil(height/.52);j++){
      let x=-width/2,i=0;while(x<width/2-.01){const w=Math.min(width/2-x,(j%2&&i===0)?.64:1.05+random()*.63);
        s.block(x+w/2,j*.52+.254,-.025,w-.013,.51,.10+random()*.026,choose(ashlars));x+=w;i++;}
    }
  }
  function panels(s,width){
    s.block(0,.77,.08,width,1.54,.13,oakDark,'wood');
    const count=Math.round(width/.72),w=width/count;
    for(let i=0;i<count;i++){const x=-width/2+(i+.5)*w;
      for(const level of [.44,1.11]){s.block(x,level,.158,w-.1,.51,.073,oak,'wood');s.block(x,level,.205,w-.19,.404,.045,'#72503b','wood');}
      s.block(x-w/2,.80,.19,.058,1.5,.1,oakHi,'wood');}
    for(const [y,h] of [[.10,.15],[.77,.09],[1.53,.13],[1.62,.055]])s.block(0,y,.21,width,h,.19,oakHi,'wood');
  }
  function arch(w,h,spring){
    const a=w/2;return [[-a,0],[-a,spring],[-.97*a,spring+.20*(h-spring)],[-.87*a,spring+.42*(h-spring)],[-.69*a,spring+.64*(h-spring)],[-.43*a,spring+.84*(h-spring)],[0,h],[.43*a,spring+.84*(h-spring)],[.69*a,spring+.64*(h-spring)],[.87*a,spring+.42*(h-spring)],[.97*a,spring+.20*(h-spring)],[a,spring],[a,0]];
  }
  function border(s,points,z,w,d,c,mat='stone'){
    for(let i=1;i<points.length;i++)s.beam([...points[i-1],z],[...points[i],z],w,d,c,mat);
  }
  function windowBay(s,w,h,base,lights,grand=false){
    s.inside([0,base,0],[0,0,0],()=>{
      const spring=h*(grand?.90:.74),outer=arch(w,h,spring);
      s.piece(polygon(outer,.06),'stone','#615e55',[0,0,.07]);
      s.piece(polygon(arch(w*.915,h-.13,spring-.03),.018),castle&&grand?'sky':'glass',castle&&grand?'#9eacc1':'#ffffff',[0,.018,.18]);
      border(s,outer,.17,grand?.23:.16,.24,mould);border(s,arch(w+.31,h+.22,spring+.07),.115,.076,.16,lightStone);
      border(s,arch(w*.925,h-.10,spring-.02),.245,.05,.09,'#85775e');
      const unit=w*.91/lights;
      for(let i=0;i<lights;i++){const x=(i-(lights-1)/2)*unit,top=h-(grand?.18:.22)-Math.pow(Math.abs(x)/(w/2),1.6)*(h-spring);
        s.inside([x,top-.77,.22],[0,0,0],()=>border(s,arch(unit*.96,.71,.27),0,.047,.075,mould));
        if(i){const xp=x-unit/2;s.block(xp,top/2,.26,grand?.085:.065,top,.12,mould);}}
      for(const y of grand?[h*.36,h*.67]:[h*.47])s.block(0,y,.27,w-.07,.081,.14,mould);
      s.block(0,.015,.22,w+.26,.15,.32,lightStone);
    });
  }
  function fireplace(s){
    const mouth=arch(2.65,1.94,1.36);
    s.piece(polygon(mouth),'paper','#251e24',[0,0,.31]);border(s,mouth,.52,.26,.55,'#aa947a');
    s.block(0,2.02,.53,3.74,.34,.96,'#7f786c');s.block(0,2.19,.53,3.87,.11,1.12,'#a5997e');
    const hood=[[-1.90,0],[-.64,2.37],[.64,2.37],[1.90,0]];
    s.piece(polygon(hood,.40),'stone','#8a8d80',[0,2.24,.30]);
    for(const x of [-1.06,-.52,0,.52,1.06])s.block(x,2.70,.732,.19,.19,.028,'#50534f','metal',[0,0,.78]);
    for(const sign of [-1,1]){
      s.block(sign*1.52,1.20,.53,.30,1.54,.60,'#9f8e74');s.block(sign*1.52,1.80,.59,.51,.23,.82,'#b39e7f');
      for(let tier=0;tier<3;tier++)s.block(0,2.28+tier*.67,.723,3.46-tier*.70,.034,.040,'#a7a28e');
      s.beam([sign*1.82,2.26,.732],[sign*.62,4.59,.73],.073,.05,'#646d63','metal');
    }
    for(const x of [-.62,0,.62]){s.piece(polygon([[0,.16],[.11,0],[0,-.16],[-.11,0]],.038),'metal','#767d70',[x,3.21,.72]);}
    for(let i=0;i<4;i++)s.beam([-.68+i*.27,.17,.65],[.08+i*.27,.26,.72],.105,.091,'#574136');
    s.block(0,4.64,.49,1.46,.15,.59,'#aca088');s.block(0,.08,.65,3.42,.16,1.34,'#877a65');
    for(let i=0;i<7;i++){const x=(i-3)*.23;s.jar(x,.29,.61,.07,.115,.38,'#824b31','wood',7);
      if(i%2===0){s.piece(sharpRock,'hot','#e3964f',[x,.38,.70],[.11,.39,.105]);}}
    s.block(0,.128,.80,2.23,.074,.49,'#4c4139');
    for(let i=0;i<8;i++){
      const x=(i-3.5)*.162,h=.21+(i*7%5)*.051;
      const flame=[[-.075,0],[-.087,.09],[-.041,h*.55],[-.015,h],[.031,h*.72],[.082,.105],[.069,.02]];
      s.piece(polygon(flame,.033),'hot',i%2?'#f7ad53':'#ec863f',[x,.23,.88]);
      s.piece(sharpRock,'hot','#ffcf72',[x,.28,.931],[.090,.16,.062]);
    }
    for(let i=-3;i<=3;i++)s.beam([i*.20,.16,.98],[i*.20,.27,.98],.026,.035,'#564b40','metal');
  }
  function wingBeast(s){
    s.jar(0,2.44,.31,.42,.25,.56,'#827156','stone',8);s.jar(0,2.75,.34,.46,.46,.10,lightStone,'stone',8);
    s.piece(faceted,'stone','#8e816c',[0,3.15,.53],[.56,.81,.65]);
    s.piece(faceted,'stone','#a2987e',[0,3.53,.78],[.46,.43,.49]);
    s.piece(sharpRock,'stone','#9c9178',[0,3.48,1.00],[.33,.21,.46]);s.piece(faceted,'stone','#605d50',[0,3.47,1.18],[.15,.105,.12]);
    for(const sign of [-1,1]){s.piece(sharpRock,'stone','#9d9076',[sign*.13,3.78,.70],[.15,.34,.18]);
      s.piece(faceted,'stone','#857c69',[sign*.22,2.93,.66],[.25,.36,.30]);s.piece(faceted,'stone','#a3987e',[sign*.19,2.82,.85],[.17,.13,.38]);
      const wing=[[0,0],[.18,.69],[.47,1.18],[.48,.72],[.40,.45],[.26,.13],[.16,-.08]].map(([x,y])=>[sign*x,y]);
      s.piece(sharpRock,'stone','#57584e',[sign*.189,3.56,.92],[.06,.065,.082]);
      for(let k=0;k<4;k++){const f=[[0,0],[.08,.12],[.26,.42],[.31,.69],[.15,.49],[-.01,.15]].map(([x,y])=>[sign*x,y]);s.piece(polygon(f,.051),'stone',k%2?'#9b917b':'#afa18a',[sign*(.11+k*.057),3.13+k*.116,.54]);}
      s.piece(polygon(wing,.14),'stone','#8b816e',[sign*.13,3.15,.39]);
      s.beam([sign*.16,3.15,.57],[sign*.60,4.28,.55],.07,.065,'#ac9f84','stone');}
    s.piece(sharpRock,'metal','#3a3028',[0,3.37,1.23],[.10,.13,.10]);
    for(const x of [-.34,.34])s.beam([0,3.40,1.23],[x,2.86,1.23],.024,.024,'#4e4134','metal');
    s.jar(0,2.80,1.23,.39,.12,.19,'#715640','metal',12);s.jar(0,2.91,1.23,.41,.41,.055,'#be9655','metal');
    for(let i=0;i<6;i++){const a=i*2.4;const flame=[[-.10,0],[-.095,.11],[-.03,.22],[-.01,.37],[.048,.28],[.055,.20],[.105,.12],[.089,.035],[.03,-.018]];s.piece(polygon(flame,.043),'hot',i%2?'#ffe2a0':'#ffbb63',[Math.cos(a)*.19,2.92+i%2*.02,1.23+Math.sin(a)*.16],[.79,.67+i%3*.20,.75],[0,a,0]);}
  }
  const bays=[-16.5,-11,-5.5,0,5.5,11,16.5];
  for(const sign of [-1,1]){
    b.inside([sign*halfW,0,0],[0,-sign*Math.PI/2,0],()=>{masonry(b,39.75,H);panels(b,39.75);
      for(const [i,x] of bays.entries())b.inside([x,0,0],[0,0,0],()=>{
        if(i===2)fireplace(b);
        else if(!castle)windowBay(b,2.18,4.68,2.33,2);
        else{
          const recess=arch(2.20,4.52,3.65);
          b.inside([0,2.37,0],[0,0,0],()=>{
            border(b,recess,.065,.12,.14,'#9d8a72');
            border(b,arch(2.44,4.70,3.69),.052,.070,.12,'#b29b7e');
          });
        }
      });
      for(let j=0;j<6;j++){const x=-13.75+j*5.50;
        b.inside([x,0,0],[0,0,0],()=>{
          b.block(0,4.28,.135,.71,8.56,.28,'#b6a181');for(const sign of [-1,1])b.jar(sign*.32,4.28,.30,.102,.112,8.50,'#c5ac88','stone',8);
          wingBeast(b);
          b.jar(0,5.92,.23,.50,.33,.42,'#ac9678','stone',8);b.block(0,6.17,.23,1.03,.14,.59,lightStone);
        });}
    });
  }
  function hallDoor(s){
    const points=arch(3.75,5.15,3.63);
    s.piece(polygon(points),'wood','#52372c',[0,0,.15]);border(s,points,.20,.27,.32,'#9b8466');
    border(s,arch(4.25,5.46,3.78),.15,.19,.23,'#c4ab84');border(s,arch(4.58,5.72,3.86),.11,.09,.17,'#a18b70');
    for(let i=0;i<10;i++){const x=(i-4.5)*.357,h=4.85-Math.pow(Math.abs(x)/1.9,1.7)*1.05;
      s.block(x,h/2,.29,.34,h,.11,i%3?oak:oakHi,'wood');}
    for(const side of [-1,1])for(const y of [.72,1.84,3.08]){s.block(side*.89,y,.385,1.70,.11,.12,'#463f38','metal');
      for(let i=0;i<5;i++)s.piece(faceted,'metal','#b99354',[side*(.23+i*.28),y,.46],[.076,.076,.045]);}
    s.block(0,2.42,.38,.055,4.85,.16,oakDark,'wood');
    for(const sign of [-1,1])s.piece(geo('ring',()=>new T.TorusGeometry(.13,.026,6,16)),'metal','#cdad68',[sign*.29,1.45,.50]);
  }
  for(const dir of [-1,1])b.inside([0,0,dir*end],[0,dir===1?Math.PI:0,0],()=>{
    if(dir===1 && castle){
      castle.hallEntrance({b,polygon,border,arch,masonry,panels,faceted,geo,T});
      return;
    }
    masonry(b,14.55,H+.4);panels(b,14.55);
    if(dir===-1){windowBay(b,castle?5.25:6.15,castle?9.18:6.08,castle?1.94:2.10,6,true);
      for(const sign of [-1,1]){b.inside([sign*5.43,0,0],[0,0,0],()=>{b.piece(polygon(arch(1.34,2.48,1.91)),'wood',oakDark,[0,0,.27]);border(b,arch(1.57,2.67,2.0),.29,.13,.18,mould);});}}
    else {hallDoor(b);for(const sign of [-1,1])b.inside([sign*4.82,0,0],[0,0,0],()=>windowBay(b,1.53,3.77,2.68,2));}
  });
  for(const dir of [-1,1])roof.inside([0,8.42,dir*end],[0,dir===1?Math.PI:0,0],()=>{
    roof.piece(polygon([[-7.37,0],[0,3.85],[7.37,0]],.19),'stone','#958371',[0,0,0]);
    if(!castle||dir!==-1)for(const x of [-4,-2,0,2,4])roof.beam([x,.10,.28],[x,3.78-Math.abs(x)*.515,.28],.18,.22,oakDark);
  });
  // Shaped hammer beams spring from the stone piers. The enchanted sky fills the roof slopes.
  const slope=Math.atan2(3.95,7.3);
  for(const sign of [-1,1]){
    roof.block(sign*3.66,10.48,0,8.36,.09,39.9,'#e8edf3','sky',[0,0,-sign*slope]);
    roof.block(sign*7.14,8.36,0,.31,.37,39.9,oakDark,'wood');
    for(const step of [2.2,4.9])roof.block(sign*step,12.37-step*.53,0,.16,.18,39.7,'#443933','wood');
  }
  for(const z of [-19.36,-13.75,-8.25,-2.75,2.75,8.25,13.75,19.36]) {
    for(const sign of [-1,1]){
      const mirror=(x,y)=>[x*sign,y,z];
      const bracket=[[7.12,5.83],[7.12,8.48],[4.94,9.58],[4.95,9.00],[5.50,8.83],[5.97,8.56],[6.35,8.15],[6.68,7.61],[6.90,6.94]].map(([x,y])=>[sign*x,y]);
      roof.piece(polygon(bracket,.32),'wood','#5a4032',[0,0,z-.16]);
      roof.beam(mirror(7.10,8.46),mirror(0,12.27),.32,.34,oakDark);
      roof.beam(mirror(7.10,8.33),mirror(0,12.14),.083,.39,oakHi);
      roof.beam(mirror(7.12,7.37),mirror(5.12,7.37),.22,.27,oak);
      roof.beam(mirror(5.20,7.36),mirror(5.20,9.38),.19,.23,oak);
      roof.beam(mirror(7.08,6.39),mirror(5.24,7.37),.20,.21,oak);
      roof.beam(mirror(5.21,8.09),mirror(3.92,10.05),.13,.17,oak);
      roof.jar(sign*5.2,7.20,z,.14,.065,.32,oakHi,'wood',8);
    }
    // Each truss has a broad curved inner rib and a fine bead along its lower edge.
    for(const sign of [-1,1]){
      const curve=[[6.97,6.05],[6.75,6.94],[6.40,7.68],[5.88,8.39],[5.24,9.02],[4.42,9.58],[3.42,10.10],[2.21,10.62],[0,11.22]];
      const rib=curve.concat(curve.slice().reverse().map(([x,y])=>[x,y+.26])).map(([x,y])=>[sign*x,y]);
      roof.piece(polygon(rib,.27),'wood','#614633',[0,0,z-.135]);
      for(let j=1;j<curve.length;j++)roof.beam([sign*curve[j-1][0],curve[j-1][1]+.03,z+.16],[sign*curve[j][0],curve[j][1]+.03,z+.16],.047,.06,'#906746');
      for(const x of [1.35,2.86,4.12]){const lower=x===1.35?10.90:x===2.86?10.35:9.84;roof.block(sign*x,(12.18-x*.52+lower)/2,z,.082,Math.max(.12,12.18-x*.52-lower),.13,oak);}
    }
    roof.block(0,11.02,z,4.26,.16,.24,oak,'wood');
    roof.block(0,11.65,z,.16,1.28,.22,oakDark,'wood');
  }
  // High table, dais and carved oak seats.
  for(const [i,d] of [4.55,4.18,3.83].entries())b.block(0,.12+i*.17,-end+d/2,13.62,.24,d,choose(ashlars));
  function goblet(s,x,y,z,scale=1){
    s.inside([x,y,z],[0,0,0],()=>{
      s.jar(0,.018*scale,0,.112*scale,.126*scale,.035*scale,'#b68c4a');
      s.jar(0,.083*scale,0,.032*scale,.065*scale,.10*scale,'#b89451');
      s.jar(0,.134*scale,0,.048*scale,.047*scale,.035*scale,'#e4bd71');
      s.jar(0,.222*scale,0,.117*scale,.052*scale,.149*scale,'#c8a25d');
      s.jar(0,.300*scale,0,.128*scale,.122*scale,.025*scale,'#e9ca81');
      s.jar(0,.315*scale,0,.107*scale,.107*scale,.002*scale,'#796343');
    });
  }
  function plate(s,x,y,z,r=.22){
    s.jar(x,y+.017,z,r,r*.81,.034,'#b19975','metal',20);
    s.jar(x,y+.038,z,r*.99,r,.012,'#d7c399','metal',20);
    s.jar(x,y+.045,z,r*.81,r*.85,.009,'#ad9f84','metal',20);
  }
  function ewer(s,x,y,z){
    s.jar(x,y+.035,z,.097,.135,.07,'#b09562');
    s.piece(faceted,'metal','#c5a771',[x,y+.21,z],[.33,.36,.32]);
    s.jar(x,y+.391,z,.064,.104,.15,'#c4a16a');s.jar(x,y+.48,z,.112,.066,.055,'#e0c186');
    const ring=geo('handle',()=>new T.TorusGeometry(.108,.019,6,12));
    s.piece(ring,'metal','#bd975b',[x+.13,y+.31,z],[.85,1.2,1]);
  }
  const staffTop=1.56;
  b.block(0,staffTop,-17.61,10.65,.16,1.02,oak,'wood');
  b.block(0,1.28,-17.22,10.5,.41,.11,oakDark,'wood');
  for(let i=-5;i<=5;i++)b.block(i*.94,1.28,-17.14,.80,.28,.056,oakHi,'wood');
  for(const x of [-4.55,-1.58,1.58,4.55])b.block(x,1.03,-17.61,.25,.94,.7,oak,'wood');
  function seat(s,x,y,z,high){
    s.inside([x,y,z],[0,0,0],()=>{
      const h=high?2.22:1.46,w=high?.97:.75;
      s.block(0,.48,0,w,.12,.52,oakHi,'wood');
      for(const sign of [-1,1])for(const dz of [-.21,.21])s.block(sign*(w/2-.065),.24,dz,.09,.48,.09,oak,'wood');
      const crest=[[-w/2,.44],[-w/2,h-.14],[-w*.31,h-.21],[0,h+.12],[w*.31,h-.21],[w/2,h-.14],[w/2,.44]];
      s.piece(polygon(crest,.11),'wood',oakDark,[0,0,-.28]);
      s.block(0,(h+.38)/2,-.14,w-.17,h-.63,.08,high?'#814b40':'#73513f','silk');
      for(const sign of [-1,1]){s.jar(sign*w/2,h/2,-.23,.037,.052,h,oakHi,'wood');
        s.piece(sharpRock,'metal','#c49d5e',[sign*w/2,h+.01,-.23],[.12,.20,.12]);}
      for(const sign of [-1,1]){s.block(sign*(w/2-.09),.68,.006,.06,.37,.072,oakHi,'wood');s.block(sign*(w/2-.09),.84,0,.092,.065,.49,oak,'wood');}
      for(const sign of [-1,1])s.beam([sign*(w*.30),h-.37,-.084],[0,h-.21,-.084],.031,.025,'#b18d52','metal');
      if(high)for(let j=0;j<5;j++)s.jar((j-2)*.15,h-.04+(.2-Math.abs(j-2)*.064),-.19,.006,.043,.31,'#a98450');
    });
  }
  // Gilded devices to either side of the high window.
  for(const sign of [-1,1]){
    const zone=[[-.64,.43],[-.64,.18],[-.48,-.34],[0,-.68],[.48,-.34],[.64,.18],[.64,.43]];
    b.piece(polygon(zone,.044),'stone','#947c60',[sign*4.74,5.62,-19.62]);
    b.piece(polygon(zone,.045),'silk',sign<0?'#795447':'#64746c',[sign*4.74,5.60,-19.55],[.89,.87,1]);
    b.piece(polygon([[-.37,.22],[-.08,.10],[0,.26],[.095,.13],[.36,.24],[.23,.02],[.085,-.02],[.03,-.27],[-.06,-.20],[-.12,-.051],[-.26,.01]],.03),'metal','#c2a36c',[sign*4.74,5.63,-19.48]);
  }
  for(let i=-4;i<=4;i++){seat(b,i*1.13,.57,-18.55,i===0);goblet(b,i*1.13+.15,staffTop+.08,-17.62);plate(b,i*1.13-.15,staffTop+.08,-17.53);}
  // The owl lectern has a raised feather silhouette, visible from both sides of the dais.
  b.jar(0,.68,-16.13,.32,.47,.20,'#977342');b.jar(0,1.08,-16.13,.105,.20,.61,'#b58d4d');
  b.piece(faceted,'metal','#caa560',[0,1.56,-16.1],[.41,.60,.32]);
  b.piece(faceted,'metal','#d7b675',[0,1.92,-16.11],[.32,.31,.30]);
  for(const sgn of [-1,1]){
    for(let k=0;k<5;k++){const p=[[0,0],[.13,.16],[.43+k*.055,.32+k*.078],[.48+k*.05,.59+k*.095],[.26,.45],[.04,.30]].map(([x,y])=>[x*sgn,y]);
      b.piece(polygon(p,.042),'metal',k%2?'#d2b372':'#ab864e',[sgn*.10,1.41,-16.17+k*.014]);}
    b.piece(faceted,'metal','#584533',[sgn*.073,1.95,-15.968],[.046,.05,.035]);}
  // Layered flights, face discs and a carved shaft give the lectern a readable silhouette at eye level.
  for(const side of [-1,1]) {
    b.piece(faceted,'metal','#c39b59',[side*.080,1.947,-15.960],[.147,.157,.044]);
    b.piece(faceted,'metal','#6a5137',[side*.072,1.95,-15.931],[.045,.052,.030]);
    b.piece(faceted,'hot','#ebd29c',[side*.078,1.963,-15.913],[.011,.012,.009]);
    for(let j=0;j<6;j++){const rise=j*.10,reach=side*(.20+j*.074);
      const feather=[[0,0],[side*.017,.079],[side*.11,.22],[side*.156,.41],[side*.096,.33],[side*.014,.20],[-side*.022,.10]];
      b.piece(polygon(feather,.020),'metal',j%2?'#dabd80':'#b58f52',[reach,1.51+rise,-16.075+j*.006]);}
    for(let j=0;j<3;j++)b.beam([side*(.035+j*.039),1.40,-15.985],[side*(.05+j*.047),1.36,-15.917],.018,.022,'#8f6940','metal');
  }
  b.piece(polygon([[-.043,0],[.043,0],[0,-.082]],.036),'metal','#8e663c',[0,1.939,-15.926]);
  for(let row=0;row<3;row++)for(let j=-2;j<=2;j++){
    const x=j*.050,yy=1.65-row*.065+Math.abs(j)*.012;
    b.piece(polygon([[-.026,0],[0,-.064],[.026,0]],.014),'metal',(j+row)%2?'#c3a067':'#ad884f',[x,yy,-15.938+Math.abs(j)*-.012]);}
  for(const [y,r] of [[.79,.21],[.87,.16],[1.17,.13],[1.33,.16]])b.jar(0,y,-16.13,r,r*.98,.035,'#d3b376');
  b.block(0,1.92,-16.34,.63,.07,.42,oakHi,'wood',[-.24,0,0]);
  // Four separate parent transforms keep every place setting attached to its house table.
  const houseX=castle?[-5.78,-3.16,3.16,5.78]:[-5.28,-2.03,2.03,5.28];
  for(let row=0;row<4;row++){
    const group=new T.Group();group.position.set(houseX[row],0,.05);tables.push(group);scene.add(group);
    const s=batch(group),len=castle?28.84:25.45, tabletop=1.00;
    s.inside([0,0,castle?1.695:0],[0,0,0],()=>{
    for(let p=0;p<4;p++)s.block((p-1.5)*.309,tabletop,0,.305,.13,len,[oak,'#80543b','#845c40','#72503a'][p],'wood');
    for(const side of [-1,1]){
      s.block(side*.574,.870,0,.105,.18,len,oakDark,'wood');s.block(side*.585,.936,0,.07,.044,len,'#ac8053','wood');
      s.block(side*.945,.536,0,.37,.11,len-.18,oak,'wood');
      s.block(side*.945,.588,0,.38,.017,len-.17,'#956945','wood');
    }
    for(let i=castle?-6:-5;i<=(castle?6:5);i++){const z=i*(castle?2.27:2.38);
      s.block(0,.61,z,1.09,.17,.19,oakHi,'wood');s.block(0,.19,z,1.12,.14,.23,oak,'wood');
      for(const sign of [-1,1]){
        s.beam([sign*.48,.085,z],[sign*.34,.90,z],.135,.18,oak);
        s.beam([sign*.37,.56,z],[sign*.55,.88,z+.37],.08,.11,oakHi);
        s.block(sign*.95,.26,z,.21,.51,.20,oakDark,'wood');}}
    s.block(0,.26,0,.115,.14,len-.45,oakHi,'wood');
    for(let n=0;n<(castle?25:22);n++){const z=(n-(castle?12:10.5))*1.13;for(const sign of [-1,1]){
      plate(s,sign*.34,1.067,z,.207);
      goblet(s,sign*.16,1.068,z+.23,.86+(n%3)*.045);
      s.block(sign*.53,1.083,z,.026,.014,.295,'#c2ad89','metal');
    }
    if(n%5===1)ewer(s,0,1.07,z-.26);
    if((n+row)%7===1){const y=1.08,z0=z-.10;
      s.jar(0,y+.035,z0,.125,.15,.07,'#ad8753');s.jar(0,y+.16,z0,.041,.064,.19,'#dabd77');
      s.jar(0,y+.29,z0,.11,.04,.10,'#b59457');s.jar(0,y+.43,z0,.051,.054,.25,'#ead4a1','paper');
      s.piece(sharpRock,'hot','#ffe8a8',[0,y+.60,z0],[.074,.15,.072]);}
    if((n+2*row)%9===5){const z0=z+.27;plate(s,0,1.07,z0,.26);
      for(let j=0;j<14;j++){const a=j*2.4,r=.027*Math.sqrt(j);s.piece(faceted,'silk',j%4===0?'#94644b':'#75485a',[Math.cos(a)*r,1.142+(.14-r)*.57,z0+Math.sin(a)*r],[.095,.09,.093]);}
      s.beam([0,1.21,z0],[.07,1.25,z0+.10],.02,.023,'#786b4f');}
    if((n+row)%11===0){const z0=z+.40;
      s.jar(0,1.12,z0,.24,.19,.075,'#c2ac83');s.jar(0,1.21,z0,.19,.245,.14,'#b7a484');
      s.jar(0,1.30,z0,.08,.19,.08,'#c3b18b');s.jar(0,1.37,z0,.047,.032,.06,'#cbad73');}
    if(n%7===3){plate(s,0,1.07,z+.39,.244);for(let k=-1;k<2;k++)s.piece(faceted,'paper',k===0?'#b96741':'#c18a50',[k*.104,1.162,z+.39],[.151,.131,.177]);}}
    });
    s.finish();
  }
  // Folded, two-sided pennants. Creases, edging and heraldic charges are actual surfaces.
  function banner(s,x,y,z,color,design){
    s.inside([x,y,z],[0,0,0],()=>{
      const outline=[[-.52,0],[.52,0],[.52,-1.53],[0,-1.91],[-.52,-1.53]];
      s.piece(polygon(outline,.028),'silk','#bca063',[0,0,0]);s.piece(polygon(outline,.032),'silk',color,[0,-.055,.018],[.86,.91,1]);
      for(const side of [-1,1])s.beam([side*.41,-.10,.059],[side*.41,-1.43,.059],.019,.015,'#d9b776','metal');
      const shield=[[-.27,0],[.27,0],[.22,-.39],[0,-.57],[-.22,-.39]];
      s.piece(polygon(shield,.024),'silk','#d8b877',[0,-.42,.07]);s.piece(polygon(shield,.027),'silk',color,[0,-.455,.089],[.84,.81,1]);
      const marks=[
        [[-.13,-.10],[-.05,-.13],[-.17,-.22],[-.08,-.24],[-.10,-.31],[.03,-.29],[.09,-.34],[.14,-.21],[.11,-.14],[.14,-.07],[.04,-.10],[-.02,-.04]],
        [[-.15,-.13],[-.035,-.09],[.13,-.11],[.16,-.18],[-.03,-.23],[-.09,-.29],[.10,-.27],[.04,-.36],[-.13,-.34],[-.16,-.27],[-.02,-.20],[.08,-.16],[-.07,-.15]],
        [[-.19,-.10],[-.06,-.17],[0,-.13],[.05,-.08],[.08,-.17],[.19,-.11],[.13,-.24],[.06,-.21],[.015,-.34],[-.03,-.27],[-.08,-.22],[-.14,-.23]],
        [[-.18,-.23],[-.11,-.14],[.04,-.14],[.13,-.105],[.17,-.16],[.12,-.22],[.04,-.22],[.04,-.31],[-.02,-.26],[-.1,-.29],[-.13,-.25]]];
      s.piece(polygon(marks[design],.025),'silk','#e1cd8b',[0,-.45,.118]);
      // Repeat the colored field and crest on the back of the pennant.
      s.piece(polygon(outline,.013),'silk',color,[0,-.055,-.018],[.86,.91,1]);
      s.piece(polygon(shield,.013),'silk','#d8b877',[0,-.42,-.034]);s.piece(polygon(shield,.011),'silk',color,[0,-.455,-.045],[.84,.81,1]);
      s.piece(polygon(marks[design],.012),'silk','#e1cd8b',[0,-.45,-.058]);
      s.block(0,.055,0,1.22,.055,.06,'#b89558','metal');
      for(const side of [-1,1]){const attach=12.20-Math.abs(x+side*.44)*.52-y;
        s.beam([side*.44,.07,0],[side*.44,attach,0],.024,.024,'#997e51','metal');}
      for(let j=0;j<=20;j++){const fx=(j-10)*.049;const yf=-1.91+Math.abs(fx)*.73;
        s.beam([fx,yf,0],[fx,yf-.055-(j%3)*.012,0],.016,.024,'#c3a366','silk');}
    });
  }
  const houseColors=['#883934','#395f52','#40566e','#b08940'];
  for(let i=0;i<4;i++){const outer=i===0||i===3;banner(roof,houseX[i],outer?7.05:7.62,outer?2.75:-8.25,houseColors[i],i);}
  const lights=[];
  function glow(x,y,z,size,opacity){lights.push({p:new T.Vector3(x,y,z),size,opacity});}
  for(let i=0;i<155;i++){const x=(random()-.5)*12.5,z=(random()-.5)*31.0,y=4.35+random()*3.45;
    const h=.18+random()*.34;roof.jar(x,y,z,.039,.047,h,'#f3dfaa','paper',8);
    for(let j=0;j<2;j++)roof.jar(x+(j?.022:-.025),y+h*.37,z+.025,.010,.007,.075+random()*.06,'#f8e7bc','paper',5);
    roof.piece(sharpRock,'hot','#fff0b8',[x,y+h/2+.061,z],[.061,.14,.063]);glow(x,y+h/2+.038,z,.35+random()*.17,.75);
  }
  for(const side of [-1,1])for(let j=0;j<6;j++)glow(side*(halfW-1.23),3.10,-13.75+j*5.5,1.10,.56);
  b.finish();roof.finish();
  const haloGeo=new T.PlaneGeometry(1,1), haloMat=new T.MeshBasicMaterial({map:halo,color:0xffde9e,transparent:true,opacity:.70,depthWrite:false,side:T.DoubleSide});
  const halos=new T.InstancedMesh(haloGeo,haloMat,lights.length);halos.frustumCulled=false;halos.renderOrder=3;overhead.add(halos);
  function faceGlows(camera){const q=camera.quaternion;for(let i=0;i<lights.length;i++){const {p,size,opacity}=lights[i];halos.setMatrixAt(i,new T.Matrix4().compose(p,q,new T.Vector3(size*opacity,size*opacity,1)));}halos.instanceMatrix.needsUpdate=true;}
  if(castle)castle.build({T,scene,overhead,batch,polygon,arch,border,faceted,sharpRock,geo,mats});
  return {overhead,tables,houseX,faceGlows};
}
