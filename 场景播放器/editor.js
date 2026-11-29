'use strict';
class CueEditor {
  constructor(){
    this.tab='lines';this.drafts=new Map();this.draftKey='';this.pinDrafts=new Map();this.picking=false;
    $('kind').replaceChildren(...Object.entries(kinds).map(([key,label])=>option(key,label)));
    const color=$('reading-color');
    color.value=state.readingColor??color.defaultValue;
    const previewColor=()=>$('linebox').style.setProperty('--reading-color',color.value);
    previewColor();color.oninput=previewColor;
    color.onchange=()=>{previewColor();state.readingColor=color.value;markChanged();};
    const entries=Object.entries(project.assets);
    const opts=(filter,empty)=>[option('',empty),...entries.filter(([,a])=>filter(a)).map(([id,a])=>option(id,a.label))];
    $('bg').replaceChildren(...opts(a=>a.role==='background','沿用本幕背景'));
    $('prop').replaceChildren(...opts(a=>a.role==='prop','无道具'));
    const speakers=new Set(state.scenes.flatMap(s=>s.cues.map(c=>c.speaker)).filter(Boolean));
    $('people').replaceChildren(...Array.from(speakers,n=>option(n,n)));
    $('tab-lines').onclick=()=>this.selectTab('lines');$('tab-notes').onclick=()=>this.selectTab('notes');
    $('cuelist').onchange=()=>position(sceneIndex,getScene().cues.findIndex(c=>c.id===$('cuelist').value),true);
    const write=(field,value)=>{const c=getCue();if(field==='text')writeCueText(c,value);else c[field]=value;pageIndex=0;finished=false;markChanged();paint(true);this.refresh();};
    const preview=(field,value)=>{$('inspection-view').value='cue';write(field,value);};
    const actors=entries.filter(([,a])=>a.role==='actor'&&!a.variantOf);
    const actorOptions=()=>actors.map(([id,a])=>option(id,a.label));
    $('scene-actor').replaceChildren(option('','无人'),...actorOptions());
    $('presence').replaceChildren(option('inherit','沿用'),option('','人物离场'),...actorOptions());
    $('scene-bg').replaceChildren(...entries.filter(([,a])=>a.role==='background').map(([id,a])=>option(id,a.label)));
    $('clip').replaceChildren(...entries.filter(([,a])=>a.role==='animation').map(([id,a])=>option(id,a.label)));
    $('clip').onchange=()=>write('clip',$('clip').value);
    const sceneWrite=(field,value)=>{getScene()[field]=value;markChanged();paint(true);this.refresh();};
    $('scene-bg').onchange=()=>{getScene().place=project.assets[$('scene-bg').value].label;sceneWrite('background',$('scene-bg').value);};
    $('pov').onchange=()=>sceneWrite('pov',$('pov').value);
    $('scene-actor').onchange=()=>sceneWrite('onStage',$('scene-actor').value);
    $('fixed-stage').onchange=()=>sceneWrite('fixed',$('fixed-stage').checked);
    $('scene-wait').onchange=()=>{const w=$('scene-wait');if(w.validity.valid)sceneWrite('afterText',w.value===''?null:w.valueAsNumber);else this.refresh();};
    $('presence').onchange=()=>{delete getCue().portraitKey;preview('onStage',$('presence').value==='inherit'?null:$('presence').value);};
    $('exhibit').onchange=()=>preview('evidence',$('exhibit').value==='inherit'?null:$('exhibit').value);
    $('sfx').replaceChildren(...Object.entries({'':'无',door:'推门',paper:'翻纸',tap:'轻敲',whistle:'汽笛',chime:'铃声',message:'短信',breath:'呼吸'}).map(([k,v])=>option(k,v)));
    $('sfx').onchange=()=>write('sfx',$('sfx').value);
    $('picture-file').onchange=async()=>{
      const file=$('picture-file').files[0];if(!file)return;
      try{
        const decoded=await createImageBitmap(file);decoded.close();
        const res=await fetch('/api/picture',{method:'POST',headers:{'X-Workshop':token,'X-Name':encodeURIComponent(file.name)},body:file});
        const data=await res.json();if(!res.ok)throw Error(data.error||'图片保存失败');
        project.assets[data.id]=data.asset;preview('evidence',data.id);
      }catch(e){status(e.message,true);}finally{$('picture-file').value='';}
    };
    const tracks=entries.filter(([,a])=>a.role==='bgm');
    for(const id of ['scene-music','music']){
      $(id).replaceChildren(option('inherit','默认'),option('','无音乐'),...tracks.map(([key,a])=>option(key,a.label)));
    }
    $('scene-music').onchange=()=>{
      getScene().bgm=$('scene-music').value==='inherit'?null:$('scene-music').value;
      markChanged();paint(true);this.refresh();
    };
    $('music').onchange=()=>write('bgm',$('music').value==='inherit'?null:$('music').value);
    $('text-wait').onchange=()=>{
      const input=$('text-wait');
      if(input.value!==''&&(!Number.isFinite(input.valueAsNumber)||input.valueAsNumber<0)){this.refresh();return;}
      const field=typesetKinds.has(getCue().kind)?'afterText':'hold';
      write(field,input.value===''?null:input.valueAsNumber);
    };
    $('text').oninput=()=>write('text',$('text').value);
    $('speaker').oninput=()=>write('speaker',$('speaker').value);
    $('figure').onchange=()=>preview('portraitKey',$('figure').value);
    $('figure-look').onchange=()=>{
      const select=$('figure-look'),looks={...getCue().portraitLooks};
      if(select.value)looks[select.dataset.actor]=select.value;else delete looks[select.dataset.actor];
      preview('portraitLooks',looks);
    };
    $('kind').onchange=()=>{
      const c=getCue(),kind=$('kind').value;
      if(kind==='animation'&&!c.clip){if(!$('clip').options.length){$('kind').value=c.kind;return;}c.clip=$('clip').options[0].value;}
      if(kind==='choice'&&!c.choices){
        const target=this.destinations(c)[0]?.id;
        if(!target){$('kind').value=c.kind;return;}
        c.choices=[{label:'选项一',target},{label:'选项二',target}];
      }
      if(kind==='reading')preview('kind',kind);else write('kind',kind);
    };
    $('add-route').onclick=()=>{const c=getCue();if(c.choices.length<3)c.choices.push({label:'选项三',target:this.destinations(c)[0].id});markChanged();this.refresh();paint(true);};
    $('heading').oninput=()=>write('heading',$('heading').value);
    $('bg').onchange=()=>write('background',$('bg').value);
    $('prop').onchange=()=>write('prop',$('prop').value);
    const shots={'':'场景主机位',side:'侧面',overhead:'俯视',door:'门口',object:'物件特写',pillar:'站台立柱',window:'车窗',arrival:'列车进站',print:'报纸留影'};
    $('shot').replaceChildren(...Object.entries(shots).map(([id,label])=>option(id,label)));
    $('shot').onchange=()=>write('shot',$('shot').value);
    $('fixture').onchange=()=>this.readCoordinates();
    const axes=[...$('transform').querySelectorAll('input')];
    axes.forEach((el,i)=>{el.onchange=()=>{
      const s=getScene(),key=stage.roomKey(s,getCue()),id=$('fixture').value;
      if(!id||!Number.isFinite(el.valueAsNumber))return;
      s.layouts??={};s.layouts[key]??={};const offset=s.layouts[key][id]||[0,0,0];
      offset[i]=el.valueAsNumber;s.layouts[key][id]=offset;markChanged();paint(true);
    };});
    $('insert').onclick=()=>this.insert(false);$('split').onclick=()=>this.insert(true);
    $('batch').onclick=()=>{$('batch-text').value='';$('batch-dialog').showModal();$('batch-text').focus();};
    $('batch-add').onclick=e=>{e.preventDefault();this.pasteTurns(false);};
    $('batch-replace').onclick=e=>{e.preventDefault();this.pasteTurns(true);};
    $('up').onclick=()=>this.move(-1);$('down').onclick=()=>this.move(1);
    $('remove').onclick=()=>$('confirm-delete').showModal();
    $('confirm-delete').addEventListener('close',()=>{
      if($('confirm-delete').returnValue!=='yes'||getScene().cues.length<2)return;
      const linked=state.scenes.some(s=>s.cues.some(c=>c.kind==='choice'&&c.choices.some(a=>a.target===getCue().id)));
      if(linked){status('这个镜头有选项指向它。请先调整选项的跳转位置。',true);return;}
      getScene().cues.splice(cueIndex,1);markChanged();position(sceneIndex,Math.min(cueIndex,getScene().cues.length-1),true);
    });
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
    const baseline=defaultSceneMusic(s);
    const hasScore=project.playback?.[s.id]?.bgm!=null;
    $('scene-music').options[0].textContent=(hasScore?'剧本配乐':'沿用上一幕')+' · '+(project.assets[baseline]?.label||'无音乐');
    $('scene-music').value=s.bgm??'inherit';
    const inherited=getMusic(s,{id:c.id});
    $('music').options[0].textContent='沿用本幕 · '+(project.assets[inherited]?.label||'无音乐');
    $('music').value=c.bgm??'inherit';
    $('scene-bg').value=s.background;$('pov').value=s.pov||'';$('scene-actor').value=s.onStage||'';$('fixed-stage').checked=!!s.fixed;
    $('scene-wait').value=s.afterText??'';$('scene-wait').placeholder=String(project.playback?.[s.id]?.afterText??'自动');
    $('sfx').value=c.sfx||'';
    $('presence').value=c.onStage??'inherit';
    const before=s.cues[s.cues.indexOf(c)-1];
    const prior=key=>before?stage.setting(s,before,key):s[key]||'';
    const name=id=>project.assets[id]?.label||'无';
    $('presence').options[0].textContent='沿用 · '+name(before?stage.partner(s,before):s.onStage);
    $('exhibit').replaceChildren(option('inherit','沿用 · '+name(prior('evidence'))),option('','收起图片'),...Object.entries(project.assets).filter(([,a])=>a.role==='picture'||a.role==='prop'&&(a.file||a.exhibit)).map(([id,a])=>option(id,a.label)));
    $('exhibit').value=c.evidence??'inherit';
    const film=c.kind==='animation';
    $('clip-field').hidden=!film;$('clip').value=c.clip||'';
    $('text-label').textContent=film?'动画字幕':'内容';
    const reading=c.kind==='reading';
    $('speaker-label').textContent=reading?'文字来源':'说话人';
    $('speaker').placeholder=reading?'可留空':'人物名';
    $('reading-color-field').hidden=!reading;
    $('speaker').disabled=!['speech','thought','reading'].includes(c.kind);
    const dialogue=typesetKinds.has(c.kind);
    $('wait-label').textContent=dialogue?'文字出完后停几秒':'画面停留几秒';
    $('text-wait').disabled=c.kind==='choice'||film;
    $('text-wait').parentElement.hidden=film;
    for(const id of ['presence','exhibit','figure'])$(id).parentElement.hidden=film;
    $('text-wait').value=(dialogue?c.afterText:c.hold)??'';
    $('text-wait').placeholder=dialogue?String(s.afterText??project.playback?.[s.id]?.afterText??'自动'):String(+duration(c,cut(c)[0]).toFixed(2));
    $('bg').options[0].textContent='本幕 · '+(project.assets[s.background]?.label||s.place);
    const selected=stage.portrait(s,{...c,portraitKey:''});
    const base=project.assets[selected]?.variantOf||selected;
    const figure=$('figure');
    figure.disabled=!base;
    const looks=project.assets[base]?.looks;
    $('look-field').hidden=!looks||film;
    if(base){
      let variants=Object.entries(project.assets).filter(([,a])=>a.role==='actor'&&a.variantOf===base);
      let defaultLabel=project.assets[base].label;
      if(looks){
        const look=stage.portraitLook(s,c,base),select=$('figure-look');
        const inherited=stage.portraitLook(s,c,base,false);
        const available=Object.entries(looks.options);
        const lookDefault=variants.find(([,a])=>a.look===look&&!a.expression);
        defaultLabel=lookDefault?.[1].defaultLabel||defaultLabel;
        $('look-label').textContent=looks.label;
        select.dataset.actor=base;
        select.replaceChildren(option('','沿用 · '+looks.options[inherited]),...available.map(([key,label])=>option(key,label)));
        select.value=c.portraitLooks?.[base]||'';
        variants=variants.filter(([,a])=>a.look===look&&a.expression);
      }
      figure.replaceChildren(option('','默认 · '+defaultLabel),...variants.map(([k,a])=>option(k,a.label)),option('none','无立绘'));
      const portrait=stage.portrait(s,c);
      figure.value=c.portraitKey==='none'?'none':variants.some(([k])=>k===portrait)?portrait:'';
    }else{
      figure.replaceChildren(option('',dialogue&&c.speaker===s.pov?'无（第一人称）':'无立绘'));
    }
    if($('text').value!==cueSource(c))$('text').value=cueSource(c);if($('speaker').value!==c.speaker)$('speaker').value=c.speaker;$('kind').value=c.kind;
    $('bg').value=c.background||'';$('prop').value=c.prop||'';$('heading').value=c.heading||'';
    this.routes(c);$('shot').value=c.shot||'';$('shot').disabled=!!s.fixed;$('prop').disabled=!!s.fixed;
    const key=stage.roomKey(s,c);
    const room=roomCache.get(key)||createRoom(key,project.assets);
    const last=$('fixture').value;
    const labels={doorframe:'门框',certificate:'证书',plant:'盆栽',rug:'地毯',lamp:'台灯',files:'桌上卷宗',desk:'桌子',door:'门',window:'窗',sofa:'沙发',seat:'座位',sideSeat:'侧座',rack:'行李架',kiosk:'报摊',basket:'蛋篮',pillar:'站台立柱',lamps:'灯具',platform:'站台',heatLamp:'保温灯',supplyCabinet:'护理柜',panelling:'墙裙',poster:'海报',chair:'办公椅',hills:'远山',clock:'站钟',trolley:'行李车',streetLamp:'街灯',gableEast:'街东侧房屋',gableWest:'街西侧房屋',roof:'顶棚',arcade:'拱廊',outerWall:'车站侧墙',trackbed:'道床',nine:'九号站牌',ten:'十号站牌',engine:'蒸汽机车',platformSign:'特快站牌',luggage:'行李箱',passage:'后廊',ladder:'取盒梯',wandCase:'展示杖盒',street:'石板街',gableLeft:'左侧街屋',gableFar:'巷内街屋',gableRear:'街尾屋顶',shopFront:'魔杖店门面',prints:'旧报纸',signboard:'报摊招牌'};
    const names=room?Object.keys(room.objects).filter(k=>!['walls','floor','ceiling'].includes(k)):[];
    if(room&&c.prop)names.push(c.prop);
    $('fixture').replaceChildren(...names.map(id=>option(id,labels[id]||project.assets[id]?.label||(id.startsWith('shelf')?'书架 '+id.slice(5):id))));
    if(names.includes(last))$('fixture').value=last;
    this.readCoordinates();
    $('split').disabled=!['speech','thought','reading','record'].includes(c.kind);$('up').disabled=cueIndex===0;$('down').disabled=cueIndex===s.cues.length-1;$('remove').disabled=s.cues.length===1;
    const previous=$('target').value;
    $('target').replaceChildren(option('scene','整幕 · '+s.title),option('cue','本句 · '+(c.speaker||kinds[c.kind])),
      ...this.assets().map(id=>option('art:'+id,(project.assets[id].role==='background'?'背景 · ':project.assets[id].role==='actor'?'立绘 · ':'道具 · ')+project.assets[id].label)));
    if([...$('target').options].some(o=>o.value===previous))$('target').value=previous;
    this.switchDraft();this.selectTab(this.tab);
  }
  destinations(cue){
    const all=state.scenes.flatMap(s=>s.cues),i=all.findIndex(c=>c.id===cue.id);
    return [...all.slice(i+1),...all.slice(0,i)];
  }
  routes(c){
    $('routes').hidden=c.kind!=='choice';if(c.kind!=='choice')return;
    const list=$('route-list');list.replaceChildren();const targets=this.destinations(c);
    c.choices.forEach((answer,i)=>{
      const row=document.createElement('div'),label=document.createElement('input'),select=document.createElement('select');
      label.value=answer.label;label.setAttribute('aria-label','选项 '+(i+1));
      label.oninput=()=>{answer.label=label.value;markChanged();paint(true);};
      select.replaceChildren(...targets.map(t=>option(t.id,(t.speaker||kinds[t.kind])+'　'+t.text.slice(0,30))));
      select.value=answer.target;select.setAttribute('aria-label','跳转镜头');
      select.onchange=()=>{answer.target=select.value;markChanged();paint(true);};
      row.append(label,select);
      if(c.choices.length>2){const del=document.createElement('button');del.textContent='移除';del.onclick=()=>{c.choices.splice(i,1);markChanged();this.refresh();paint(true);};row.append(del);}
      list.append(row);
    });
    $('add-route').disabled=c.choices.length>=3;
  }
  readCoordinates(){
    const s=getScene(),key=stage.roomKey(s,getCue()),id=$('fixture').value;
    const v=s.layouts?.[key]?.[id]||[0,0,0];[...$('transform').querySelectorAll('input')].forEach((el,i)=>{el.value=v[i];el.disabled=!id;});
  }
  assets(){return stage.visibleAssets(getScene(),getCue()).filter(id=>inspectionView()==='cue'||project.assets[id].role!=='actor');}
  copySettings(parent,cue){
    if(parent.background)cue.background=parent.background;
    const defaults=project.playback?.[getScene().id];
    if(parent.bgm!=null || (getScene().bgm==null && defaults?.musicByCue?.[parent.id]!=null))cue.bgm=getMusic(getScene(),parent);
    if(typesetKinds.has(cue.kind) && parent.afterText!=null)cue.afterText=parent.afterText;
    if(['speech','reading'].includes(cue.kind) && cue.speaker===parent.speaker && parent.portraitKey)cue.portraitKey=parent.portraitKey;
  }
  insert(split){
    const c=getCue();let add;
    if(split){
      const field=$('text'),at=field.selectionStart;
      if(at<=0||at>=field.value.length){status('先把光标放在要拆开的两个字之间',true);field.focus();return;}
      const [first,second]=splitCueText(field.value,at);
      if(!first||!second){status('先把光标放在要拆开的两个字之间',true);field.focus();return;}
      writeCueText(c,first);add={...structuredClone(c),id:crypto.randomUUID(),text:second};delete add.onStage;delete add.evidence;delete add.sfx;delete add.portraitLooks;this.copySettings(c,add);
    }else{
      add={id:crypto.randomUUID(),kind:c.kind==='reading'?'reading':'speech',speaker:c.speaker||'',text:''};
      this.copySettings(c,add);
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
      const label=match?match[1].trim():'',text=match?match[2]:line.trim();
      const source=label.match(/^(?:(.+?)\s*·\s*)?阅读$/u);
      let kind='speech',speaker=label;
      if(source||project.readingSources?.includes(label)){
        kind='reading';speaker=source?(source[1]||''):label;
      }else if(/^[（(].*[）)]$/u.test(text)||label==='心声'){
        kind='thought';speaker=getScene().pov;
      }else if(!label||['旁白','场景动作','镜头','动作'].includes(label)){
        kind='action';speaker='';
      }
      const cue={id:replace&&index===0?parent.id:crypto.randomUUID(),kind,speaker,text};
      this.copySettings(parent,cue);
      return cue;
    });
    if(replace){for(const key of ['onStage','evidence','sfx','portraitLooks'])if(parent[key]!=null)turns[0][key]=parent[key];}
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
    this.draftKey=getScene().id+'/'+value+'/'+getCue().id+'/'+inspectionView();this.picking=false;this.pinUI();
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
      view:inspectionView(),draftArt:!!stage.useDraft,text,pin:this.pinDrafts.get(this.draftKey)||null,done:false,created:new Date().toISOString()});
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
          const j=scene.cues.findIndex(c=>stage.visibleAssets(scene,c).includes(key));
          if(j>=0){targetScene=i;targetCue=j;break;}
        }
      }
      const go=document.createElement('button');
      if(targetCue<0){go.disabled=true;go.textContent='原句已删除';const quote=document.createElement('small');quote.textContent='留存原句：'+n.quote;box.append(quote,document.createElement('br'));}
      else{go.textContent=originalFrame?'定位画面':'定位对象';go.onclick=()=>{$('inspection-view').value=originalFrame?n.view||'cue':'cue';stage.useDraft=!!n.draftArt;position(targetScene,targetCue,true);this.pinUI(originalFrame?n.pin:null);};}
      const done=document.createElement('button');done.textContent=n.done?'重新打开':'标记已处理';done.onclick=()=>{n.done=!n.done;markChanged();this.showNotes();};box.append(go,done);list.append(box);
    }
  }
}
