'use strict';
// Older projects stored one highlighted word outside the author's text.
function cueSource(cue){
  const text=cue.text||'',word=cue.highlight;
  if(!word||text.includes('=='))return text;
  return text.replace(word,()=> '=='+word+'==');
}
function writeCueText(cue,text){
  cue.text=text;delete cue.highlight;
}

// Pair delimiters before styling so an unfinished edit stays readable.
function inlineText(source){
  const tokens=source.match(/\\[\\*=]|\*\*|==|[\s\S]/gu)||[],opening=new Map(),paired=new Set();
  tokens.forEach((token,i)=>{
    if(token!=='**'&&token!=='==')return;
    if(opening.has(token)){
      const open=opening.get(token);opening.delete(token);
      if(open+1!==i){paired.add(open);paired.add(i);}
    }else opening.set(token,i);
  });
  let bold=false,highlight=false,offset=0;
  const glyphs=[];
  tokens.forEach((token,i)=>{
    if(paired.has(i)){
      if(token==='**')bold=!bold;else highlight=!highlight;
    }else{
      const literal=token.length===2&&token.startsWith('\\')?token.slice(1):token;
      for(const char of literal)glyphs.push({char,bold,highlight,offset});
    }
    offset+=token.length;
  });
  return glyphs;
}
function glyphRuns(glyphs){
  const runs=[];
  for(const {char,bold,highlight} of glyphs){
    const last=runs.at(-1);
    if(last&&last.bold===bold&&last.highlight===highlight)last.text+=char;
    else runs.push({text:char,bold,highlight});
  }
  return runs;
}
function putText(target,glyphs){
  target.replaceChildren(...glyphRuns(glyphs).map(({text,bold,highlight})=>{
    let node=document.createTextNode(text);
    for(const tag of [bold&&'strong',highlight&&'mark'].filter(Boolean)){
      const span=document.createElement(tag);span.append(node);node=span;
    }
    return node;
  }));
}
function splitCueText(source,offset){
  const groups=[[],[]];
  for(const glyph of inlineText(source))groups[Number(glyph.offset>=offset)].push(glyph);
  return groups.map(group=>glyphRuns(group).map(({text,bold,highlight})=>{
    const literal=text.replace(/[\\*=]/g,'\\$&'),b=bold?'**':'',h=highlight?'==':'';
    return b+h+literal+h+b;
  }).join(''));
}
// Stable, invisible line identifiers keep artwork, timing and comments with a line when it moves.
function scriptVersion(scene){
  let h=2166136261;
  for(const c of JSON.stringify(scene))h=Math.imul(h^c.codePointAt(0),16777619);
  return (h>>>0).toString(16);
}
function editableScript(scene){
  const out=['# '+scene.title,'<!-- scene '+encodeURIComponent(scene.id)+' '+scriptVersion(scene)+' -->','',
    '> 新增一条用二级标题，例如「## 人物名 · 对白」。用 **文字** 加粗、==文字== 高亮。批注另起一行写「> 批注：……」。',''];
  for(const c of scene.cues){
    const heading=[c.speaker,kinds[c.kind]].filter(Boolean).join(' · ');
    out.push('## '+heading+' <!-- cue '+encodeURIComponent(c.id)+' -->','',cueSource(c),'',
      '> 播放：'+scriptSettings(scene,c),'');
    if(c.kind==='choice')for(const choice of c.choices)out.push('> 选项：'+choice.label);
    for(const n of state.notes.filter(n=>n.scene===scene.id&&n.cue===c.id))out.push('> 已存批注：'+n.text.replace(/\n/g,' '));
    out.push('');
  }
  return out.join('\n');
}
function readScript(md,scene){
  const stamp=md.match(/^<!-- scene (\S+) ([a-f0-9]+) -->\s*$/m);
  if(!stamp||stamp[1]!==encodeURIComponent(scene.id))throw Error('请选择从当前这幕导出的 Markdown 改稿。');
  if(stamp[2]!==scriptVersion(scene))throw Error('工作台里的本幕已修改。请导出当前稿核对后再读入。');
  const old=new Map(scene.cues.map(c=>[c.id,c])),used=new Set(),rows=[],notes=[];
  let block=null,insideComment=false;
  function finish(){
    if(!block)return;
    const {row,body}=block;writeCueText(row,body.join('\n').trim());
    rows.push(row);
  }
  for(const line of md.replace(/\r\n?/g,'\n').split('\n')){
    if(insideComment){if(line.includes('-->'))insideComment=false;continue;}
    if(line.trimStart().startsWith('<!--')&&!line.includes('-->')){insideComment=true;continue;}
    const head=line.match(/^##\s+(.+?)(?:\s*<!-- cue (\S+) -->)?\s*$/);
    if(head){
      finish();
      const parts=head[1].split(/\s*·\s*/),type=parts.pop().trim();
      const kind=Object.keys(kinds).find(k=>kinds[k]===type);
      if(!kind)throw Error('未识别的表现方式：'+type);
      const id=head[2]?decodeURIComponent(head[2]):crypto.randomUUID();
      if(used.has(id)||head[2]&&!old.has(id))throw Error('同一条原句出现了两次，或编号不属于本幕。新增句请只写标题。');
      if(['choice','animation'].includes(kind)&&old.get(id)?.kind!==kind)throw Error('请在工作台里选择动画素材或设置判断选项。');
      used.add(id);
      const row={...structuredClone(old.get(id)||{}),id,kind,speaker:parts.join(' · ')};
      block={row,body:[]};continue;
    }
    if(!block)continue;
    const note=line.match(/^(?:>\s*)?(?:批注|comment)\s*[：:]\s*(.*)$/i)
      || (!['action','reading'].includes(block.row.kind)&&line.match(/^【(.+)】$/));
    if(note){
      const text=note[1].trim();
      if(text)notes.push({cue:block.row.id,text});continue;
    }
    if(/^>\s*(?:播放|选项|已存批注)[：:]/.test(line)||/^\s*<!--.*-->\s*$/.test(line))continue;
    block.body.push(line);
  }
  finish();
  if(!rows.length)throw Error('改稿中没有找到台词。');
  const all=state.scenes.flatMap(s=>s.id===scene.id?rows:s.cues);
  const ids=new Set(all.map(c=>c.id));
  if(all.some(c=>c.kind==='choice'&&c.choices.some(a=>!ids.has(a.target))))throw Error('有判断选项仍然指向被删除的句子。');
  return {rows,notes,added:rows.filter(c=>!old.has(c.id)).length,removed:scene.cues.filter(c=>!used.has(c.id)).length};
}
function bindScriptFiles(){
  let pending;
  $('md').onclick=()=>{
    const s=getScene(),url=URL.createObjectURL(new Blob([editableScript(s)],{type:'text/markdown;charset=utf-8'}));
    const a=document.createElement('a');a.href=url;a.download=s.title+'.md';a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);
  };
  $('load-md').onclick=()=>$('md-file').click();
  $('md-file').onchange=async()=>{
    const file=$('md-file').files[0],s=getScene();if(!file)return;
    try{
      const draft=readScript(await file.text(),s);
      pending={draft,scene:s,version:scriptVersion(s)};
      $('md-summary').textContent=s.title+' · '+draft.rows.length+' 条，新增 '+draft.added+' 条，删除 '+draft.removed+' 条，批注 '+draft.notes.length+' 条。';
      $('md-dialog').showModal();
    }catch(e){status(e.message,true);}finally{$('md-file').value='';}
  };
  $('apply-md').onclick=e=>{
    e.preventDefault();$('md-dialog').close();
    if(!pending||getScene()!==pending.scene||scriptVersion(getScene())!==pending.version){status('本幕有新修改，请重新读入改稿。',true);return;}
    const {scene,draft}=pending,selected=getCue().id;scene.cues=draft.rows;
    for(const {cue,text} of draft.notes){
      if(state.notes.some(n=>n.scene===scene.id&&n.cue===cue&&n.text===text))continue;
      state.notes.push({id:crypto.randomUUID(),scene:scene.id,cue,text,scope:'cue',label:'本句 · 改稿批注',quote:scene.cues.find(c=>c.id===cue).text,done:false,created:new Date().toISOString()});
    }
    pending=null;markChanged();position(sceneIndex,Math.max(0,scene.cues.findIndex(c=>c.id===selected)),true);
  };
}

