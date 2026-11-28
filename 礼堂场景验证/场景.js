'use strict';
const canvas = document.querySelector('#stage');
const W = 1600, H = 900;
const cam = {wide:[1,800,450],table:[1.52,815,625],seat:[2.95,798,635]};
const blank = () => ({table:[0,0],plate:[0,0],cup:[0,0],dessert:[0,0]});
let project = {version:1, layout:blank(), evidence:blank(), photoCamera:'seat'};
const portrait = new Image();
const usePortrait = new URLSearchParams(location.search).has('local');
if (usePortrait) portrait.src = '本地立绘.png';
const clone = x => JSON.parse(JSON.stringify(x));
function poly(g, points, color) {
  g.fillStyle=color; g.beginPath();
  points.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));
  g.closePath();g.fill();
}
function line(g,points,color,width=2) {
  g.beginPath();points.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));
  g.strokeStyle=color;g.lineWidth=width;g.stroke();
}
function oval(g,x,y,rx,ry,color) {
  g.beginPath();g.ellipse(x,y,rx,ry,0,0,2*Math.PI);g.fillStyle=color;g.fill();
}
function rect(g,x,y,w,h,c){g.fillStyle=c;g.fillRect(x,y,w,h);}
function label(g,str,x,y,size,color='#fff5dd',weight=500){
  g.fillStyle=color;g.font=weight+' '+size+'px "PingFang SC","Microsoft YaHei",sans-serif';g.fillText(str,x,y);
}
function star(g,x,y,r,c) {
  poly(g,[[x,y-r],[x+r*.21,y-r*.22],[x+r,y],[x+r*.21,y+r*.22],[x,y+r],[x-r*.21,y+r*.22],[x-r,y],[x-r*.21,y-r*.22]],c);
}
function windowArch(g,x,y,w,h) {
  const arch=(inset,color)=>{const r=w/2-inset,base=y+h-inset,top=y+inset;
    g.beginPath();g.moveTo(x-r,base);g.lineTo(x-r,top+r*1.3);
    g.quadraticCurveTo(x-r,top+r*.73,x,top);g.quadraticCurveTo(x+r,top+r*.73,x+r,top+r*1.3);g.lineTo(x+r,base);g.fillStyle=color;g.fill();};
  arch(0,'#61747a');arch(8,'#e7bb79');arch(13,'#537b88');
  g.save();g.clip();
  poly(g,[[x-w,y+h],[x+w,y+42],[x+w,y+h]],'#8da6a0');
  for(let i=0;i<9;i++){const sx=x-w/2+((i*31+11)%(w-10));const sy=y+50+((i*47+7)%(h-57));star(g,sx,sy,i%2?2:3.8,'#ffdb92');}
  line(g,[[x,y+5],[x,y+h]],'#b9b598',5);
  for(const k of [.47,.72])line(g,[[x-w/2,y+h*k],[x+w/2,y+h*k]],'#c2bc98',4);
  g.restore();rect(g,x-w*.58,y+h,w*1.16,7,'#75827c');
}
function candle(g,x,y,s) {
  g.save();g.translate(x,y);g.scale(s,s);
  poly(g,[[-5,0],[5,-2],[5,36],[-5,38]],'#f5deb0');
  poly(g,[[2,1],[5,-2],[5,36],[2,34]],'#cea572');
  poly(g,[[0,0],[-5,-8],[1,-25],[6,-10]],'#f9b25d');poly(g,[[0,-2],[-2,-7],[1,-16],[3,-8]],'#fff5b5');g.restore();
}
const grain=document.createElement('canvas');grain.width=grain.height=144;
{
  const g=grain.getContext('2d');let seed=808;
  const rand=()=>(seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296;
  for(let i=0;i<3700;i++){g.fillStyle=i%3?'rgba(32,26,24,.072)':'rgba(252,248,218,.16)';
    g.fillRect(rand()*144,rand()*144,rand()*1.8+.4,rand()*1.1+.4);}
}
function grainOver(g){g.save();g.fillStyle=g.createPattern(grain,'repeat');g.fillRect(0,0,W,H);g.restore();}
const hallBase=document.createElement('canvas');
hallBase.width=1920;hallBase.height=1080;
{
  const g=hallBase.getContext('2d',{willReadFrequently:true});g.scale(1.2,1.2);
  rect(g,0,0,W,H,'#eee0bf');
  poly(g,[[0,0],[1600,0],[1410,160],[190,160]],'#49595c');
  for(let i=-1;i<9;i++){
    const x=i*230;poly(g,[[x,0],[x+30,0],[x+110,125],[x+88,130]],'#69746d');
  }
  poly(g,[[0,65],[175,129],[1425,129],[1600,55],[1600,471],[0,471]],'#d2b68e');
  rect(g,126,128,1348,329,'#e1cda8');
  for(let i=0;i<7;i++)windowArch(g,195+i*201,133,108,211);
  for(let i=0;i<8;i++){
    const x=80+i*205;
    poly(g,[[x,120],[x+17,125],[x+13,425],[x-12,430]],'#c4a783');
    poly(g,[[x+14,125],[x+27,123],[x+24,420],[x+12,425]],'#e9d4ad');
  }
  const banners=['#a85647','#476e72','#a67b45','#52617d'];
  [325,617,1012,1291].forEach((x,i)=>{
    const y=65+(i%2)*13;
    line(g,[[x,y-80],[x,y+5]],'#706353',2);
    poly(g,[[x-32,y+2],[x+37,y+7],[x+36,y+113],[x+3,y+148],[x-31,y+123]],'#ab977e');
    poly(g,[[x-36,y],[x+30,y+3],[x+28,y+108],[x-5,y+140],[x-35,y+117]],banners[i]);
    line(g,[[x-28,y+8],[x+23,y+9]],'#dfc18a',3);star(g,x-3,y+69,15,'#edd5a3');
  });
  for(let i=0;i<13;i++)candle(g,65+i*124,115+((i*29)%65),.40+((i*7)%5)*.09);
  poly(g,[[0,410],[1600,410],[1600,900],[0,900]],'#b5a184');
  for(let i=-6;i<11;i++){
    const x=i*195;poly(g,[[710+(x-710)*.13,410],[720+(x-710)*.13,410],[x+7,900],[x,900]],'#a99477');
  }
  for(const y of [445,507,605,753])rect(g,0,y,1600,2,'#a38e73');
  rect(g,0,389,1600,29,'#71817c');rect(g,0,390,1600,5,'#a2a592');
  for(let i=0;i<41;i++){const x=i*41;
    poly(g,[[x,389],[x+19,368-(i%3)*4],[x+39,389],[x+24,391]],i%2?'#546f62':'#658375');
    if(i%3===0)oval(g,x+21,384,4,4,'#b96551');
  }
}
function chair(g,x,y,s){
  g.save();g.translate(x,y);g.scale(s,s);
  poly(g,[[-26,0],[-30,-85],[-23,-98],[18,-97],[25,-88],[23,0]],'#805a46');
  poly(g,[[-19,-85],[-17,-54],[12,-54],[15,-84]],'#b77d56');
  line(g,[[-17,-47],[12,-47]],'#be8c60',3);g.restore();
}
function plate(g,x,y,scale=1){
  g.save();g.translate(x,y);g.scale(scale,scale);
  oval(g,4,5,55,17,'#845b46');oval(g,0,1,55,17,'#d8bc8b');oval(g,-1,-2,55,16,'#f1e0bb');oval(g,-1,-2,43,10,'#d1b895');oval(g,-1,-4,40,8,'#e5d0ac');g.restore();
}
function cup(g,x,y,s=1){
  g.save();g.translate(x,y);g.scale(s,s);
  oval(g,4,3,23,7,'#8f624d');oval(g,0,0,22,6,'#e4cda3');
  g.beginPath();g.ellipse(16,-15,8,8,-.35,0,Math.PI*2);g.strokeStyle='#d1b38c';g.lineWidth=4;g.stroke();
  poly(g,[[-15,-24],[14,-24],[11,-5],[6,-1],[-8,-2],[-12,-6]],'#eccfa1');
  poly(g,[[2,-23],[14,-24],[11,-5],[5,-2],[0,-2]],'#c29c77');
  oval(g,0,-24,15,5,'#f3e1b6');oval(g,0,-24,11,3,'#855948');g.restore();
}
function cake(g,x,y){
  g.save();g.translate(x,y);
  oval(g,2,2,29,8,'#baa182');
  poly(g,[[-26,-22],[7,-27],[29,-12],[27,1],[-25,0]],'#a95f50');
  poly(g,[[-26,-22],[6,-35],[28,-19],[1,-10]],'#f2bf98');
  poly(g,[[-26,-22],[1,-10],[1,2],[-25,-1]],'#ebbc86');
  poly(g,[[-25,-15],[1,-6],[1,-2],[-25,-10]],'#b86459');
  poly(g,[[1,-10],[28,-19],[27,-13],[1,-3]],'#df8c79');
  oval(g,-1,-26,5,4,'#bd5850');poly(g,[[-1,-30],[-5,-34],[0,-33],[3,-35],[3,-30]],'#637c62');g.restore();
}
function table(g,x,y,s,main,layout,phase){
  g.save();g.translate(x,y);g.scale(s,s);
  const [tx,ty]=main?layout.table:[0,0];g.translate(tx,ty);
  for(const cx of [-345,-173,0,173,345])chair(g,cx,-43,.82);
  for(const cx of [-365,355])poly(g,[[cx-13,10],[cx+15,10],[cx+9,101],[cx-4,107]],'#775741');
  poly(g,[[-439,-47],[391,-47],[464,12],[-404,21]],'#bd895b');
  poly(g,[[-404,21],[464,12],[462,27],[-405,38]],'#946747');
  poly(g,[[-439,-47],[-404,21],[-405,38],[-439,-32]],'#ab7c53');
  for(let i=0;i<3;i++)line(g,[[-431+i*10,-31+i*13],[407+i*17,-33+i*13]],'#c79467',1.4);
  poly(g,[[-395,-28],[414,-30],[434,-14],[-383,-10]],'#5f7c72');
  line(g,[[-388,-12],[433,-16]],'#d4b27e',2);
  for(const cx of [-330,-170,175,330]){
    plate(g,cx,3,.65);cup(g,cx+40,-16,.65);
  }
  const px=main?layout.plate[0]:0,py=main?layout.plate[1]:0;
  plate(g,px,py,1);cup(g,103+(main?layout.cup[0]:0),-16+(main?layout.cup[1]:0),.94);
  if(main)cake(g,px+layout.dessert[0],py+layout.dessert[1]-3);
  g.restore();
}
function hall(g,phase,camera,layout){
  const [z,x,y]=cam[camera];g.save();g.beginPath();g.rect(0,0,W,H);g.clip();
  g.translate(W/2,H/2);g.scale(z,z);g.translate(-x,-y);
  g.drawImage(hallBase,0,0,W,H);
  table(g,480,452,.57,false,layout,phase);table(g,1166,449,.54,false,layout,phase);
  table(g,160,524,.72,false,layout,phase);table(g,1412,520,.72,false,layout,phase);
  table(g,800,634,1.42,true,layout,phase);g.restore();grainOver(g);
}
function court(g){
  rect(g,0,0,W,H,'#b3a083');
  poly(g,[[0,0],[1600,0],[1482,134],[125,134]],'#5c6868');rect(g,0,130,W,510,'#cbb697');
  for(let i=0;i<8;i++){const x=i*237-28;
    poly(g,[[x,139],[x+91,139],[x+78,590],[x+13,590]],'#9c8d7b');
    rect(g,x+18,144,52,400,'#d9c6a7');rect(g,x+25,144,9,400,'#e9d8b6');
  }
  rect(g,0,415,W,152,'#607674');rect(g,0,422,W,10,'#9eab93');
  for(let x=0;x<W;x+=47)rect(g,x,443,9,110,'#4f6666');
  if(portrait.naturalWidth)g.drawImage(portrait,70,114,651,712);
  poly(g,[[0,597],[673,541],[833,594],[0,707]],'#b98b64');
  poly(g,[[0,686],[830,583],[829,675],[0,810]],'#805947');grainOver(g);
}
const shotCache=new Map();
function still(phase,camName,layout) {
  const key=JSON.stringify([phase,camName,layout]);if(shotCache.has(key))return shotCache.get(key);
  const c=document.createElement('canvas');c.width=1920;c.height=1080;
  const g=c.getContext('2d',{willReadFrequently:true});g.scale(1.2,1.2);hall(g,phase,camName,layout);
  if(shotCache.size>=8){const oldest=shotCache.keys().next().value;const old=shotCache.get(oldest);shotCache.delete(oldest);old.width=old.height=1;}shotCache.set(key,c);return c;
}
let savedPhoto=document.createElement('canvas');
function captureEvidence(){
  const img=still('evening',project.photoCamera,project.evidence);
  savedPhoto.width=img.width;savedPhoto.height=img.height;
  savedPhoto.getContext('2d',{willReadFrequently:true}).drawImage(img,0,0);
  project.photoPng=savedPhoto.toDataURL('image/png');
}
captureEvidence();
function photoCard(g,img,x,y,w,title,tilt=0){
  g.save();g.translate(x,y);g.rotate(tilt);const h=w*9/16;
  rect(g,8,10,w+26,h+53,'#4a4b47');rect(g,0,0,w+26,h+53,'#f2e9d3');
  g.drawImage(img,13,13,w,h);label(g,title,15,h+40,20,'#504f48',550);g.restore();
}
const opts=[['初始留影','result'],['机位说明','old'],['布置说明','season']];
const allNodes={
 feast:{name:'初始留影',seconds:5,next:'investigate'},
 investigate:{name:'查看布置',seconds:6,next:'question'},
 question:{name:'对照演示',seconds:6,options:opts},
 old:{name:'机位说明',seconds:3,options:[opts[0],['布置说明','old-season']]},
 season:{name:'布置说明',seconds:3,options:[opts[0],['机位说明','season-old']]},
 'old-season':{name:'布置说明',seconds:3,options:[opts[0]]},
 'season-old':{name:'机位说明',seconds:3,options:[opts[0]]},
 result:{name:'对照两次布置',seconds:10}
};
const words={
 investigate:'从不同机位查看桌面布置。',
 question:'请选择一份材料。',
 result:'左图记录拍摄时的布置，右图显示现在的布置。'
};
function textSchedule(id){
  let t=id==='result'?1.1:0.8;
  return Array.from(words[id]||'',ch=>{const at=t;
    t+=/[，。？！]/.test(ch)?.27:ch==='…'?.23:.075;return {ch,at};
  });
}
const schedules=Object.fromEntries(Object.keys(allNodes).map(id=>[id,textSchedule(id)]));
function dialogue(g,id,t){
  const shown=schedules[id].filter(k=>k.at<=t).map(k=>k.ch).join('');
  poly(g,[[44,722],[1555,722],[1544,860],[43,860]],'#293f49');
  rect(g,55,730,1474,2,'#c5af86');
  poly(g,[[48,675],[228,675],[215,726],[45,726]],'#506d72');
  label(g,'旁白',71,711,28,'#fff1cf',650);
  const chunks=shown.match(/.{1,34}/gu)||[];chunks.forEach((s,i)=>label(g,s,80,783+i*43,32,'#fff2d9'));
}
function caption(g,text){
  const w=38+text.length*27;
  poly(g,[[40,38],[46+w,38],[36+w,87],[34,87]],'#28454c');label(g,text,56,73,26,'#ffedc7',600);
}
function renderFrame(id,t,target=canvas) {
  const g=target.getContext('2d');g.setTransform(target.width/W,0,0,target.height/H,0,0);
  g.clearRect(0,0,W,H);
  if(id==='feast'||id==='investigate'){
    const first=id==='feast',phase=first?'evening':'morning';
    const which=first?(t<2.5?'wide':project.photoCamera):(t<2?'table':'seat');
    g.drawImage(still(phase,which,first?project.evidence:project.layout),0,0,W,H);
    caption(g,first?'礼堂 · 初始布置':'礼堂 · 当前布置');
    if(!first)dialogue(g,id,t);
  }else{
    court(g);
    if(id==='result'){
      photoCard(g,savedPhoto,625,134,454,'初始留影',-.028);
      photoCard(g,still('morning',project.photoCamera,project.layout),1080,239,444,'当前布置',.016);
      dialogue(g,id,t);
    }else if(id==='question'){
      photoCard(g,still('morning',project.photoCamera,project.layout),790,150,645,'当前布置',.02);
      dialogue(g,id,t);
    }else{
      const x=830,y=145,w=530;g.save();g.translate(x,y);g.rotate(.025);
      rect(g,8,10,w,430,'#5f5e50');rect(g,0,0,w,430,'#eee1c2');
      label(g,allNodes[id].name,44,95,42,'#374955',650);rect(g,43,122,w-85,3,'#a09b86');
      for(let i=0;i<7;i++)rect(g,45,160+i*28,w-106-(i*37%85),4,'#c0b398');g.restore();
    }
    caption(g,'留影对照');
  }
  g.setTransform(1,0,0,1,0,0);
}
const $=s=>document.querySelector(s);
let mode='edit',current='feast',anim=0,lastAudio=-1,audioCtx=null,epoch=0,playId=0;
const maxX=100,maxY=45;
function validLayout(l){
  return l&&Object.keys(blank()).every(k=>Array.isArray(l[k])&&l[k].length===2&&l[k].every((n,i)=>Number.isFinite(n)&&Math.abs(n)<=(i?maxY:maxX)));
}
async function loadProject(p){
  if(p?.version!==1||!validLayout(p.layout)||!validLayout(p.evidence)||!Object.hasOwn(cam,p.photoCamera))throw Error('工程格式或坐标无效');
  let photo;
  if(p.photoPng){
    if(typeof p.photoPng!=='string'||!p.photoPng.startsWith('data:image/png;base64,'))throw Error('留影文件无效');
    photo=new Image();photo.src=p.photoPng;await photo.decode();
    if(photo.naturalWidth!==1920||photo.naturalHeight!==1080)throw Error('留影尺寸无效');
  }
  project=clone(p);for(const old of shotCache.values())old.width=old.height=1;shotCache.clear();
  if(photo){savedPhoto.width=1920;savedPhoto.height=1080;savedPhoto.getContext('2d').drawImage(photo,0,0);}else captureEvidence();
  refreshEdit();
}
function refreshEdit(){
  const k=$('#item').value;$('#x').value=project.layout[k][0];$('#y').value=project.layout[k][1];
  const g=canvas.getContext('2d');g.setTransform(1,0,0,1,0,0);
  g.drawImage(still($('#phase').value,$('#camera').value,project.layout),0,0,canvas.width,canvas.height);
  $('#snapshot').disabled=$('#phase').value!=='evening';
}
function message(s){$('#status').textContent=s;}
function onEdit(){project.layout[$('#item').value]=[Number($('#x').value),Number($('#y').value)];refreshEdit();message('布置已修改。');}
for(const s of ['#item','#phase','#camera'])$(s).addEventListener('change',refreshEdit);
for(const s of ['#x','#y'])$(s).addEventListener('input',onEdit);
$('#resetItem').onclick=()=>{project.layout[$('#item').value]=[0,0];refreshEdit();message('物件已还原。');};
$('#snapshot').onclick=()=>{project.evidence=clone(project.layout);project.photoCamera=$('#camera').value;captureEvidence();message('已拍下当前机位和布置，后续移动道具不会改变这张留影。');};
$('#exportProject').onclick=()=>{const u=URL.createObjectURL(new Blob([JSON.stringify(project,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=u;a.download='礼堂工程.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),2000);message('已保存工程文件。');};
$('#openProject').onclick=()=>$('#file').click();
$('#file').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{await loadProject(JSON.parse(await f.text()));message('工程已打开。');}catch(err){message('无法打开工程。'+err.message);}e.target.value='';};
function beep(ctx,at,duration=.030){
  const osc=ctx.createOscillator(),gain=ctx.createGain();osc.type='triangle';osc.frequency.setValueAtTime(450,at);osc.frequency.exponentialRampToValueAtTime(318,at+duration);
  gain.gain.setValueAtTime(.0001,at);gain.gain.exponentialRampToValueAtTime(.065,at+.004);gain.gain.exponentialRampToValueAtTime(.0001,at+duration);
  osc.connect(gain).connect(ctx.destination);osc.start(at);osc.stop(at+duration+.001);
}
function soundEvents(id){return schedules[id].filter((s,i)=>i%2===0&&!/[，。？！…（）]/.test(s.ch)).map(s=>s.at);}
function buttons(id){
  const box=$('#options');box.replaceChildren();const n=allNodes[id];
  const choices=n.options||(n.next?[['继续',n.next]]:[]);
  for(const [label,next] of choices){const b=document.createElement('button');b.textContent=label;b.dataset.next=next;b.onclick=()=>startNode(next);box.append(b);}
}
function stop(){++playId;cancelAnimationFrame(anim);$('#movie').pause();$('#movie').onended=null;}
function startNode(id){
  stop();const ticket=playId;current=id;$('#options').replaceChildren();$('#sceneName').textContent=allNodes[id].name;message('');
  const n=allNodes[id],finish=()=>{if(ticket!==playId)return;if(n.next)startNode(n.next);else buttons(id);};
  if(mode==='video'){
    const m=$('#movie');m.src='片段/'+id+'.mp4';m.onended=finish;
    m.onerror=()=>{if(mode==='video'&&ticket===playId)message('无法读取同目录下的视频片段。');};
    m.play().catch(()=>{if(ticket===playId)message('点击播放器开始播放。');});return;
  }
  const events=soundEvents(id);lastAudio=-1;epoch=performance.now();
  function tick(now){
    if(ticket!==playId)return;
    const t=Math.min(n.seconds,(now-epoch)/1000);renderFrame(id,t);
    while(lastAudio+1<events.length&&events[lastAudio+1]<=t){lastAudio++;if(t-events[lastAudio]<.09&&audioCtx?.state==='running')beep(audioCtx,audioCtx.currentTime);}
    if(t<n.seconds){anim=requestAnimationFrame(tick);}else finish();
  }
  anim=requestAnimationFrame(tick);
}
function setMode(next){
  stop();mode=next;$('#editor').hidden=mode!=='edit';$('#play').hidden=mode==='edit';$('#movie').hidden=mode!=='video';canvas.hidden=mode==='video';
  for(const b of document.querySelectorAll('[data-mode]'))b.classList.toggle('active',b.dataset.mode===mode);
  message('');
  if(mode==='edit')refreshEdit();else{
    if(mode==='preview'){audioCtx=audioCtx||new AudioContext();audioCtx.resume().catch(()=>{});}
    startNode('feast');
  }
}
for(const b of document.querySelectorAll('[data-mode]'))b.onclick=()=>setMode(b.dataset.mode);
$('#restart').onclick=()=>startNode('feast');
function frameKey(id,t){
  return [id,id==='feast'&&t>=2.5,id==='investigate'&&t>=2,(schedules[id]||[]).filter(k=>k.at<=t).length].join('/');
}
window.stageTools={renderFrame,frameKey,still,photo:()=>savedPhoto,loadProject,project:()=>clone(project),nodes:allNodes,soundEvents,beep,ready:usePortrait ? portrait.decode() : Promise.resolve()};
setMode('edit');
