'use strict';

function buildWinterLandscape({T,horizon,mats,shelves,images}){
  const tau=Math.PI*2,cap=t=>Math.max(0,Math.min(1,t)),smooth=t=>{t=cap(t);return t*t*(3-2*t);};
  function hash(i,j){
    let k=Math.imul(i,1597334677)^Math.imul(j,3812015801);k=Math.imul(k^(k>>>16),2246822519);
    return ((k^(k>>>13))>>>0)/4294967296;
  }
  function noise(x,y,period=0){
    const i=Math.floor(x),j=Math.floor(y),u=smooth(x-i),v=smooth(y-j);
    const a=period?(i%period+period)%period:i,b=period?(a+1)%period:i+1;
    return (1-v)*(hash(a,j)*(1-u)+hash(b,j)*u)+v*(hash(a,j+1)*(1-u)+hash(b,j+1)*u);
  }
  const lerp=(a,b,t)=>a+(b-a)*t;
  function geometry(positions,uv,faces,colors=null){
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    if(colors)g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    g.setIndex(faces);g.computeVertexNormals();return g;
  }
  function tones(key,unlit){
    const opt={vertexColors:true,side:T.DoubleSide};
    mats[key]=unlit?new T.MeshBasicMaterial({...opt,fog:false}):new T.MeshStandardMaterial({...opt,roughness:.97});
    mats[key].name=key;
  }
  tones('winterHillside',false);
  const hue=hex=>new T.Color(hex);
  function blend(c1,c2,amt){return c1.clone().lerp(c2,cap(amt));}
  function grid(nx,ny,point,shade,mat){
    const p=[],uv=[],faces=[],colors=[];
    for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
      const v=point(i/nx,j/ny);p.push(...v);uv.push(i/nx,j/ny);
      if(i<nx&&j<ny){const a=j*(nx+1)+i,b=a+nx+1;faces.push(a,b,a+1,a+1,b,b+1);}
    }
    if(mat==='forestedFoothill')for(let k=0;k<uv.length;k+=2){
      uv[k]=uv[k]+.21;uv[k+1]=.15+.58*uv[k+1];
    }
    const g=geometry(p,uv,faces),norm=g.attributes.normal;
    for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
      const k=j*(nx+1)+i,n=[norm.getX(k),norm.getY(k),norm.getZ(k)];
      if(n[1]<0)for(let m=0;m<3;m++)n[m]*=-1;
      const c=shade(p[k*3],p[k*3+1],p[k*3+2],n,i/nx,j/ny);colors.push(c.r,c.g,c.b);
    }
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));horizon.piece(g,mat,'#ffffff',[0,0,0]);
  }

  // The cloud hemisphere is separate from both ranges. Its angular mapping is fixed when the camera moves.
  function scenicMap(name,img){
    const tex=new T.CanvasTexture(img);tex.colorSpace=T.SRGBColorSpace;tex.wrapS=T.RepeatWrapping;
    tex.anisotropy=4;
    mats[name]=new T.MeshBasicMaterial({map:tex,side:T.DoubleSide,fog:false});mats[name].name=name;
  }
  scenicMap('winterSky',images.sky);
  const sv=[],uv=[],faces=[];
  for(let i=0;i<=32;i++)for(let j=0;j<=96;j++){
    const lat=-Math.PI/2+i*Math.PI/32,lon=j*tau/96;
    sv.push(142*Math.cos(lat)*Math.cos(lon),142*Math.sin(lat),142*Math.cos(lat)*Math.sin(lon));
    uv.push(j/96,cap(lat/(Math.PI/2)));
    if(i&&j){const k=(i-1)*97+j-1;faces.push(k,k+1,k+97,k+1,k+98,k+97);}
  }
  horizon.piece(geometry(sv,uv,faces),'winterSky','#ffffff',[0,0,25]);

  // Reproject the photographed crest onto a relief mesh. The peak, forested slope
  // and lake shore each occupy a different distance from the bridge.
  scenicMap('ridgePhoto',images.ridge);
  const outline = typeof winterPanorama === 'undefined' ? Array(96).fill(.14) : winterPanorama.angles;
  const sections=outline.length,rv=[],ru=[],ri=[];
  for(let row=0;row<=6;row++){
    const t=row/6;
    for(let i=0;i<=sections;i++){
      const u=i/sections,a=u*tau;
      const distance=112+4.5*Math.sin(5*a)+3*Math.cos(9*a);
      const r=distance-(1-t)*13;
      const crest=-10.0+distance*Math.tan(outline[i%sections])*.67;
      rv.push(r*Math.cos(a),lerp(-17.8,crest,t),37+r*Math.sin(a));
      ru.push(u,t);
      if(row<6&&i<sections){const n=row*(sections+1)+i,b=n+sections+1;ri.push(n,b,n+1,n+1,b,b+1);}
    }
  }
  horizon.piece(geometry(rv,ru,ri),'ridgePhoto','#ffffff',[0,0,0]);
  mats.forestedFoothill=new T.MeshBasicMaterial({map:mats.ridgePhoto.map,vertexColors:true,side:T.DoubleSide,fog:false});
  mats.forestedFoothill.name='forestedFoothill';
  const mistRock=hue('#b3c5c9'),mistSnow=hue('#f1f3f1');
  grid(320,12,(u,v)=>{
    const a=u*tau,s=Math.sin(a),co=Math.cos(a),c=noise(8*co,8*s),peak=-10.8+9.2*(c-.45)+1.82*Math.sin(8*a)+.89*Math.sin(33*a+.52*Math.sin(17*a))+.34*Math.sin(79*a);
    const r=78+14*v;
    return [r*co,lerp(-19,peak,v)+.8*(noise(co*18+v,s*18)-.5),37+r*s];
  },(x,y,z,n,u,v)=>blend(mistRock,mistSnow,cap(.13+.36*n[1]-.3*n[0])*(.38+.48*noise(.23*x,.25*z))),'forestedFoothill');
  // The lake lies below a single sloping bank joining the tower rock, courtyard and far bridge abutment.
  const mounds=[[-1,17,21,37,15.9],[-8,39,16,20,14.9],[16,35,17,18,16.0],[33,20,21,22,16.2],[42,43,16,14,16.3],[1,73,18,18,13.9],[-22,29,11,16,6.2]];
  function height(x,z){
    let m=0;
    for(const [cx,cz,rx,rz,h] of mounds){
      const dist=((x-cx)/rx)**2+((z-cz)/rz)**2;
      m=Math.max(m,h*Math.exp(-dist*.57));
    }
    const ledge=(noise(x*.19,z*.15)-.5)*2.6+(noise(x*.47+z*.14,z*.52)-.5)*1.05;
    return Math.min(-1.55,-18.70+m+ledge*smooth(m/5));
  }
  const rockDark=hue('#65716e'),rockLight=hue('#899696'),soil=hue('#8a9390'),white=hue('#cfdae1');
  grid(164,153,(u,v)=>{const x=-65+u*151,z=-46+v*151;return [x,height(x,z),z];},(x,y,z,n)=>{
    const patch=noise(x*.3,z*.29)*.65+noise(x*.85,z*.73)*.35;
    const blanket=smooth((n[1]-.73)*4.4+(patch-.47)*1.75);
    return blend(blend(blend(rockDark,rockLight,patch),soil,(1-n[1])*.32),white,.09+blanket*.86);
  },'winterHillside');
  const iceCanvas=document.createElement('canvas');iceCanvas.width=iceCanvas.height=512;
  const ice=iceCanvas.getContext('2d'),pixels=ice.createImageData(512,512);
  const crag=document.createElement('canvas');crag.width=crag.height=512;
  const cg=crag.getContext('2d'),stonePixels=cg.createImageData(512,512);
  for(let j=0;j<512;j++)for(let i=0;i<512;i++){
    const u=i/512,v=j/512,index=4*(512*j+i);
    const wind=noise(6*u,51*v,6),fine=noise(24*u,190*v,24),broad=noise(u*6,v*7,6);
    const value=(broad-.50)*17+(wind-.50)*13+(fine-.5)*6;
    for(let k=0;k<3;k++)pixels.data[index+k]=[163,184,194][k]+value;
    pixels.data[index+3]=255;
    const a=tau*u,b=tau*v;
    const rock=.45*noise(3.7*Math.cos(a)+3.1*Math.sin(b),3.3*Math.sin(a)+2.8*Math.cos(b))+.33*noise(11*Math.sin(a)+6*Math.cos(b),9*Math.cos(a)+8*Math.sin(b))+.22*noise(25*Math.cos(a)+19*Math.sin(b),23*Math.sin(a)+16*Math.cos(b));
    const vein=Math.abs(Math.sin(b*6+2.3*Math.sin(a)+4.2*rock));
    const fissure=1-smooth(vein/.115),roughRock=181+(rock-.45)*107-31*fissure+(hash(i,j)-.5)*21;
    for(let k=0;k<3;k++)stonePixels.data[index+k]=roughRock+[2,1,0][k];
    stonePixels.data[index+3]=255;
  }
  ice.putImageData(pixels,0,0);scenicMap('winterIce',iceCanvas);cg.putImageData(stonePixels,0,0);
  const rockMap=new T.CanvasTexture(crag);rockMap.colorSpace=T.SRGBColorSpace;rockMap.wrapS=rockMap.wrapT=T.RepeatWrapping;rockMap.anisotropy=4;
  mats.cliffStone=new T.MeshStandardMaterial({map:rockMap,side:T.DoubleSide,roughness:.98});mats.cliffStone.name='cliffStone';
  horizon.block(0,-18.35,30,171,.18,171,'#ffffff','winterIce');

  // An individual branch carries side twigs and needles on a curved mesh.
  // Its open silhouette exposes the branches lower in the crown.
  const branchCanvas=document.createElement('canvas');branchCanvas.width=512;branchCanvas.height=320;
  const ink=branchCanvas.getContext('2d');ink.lineCap='round';
  function stroke(x,y,xx,yy,width,color){
    ink.strokeStyle=color;ink.lineWidth=width;ink.beginPath();ink.moveTo(x,y);ink.lineTo(xx,yy);ink.stroke();
  }
  function axis(t){return 157+8*Math.sin(t*5)+11*t*t;}
  stroke(7,axis(0),501,axis(1),4.2,'#645947');
  for(let j=0;j<13;j++)for(const side of [-1,1]){
    const t=.018+j*.075+(hash(j,side+9)-.5)*.016,extent=Math.pow(Math.max(.005,Math.sin(t*Math.PI)),.64);
    const x=8+490*t,y=axis(t),length=(15+117*extent)*(.64+.39*hash(j,17+side))*(1-.53*t);
    const ex=Math.min(505,x+length*(.36+.28*t)),ey=y+side*length;
    stroke(x,y,ex,ey,2.8,'#596453');
    for(let k=0;k<13;k++){
      const u=k/13,xx=lerp(x,ex,u),yy=lerp(y,ey,u);
      const reach=(7+14*extent)*(1-.55*u)*(.62+.69*hash(k,j));
      for(const sign of [-1,1]){
        const tx=xx+reach*(sign*.69+.42),ty=yy+side*reach*(.75+.21*u);
        stroke(xx,yy,tx,ty,2.9,sign>0?'#476657':'#395747');
        for(let m=1;m<=5;m++){
          const z=m/6,px=lerp(xx,tx,z),py=lerp(yy,ty,z);
          stroke(px,py,px+sign*(3.7+reach*.17),py+side*(3.8+2*z),1.9,m%2?'#627e69':'#78907a');
        }
      }
      if(k<11&&hash(j,side*9)>.19&&hash(j+41,k+side)>.21){
        stroke(xx+1,yy-1,xx+reach*.48,yy+side*reach*.42-1,6.8,'#bfcfd0');
        if(k%3===0)stroke(xx,yy-1,xx+reach*.24,yy+side*reach*.15-1,3.4,'#e3e8e5');
      }
    }
  }
  const branchMap=new T.CanvasTexture(branchCanvas);branchMap.colorSpace=T.SRGBColorSpace;branchMap.anisotropy=4;
  mats.firNeedles=new T.MeshStandardMaterial({map:branchMap,alphaTest:.24,roughness:.97,side:T.DoubleSide});
  mats.firNeedles.name='firNeedles';
  function boughs(variant){
    const pos=[],uv=[],faces=[];
    for(let level=0;level<9;level++){
      const base=.16+level*.085,spokes=level>6?6:9;
      for(let j=0;j<spokes;j++){
        const id=level*13+j,a=tau*(j+.43*(level%2)+.27*hash(id,variant))/spokes+variant*.38;
        const reach=.39*Math.pow(1-base,.94)*(.71+.53*hash(id+19,variant+1)),half=reach*.44;
        const start=pos.length/3;
        for(const t of [0,.44,.76,1])for(const side of [-1,0,1]){
          const r=reach*t,p=half*side,bend=.12*(1-t)*reach;
          const y=base+.064*(1-t)-(.18+.46*hash(id+2,variant))*reach*t*t+Math.sin(t*Math.PI)*.039-Math.abs(side)*reach*.13;
          pos.push((r+bend)*Math.sin(a)+p*Math.cos(a),y,(r+bend)*Math.cos(a)-p*Math.sin(a));
          uv.push(t,side*.5+.5);
        }
        for(let k=0;k<3;k++)for(let side=0;side<2;side++){
          const n=start+k*3+side;faces.push(n,n+1,n+3,n+1,n+4,n+3);
        }
      }
    }
    return geometry(pos,uv,faces);
  }
  const foliage=Array.from({length:3},(_,i)=>boughs(i));
  function pine(x,y,z,h,id){
    horizon.jar(x,y+h*.445,z,h*.006,h*.020,h*.89,'#645d52','wood',7);
    const sx=h*(.85+.34*hash(id,32));
    horizon.piece(foliage[id%3],'firNeedles',['#f3f8f3','#d6e3d8','#e2ece5'][id%3],[x,y,z],[sx,h,sx],[0,tau*hash(id,13),0]);
    horizon.jar(x,y+h*.90,z,.001,h*.021,h*.12,'#576d5d','silk',6);
  }
  function onShelf(x,z,poly){
    let inside=false;
    for(let i=0,j=poly.length-1;i<poly.length;j=i++){
      const [a,b]=poly[i],[c,d]=poly[j];
      if((b>z)!==(d>z)&&x<a+(z-b)*(c-a)/(d-b))inside=!inside;
    }return inside;
  }
  const sites=[];
  function plant(x,z,h,id){
    if(sites.some(([px,pz])=>(px-x)**2+(pz-z)**2<4.15))return;
    const terrain=height(x,z);if(terrain < -17.85)return;
    const shelf=shelves.some(poly=>onShelf(x,z,poly));sites.push([x,z]);pine(x,(shelf?-1.03:terrain)-.12,z,h,id);
  }
  for(let i=0;i<115;i++){
    const z=-2+hash(i,71)*63;
    const x=-11.8-1.0*Math.sin(z*.15)-hash(i,92)*16;
    plant(x,z,3.7+hash(i,89)*4.0,i);
  }
  for(let i=0;i<54;i++){
    const x=(hash(i,23)-.5)*37,z=63+hash(i,16)*15;
    if(Math.abs(x)<4.9)continue;
    plant(x,z,2.55+3*hash(i,12),140+i);
  }
  for(let i=0;i<64;i++){
    const x=11+hash(i,63)*44,z=47.8+hash(i,64)*11;
    if(z<54&&x>30&&x<53)continue;
    plant(x,z,2.5+4.0*hash(i,51),205+i);
  }
}