function bindSceneSheet(){
  const dialog=$('sheet-dialog'),list=$('sheet-rows');
  let scene,versionAtOpen,rows;
  function apply(id){
    if(scene!==getScene()||scriptVersion(scene)!==versionAtOpen){$('sheet-message').textContent='本幕已经改变，请重新打开改稿。';return;}
    const ids=new Set(rows.map(c=>c.id));
    const removed=new Set(scene.cues.filter(c=>!ids.has(c.id)).map(c=>c.id));
    if(state.scenes.flatMap(s=>s===scene?rows:s.cues).some(c=>c.choices?.some(a=>removed.has(a.target)))){
      $('sheet-message').textContent='被删除的句子仍有判断选项指向它。';return;
    }
    scene.cues=rows;dialog.close();markChanged();
    position(sceneIndex,Math.max(0,rows.findIndex(c=>c.id===id)),true);
  }
  function draw(focus){
    list.replaceChildren();
    for(const [index,row] of rows.entries()){
      const section=document.createElement('section'),head=document.createElement('header'),body=document.createElement('textarea'),tools=document.createElement('footer');
      section.className='script-row';
      const label=document.createElement('span');label.textContent=kinds[row.kind];head.append(label);
      if(['speech','thought','reading'].includes(row.kind)){
        const name=document.createElement('input');name.value=row.speaker;name.setAttribute('aria-label',row.kind==='reading'?'文字来源':'说话人');name.setAttribute('list','people');
        name.oninput=()=>{row.speaker=name.value;};head.append(name);
      }
      const events=[];
      if(row.onStage!=null)events.push(row.onStage?'在场 · '+project.assets[row.onStage]?.label:'人物离场');
      if(row.evidence!=null)events.push(row.evidence?'出示 · '+project.assets[row.evidence]?.label:'收起图片');
      if(events.length){const summary=document.createElement('span');summary.textContent=events.join('　');head.append(summary);}
      body.rows=Math.min(5,Math.max(2,Math.ceil(row.text.length/40)));body.value=cueSource(row);body.setAttribute('aria-label','第 '+(index+1)+' 条内容');body.oninput=()=>{writeCueText(row,body.value);};
      function button(text,run,disabled=false){const b=document.createElement('button');b.textContent=text;b.onclick=run;b.disabled=disabled;tools.append(b);}
      button('插一句',()=>{const add={id:crypto.randomUUID(),kind:row.kind==='reading'?'reading':'speech',speaker:row.speaker||'',text:''};rows.splice(index+1,0,add);draw(add.id);});
      button('上移',()=>{rows.splice(index,1);rows.splice(index-1,0,row);draw(row.id);},index===0);
      button('下移',()=>{rows.splice(index,1);rows.splice(index+1,0,row);draw(row.id);},index===rows.length-1);
      button('删除',()=>{rows.splice(index,1);draw(rows[Math.min(index,rows.length-1)].id);},rows.length===1);
      button('保存并看这句',()=>apply(row.id));
      section.append(head,body,tools);list.append(section);
      if(row.id===focus)requestAnimationFrame(()=>{body.focus({preventScroll:true});section.scrollIntoView({block:'nearest'});});
    }
  }
  $('whole-script').onclick=()=>{
    scene=getScene();rows=structuredClone(scene.cues);versionAtOpen=scriptVersion(scene);
    $('sheet-title').textContent=scene.title;$('sheet-message').textContent='';dialog.showModal();draw(getCue().id);
  };
  $('sheet-save').onclick=()=>apply(getCue().id);
  $('sheet-cancel').onclick=()=>dialog.close();
}
