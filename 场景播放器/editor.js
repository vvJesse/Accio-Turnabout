'use strict';
class CueEditor {
  constructor(){
    this.tab='lines';this.drafts=new Map();this.draftKey='';this.pinDrafts=new Map();this.picking=false;
    $('kind').replaceChildren(...Object.entries(kinds).map(([key,label])=>option(key,label)));
    const entries=Object.entries(project.assets);
    const opts=(filter,empty)=>[option('',empty),...entries.filter(([,a])=>filter(a)).map(([id,a])=>option(id,a.label))];
    $('bg').replaceChildren(...opts(a=>a.role==='background','沿用本幕背景'));
    for(const id of ['actor1','actor2'])$(id).replaceChildren(...opts(a=>a.role==='actor','无人物'));
    $('prop').replaceChildren(...opts(a=>a.role==='prop'||a.role==='actor','无道具'));
    const speakers=new Set(state.scenes.flatMap(s=>s.cues.map(c=>c.speaker)).filter(Boolean));
    $('people').replaceChildren(...Array.from(speakers,n=>option(n,n)));
    $('tab-lines').onclick=()=>this.selectTab('lines');$('tab-notes').onclick=()=>this.selectTab('notes');
    $('cuelist').onchange=()=>position(sceneIndex,getScene().cues.findIndex(c=>c.id===$('cuelist').value),true);
    const write=(field,value)=>{const c=getCue();c[field]=value;pageIndex=0;read=false;finished=false;markChanged();paint(true);this.list();};
    $('text').oninput=()=>write('text',$('text').value);
    $('speaker').oninput=()=>write('speaker',$('speaker').value);
    $('kind').onchange=()=>write('kind',$('kind').value);
    $('heading').oninput=()=>write('heading',$('heading').value);
    $('bg').onchange=()=>write('background',$('bg').value);
    $('prop').onchange=()=>write('prop',$('prop').value);
    for(const id of ['actor1','actor2'])$(id).onchange=()=>write('cast',[...new Set([$('actor1').value,$('actor2').value].filter(Boolean))]);
    $('insert').onclick=()=>this.insert(false);$('split').onclick=()=>this.insert(true);
    $('batch').onclick=()=>{$('batch-text').value='';$('batch-dialog').showModal();$('batch-text').focus();};
    $('batch-add').onclick=e=>{e.preventDefault();this.pasteTurns(false);};
    $('batch-replace').onclick=e=>{e.preventDefault();this.pasteTurns(true);};
    $('up').onclick=()=>this.move(-1);$('down').onclick=()=>this.move(1);
    $('remove').onclick=()=>$('confirm-delete').showModal();
    $('confirm-delete').addEventListener('close',()=>{
      if($('confirm-delete').returnValue!=='yes'||getScene().cues.length<2)return;
      getScene().cues.splice(cueIndex,1);markChanged();position(sceneIndex,Math.min(cueIndex,getScene().cues.length-1),true);
    });
    $('watch').onclick=()=>{setMode('play');position(sceneIndex,cueIndex);$('frame').focus();};
    $('target').onchange=()=>this.switchDraft();
    $('pick-pin').onclick=()=>{this.picking=!this.picking;this.pinUI();};
    $('clear-pin').onclick=()=>{this.pinDrafts.delete(this.draftKey);this.picking=false;this.pinUI();};
    $('frame').addEventListener('click',e=>{
      if(!this.picking)return;
      e.preventDefault();e.stopImmediatePropagation();
      const b=$('frame').getBoundingClientRect();
      this.pinDrafts.set(this.draftKey,{x:(e.clientX-b.left)/b.width,y:(e.clientY-b.top)/b.height});
      this.picking=false;this.pinUI();
    },true);
    $('post').onclick=()=>this.post();
    $('comment').oninput=()=>this.drafts.set(this.draftKey,$('comment').value);
  }
  list(){
    const s=getScene();$('cuelist').replaceChildren(...s.cues.map((c,i)=>option(c.id,(i+1)+'　'+(c.speaker||kinds[c.kind])+'　'+c.text.slice(0,25))));
    $('cuelist').value=getCue().id;
  }
  refresh(){
    const s=getScene(),c=getCue();this.list();
    $('text').value=c.text;$('speaker').value=c.speaker;$('kind').value=c.kind;
    $('bg').value=c.background||'';$('prop').value=c.prop||'';$('heading').value=c.heading||'';
    const cast=c.cast||s.cast;$('actor1').value=cast[0]||'';$('actor2').value=cast[1]||'';
    $('up').disabled=cueIndex===0;$('down').disabled=cueIndex===s.cues.length-1;$('remove').disabled=s.cues.length===1;
    const previous=$('target').value;
    $('target').replaceChildren(option('scene','整幕 · '+s.title),option('cue','本句 · '+(c.speaker||kinds[c.kind])),
      ...this.assets().map(id=>option('art:'+id,(project.assets[id].role==='background'?'背景 · ':project.assets[id].role==='actor'?'立绘 · ':'道具 · ')+project.assets[id].label)));
    if([...$('target').options].some(o=>o.value===previous))$('target').value=previous;
    this.switchDraft();this.selectTab(this.tab);
  }
  assets(){const s=getScene(),c=getCue();return [...new Set([c.background||s.background,...(c.cast||s.cast),c.prop].filter(id=>id&&project.assets[id]))];}
  insert(split){
    const c=getCue();let add;
    if(split){
      const field=$('text'),at=field.selectionStart;
      if(at<=0||at>=field.value.length){status('先把光标放在要拆开的两个字之间',true);field.focus();return;}
      add={...structuredClone(c),id:crypto.randomUUID(),text:c.text.slice(at)};c.text=c.text.slice(0,at);
    }else{
      add={id:crypto.randomUUID(),kind:'speech',speaker:c.speaker||'',text:''};
      if(c.cast)add.cast=[...c.cast];if(c.background)add.background=c.background;
    }
    getScene().cues.splice(cueIndex+1,0,add);markChanged();position(sceneIndex,cueIndex+1,true);
    $('text').focus();$('text').setSelectionRange(0,0);
  }
  pasteTurns(replace){
    const rows=$('batch-text').value.split(/\r?\n/).filter(x=>x.trim());
    if(!rows.length){$('batch-text').focus();return;}
    const parent=getCue();
    const turns=rows.map((line,index)=>{
      const match=line.match(/^([^：:]{1,32})[：:]\s*(.*)$/u);
      const speaker=match?match[1].trim():'',narration=!speaker||speaker==='旁白';
      const cue={id:replace&&index===0?parent.id:crypto.randomUUID(),kind:narration?'narration':'speech',
        speaker:narration?'旁白':speaker,text:match?match[2]:line.trim()};
      for(const field of ['background','cast','look','shot'])if(parent[field])cue[field]=structuredClone(parent[field]);
      return cue;
    });
    const offset=cueIndex+(replace?0:1);
    getScene().cues.splice(offset,replace?1:0,...turns);$('batch-dialog').close();
    markChanged();position(sceneIndex,offset,true);
  }
  move(by){
    const list=getScene().cues,to=cueIndex+by;if(to<0||to>=list.length)return;
    const [c]=list.splice(cueIndex,1);list.splice(to,0,c);markChanged();position(sceneIndex,to,true);
  }
  selectTab(which){
    this.tab=which;this.picking=false;this.pinUI();const n=which==='notes';
    $('lines').hidden=n;$('notes').hidden=!n;
    $('tab-lines').classList.toggle('active',!n);$('tab-notes').classList.toggle('active',n);this.showNotes();
  }
  switchDraft(){
    const value=$('target').value;
    this.draftKey=getScene().id+'/'+value+'/'+getCue().id;this.picking=false;this.pinUI();
    $('comment').value=this.drafts.get(this.draftKey)||'';
  }
  pinUI(pin=this.pinDrafts.get(this.draftKey)){
    $('frame').classList.toggle('picking',this.picking);
    $('pick-pin').textContent=this.picking?'点击画面标记位置（取消）':'在画面上标位置';
    $('clear-pin').hidden=!pin;
    $('pin').hidden=!pin||this.tab!=='notes'||mode!=='edit';
    if(pin){$('pin').style.left=(pin.x*100)+'%';$('pin').style.top=(pin.y*100)+'%';}
  }
  post(){
    const text=$('comment').value.trim();if(!text){$('comment').focus();return;}
    const scope=$('target').value,s=getScene(),c=getCue();
    state.notes.push({id:crypto.randomUUID(),scene:s.id,cue:c.id,scope,label:$('target').selectedOptions[0].textContent,quote:c.text,
      text,pin:this.pinDrafts.get(this.draftKey)||null,done:false,created:new Date().toISOString()});
    this.pinDrafts.delete(this.draftKey);this.pinUI();this.drafts.delete(this.draftKey);$('comment').value='';markChanged();this.showNotes();
  }
  showNotes(){
    const s=getScene(),visible=this.assets();
    const notes=state.notes.filter(n=>n.scene===s.id||n.scope.startsWith('art:')&&visible.includes(n.scope.slice(4)));
    $('count').textContent=String(notes.filter(n=>!n.done).length);
    const list=$('note-list');list.replaceChildren();
    if(!notes.length){const small=document.createElement('small');small.textContent='这幕还没有批注。';list.append(small);return;}
    for(const n of [...notes].reverse()){
      const box=document.createElement('div');box.className='note'+(n.done?' done':'');
      const small=document.createElement('small');small.textContent=n.label+(n.done?' · 已处理':'');
      const p=document.createElement('p');p.textContent=n.text;box.append(small,p);
      let targetScene=state.scenes.findIndex(s=>s.id===n.scene);
      let targetCue=state.scenes[targetScene].cues.findIndex(c=>c.id===n.cue);
      const originalFrame=targetCue>=0;
      if(targetCue<0 && n.scope==='scene')targetCue=0;
      if(targetCue<0 && n.scope.startsWith('art:')){
        const key=n.scope.slice(4);
        const candidates=[targetScene,...state.scenes.map((_,i)=>i).filter(i=>i!==targetScene)];
        for(const i of candidates){
          const scene=state.scenes[i];
          const j=scene.cues.findIndex(c=>[c.background||scene.background,...(c.cast||scene.cast),c.prop].includes(key));
          if(j>=0){targetScene=i;targetCue=j;break;}
        }
      }
      const go=document.createElement('button');
      if(targetCue<0){go.disabled=true;go.textContent='原句已删除';const quote=document.createElement('small');quote.textContent='留存原句：'+n.quote;box.append(quote,document.createElement('br'));}
      else{go.textContent=originalFrame?'定位画面':'定位对象';go.onclick=()=>{position(targetScene,targetCue,true);this.pinUI(originalFrame?n.pin:null);};}
      const done=document.createElement('button');done.textContent=n.done?'重新打开':'标记已处理';done.onclick=()=>{n.done=!n.done;markChanged();this.showNotes();};box.append(go,done);list.append(box);
    }
  }
}
