'use strict';
const $ = id => document.getElementById(id);
const option = (value,label) => new Option(label,value);
const kinds = {speech:'对白',thought:'内心',narration:'叙述',still:'静帧独白',inspect:'点取道具',record:'查看记录'};
let project,state,token,stage,editor,sceneIndex=0,cueIndex=0,pageIndex=0;
let pages=[],fullText='',typed=0,typeTimer,autoTimer,auto=false,sound=false,audio,read=false,finished=false,mode='edit';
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
function cut(text){
  let remaining=Array.from(text),out=[];
  while(remaining.length>68){let stop=68;for(let i=67;i>=31;i--)if(/[。！？；，、）！」]/u.test(remaining[i])){stop=i+1;break;}
    out.push(remaining.splice(0,stop).join(''));}
  if(remaining.length||!out.length)out.push(remaining.join(''));return out;
}
function tone(){
  if(!sound||!audio||audio.state!=='running')return;
  const t=audio.currentTime,osc=audio.createOscillator(),gain=audio.createGain();
  osc.type='triangle';osc.frequency.setValueAtTime(510,t);gain.gain.setValueAtTime(.025,t);gain.gain.exponentialRampToValueAtTime(.0001,t+.027);
  osc.connect(gain).connect(audio.destination);osc.start(t);osc.stop(t+.03);
}
function scheduleAuto(){
  clearTimeout(autoTimer);
  if(!auto||finished||!$('readout').hidden||getCue().kind==='inspect'&&!read)return;
  autoTimer=setTimeout(next,Math.max(1500,Array.from(fullText).length*105));
}
function typePage(instant=false){
  clearTimeout(typeTimer);clearTimeout(autoTimer);
  fullText=pages[pageIndex]||'';const chars=Array.from(fullText);typed=instant?chars.length:0;
  $('words').textContent=instant?fullText:'';
  function tick(){
    typed++;$('words').textContent=chars.slice(0,typed).join('');
    if(typed%3===1&&!/[，。！、？（ ）]/.test(chars[typed-1]))tone();
    if(typed<chars.length)typeTimer=setTimeout(tick,/[，。！？]/u.test(chars[typed-1])?90:23);else scheduleAuto();
  }
  if(!instant&&chars.length)tick();else scheduleAuto();
}
function selectMenus(){
  const s=getScene();$('chapter').value=String(s.chapter);
  $('scene').replaceChildren(...state.scenes.filter(x=>x.chapter===s.chapter).map(x=>option(x.id,x.title)));$('scene').value=s.id;
}
function paint(instant=false){
  const s=getScene(),c=getCue();
  clearTimeout(autoTimer);$('readout').hidden=true;$('ending').hidden=!finished;$('place').textContent=s.place;
  const actionable=c.kind==='inspect'||c.kind==='record';
  const trigger=(c.kind==='inspect'?'调查':'查看')+' · '+(c.heading||project.assets[c.prop]?.label||'道具');
  $('object').hidden=!actionable||read;$('object').textContent=trigger+' ↗';
  $('nameplate').textContent=actionable?(c.kind==='inspect'?'调查':'记录'):(c.speaker||kinds[c.kind]);
  $('linebox').dataset.kind=c.kind;
  const line=actionable?(read?'读完了。':trigger):c.text;
  pages=cut(line);pageIndex=Math.min(pageIndex,pages.length-1);typePage(instant||actionable);
  $('progress').textContent=(cueIndex+1)+' / '+s.cues.length+(pages.length>1?'　·　'+(pageIndex+1)+' / '+pages.length:'');
  $('forward').textContent=actionable&&!read?'查看 →':finished?'从头试演':'继续 →';
  $('back').disabled=!sceneIndex&&!cueIndex&&!pageIndex;
  artWork=stage.draw(s,c).catch(e=>{status('画面载入失败：'+e.message,true);throw e;});
  artWork.catch(()=>{});
}
function position(si,ci=0,instant=false){
  sceneIndex=si;cueIndex=ci;pageIndex=0;read=false;finished=false;
  selectMenus();paint(instant);editor.refresh();
}
function setMode(value){
  mode=value;document.body.classList.toggle('edit',mode==='edit');$('desk').hidden=mode!=='edit';
  $('view-play').classList.toggle('active',mode==='play');$('view-edit').classList.toggle('active',mode==='edit');
  editor.picking=false;editor.pinUI();
  if(mode==='edit')setAuto(false);
}
function openRecord(){
  clearTimeout(autoTimer);const c=getCue();
  $('read-source').textContent=project.assets[c.prop]?.label||kinds[c.kind];$('read-title').textContent=c.heading||kinds[c.kind];
  $('read-text').textContent=c.text;$('read-text').scrollTop=0;$('readout').dataset.style=c.prop||'';$('readout').hidden=false;$('read-done').focus({preventScroll:true});
}
function closeRecord(){read=true;$('readout').hidden=true;$('frame').focus();advanceCue();}
function advanceCue(){
  if(cueIndex+1<getScene().cues.length)return position(sceneIndex,cueIndex+1);
  if(sceneIndex+1<state.scenes.length)return position(sceneIndex+1);
  finished=true;setAuto(false);$('ending').textContent='本次试演结束。可切换场次回看，或进入工作台修改。';paint(true);
}
function next(){
  if(!$('readout').hidden)return closeRecord();
  if(finished)return position(0);
  if(['inspect','record'].includes(getCue().kind)&&!read)return openRecord();
  if(typed<Array.from(fullText).length)return typePage(true);
  if(pageIndex+1<pages.length){pageIndex++;return paint();}
  advanceCue();
}
function previous(){
  if(!$('readout').hidden){$('readout').hidden=true;$('frame').focus();return;}
  if(pageIndex){pageIndex--;return paint(true);}
  if(cueIndex)return position(sceneIndex,cueIndex-1,true);
  if(sceneIndex)return position(sceneIndex-1,state.scenes[sceneIndex-1].cues.length-1,true);
}
function setAuto(on){auto=on;$('auto').setAttribute('aria-pressed',on);$('auto').textContent=on?'暂停自动':'自动播放';scheduleAuto();}
async function start(){
  const response=await fetch('/api/project');if(!response.ok)throw Error('无法读取本地试演工程');
  const data=await response.json();project=data.project;state=data.state;token=data.token;
  stage=new PaperStage($('set'),project.assets);editor=new CueEditor();
  $('title').textContent=project.title;$('english').textContent=project.english||'';document.title=project.title+' · 场景工作台';
  $('chapter').replaceChildren(...project.chapters.map((n,i)=>option(i+1,'第'+(i+1)+'章　'+n)));
  $('chapter').onchange=()=>position(state.scenes.findIndex(s=>s.chapter===+$('chapter').value));
  $('scene').onchange=()=>position(state.scenes.findIndex(s=>s.id===$('scene').value));
  $('demo').onclick=()=>{setMode('play');position(state.scenes.findIndex(s=>s.id===project.sample));};
  $('view-play').onclick=()=>setMode('play');$('view-edit').onclick=()=>{setMode('edit');editor.refresh();};
  $('object').onclick=openRecord;$('read-done').onclick=closeRecord;
  $('linebox').onclick=next;$('set').onclick=next;$('forward').onclick=next;$('back').onclick=previous;
  $('auto').onclick=()=>setAuto(!auto);$('sound').onclick=async()=>{sound=!sound;if(sound){audio=audio||new AudioContext();await audio.resume();tone();}$('sound').textContent='声音 '+(sound?'开':'关');$('sound').setAttribute('aria-pressed',sound);};
  $('backup').onclick=download;$('retry').onclick=persist;
  document.addEventListener('keydown',e=>{
    if(e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||e.repeat||e.target.closest('input,textarea,select,button,summary,dialog,#desk'))return;
    if([' ','Enter','ArrowRight'].includes(e.key)){e.preventDefault();next();}else if(e.key==='ArrowLeft'){e.preventDefault();previous();}
  });
  window.addEventListener('beforeunload',e=>{if(version!==saved){e.preventDefault();e.returnValue='';}});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)persist();});
  const params=new URLSearchParams(location.search), startId=params.get('scene')||project.sample;
  setMode(params.get('mode')==='play'?'play':'edit');position(Math.max(0,state.scenes.findIndex(s=>s.id===startId)));
  status(state.revision?'已保存到本机':'本地底稿');
}
start().catch(e=>status(e.message,true));
