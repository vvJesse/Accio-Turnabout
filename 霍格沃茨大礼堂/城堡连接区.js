'use strict';

// All locations use metres, with +z leading out of the Great Hall and +x up the entrance stairs.
function castleLink(portraitImage,snowImages,elderImage) {
  const stair={x:4.15,z:24.85,count:12,tread:.34,rise:.16,base:-.32,width:4.48};
  const landing={x:stair.x+stair.count*stair.tread, y:stair.base+stair.count*stair.rise, westZ:22.55, eastZ:27.15, width:4.7};
  const outerX=landing.x+landing.width, upperZ=landing.westZ-16*.36, lowerZ=landing.eastZ+15*.36;
  const outside=winterCourt(snowImages);
  const views={...outside.views,
    entry:{eye:[0,2.72,17.65],aim:[0,1.52,-10.5],fov:54},
    vestibule:{eye:[0,1.83,26.75],aim:[0,1.65,-8],fov:57},
    junction:{eye:[-2.95,1.48,27.03],aim:[3.22,1.64,20.95],fov:72},
    landing:{eye:[14.82,5.46,30.7],aim:[11.56,1.64,23.55],fov:60},
    portrait:{eye:[12.58,3.49,25.61],aim:[14.16,2.45,22.24],fov:40}
  };
  function hallEntrance({b,polygon,border,arch,masonry,panels,faceted,geo,T}){
    const opening=4.45,span=14.55,height=8.9,spring=3.36,crown=5.04;
    const sides=(span-opening)/2;
    for(const side of [-1,1])b.inside([side*(opening+sides)/2,0,0],[0,0,0],()=>{
      masonry(b,sides,height);panels(b,sides);
      b.inside([0,0,-.42],[0,Math.PI,0],()=>panels(b,sides));
    });
    const edge=arch(opening,crown,spring);
    b.piece(polygon(edge.slice(1,-1).concat([[opening/2,height],[-opening/2,height]]),.48),'stone','#867960',[0,0,-.4]);
    for(const z of [-.45,.13]){
      border(b,edge,z,.19,.27,'#887a64');
      border(b,arch(opening+.43,crown+.31,spring+.10),z,.15,.29,'#b8a58b');
      border(b,arch(opening+.74,crown+.48,spring+.16),z,.09,.28,'#8f806c');
      for(const side of [-1,1])b.block(side*(opening/2+.14),.13,z,.61,.26,.68,'#a89478');
    }
    // The door leaves sit on their hinges, almost at right angles to the doorway.
    for(const side of [-1,1])b.inside([side*(opening/2-.06),0,.13],[0,side*1.48,0],()=>{
      const w=opening/2-.06,h=x=>spring+(crown-spring)*Math.pow(x/w,.61)-.08;
      const silhouette=[[0,.045],[w,.045],[w,h(w)],[w*.58,h(w*.58)],[w*.25,h(w*.25)],[0,spring-.03]]
        .map(([x,y])=>[-side*x,y]);
      b.piece(polygon(silhouette,.12),'wood','#493326',[0,0,-.055]);
      for(let i=0;i<6;i++){const x=(i+.5)*w/6;b.block(-side*x,h(x)/2,0,w/6-.018,h(x)-.085,.145,i%2?'#6b4730':'#5c3c2c','wood');}
      for(const dz of [-.10,.10]){
        for(const y of [.37,1.70,3.13])b.block(-side*w/2,y,dz,w-.09,.09,.063,'#765638','wood');
        for(const x of [.18,w*.48,w-.15])b.block(-side*x,1.73,dz,.069,3.13,.055,'#80583b','wood');
        b.piece(geo('portal-ringing',()=>new T.TorusGeometry(.112,.023,6,20)),'metal','#bb9653',[-side*(w-.23),1.27,dz*1.56]);
      }
    });
  }
  function build({T,scene,overhead,batch,polygon,arch,border,faceted,sharpRock,geo,mats}){
    const foyer=new T.Group(),gallery=new T.Group(),ceil=new T.Group();
    foyer.name='门厅';gallery.name='城堡楼梯与画像';ceil.name='连接区顶棚';
    scene.add(foyer,gallery);overhead.add(ceil);
    const f=batch(foyer),g=batch(gallery),roof=batch(ceil);
    const oak='#503729',carving='#76543c',grout='#786e5e',limestone='#b3a28a',shade='#766956',bronze='#8c693c';
    let seed=10287;function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
    const choose=a=>a[Math.floor(rand()*a.length)];
    function slab(s,x0,x1,z0,z1,y){
      s.block((x0+x1)/2,y-.165,(z0+z1)/2,x1-x0,.29,z1-z0,grout);
      const rows=Math.ceil((z1-z0)/.92),d=(z1-z0)/rows;
      for(let i=0;i<rows;i++){
        let x=x0;
        while(x<x1-.005){
          const w=Math.min(x1-x,x===x0&&i%2?.62:1.09+rand()*.35);
          s.block(x+w/2,y-.028,z0+(i+.5)*d,Math.max(.002,w-.012),.058,d-.014,choose(['#ab9d87','#b2a38c','#a59883','#aea08a','#b9ac96']));
          x+=w;
        }
      }
    }
    // Positive local z is the finished face of a wall.
    function wall(s,width,height,dado){
      s.block(0,height/2,-.15,width,height,.32,'#756a5a');
      const rows=Math.ceil(height/.63),h=height/rows,palette=['#9b8972','#a39079','#998a76','#a79780','#9d8d77'];
      for(let row=0;row<rows;row++){
        let x=-width/2;
        while(x<width/2-.004){const w=Math.min(width/2-x,x===-width/2&&row%2?.61:1.08+.48*rand());
          s.block(x+w/2,h*(row+.5),.018,Math.max(.001,w-.012),h-.012,.073,choose(palette));x+=w;}
      }
      if(!dado)return;
      const n=Math.ceil(width/.70),w=width/n;
      s.block(0,.93,.086,width,1.86,.12,oak,'wood');
      for(let j=0;j<n;j++){
        const x=-width/2+(j+.5)*w;
        s.block(x,.97,.15,w-.12,1.30,.055,'#614432','wood');
        s.block(x,.97,.19,w-.21,1.13,.034,'#53392b','wood');
        s.block(x-w/2+.026,.98,.19,.054,1.70,.076,carving,'wood');
      }
      for(const [y,h] of [[.10,.15],[.28,.075],[1.67,.075],[1.82,.14],[1.94,.07]])s.block(0,y,.18,width,h,.18,carving,'wood');
    }
    function pier(s,x,z,y,height){
      s.jar(x,y+.15,z,.43,.49,.30,shade,'stone',8);
      s.jar(x,y+.36,z,.32,.42,.12,limestone,'stone',8);
      for(const off of [-.16,.16])s.jar(x+off,y+height/2,z,.153,.171,height-.56,'#998975','stone',10);
      s.jar(x,y+height-.34,z,.45,.31,.31,limestone,'stone',8);
      s.jar(x,y+height-.11,z,.49,.48,.14,shade,'stone',8);
    }
    function owl(s){
      s.block(0,.10,0,.76,.20,.62,shade);
      for(const sx of [-1,1]){
        s.jar(sx*.17,.93,0,.13,.16,1.51,'#a5957a','stone',8);
        s.piece(faceted,'stone','#7e735f',[sx*.22,2.07,.05],[.45,.85,.55]);
        s.piece(faceted,'stone','#9d9077',[sx*.22,2.46,.105],[.45,.38,.45]);
        for(const sign of [-1,1])s.piece(sharpRock,'stone','#67604d',[sx*.22+sign*.085,2.49,.306],[.065,.079,.055]);
        s.piece(sharpRock,'stone','#ab9775',[sx*.22,2.43,.34],[.083,.12,.085]);
        s.piece(faceted,'stone','#8f816b',[sx*.31,2.06,.246],[.20,.57,.14],[0,0,sx*-.17]);
      }
      s.jar(0,2.78,0,.52,.38,.24,'#9e8b6f','stone',8);s.block(0,2.94,0,1.06,.12,.67,limestone);
    }
    function torch(s,x,y,z){
      s.block(x,y+.15,z,.60,.30,.60,shade);s.jar(x,y+.53,z,.205,.255,.52,limestone,'stone',8);
      s.block(x,y+.85,z,.49,.14,.49,'#9f8c71');s.jar(x,y+.98,z,.32,.15,.17,bronze,'metal',12);
      s.jar(x,y+1.075,z,.33,.32,.045,'#c29a58','metal',12);
      for(let j=0;j<6;j++){const a=j*2.4,r=j?.12:0,h=.35+(j%3)*.11;
        s.piece(sharpRock,'hot',j%2?'#ffb53b':'#ff8329',[x+r*Math.cos(a),y+1.06+h*.38,z+r*Math.sin(a)],[.17,h,.16],[.1*j,.2*j,.08]);}
      s.piece(sharpRock,'hot','#fff2ae',[x,y+1.21,z],[.20,.36,.18]);
    }
    const base=stair.base,landingY=landing.y;
    slab(f,-7.25,7.25,20.0,28.62,base);
    for(const [z,level] of [[20.01,0],[20.34,-.16]])f.block(0,level-.125,z,4.55,.25,.36,'#ab9980');
    outside.build({T,scene,overhead,batch,arch,border,polygon,geo,faceted,wall,mats});
    f.inside([-7.27,base,24.22],[0,Math.PI/2,0],()=>wall(f,8.92,6.35,true));
    for(const [from,to] of [[19.85,stair.z-stair.width/2],[stair.z+stair.width/2,28.65]]){
      f.inside([stair.x-.012,base,(from+to)/2],[0,-Math.PI/2,0],()=>wall(f,to-from,6.4,true));
    }
    for(const side of [-1,1])for(const x of [3.76,6.51]){
      f.inside([side*x,base,20.28],[0,0,0],()=>owl(f));
    }
    for(const x of [-5.65,-3.35,3.35,5.65])f.inside([x,base,28.37],[0,Math.PI,0],()=>owl(f));
    roof.block(0,6.08,24.26,14.58,.22,8.88,'#655947','wood');
    for(const x of [-6.9,-3.45,0,3.45,6.9]){roof.block(x,5.91,24.25,.19,.27,8.79,oak,'wood');roof.block(x,5.75,24.25,.26,.055,8.79,carving,'wood');}
    for(const z of [20.2,24.3,28.38])roof.block(0,5.88,z,14.60,.27,.19,oak,'wood');
    function stairs(s,x,z,y,angle,count,run,rise,width){
      s.inside([x,y,z],[0,angle,0],()=>{
        for(let i=0;i<count;i++){
          const level=(i+1)*rise;
          s.block(0,level-.143,(i+.5)*run,width,.286,run+.012,i%3?'#9f927e':'#a89a86');
          s.block(0,level-.032,i*run+.029,width+.035,.066,.083,'#c4b399');
        }
        for(const side of [-1,1])s.beam([side*width/2,-.15,0],[side*width/2,count*rise-.15,count*run],.14,.26,shade,'stone');
      });
    }
    stairs(f,stair.x,stair.z,base,Math.PI/2,stair.count,stair.tread,stair.rise,stair.width);
    for(const side of [-1,1]){
      f.inside([(stair.x+landing.x)/2,base,stair.z+side*(stair.width/2+.09)],[0,side>0?Math.PI:0,0],()=>{
        wall(f,landing.x-stair.x,5.84,false);
      });
    }
    // Trim the mouth of the stair flush with the vestibule wall.
    f.inside([stair.x-.025,base,stair.z],[0,-Math.PI/2,0],()=>{
      const a=arch(stair.width,5.63,4.42);
      f.piece(polygon(a.slice(1,-1).concat([[stair.width/2,6.42],[-stair.width/2,6.42]]),.31),'stone',shade,[0,0,-.21]);
      border(f,a,.10,.17,.18,limestone);
      for(const side of [-1,1])pier(f,side*(stair.width/2+.06),.10,0,4.48);
    });
    function gateway(s){
      const width=4.39,spring=2.73,height=4.08,outer=arch(width,height,spring);
      s.piece(polygon(outer.slice(1,-1).concat([[width/2,5.48],[-width/2,5.48]]),.48),'stone','#9b8b75',[0,0,-.24]);
      for(const side of [-1,1]){
        s.block(side*(width/2+.42),2.73,0,.84,5.48,.48,'#a08e75');
        for(const t of [-.27,.27]){pier(s,side*(width/2+.18),t,0,2.86);
          s.block(side*(width/2+.16),1.43,t,.24,2.87,.27,'#ae9b80');}
      }
      for(const z of [-.30,.30]){
        border(s,outer,z,.21,.27,limestone);
        border(s,arch(width+.42,height+.24,spring+.08),z,.11,.23,'#c7b597');
        border(s,arch(width+.70,height+.42,spring+.15),z,.17,.26,shade);
      }
    }
    g.inside([landing.x,landingY,stair.z],[0,Math.PI/2,0],()=>gateway(g));
    slab(g,landing.x-.04,outerX,landing.westZ,landing.eastZ,landingY);
    stairs(g,landing.x+landing.width/2,landing.westZ,landingY,Math.PI,16,.36,.165,landing.width);
    const high=landingY+16*.165,low=landingY-15*.165;
    slab(g,landing.x,outerX,upperZ-2.32,upperZ,high);
    stairs(g,landing.x+landing.width/2,lowerZ,low,Math.PI,15,.36,.165,landing.width);
    slab(g,landing.x,outerX,lowerZ,lowerZ+1.58,low);
    // Masonry supporting the stairs is visible across the open well.
    for(const [z0,z1,level] of [[upperZ-2.32,upperZ,high],[landing.westZ,landing.eastZ,landingY],[lowerZ,lowerZ+1.58,low]]){
      g.inside([outerX-.055,-2.88,(z0+z1)/2],[0,Math.PI/2,0],()=>wall(g,z1-z0,level+2.78,false));
    }
    for(const [first,count,rise,startHeight] of [[upperZ,16,.165,high],[landing.eastZ,15,.165,landingY]]){
      for(let j=0;j<count;j++){
        const h=startHeight-j*rise+2.87-.11;
        g.block(outerX-.16,-2.87+h/2,first+(j+.5)*.36,.32,h,.365,j%4===1?'#958571':'#9e8e78');
        g.block(outerX-.11,startHeight-j*rise-.17,first+(j+.5)*.36,.35,.23,.37,limestone);
      }
    }
    function rail(s,a,b){
      const p=new T.Vector3(...a),q=new T.Vector3(...b),len=Math.hypot(q.x-p.x,q.z-p.z);
      for(const [h,w,d,c] of [[.11,.22,.15,shade],[.77,.18,.13,limestone],[.89,.22,.11,'#b7a286']]){
        s.beam([p.x,p.y+h,p.z],[q.x,q.y+h,q.z],w,d,c,'stone');
      }
      const count=Math.ceil(len/.36);
      for(let i=0;i<=count;i++){
        const t=i/count,x=p.x+(q.x-p.x)*t,y=p.y+(q.y-p.y)*t,z=p.z+(q.z-p.z)*t;
        if(i===0||i===count){s.block(x,y+.44,z,.25,.87,.25,'#9b8972');s.block(x,y+.91,z,.32,.12,.32,limestone);}
        else {s.jar(x,y+.27,z,.071,.106,.25,limestone,'stone',8);s.jar(x,y+.48,z,.10,.071,.19,limestone,'stone',8);s.jar(x,y+.65,z,.065,.101,.18,shade,'stone',8);}
      }
    }
    rail(g,[outerX,low,lowerZ],[outerX,landingY,landing.eastZ]);
    rail(g,[outerX,landingY,landing.eastZ],[outerX,landingY,landing.westZ]);
    rail(g,[outerX,landingY,landing.westZ],[outerX,high,upperZ]);
    rail(g,[landing.x,low,lowerZ],[landing.x,landingY,landing.eastZ]);
    torch(g,landing.x+.46,landingY,landing.eastZ-.19);torch(g,landing.x+.46,landingY,landing.westZ+.19);
    // An open stairwell shows the lower gallery below the portrait wall.
    slab(g,outerX,21.30,upperZ-2.34,34.75,-2.85);
    g.inside([(outerX+21.3)/2,-2.85,22.14],[0,0,0],()=>wall(g,21.30-outerX,12.4,false));
    g.inside([21.34,-2.85,25.15],[0,-Math.PI/2,0],()=>wall(g,19.55,12.4,false));
    for(const [from,to] of [[upperZ-2.34,landing.westZ-.03],[landing.eastZ+.03,lowerZ+1.60]]){
      g.inside([landing.x-.04,-1.04,(from+to)/2],[0,Math.PI/2,0],()=>wall(g,to-from,10.58,false));
    }
    g.inside([(landing.x+21.3)/2,-1.02,upperZ-2.36],[0,0,0],()=>wall(g,21.3-landing.x,10.58,false));
    g.inside([(landing.x+21.3)/2,-2.85,34.78],[0,Math.PI,0],()=>wall(g,21.3-landing.x,12.4,false));
    slab(g,16.95,21.26,22.17,23.49,4.94);rail(g,[16.97,4.94,23.49],[21.18,4.94,23.49]);
    for(const x of [17.16,18.65,20.30]){
      g.beam([x,3.70,22.24],[x,4.74,23.28],.23,.31,shade,'stone');
      g.block(x,4.68,22.80,.36,.20,1.22,limestone);
    }
    rail(g,[16.97,4.94,22.19],[16.97,4.94,23.49]);
    roof.block(14.76,9.62,24.68,13.25,.26,20.68,'#554b41','wood');
    // The frames, gilt mouldings, canvas and masonry are separate geometry.
    for(const [key,image] of [['portraits',portraitImage],['elderPortrait',elderImage]]){
      const tex=new T.CanvasTexture(image);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
      mats[key]=new T.MeshStandardMaterial({map:tex,roughness:.96,side:T.DoubleSide});mats[key].name=key;
    }
    function picture(s,x,y,z,w,h,cell,shape){
      const pt=(u,v)=>[u*w/2,v*h/2];let points;
      if(shape==='oval')points=Array.from({length:40},(_,i)=>pt(Math.cos(i*Math.PI/20),Math.sin(i*Math.PI/20)));
      else if(shape==='arched')points=[[-1,-1],[1,-1],[1,.49],[.77,.77],[.30,.99],[-.30,.99],[-.77,.77],[-1,.49]].map(([u,v])=>pt(u,v));
      else points=[pt(-1,-1),pt(1,-1),pt(1,1),pt(-1,1)];
      s.inside([x,y,z],[0,0,0],()=>{
        const thickness=Math.min(.115,w*.075);
        s.piece(polygon(points,.025),'wood','#493a2b',[0,0,.012],[1.09,1.09,1]);
        for(const [scale,depth,size,color] of [[1.065,.058,thickness,'#78603e'],[1.022,.087,thickness*.55,'#c4a064'],[.981,.071,thickness*.27,'#947346']]){
          const rim=points.map(([u,v])=>[u*scale,v*scale]);border(s,rim.concat([rim[0]]),depth,size,.064,color,'metal');
        }
        const canvas=geo('portrait:'+cell+':'+shape+':'+w+':'+h,()=>{
          const pos=[0,0,0,...points.flatMap(([u,v])=>[u,v,0])],uv=[];
          for(let i=0;i<pos.length;i+=3){
            const u=.5+pos[i]/w,v=.5+pos[i+1]/h;
            if(cell===0)uv.push(u,v);
            else uv.push((cell%4+.006+u*.988)/4,1-(Math.floor(cell/4)+.994-v*.988)/2);
          }
          const faces=[];for(let i=0;i<points.length;i++)faces.push(0,i+1,(i+1)%points.length+1);
          const gem=new T.BufferGeometry();gem.setAttribute('position',new T.Float32BufferAttribute(pos,3));gem.setAttribute('uv',new T.Float32BufferAttribute(uv,2));gem.setIndex(faces);gem.computeVertexNormals();return gem;
        });
        s.piece(canvas,cell===0?'elderPortrait':'portraits','#ffffff',[0,0,.060]);
        if(shape!=='oval')for(const side of [-1,1]){
          s.piece(faceted,'metal','#b18b4f',[side*w*.43,-h*.50,.10],[thickness*1.4,.082,.058]);
        }
      });
    }
    const wallZ=22.20;
    for(const p of [
      [14.11,2.45,1.21,1.62,0,'arched'],[14.04,4.89,1.38,2.38,2,'rect'],[15.55,5.55,1.1,1.48,1,'rect'],
      [15.45,3.87,.96,1.10,3,'oval'],[16.42,3.83,.74,1.02,6,'arched'],[17.49,3.75,1.18,1.24,2,'rect'],
      [18.86,3.83,.84,.99,3,'oval'],[20.0,3.61,1.03,1.38,1,'rect'],[14.04,.73,.77,1.04,6,'arched'],
      [15.03,.61,.54,.61,3,'oval'],[17.92,1.68,2.87,1.45,4,'rect'],[17.83,-.25,2.86,1.53,5,'rect'],
      [17.22,-1.77,.84,1.03,1,'rect'],[19.55,-1.57,.64,.87,7,'rect'],[15.0,7.35,1.87,1.35,5,'rect']
    ]){
      if(p[4]===0){
        const frame=new T.Group();frame.name='回廊画像里的老先生';frame.position.set(p[0],p[1],wallZ);
        gallery.add(frame);const framed=batch(frame);picture(framed,0,0,0,...p.slice(2));framed.finish();
      }else picture(g,p[0],p[1],wallZ,...p.slice(2));
    }
    for(const [z,y,w,h,i] of [[19.1,5.18,1.55,2.05,2],[30.35,2.02,1.10,1.61,1]]){
      g.inside([landing.x+.055,y,z],[0,Math.PI/2,0],()=>picture(g,0,0,0,w,h,i,'rect'));
    }
    // Blue leaded window at the head of the stairs, visible from the vestibule.
    g.inside([outerX+.05,landingY+.94,stair.z],[0,-Math.PI/2,0],()=>{
      // The window belongs to the far wall, across the well, not to the open landing.
      g.inside([0,0,-(21.34-outerX)+.06],[0,0,0],()=>{
        const a=arch(2.75,4.7,3.39);g.piece(polygon(a,.05),'glass','#647684',[0,0,.10]);border(g,a,.18,.13,.20,limestone);
        for(const u of [-.61,0,.61])g.block(u,1.96,.19,.075,3.91,.09,shade);
      });
    });
    f.finish();g.finish();roof.finish();
  }
  // Walkable surfaces share the stair and landing dimensions used by the mesh builder.
  function floorAt(x,z){
    if(outside.blocksLeaf(x,z))return null;
    if(z>=28.14&&z<28.40&&Math.abs(x)<1.69)return outside.floorAt(x,z);
    if(Math.abs(x)<7.05 && z>=-19.46 && z<19.58)return 0;
    if(Math.abs(x)<2.04 && z>=19.58 && z<20.58)return z<20.18?0:-.16;
    if(x>-7.02 && x<=stair.x && z>=20.16 && z<28.40)return stair.base;
    if(x>stair.x && x<landing.x && Math.abs(z-stair.z)<stair.width/2-.12)return stair.base+Math.min(stair.count,Math.floor((x-stair.x)/stair.tread)+1)*stair.rise;
    if(x>=landing.x-.015 && x<=outerX-.14 && z>=upperZ-2.16 && z<=lowerZ+1.40){
      if(z<landing.westZ)return landing.y+Math.min(16,Math.floor((landing.westZ-z)/.36)+1)*.165;
      if(z>landing.eastZ)return landing.y-Math.min(15,Math.floor((z-landing.eastZ)/.36))*.165;
      return landing.y;
    }
    return outside.floorAt(x,z);
  }
  return {views,hallEntrance,build,floorAt};
}

