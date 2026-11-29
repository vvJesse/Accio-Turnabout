'use strict';
const $ = id => document.getElementById(id);
const option = (value,label) => new Option(label,value);
const kinds = {speech:'对白',thought:'内心',reading:'阅读',action:'场景动作',record:'画面文字',choice:'关键判断',title:'时间地点',animation:'动画字幕'};
let project,state,token,stage,editor,sceneIndex=0,cueIndex=0,pageIndex=0;
let pages=[],fullText='',autoTimer,auto=false,sound=false,audio,finished=false,mode='edit';
let version=0,saved=0,saving=false,saveTimer,conflict=false,artWork;
const getScene=()=>state.scenes[sceneIndex],getCue=()=>getScene().cues[cueIndex];
function status(text,bad=false){$('status').textContent=text;$('status').classList.toggle('warning',bad);}
function markChanged(){
  version++;status('正在保存…');clearTimeout(saveTimer);
  saveTimer=setTimeout(persist,200);
}
async function persist(){
  if(saving||conflict||saved===version)return;
  const writing=version;saving=true;let ok=false;
  try{
    const response=await fetch('/api/save',{method:'POST',headers:{'Content-Type':'application/json','X-Workshop':token},body:JSON.stringify(state)});
    const result=await response.json();
    if(!response.ok){conflict=response.status===409;throw Error(result.error||'保存失败');}
    state.revision=result.revision;saved=writing;ok=true;$('retry').hidden=true;
    if(saved===version)status('已保存到本机');
  }catch(error){status(error.message,true);$('retry').hidden=conflict;}
  finally{saving=false;if(ok&&saved!==version)persist();}
}
function download(){
  const url=URL.createObjectURL(new Blob([JSON.stringify({title:project.title,...state},null,2)],{type:'application/json'}));
  const link=document.createElement('a');link.href=url;link.download='试演工作台-'+new Date().toISOString().replaceAll(':','-')+'.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
// Use the rendered typeface, emphasis and authored line breaks when fitting three lines.
function dialoguePages(glyphs,thought){
  const layout=$('page-layout');
  const maxHeight=3*parseFloat(getComputedStyle(layout).lineHeight)+1;
  const wrap=part=>thought?[{char:'（'},...part,{char:'）'}]:part;
  let start=0,end=glyphs.length;
  while(start<end&&!glyphs[start].char.trim())start++;
  while(end>start&&!glyphs[end-1].char.trim())end--;
  if(thought&&/[（(]/u.test(glyphs[start]?.char||''))start++;
  if(thought&&/[）)]/u.test(glyphs[end-1]?.char||''))end--;
  const result=[];
  while(start<end){
    while(start<end&&!glyphs[start].char.trim())start++;
    if(start===end)break;
    const fits=count=>{
      putText(layout,wrap(glyphs.slice(start,start+count)));
      return layout.getBoundingClientRect().height<=maxHeight;
    };
    const available=end-start;
    let low=0,high=Math.min(128,available);
    while(fits(high)){
      low=high;
      if(high===available)break;
      high=Math.min(high*2,available);
    }
    while(high-low>1){
      const mid=Math.floor((low+high)/2);
      if(fits(mid))low=mid;else high=mid;
    }
    let stop=start+Math.max(1,low);
    if(stop<end){
      // Prefer a nearby phrase ending. Keep closing punctuation with the preceding word.
      const floor=Math.max(start+1,stop-16);
      for(let i=stop;i>=floor;i--){
        if(/[。！？；，、.!?;…,\s]/u.test(glyphs[i-1].char)){stop=i;break;}
      }
      while(stop>start+1&&/[，。！？；：、）”’」』】,.!?;:)]/u.test(glyphs[stop].char))stop--;
    }
    let last=stop;
    while(last>start&&!glyphs[last-1].char.trim())last--;
    result.push(wrap(glyphs.slice(start,last)));
    start=stop;
  }
  return result.length?result:[wrap([])];
}
function textPages(cue){
  if(cue.kind==='action'||cue.kind==='animation')return [[]];
  const chars=inlineText(cueSource(cue));
  if(cue.kind==='title')return [chars];
  if(typesetKinds.has(cue.kind))return dialoguePages(chars,cue.kind==='thought');
  if(cue.kind==='record'&&cue.prop==='phone')return [chars.filter((g,i)=>g.char!=='\n'||chars[i-1]?.char!=='\n')];
  const limit=cue.kind==='record'?82:56,pages=[];
  function trim(page){
    let a=0,b=page.length;
    while(a<b&&!page[a].char.trim())a++;
    while(b>a&&!page[b-1].char.trim())b--;
    return page.slice(a,b);
  }
  while(chars.length>limit){
    let n=limit;
    for(let i=limit-1;i>=limit*.48;i--)if(/[。！？；，、\n]/u.test(chars[i].char)){n=i+1;break;}
    pages.push(trim(chars.splice(0,n)));
  }
  if(chars.length||!pages.length)pages.push(trim(chars));
  return pages;
}
const plainPage=glyphs=>glyphs.map(g=>g.char).join('');
const cut=cue=>textPages(cue).map(plainPage);
function duration(cue,text){
  if(Number.isFinite(cue.hold))return Math.max(0,cue.hold);
  if(cue.kind==='action')return 1.6;
  if(cue.kind==='record')return 1.2+Array.from(text).length/(state.charsPerSecond??defaultTextRate);
  return Math.max(1.75,1.25+Array.from(text).length/7.4);
}
async function enableSound(){
  if(mutedByUser)return;
  try{audio=audio||new AudioContext();await audio.resume();sound=audio.state==='running';updateSound();}catch{}
}
let mutedByUser=false,music;
function defaultSceneMusic(scene){
  const written=project.playback?.[scene.id]?.bgm;
  if(written!=null)return written;
  // Resolve against the script even when playback starts in the middle of a chapter.
  for(let i=state.scenes.indexOf(scene)-1;i>=0;i--){
    const previous=state.scenes[i];
    const key=previous.bgm??project.playback?.[previous.id]?.bgm;
    if(key!=null)return key;
  }
  return '';
}
function getMusic(scene=getScene(),cue=getCue()){
  return cue.bgm??scene.bgm??project.playback?.[scene.id]?.musicByCue?.[cue.id]??defaultSceneMusic(scene);
}
function syncMusic(){
  if(audio && !music)music=new SceneMusic(audio,e=>status(e.message,true));
  if(music)music.update(getMusic(),mode!=='edit'&&auto&&!finished,sound);
}
function textWait(scene,cue){
  return cue.afterText??scene.afterText??project.playback?.[scene.id]?.afterText;
}
const buffers=new Map(),effects=new Set();
function stopEffects(){
  for(const player of effects)player.stop();
  effects.clear();
}
function updateSound(){$('sound').textContent=sound?'声音 开':'声音 关';$('sound').setAttribute('aria-pressed',sound);}
function playSound(kind){
  if(!kind||!sound||audio?.state!=='running')return;
  if(!buffers.has(kind)){
    const data=soundClip(kind);if(!data.length)return;
    const buffer=audio.createBuffer(1,data.length,24000);buffer.getChannelData(0).set(data);buffers.set(kind,buffer);
  }
  const buffer=buffers.get(kind);
  const player=audio.createBufferSource();player.buffer=buffer;player.connect(audio.destination);
  effects.add(player);player.onended=()=>{effects.delete(player);player.disconnect();};player.start();
}
function selectMenus(){
  const s=getScene();$('chapter').value=String(s.chapter);
  $('scene').replaceChildren(...state.scenes.filter(x=>x.chapter===s.chapter).map(x=>option(x.id,x.title)));$('scene').value=s.id;
}
function inspectionView(){
  return mode==='edit'&&!$('inspection').hidden?$('inspection-view').value:'cue';
}
let renderToken=0, remaining=0, deadline=0, ready=false, animationFrame=0;
let animation=null,animationAt=-1,rehearsal=null;
let pendingCueSound='';
let letters=[], visibleCount=0, pageMillis=0;
let styledPages=[],pageGlyphs=[],doorMotion=null;
function showLetters(count){
  if(count===visibleCount)return;
  visibleCount=count;putText($('words'),pageGlyphs.slice(0,count));
}
function revealAt(elapsed,audible=false){
  if(doorMotion){doorMotion(elapsed);return;}
  if(animation){
    const t=elapsed/1000;
    stage.animationFrame(animation,t);
    const span=animation.clip.caption||[0,animation.duration];
    $('subtitle').hidden=!getCue().text||t<span[0]||t>=span[1];
    if(audible)for(const e of animation.clip.sounds||[])if(e.at>animationAt&&e.at<=elapsed)playSound(e.kind);
    animationAt=elapsed;return;
  }
  let count=0;while(count<letters.length&&letters[count].at<=elapsed)count++;
  if(audible&&count>visibleCount){
    const beat=letters.slice(visibleCount,count).find(l=>l.sound);
    if(beat)playSound(beat.sound);
  }
  showLetters(count);
}
function playCueSound(){
  if(!auto||!ready||!pendingCueSound)return;
  if(mutedByUser||(sound&&audio?.state==='running')){
    playSound(pendingCueSound);pendingCueSound='';
  }
}
function schedule(){
  syncMusic();
  clearTimeout(autoTimer);cancelAnimationFrame(animationFrame);
  playCueSound();
  if(!auto||!ready||mode==='edit'||finished||getCue().kind==='choice')return;
  deadline=performance.now()+remaining;
  function tick(){
    revealAt(pageMillis-Math.max(0,deadline-performance.now()),true);
    if(animation||doorMotion||visibleCount<letters.length)animationFrame=requestAnimationFrame(tick);
  }
  if(animation||doorMotion||letters.length)tick();
  autoTimer=setTimeout(()=>{
    if(visibleCount>=letters.length || !letters.length){next();return;}
    // A zero hold still gives the last glyph one painted frame.
    cancelAnimationFrame(animationFrame);
    revealAt(pageMillis,true);
    animationFrame=requestAnimationFrame(()=>{animationFrame=requestAnimationFrame(next);});
  },remaining);
}
function paint(instant=false,turnPage=false){
  const ticket=++renderToken,s=getScene(),c=getCue();
  pendingCueSound=mode!=='edit'&&!instant&&!pageIndex?c.sfx:'';
  clearTimeout(autoTimer);cancelAnimationFrame(animationFrame);ready=false;deadline=0;$('ending').hidden=!finished;$('place').textContent=project.assets[c.background]?.label||s.place;
  animation=null;doorMotion=null;animationAt=-1;$('subtitle').hidden=true;
  $('frame').classList.toggle('film',c.kind==='animation');
  if(!turnPage){
    $('linebox').dataset.kind=c.kind;
    $('linebox').hidden=!typesetKinds.has(c.kind);
    styledPages=textPages(c);
    pages=styledPages.map(plainPage);
  }
  pageIndex=Math.min(pageIndex,pages.length-1);fullText=pages[pageIndex];pageGlyphs=styledPages[pageIndex];
  putText($('page-layout'),typesetKinds.has(c.kind)?pageGlyphs:[]);
  letters=dialogueTrack(c,fullText,state.charsPerSecond);visibleCount=-1;
  const wait=textWait(s,c);
  pageMillis=letters.length ? letters.at(-1).at+1000*Math.max(0,wait??1.2) : duration(c,fullText)*1000;
  if(letters.length&&wait==null&&Number.isFinite(c.hold))pageMillis=Math.max(pageMillis,c.hold*1000);
  remaining=pageMillis;
  $('decision').hidden=true;$('linebox').hidden=true;$('readout').hidden=true;$('words').textContent='';
  const key=stage.roomKey(s,c);
  $('inspection').hidden=mode==='play'||!project.assets[key]||!!project.assets[key].file;
  const view=inspectionView();
  const playClip=c.kind==='animation'&&view==='cue';
  artWork=(playClip?stage.loadAnimation(c.clip,s):stage.draw(s,c,view,pageMillis)).then(film=>{
    if(ticket!==renderToken)return;
    if(playClip){
      animation=film;pageMillis=remaining=film.duration*1000;
      putText($('subtitle'),inlineText(cueSource(c)));
      revealAt(mode==='edit'?(film.clip.caption?.[0]||0)*1000:0);
    }else if(typeof film==='function'){
      doorMotion=film;doorMotion(mode==='edit'?Math.min(850,pageMillis)*.50:0);
    }else if(view!=='cue'){ready=true;return;}
    else if(typesetKinds.has(c.kind)){
      $('linebox').dataset.kind=c.kind;$('linebox').hidden=false;
      $('nameplate').textContent=c.kind==='reading'?['阅读',c.speaker].filter(Boolean).join(' · '):c.speaker;
      showLetters(mode==='edit'?letters.length:0);
    }else if(c.kind==='choice'){
      $('decision').hidden=false;putText($('question'),inlineText(cueSource(c)));$('answers').replaceChildren();
      for(const answer of c.choices||[]){
        const btn=document.createElement('button');btn.textContent=answer.label;btn.disabled=mode==='edit';
        btn.onclick=()=>{const si=state.scenes.findIndex(s=>s.cues.some(c=>c.id===answer.target));
          if(si>=0)position(si,state.scenes[si].cues.findIndex(c=>c.id===answer.target));};
        $('answers').append(btn);
      }
    }else if(c.kind==='record'){
      $('read-source').textContent=project.assets[c.prop]?.label||'记录';$('read-title').textContent=c.heading||'记录';
      putText($('read-text'),pageGlyphs);
      $('readout').dataset.style=c.prop||'';$('readout').hidden=false;
    }
    ready=true;
    schedule();
  }).catch(e=>{status('画面载入失败：'+e.message,true);throw e;});artWork.catch(()=>{});
  $('progress').textContent=(cueIndex+1)+' / '+s.cues.length+(pages.length>1?'　·　'+(pageIndex+1)+' / '+pages.length:'');
  $('back').disabled=!sceneIndex&&!cueIndex&&!pageIndex;
}
function position(si,ci=0,instant=false){
  sceneIndex=si;cueIndex=ci;pageIndex=0;finished=false;
  selectMenus();paint(instant);if(mode!=='play')editor.refresh();
}
function setMode(value,playing=value==='play'){
  stopEffects();
  $('start-play').hidden=true;
  mode=value;document.body.classList.toggle('edit',mode!=='play');$('desk').hidden=mode==='play';
  $('view-play').classList.toggle('active',mode==='play');$('view-edit').classList.toggle('active',mode!=='play');
  $('return-cue').hidden=mode!=='preview';
  editor.picking=false;editor.pinUI();setAuto(playing);
}
function next(){
  if(finished)return;
  if(pageIndex+1<pages.length){pageIndex++;paint(false,true);return;}
  if(cueIndex+1<getScene().cues.length)return position(sceneIndex,cueIndex+1);
  if(sceneIndex+1<state.scenes.length)return position(sceneIndex+1);
  finished=true;setAuto(false);$('ending').hidden=false;$('ending').textContent='前三章试演结束。';$('auto').textContent='重新播放';
}
function previous(){
  if(pageIndex){pageIndex--;return paint(true,true);}
  if(cueIndex)return position(sceneIndex,cueIndex-1);
  if(sceneIndex)return position(sceneIndex-1,state.scenes[sceneIndex-1].cues.length-1);
}
function setAuto(on){
  if(!on&&auto&&deadline)remaining=Math.max(0,deadline-performance.now());
  auto=on;$('auto').setAttribute('aria-pressed',on);$('auto').textContent=on?'暂停':'播放';
  $('watch').textContent=mode!=='preview'?'从这句试演':finished?'重新试演':on?'暂停试演':'继续试演';
  schedule();
}
function resumePlayback(){
  enableSound().then(()=>{syncMusic();playCueSound();});setAuto(true);
}
function togglePlayback(){
  if(auto){
    setAuto(false);
    if(audio)audio.suspend().catch(()=>{});
  }else resumePlayback();
}
function scriptSettings(scene,cue){
  const assets=project.assets;
  const bg=assets[cue.background||scene.background]?.label||scene.place;
  const figure=assets[stage.portrait(scene,cue)]?.label||'无';
  const bgm=assets[getMusic(scene,cue)]?.label||'无';
  const wait=textWait(scene,cue);
  let timing='';
  if(typesetKinds.has(cue.kind))timing='字出完后停 '+(wait??'自动')+(wait==null?'':' 秒');
  if(['record','action'].includes(cue.kind))timing='画面停留 '+cut(cue).map(p=>+duration(cue,p).toFixed(2)).join(' / ')+' 秒';
  const evidence=assets[stage.setting(scene,cue,'evidence')]?.label;
  if(cue.kind==='animation')return '动画 · '+(assets[cue.clip]?.label||'')+'　｜　配乐 · '+bgm;
  return [evidence?'出示 · '+evidence:'','场景 · '+bg,'立绘 · '+figure,'配乐 · '+bgm,timing].filter(Boolean).join('　｜　');
}
async function exportScene(format){
  try{
    const scene=getScene();
    const cues=scene.cues.map(c=>({...c,exportRuns:glyphRuns(inlineText(cueSource(c)))}));
    const res=await fetch('/api/export/'+format,{method:'POST',headers:{'Content-Type':'application/json','X-Workshop':token},body:JSON.stringify({scene:{...scene,cues},notes:state.notes,settings:scene.cues.map(c=>scriptSettings(scene,c))})});
    if(!res.ok)throw Error('导出失败');const url=URL.createObjectURL(await res.blob());
    const link=document.createElement('a');link.href=url;link.download=getScene().title+'.'+format;link.click();setTimeout(()=>URL.revokeObjectURL(url),60000);
  }catch(e){status(e.message,true);}
}
async function exportVideo(){
  const button=$('video-export'),scene=getScene();
  button.disabled=true;button.textContent='正在导出…';
  try{
    await persist();
    while(saving)await new Promise(resolve=>setTimeout(resolve,40));
    if(version!==saved)throw Error('请先保存本幕修改再导出');
    const res=await fetch('/api/export/video',{method:'POST',headers:{'Content-Type':'application/json','X-Workshop':token},body:JSON.stringify({scene:scene.id,revision:state.revision})});
    if(!res.ok)throw Error((await res.json()).error||'导出失败');
    const url=URL.createObjectURL(await res.blob()),a=document.createElement('a');
    a.href=url;a.download=scene.title+'.mp4';a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);
  }catch(e){status(e.message,true);}
  finally{button.disabled=false;button.textContent='本幕视频';}
}
function playFrom(si,ci,destination='play'){
  if(mode!=='play')rehearsal=[si,ci];
  if(music)music.update('',false,false);
  if(destination==='preview')$('inspection-view').value='cue';
  setMode(destination,false);position(si,ci);resumePlayback();
}
function editCurrentCue(){
  if(mode!=='preview')return;
  rehearsal=null;finished=false;setMode('edit');paint(true);
}
function returnToEdit(){
  const origin=rehearsal;rehearsal=null;setMode('edit');
  if(origin)position(...origin,true);else{paint(true);editor.refresh();}
}
async function start(){
  const response=await fetch('/api/project');if(!response.ok)throw Error('无法读取本地试演工程');
  const data=await response.json();project=data.project;state=data.state;token=data.token;
  stage=new PaperStage($('set'),project.assets);editor=new CueEditor();
  const rate=$('text-rate');
  rate.value=state.charsPerSecond??defaultTextRate;
  rate.onchange=()=>{
    if(!rate.value||!rate.validity.valid){
      rate.value=state.charsPerSecond??defaultTextRate;
      status('请输入 1 到 40 之间的每秒字数，可保留一位小数。',true);return;
    }
    if(rate.valueAsNumber===(state.charsPerSecond??defaultTextRate))return;
    state.charsPerSecond=rate.valueAsNumber;markChanged();
    if(typesetKinds.has(getCue().kind)||getCue().kind==='record')paint(true);
  };
  rate.onkeydown=e=>{if(e.key==='Enter')rate.blur();};
  $('title').textContent=project.title;$('english').textContent=project.english||'';document.title=project.title+' · 场景工作台';
  $('chapter').replaceChildren(...project.chapters.map((n,i)=>option(i+1,'第'+(i+1)+'章　'+n)));
  $('chapter').onchange=()=>position(state.scenes.findIndex(s=>s.chapter===+$('chapter').value));
  $('scene').onchange=()=>position(state.scenes.findIndex(s=>s.id===$('scene').value));
  $('demo').onclick=()=>playFrom(state.scenes.findIndex(s=>s.id===project.sample),0);
  $('view-play').onclick=()=>playFrom(sceneIndex,cueIndex);$('view-edit').onclick=returnToEdit;
  $('return-cue').onclick=returnToEdit;
  $('watch').onclick=()=>{
    if(mode!=='preview')playFrom(sceneIndex,cueIndex,'preview');
    else if(finished)playFrom(...rehearsal,'preview');
    else togglePlayback();
    $('frame').focus({preventScroll:true});
  };
  $('forward').onclick=()=>{stopEffects();next();};$('back').onclick=()=>{stopEffects();previous();};
  for(const id of ['desk','inspection-view','chapter','scene']){
    // Freeze the selection before a native picker opens or a text field receives input.
    $(id).addEventListener('pointerdown',editCurrentCue,true);
    $(id).addEventListener('focusin',editCurrentCue,true);
  }
  $('start-play').onclick=()=>playFrom(sceneIndex,cueIndex);
  $('auto').onclick=()=>{
    if(!$('start-play').hidden)return playFrom(sceneIndex,cueIndex);
    if(finished)playFrom(0,0);else togglePlayback();
  };
  $('sound').onclick=async()=>{
    mutedByUser=sound;
    if(sound){sound=false;stopEffects();}else await enableSound();
    updateSound();syncMusic();
  };
  $('backup').onclick=download;$('retry').onclick=persist;
  $('docx').onclick=()=>exportScene('docx');bindScriptFiles();bindSceneSheet();$('video-export').onclick=exportVideo;
  document.addEventListener('keydown',e=>{
    if(e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||e.repeat||e.target.closest('input,textarea,select,button,summary,dialog,#desk'))return;
    if(e.key===' '&&mode!=='edit'){e.preventDefault();$(mode==='preview'?'watch':'auto').click();}
    if(mode!=='play'&&e.key==='ArrowRight')$('forward').click();
    if(mode!=='play'&&e.key==='ArrowLeft')$('back').click();
  });
  window.addEventListener('beforeunload',e=>{if(version!==saved){e.preventDefault();e.returnValue='';}});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)persist();});
  const params=new URLSearchParams(location.search), startId=params.get('scene')||project.startScene||project.sample;
  stage.useDraft=params.get('art')==='review';
  $('inspection-view').onchange=()=>{paint(true);editor.refresh();};
  const si=Math.max(0,state.scenes.findIndex(s=>s.id===startId));
  const ci=Math.max(0,state.scenes[si].cues.findIndex(c=>c.id===params.get('cue')));
  if(['front','side','overhead'].includes(params.get('inspect')))$('inspection-view').value=params.get('inspect');
  const playback=params.get('mode')==='play';
  setMode(playback?'play':'edit',false);position(si,ci);
  $('start-play').hidden=!playback;
  if(params.has('inspect')&&mode==='edit')editor.selectTab('notes');
  status(state.revision?'已保存到本机':'本地底稿');
}
start().catch(e=>status(e.message,true));
