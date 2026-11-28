'use strict';
function openHall(T, experiment, subject, castle) {
  const $=id=>document.getElementById(id), canvas=$('stage');
  const renderer=new T.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true,alpha:false});
  const previewWidth=castle?1280:1920;
  renderer.setSize(previewWidth,previewWidth*9/16,false);renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;
  const scene=new T.Scene();scene.background=new T.Color('#4e4944');scene.fog=new T.Fog(castle?'#544940':'#81796c',castle?29:18,castle?79:64);
  const air=scene.fog, winterSky=new T.Color('#a7bbd2'),planBackground=scene.background;
  const winterAir=new T.Fog('#acbdd0',45,150);
  const outsideAir=new T.Fog(air.color,air.near,air.far);
  const hall=makeGreatHall(T,scene,castle);
  if(subject)experiment.place(subject,hall);
  const storageKey=experiment?.storageKey||(castle?'hogwarts-castle-route-photo-1':'hogwarts-great-hall-photo-1');
  const hemi=new T.HemisphereLight(0xffedcc,0x837584,castle?.65:1.00);scene.add(hemi);
  const hallFill=new T.Color(0xffedcc),coldFill=new T.Color(0xd5e3f8);
  const sun=new T.DirectionalLight(0xffe3bb,castle?.88:1.49);sun.position.set(-7,13,-8);sun.target.position.set(0,0,1);
  sun.castShadow=true;if(castle)sun.shadow.intensity=.55;sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-20,right:20,bottom:-15,top:15,near:.1,far:46});
  sun.shadow.bias=-.0002;sun.shadow.normalBias=.018;scene.add(sun,sun.target);
  const fill=new T.DirectionalLight(0xc2ddfa,castle?.55:1.05);fill.position.set(2,7,-21);scene.add(fill);
  for(const z of [-11,0,11])for(const sign of [-1,1]){const p=new T.PointLight(0xffbd76,28,10,2);p.position.set(sign*5.9,3.5,z);scene.add(p);}
  const headLight=new T.PointLight(0xffdda0,50,10,2);headLight.position.set(0,5,-15);scene.add(headLight);
  let winterSun;
  if(castle){
    winterSun=new T.DirectionalLight(0xfff7eb,0);winterSun.position.set(-16,13,51);winterSun.target.position.set(0,0,36);
    winterSun.castShadow=true;winterSun.shadow.mapSize.set(1536,1536);
    Object.assign(winterSun.shadow.camera,{left:-18,right:18,top:17,bottom:-17,near:.2,far:66});winterSun.shadow.camera.updateProjectionMatrix();
    winterSun.shadow.bias=-.00015;winterSun.shadow.normalBias=.021;winterSun.shadow.radius=2;
    scene.add(winterSun,winterSun.target);
    for(const [x,y,z,power,reach,tint] of [[0,5.3,33.6,24,13,0xc3d9ff],[-2.61,2.8,29.55,6,3.3,0xffbc69],[2.61,2.8,29.55,6,3.3,0xffbc69],[0,3.85,24.6,24,12,0xf4dbad],[7.8,4.2,24.85,26,9,0xf4c78e],[14.6,5.2,26.4,41,13,0xffcf95]]){
      const light=new T.PointLight(tint,power,reach,2);light.position.set(x,y,z);scene.add(light);
    }
  }
  const perspective=new T.PerspectiveCamera(54,16/9,.055,castle?260:100);
  const top=new T.OrthographicCamera(-22,22,12.375,-12.375,.1,90);top.position.set(0,36,0);top.up.set(1,0,0);top.lookAt(0,0,0);
  if(castle){Object.assign(top,{left:-44.8,right:44.8,bottom:-25.2,top:25.2});top.position.set(5,55,20.7);top.lookAt(5,0,20.7);top.updateProjectionMatrix();}
  const controls=new T.OrbitControls(perspective,canvas);
  controls.enableDamping=false;controls.rotateSpeed=.60;controls.panSpeed=.68;controls.minDistance=.35;controls.maxDistance=castle?85:39;controls.maxPolarAngle=Math.PI*.87;
  const presets={
    entry:{eye:[.25,2.80,15.40],aim:[0,3.0,-11.0],fov:54},
    staff:{eye:[-.80,2.87,-16.60],aim:[.1,2.82,7.1],fov:55},
    table:{eye:[-3.07,1.60,8.58],aim:[-1.67,1.15,3.65],fov:49},
    hearth:{eye:[-3.38,2.09,8.45],aim:[-6.77,2.23,5.40],fov:57},
    dais:{eye:[2.34,2.03,-13.65],aim:[-.24,2.01,-17.58],fov:54}
  };
  Object.assign(presets,experiment?.presets);
  if(castle)Object.assign(presets,castle.views,{table:{eye:[-2.05,1.56,8.58],aim:[-3.30,1.13,3.65],fov:51}});
  let view='entry',changing=false,capture;
  function draw(){const isPlan=view==='plan';if(hall.overhead.visible===isPlan)renderer.shadowMap.needsUpdate=true;hall.overhead.visible=!isPlan;scene.fog=isPlan?null:air;
    if(castle){
      const z=perspective.position.z,x=perspective.position.x;
      const amount=Math.max(0,Math.min(1,(z-26)/8));
      const outsideGallery=x>7.55&&x<21.6&&z<35&&view!=='snowFlight';
      const t=outsideGallery?0:amount;
      const winterView=isPlan||outsideGallery?0:Math.min(1,Math.max(0,(z-20)/5));
      winterSun.intensity=1.35*winterView;sun.intensity=.88-.72*winterView;
      hemi.color.copy(hallFill).lerp(coldFill,winterView);hemi.intensity=.65+.27*winterView;
      outsideAir.color.copy(air.color).lerp(winterAir.color,t);
      outsideAir.near=air.near+(winterAir.near-air.near)*t;outsideAir.far=air.far+(winterAir.far-air.far)*t;
      scene.fog=isPlan?null:outsideAir;scene.background=isPlan?planBackground:winterSky;
      const landscape=scene.getObjectByName('冬季山谷');if(landscape)landscape.visible=!isPlan;
    }
    const cam=isPlan?top:perspective;cam.updateMatrixWorld();if(!isPlan)hall.faceGlows(cam);renderer.render(scene,cam);}
  function mark(){document.querySelectorAll('[data-view]').forEach(el=>el.setAttribute('aria-pressed',el.dataset.view===view));}
  function show(name){
    changing=true;view=name;controls.enabled=!castle&&name!=='plan';
    if(name!=='plan'){const p=presets[name];perspective.position.fromArray(p.eye);controls.target.fromArray(p.aim);
      if(p.trackTable!==undefined){const g=hall.tables[p.trackTable],offset=new T.Vector3(g.position.x-hall.houseX[p.trackTable],0,g.position.z-.05);
        perspective.position.add(offset);controls.target.add(offset);}
      perspective.fov=p.fov;perspective.updateProjectionMatrix();controls.update();}
    changing=false;mark();draw();
  }
  function keepCameraInside(){
    const eye=perspective.position;
    eye.x=Math.min(6.97,Math.max(-6.97,eye.x));eye.z=Math.min(19.40,Math.max(-19.40,eye.z));
    eye.y=Math.max(.36,Math.min(12.02-Math.abs(eye.x)*.54,eye.y));
    controls.target.x=Math.min(6.90,Math.max(-6.90,controls.target.x));controls.target.z=Math.min(19.35,Math.max(-19.35,controls.target.z));
    controls.target.y=Math.min(10.5,Math.max(.18,controls.target.y));perspective.lookAt(controls.target);
  }
  controls.addEventListener('change',()=>{if(!castle&&!changing&&view!=='plan'){keepCameraInside();view='free';mark();draw();}});
  document.querySelectorAll('[data-view]').forEach(el=>el.onclick=()=>show(el.dataset.view));
  canvas.addEventListener('pointerdown',()=>canvas.focus({preventScroll:true}));
  if(castle){
    function turn(yaw,pitch){
      const d=perspective.getWorldDirection(new T.Vector3()),angle=Math.atan2(d.x,-d.z)+yaw;
      const elevation=Math.max(-1.45,Math.min(1.45,Math.asin(d.y)+pitch));
      d.set(Math.sin(angle)*Math.cos(elevation),Math.sin(elevation),-Math.cos(angle)*Math.cos(elevation));
      controls.target.copy(perspective.position).addScaledVector(d,5);perspective.lookAt(controls.target);
      view='free';mark();draw();
    }
    let pointer;
    canvas.addEventListener('pointerdown',e=>{if(view==='plan'||e.button!==0)return;pointer={x:e.clientX,y:e.clientY,id:e.pointerId};canvas.setPointerCapture(e.pointerId);});
    canvas.addEventListener('pointermove',e=>{if(pointer?.id!==e.pointerId)return;
      turn((e.clientX-pointer.x)*.0044,(pointer.y-e.clientY)*.0044);pointer.x=e.clientX;pointer.y=e.clientY;});
    canvas.addEventListener('lostpointercapture',()=>{pointer=null;});
    canvas.addEventListener('wheel',e=>{if(view==='plan')return;e.preventDefault();
      perspective.fov=Math.max(31,Math.min(78,perspective.fov+Math.sign(e.deltaY)*3));perspective.updateProjectionMatrix();draw();},{passive:false});
    canvas.addEventListener('keydown',e=>{
      if(view==='plan'||e.ctrlKey||e.metaKey||e.altKey)return;
      if(e.key==='ArrowLeft'||e.key==='ArrowRight'){turn((e.key==='ArrowLeft'?-1:1)*Math.PI/16,0);e.preventDefault();return;}
      if(!['w','a','s','d','arrowup','arrowdown'].includes(e.key.toLowerCase()))return;
      const k=e.key.toLowerCase(),eye=perspective.position,d=perspective.getWorldDirection(new T.Vector3());d.y=0;d.normalize();
      if(k==='a'||k==='d')d.cross(new T.Vector3(0,1,0));
      d.multiplyScalar((k==='a'||k==='s'||k==='arrowdown'?-1:1)*(e.shiftKey?.80:.35));
      const start=eye.clone();let floor=castle.floorAt(eye.x,eye.z);
      if(floor===null){eye.set(11.6,3.24,26.2);floor=castle.floorAt(eye.x,eye.z);}
      const height=Math.min(2.85,Math.max(1.48,eye.y-floor));
      for(let i=0;i<4;i++){
        const x=eye.x+d.x/4,z=eye.z+d.z/4,next=castle.floorAt(x,z);
        if(next===null || Math.abs(next-floor)>.23)break;
        eye.set(x,next+height,z);floor=next;
      }
      controls.target.add(eye.clone().sub(start));perspective.lookAt(controls.target);view='free';mark();draw();e.preventDefault();
    });
  }
  document.addEventListener('keydown',e=>{
    if(castle||e.ctrlKey||e.metaKey||e.altKey||view==='plan'||['INPUT','SELECT'].includes(document.activeElement.tagName))return;
    const k=e.key.toLowerCase();if(!['w','a','s','d'].includes(k))return;
    const forward=perspective.getWorldDirection(new T.Vector3());forward.y=0;forward.normalize();
    const right=forward.clone().cross(new T.Vector3(0,1,0));const d=(k==='w'||k==='s'?forward:right).multiplyScalar((k==='w'||k==='d'?1:-1)*(e.shiftKey?1:.35));
    const next=perspective.position.clone().add(d);next.x=Math.max(-7.03,Math.min(7.03,next.x));next.z=Math.max(-19.33,Math.min(19.33,next.z));d.copy(next).sub(perspective.position);
    perspective.position.add(d);controls.target.add(d);controls.update();e.preventDefault();
  });
  function layout(){return hall.tables.map((g,i)=>[g.position.x-hall.houseX[i],g.position.z-.05]);}
  function apply(layout){layout.forEach(([x,z],i)=>hall.tables[i].position.set(hall.houseX[i]+x,0,.05+z));renderer.shadowMap.needsUpdate=true;}
  const item=$('item'),sx=$('x'),sz=$('z');
  function refresh(){const i=item.selectedIndex,[x,z]=layout()[i];
    if(castle){const b=hall.houseX[i],p=hall.tables;
      sx.min=Math.max(-.45,i?p[i-1].position.x+2.33-b:-5.97-b).toFixed(2);
      sx.max=Math.min(.45,i<3?p[i+1].position.x-2.33-b:5.97-b).toFixed(2);}
    sx.value=x;sz.value=z;}
  function move(){const a=layout();a[item.selectedIndex]=[+sx.value,+sz.value];apply(a);draw();}
  item.onchange=refresh;sx.oninput=sz.oninput=move;$('reset').onclick=()=>{sx.value=sz.value=0;move();};
  function getState(){return {version:1,view,eye:perspective.position.toArray(),aim:controls.target.toArray(),fov:perspective.fov,tables:layout()};}
  function restore(s){changing=true;apply(s.tables);view=s.view;controls.enabled=!castle&&view!=='plan';perspective.position.fromArray(s.eye);controls.target.fromArray(s.aim);perspective.fov=s.fov;perspective.updateProjectionMatrix();controls.update();changing=false;refresh();mark();draw();}
  function photo(full=false){
    if(!full||previewWidth===1920){draw();return canvas.toDataURL('image/png');}
    try{renderer.setSize(1920,1080,false);draw();return canvas.toDataURL('image/png');}
    finally{renderer.setSize(previewWidth,previewWidth*9/16,false);draw();}
  }
  function showPhoto(url){$('download').href=url;$('thumb').src=url;$('snap').classList.add('on');}
  $('shoot').onclick=()=>{capture=getState();showPhoto(photo(true));$('snap').closest('details').open=true;
    try{localStorage.setItem(storageKey,JSON.stringify(capture));}catch{}$('status').textContent='已拍下当前机位和桌位。';};
  $('restore').onclick=()=>{if(capture)restore(capture);};$('full').onclick=()=>{if(document.fullscreenElement)document.exitFullscreen();else $('frame').requestFullscreen?.();};
  refresh();show(experiment?.initial||'entry');const initial=getState();
  try{const s=JSON.parse(localStorage.getItem(storageKey));if(s?.version===1&&s.tables?.length===4){restore(s);const png=photo(true);capture=s;showPhoto(png);restore(initial);}}catch{restore(initial);}
  window.hallStage={show,getState,restore,photo,stats:()=>({draws:renderer.info.render.calls,triangles:renderer.info.render.triangles,error:renderer.getContext().getError()})};
}
function hallError(error){const e=document.getElementById('error');e.hidden=false;e.textContent='礼堂未能显示：'+error.message;console.error(error);}
function loadAssetScript(name) {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = name;
    script.onload = resolve;
    script.onerror = () => reject(new Error('请将本地素材放到页面同目录：' + name));
    document.head.append(script);
  });
}
function readImage(source) {
  const image = new Image();
  image.src = source;
  return image.decode().then(() => image);
}
function flatTexture(color) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 4;
  const context = canvas.getContext('2d');
  context.fillStyle = color;
  context.fillRect(0, 0, 4, 4);
  return canvas;
}
async function startHall() {
  const local = new URLSearchParams(location.search).has('local');
  const options = window.hallExperiment;
  if (options) {
    if (local) await loadAssetScript(options.assetFile);
    const model = local ? await options.prepare(window.Hall3D) : null;
    openHall(window.Hall3D, options, model);
    if (!local) document.getElementById('status').textContent = '当前预览机位与布景。人物模型由本地提供。';
    return;
  }
  if (typeof castleLink !== 'function') {
    openHall(window.Hall3D);
    return;
  }
  let maps;
  if (local) {
    await Promise.all(['画像纹理.js', '新雪材质.js', '冬季远景纹理.js'].map(loadAssetScript));
    maps = await Promise.all([castlePortraitSheet, freshSnowMaps.color, freshSnowMaps.normal,
      freshSnowMaps.rough, winterPanorama.sky, winterPanorama.ridge, corridorElderPortrait].map(readImage));
  } else {
    maps = ['#785f50', '#f1f2ed', '#8080ff', '#fafafa', '#a7bbd2', '#748995', '#80675a'].map(flatTexture);
  }
  const [art, color, normal, rough, sky, ridge, elder] = maps;
  openHall(window.Hall3D, null, null, castleLink(art, {color, normal, rough, sky, ridge}, elder));
}
startHall().catch(hallError);
