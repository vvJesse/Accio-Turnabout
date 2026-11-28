'use strict';
const $ = id => document.getElementById(id);
const reader = $('reader'), paper = $('paper');
let state = {documents:[]}, doc = null, selection = null, activeId = null;
let fontSize = 17, noticeTimer, saveTimer, saving = false, undoAction = null;
const pending = new Map();
const storageKey = 'manuscript-comments-pending-v1';
const id = () => crypto.randomUUID();
const stamp = () => new Date().toISOString();
const el = (tag, text, cls) => {const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
const memory = {get(key){try{return localStorage.getItem(key);}catch{return null;}},set(key,value){try{localStorage.setItem(key,value);return true;}catch{return false;}}};

function toast(text, undo) {
  clearTimeout(noticeTimer);$('notice').firstElementChild.textContent=text;
  undoAction=undo || null;$('notice').lastElementChild.hidden=!undo;$('notice').hidden=false;
  noticeTimer=setTimeout(()=>{$('notice').hidden=true;undoAction=null;},undo?12000:5500);
}
$('notice').lastElementChild.onclick=()=>{if(undoAction)undoAction();$('notice').hidden=true;undoAction=null;};
async function api(path, body) {
  const response=await fetch(path,body===undefined?{cache:'no-store'}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const data=await response.json();if(!response.ok)throw Error(data.error || '操作未成功，请再试一次。');return data;
}
function status(text, error=false){$('save-status').textContent=text;$('save-status').classList.toggle('error',error);}
function rememberQueue(){return memory.set(storageKey,JSON.stringify([...pending.values()]));}
function queue(change) {
  pending.set(change.docId+':'+change.id,change);rememberQueue();status('正在保存…');
  clearTimeout(saveTimer);saveTimer=setTimeout(flush,350);
}
function upsert(comment){queue({docId:doc.id,id:comment.id,action:'upsert',comment:structuredClone(comment)});}
async function flush() {
  if(saving || !pending.size)return;
  saving=true;const batch=[...pending.values()];
  try {
    await api('/api/comments',{changes:batch});
    for(const c of batch){const key=c.docId+':'+c.id;if(JSON.stringify(pending.get(key))===JSON.stringify(c))pending.delete(key);}
    rememberQueue();
    if(!pending.size){status('已保存到本机');$('comment-status').textContent=activeId?'已保存':'';}
  } catch(error){status('保存未成功，正在重试',true);$('comment-status').textContent='等待保存';}
  finally{saving=false;if(pending.size)saveTimer=setTimeout(flush,1600);}
}
window.addEventListener('pagehide',()=>{rememberQueue();if(pending.size)navigator.sendBeacon('/api/comments',new Blob([JSON.stringify({changes:[...pending.values()]})],{type:'application/json'}));});

function block(id){return doc.blocks.find(b=>b.id===id);}
function quoted(anchor) {
  const start=doc.blocks.findIndex(b=>b.id===anchor.start.blockId),end=doc.blocks.findIndex(b=>b.id===anchor.end.blockId);
  return doc.blocks.slice(start,end+1).map((b,i)=>b.text.slice(i===0?anchor.start.offset:0,i===end-start?anchor.end.offset:undefined)).join('\n');
}
function anchorSlice(comment, b, index) {
  const first=index.get(comment.anchor.start.blockId),last=index.get(comment.anchor.end.blockId),i=index.get(b.id);
  if(first===undefined||last===undefined||i<first||i>last)return null;
  return [i===first?comment.anchor.start.offset:0,i===last?comment.anchor.end.offset:b.text.length];
}
function fillText(target,b,index) {
  const ranges=doc.comments.map(c=>({c,r:anchorSlice(c,b,index)})).filter(x=>x.r && x.r[1]>x.r[0]);
  const points=[...new Set([0,b.text.length,...ranges.flatMap(x=>x.r)])].sort((a,b)=>a-b);
  for(let i=1;i<points.length;i++) {
    const lo=points[i-1],hi=points[i];if(hi<=lo)continue;
    const matches=ranges.filter(x=>x.r[0]<hi && x.r[1]>lo).map(x=>x.c);
    if(matches.length){const m=el('mark',b.text.slice(lo,hi));m.dataset.comments=matches.map(c=>c.id).join(' ');
      if(matches.some(c=>c.id===activeId))m.classList.add('active');
      if(matches.every(c=>c.resolved))m.classList.add('resolved');
      if(matches.every(c=>!c.text.trim()))m.classList.add('draft-anchor');target.append(m);
    }else target.append(document.createTextNode(b.text.slice(lo,hi)));
  }
  if(!b.text)target.append(document.createTextNode('\u200b'));
}
function readingPosition() {
  if(reader.dataset.documentId!==doc?.id)return null;
  for(const p of reader.querySelectorAll('[data-block]')){const r=p.getBoundingClientRect();if(r.bottom>110&&r.top<innerHeight)return {id:p.dataset.block,top:r.top};}
  return null;
}
function renderDocument() {
  const scroll=window.scrollY,reading=readingPosition(),index=new Map(doc.blocks.map((b,i)=>[b.id,i]));
  // The inline card must survive rebuilding the manuscript's text nodes.
  $('document-view').append($('comment-card'));reader.replaceChildren();reader.dataset.documentId=doc.id;
  $('document-view').classList.toggle('with-comment',Boolean(activeId&&!$('comment-card').hidden));
  let table=null,tableId=null,row=null,rowId=null,cell=null,colId=null;
  for(const b of doc.blocks) {
    const tag=b.kind==='h'?'h'+Math.min(6,b.level||2):'p';
    const p=el(tag,undefined,b.kind==='h'?'':b.kind);p.dataset.block=b.id;
    fillText(p,b,index);
    if(b.kind==='cell'){
      if(tableId!==b.table){table=el('table');reader.append(table);tableId=b.table;rowId=colId=null;}
      if(rowId!==b.row){row=el('tr');table.append(row);rowId=b.row;colId=null;}
      if(colId!==b.col){cell=el('td');row.append(cell);colId=b.col;}
      cell.append(p);
    }else{reader.append(p);tableId=rowId=colId=null;}
  }
  updateCount();readAloud.highlight();requestAnimationFrame(()=>{
    if(activeId)positionCard();
    const target=reading&&reader.querySelector('[data-block="'+reading.id+'"]');
    if(target)window.scrollBy(0,target.getBoundingClientRect().top-reading.top);else window.scrollTo(0,scroll);
    positionPins();
  });
}
function positionPins() {
  paper.querySelectorAll('.comment-pin').forEach(e=>e.remove());if(!doc)return;
  const groups=new Map();for(const c of doc.comments){if(c.resolved)continue;const k=c.anchor.start.blockId;if(!groups.has(k))groups.set(k,[]);groups.get(k).push(c);}
  const rect=paper.getBoundingClientRect();
  for(const [bid,comments] of groups){const p=reader.querySelector('[data-block="'+bid+'"]');if(!p)continue;
    const button=el('button',comments.length>1?String(comments.length):'','comment-pin');
    button.setAttribute('aria-label','查看此处批注，共'+comments.length+'条');button.title=comments.map(c=>c.text || '新批注').join('\n');
    button.style.top=(p.getBoundingClientRect().top-rect.top+3)+'px';button.onclick=()=>openComment(comments[0].id,true);paper.append(button);
  }
}
function updateCount(){if(doc)$('comment-count').textContent=doc.comments.filter(c=>!c.resolved).length;}
function nearestPoint(node,offset,end=false) {
  let target=node.nodeType===Node.TEXT_NODE?node.parentElement:node;
  let p=target.closest?.('[data-block]');
  if(!p && node===reader){const child=reader.childNodes[Math.min(reader.childNodes.length-1,Math.max(0,offset-(end?1:0)))];
    const items=child?.matches?.('[data-block]')?[child]:[...child?.querySelectorAll?.('[data-block]')||[]];
    p=items[end?items.length-1:0];if(p)return {blockId:p.dataset.block,offset:end?block(p.dataset.block).text.length:0};
  }
  if(!p || !reader.contains(p))return null;
  const prefix=document.createRange();prefix.selectNodeContents(p);prefix.setEnd(node,offset);
  return {blockId:p.dataset.block,offset:prefix.toString().length};
}
function captureSelection() {
  if(!doc)return;const native=window.getSelection();
  if(!native.rangeCount || native.isCollapsed){selection=null;$('new-comment').disabled=true;$('selection-comment').hidden=true;return;}
  const range=native.getRangeAt(0);if(!reader.contains(range.commonAncestorContainer)){selection=null;$('new-comment').disabled=true;$('selection-comment').hidden=true;return;}
  const start=nearestPoint(range.startContainer,range.startOffset),end=nearestPoint(range.endContainer,range.endOffset,true);
  if(!start||!end)return;const anchor={start,end,quote:''};anchor.quote=quoted(anchor);if(!anchor.quote.trim())return;
  selection={anchor,rect:range.getBoundingClientRect().toJSON()};$('new-comment').disabled=false;
  const button=$('selection-comment');button.hidden=false;
  button.style.left=Math.min(innerWidth-105,Math.max(10,selection.rect.right-80))+'px';
  button.style.top=Math.max(111,selection.rect.top-38)+'px';
}
let selectionTimer;
document.addEventListener('selectionchange',()=>{clearTimeout(selectionTimer);selectionTimer=setTimeout(captureSelection,50);});
function addComment() {
  if(!selection)return;readAloud.pause();if(activeId)discardEmpty();const comment={id:id(),anchor:structuredClone(selection.anchor),text:'',createdAt:stamp(),updatedAt:stamp(),resolved:false,replies:[],author:'作者'};
  doc.comments.push(comment);activeId=comment.id;selection=null;window.getSelection().removeAllRanges();
  $('new-comment').disabled=true;$('selection-comment').hidden=true;renderDocument();openComment(comment.id,false,true);
}
for(const bid of ['new-comment','selection-comment']){$(bid).addEventListener('mousedown',e=>e.preventDefault());$(bid).onclick=addComment;}
document.addEventListener('keydown',e=>{if((e.metaKey||e.ctrlKey)&&e.shiftKey&&e.key.toLowerCase()==='m'){e.preventDefault();captureSelection();addComment();}if(e.key==='Escape'){closeCard();closeMenus();window.getSelection().removeAllRanges();}});
reader.addEventListener('click',e=>{const mark=e.target.closest('mark');if(mark && window.getSelection().isCollapsed){const ids=mark.dataset.comments.split(' ');openComment(ids.includes(activeId)?activeId:ids[0]);}});
function currentComment(){return doc?.comments.find(c=>c.id===activeId);}
function positionCard() {
  const c=currentComment();if(!c || $('comment-card').hidden)return;
  const anchor=reader.querySelector('[data-block="'+c.anchor.start.blockId+'"]');if(!anchor)return;
  const view=$('document-view'),card=$('comment-card'),inline=innerWidth<=900;
  view.classList.add('with-comment');card.classList.toggle('comment-inline',inline);
  if(inline){
    const after=anchor.closest('table')||anchor;
    if(after.nextElementSibling!==card)after.after(card);
    card.style.removeProperty('top');
  }else{
    if(card.parentElement!==view)view.append(card);
    card.style.top=(anchor.getBoundingClientRect().top-view.getBoundingClientRect().top)+'px';
  }
  autoSizeComment();
}
function autoSizeComment(){
  const input=$('comment-text');if($('comment-card').hidden)return;
  input.style.height='auto';input.style.height=Math.max(120,input.scrollHeight+2)+'px';
}
function openComment(cid, scroll=false, focus=false) {
  readAloud.pause();
  if(activeId && activeId!==cid)discardEmpty();activeId=cid;const c=currentComment();if(!c)return;
  closeMenus();$('comment-card').hidden=false;$('comment-quote').textContent=c.anchor.quote || quoted(c.anchor);
  $('comment-text').value=c.text;$('comment-text').readOnly=c.resolved;
  $('comment-date').textContent=new Date(c.createdAt).toLocaleDateString('zh-CN',{month:'numeric',day:'numeric'});
  $('resolve-comment').textContent=c.resolved?'重新打开':'解决';$('comment-status').textContent=c.resolved?'已解决':pending.size?'保存中…':c.text?'已保存':'';
  $('replies').replaceChildren();for(const r of c.replies||[]){const line=el('div',undefined,'reply');line.append(el('strong',r.author||'回复'),el('span',r.text));$('replies').append(line);}
  reader.querySelectorAll('mark').forEach(m=>m.classList.toggle('active',m.dataset.comments.split(' ').includes(cid)));
  const target=reader.querySelector('[data-block="'+c.anchor.start.blockId+'"]');
  positionCard();
  requestAnimationFrame(()=>{
    positionCard();
    if(target){const r=target.getBoundingClientRect();if(r.top<120||r.top>innerHeight-80)target.scrollIntoView({block:'center'});}
    if(focus){$('comment-text').focus({preventScroll:true});$('comment-text').setSelectionRange(c.text.length,c.text.length);}
  });
}
function discardEmpty() {const c=currentComment();if(c && !c.text.trim() && !c.replies?.length){doc.comments=doc.comments.filter(x=>x.id!==c.id);queue({docId:doc.id,id:c.id,action:'delete'});}}
function closeCard(){discardEmpty();activeId=null;$('comment-card').hidden=true;if(doc)renderDocument();}
$('close-comment').onclick=closeCard;$('done-comment').onclick=()=>{closeCard();flush();};
$('comment-text').addEventListener('input',()=>{const c=currentComment();if(!c)return;c.text=$('comment-text').value;c.updatedAt=stamp();autoSizeComment();$('comment-status').textContent='保存中…';upsert(c);});
$('resolve-comment').onclick=()=>{const c=currentComment();if(!c)return;c.resolved=!c.resolved;c.updatedAt=stamp();upsert(c);renderDocument();openComment(c.id);};
$('delete-comment').onclick=()=>{const c=currentComment();if(!c)return;const did=doc.id,copy=structuredClone(c);doc.comments=doc.comments.filter(x=>x.id!==c.id);queue({docId:did,id:c.id,action:'delete'});activeId=null;$('comment-card').hidden=true;renderDocument();
  toast('批注已删除',()=>{const d=state.documents.find(d=>d.id===did);if(!d.comments.some(c=>c.id===copy.id))d.comments.push(copy);queue({docId:did,id:copy.id,action:'upsert',comment:copy});if(doc.id===did)renderDocument();});};
function closeMenus(){$('file-menu').hidden=true;$('comment-list').hidden=true;$('file-button').setAttribute('aria-expanded','false');$('comments-button').setAttribute('aria-expanded','false');}
$('file-button').onclick=e=>{e.stopPropagation();const open=$('file-menu').hidden;closeMenus();$('file-menu').hidden=!open;$('file-button').setAttribute('aria-expanded',String(open));};
function showList(){const list=$('list-items');list.replaceChildren();const comments=doc.comments.filter(c=>!c.resolved || $('show-resolved').checked);
  const index=new Map(doc.blocks.map((b,i)=>[b.id,i]));comments.sort((a,b)=>(index.get(a.anchor.start.blockId)-index.get(b.anchor.start.blockId))||(a.anchor.start.offset-b.anchor.start.offset));
  if(!comments.length)list.append(el('p','还没有批注。选中文字后点「新建批注」。','empty'));
  for(const c of comments){const button=el('button',undefined,'comment-list-item');button.append(el('span',c.anchor.quote,'excerpt'),el('span',(c.resolved?'已解决 · ':'')+(c.text||'新批注'),'preview'));button.onclick=()=>openComment(c.id,true,true);list.append(button);}}
$('comments-button').onclick=e=>{e.stopPropagation();const open=$('comment-list').hidden;closeMenus();if(open){showList();$('comment-list').hidden=false;$('comments-button').setAttribute('aria-expanded','true');}};
$('close-list').onclick=closeMenus;$('show-resolved').onchange=showList;
document.addEventListener('click',e=>{if(!e.target.closest('.menu')&&!e.target.closest('#file-button')&&!e.target.closest('#comments-button'))closeMenus();});
function selectDocument(did) {
  if(doc){closeCard();memory.set('reading-'+doc.id,String(scrollY));}
  doc=state.documents.find(d=>d.id===did)||state.documents[0];readAloud.setDocument(doc);if(!doc){reader.replaceChildren(el('p','点击「文件」打开一份文稿，即可开始批注。'));return;}
  $('documents').value=doc.id;memory.set('active-manuscript',doc.id);activeId=null;selection=null;$('new-comment').disabled=true;
  renderDocument();requestAnimationFrame(()=>{window.scrollTo(0,Number(memory.get('reading-'+doc.id)||0));positionPins();});
  document.title=doc.title+' · 文稿批注';
}
function fillDocuments(){const menu=$('documents');menu.replaceChildren();for(const d of state.documents){const option=el('option',d.title);option.value=d.id;menu.append(option);}}
$('documents').onchange=()=>selectDocument($('documents').value);
let readingTimer;window.addEventListener('scroll',()=>{$('selection-comment').hidden=true;clearTimeout(readingTimer);readingTimer=setTimeout(()=>{if(doc)memory.set('reading-'+doc.id,String(scrollY));},250);},{passive:true});
new ResizeObserver(()=>{positionPins();positionCard();}).observe(reader);
window.addEventListener('resize',positionCard);
function setFont(size){fontSize=Math.min(24,Math.max(14,size));document.documentElement.style.setProperty('--paper-size',fontSize+'px');$('font-size').textContent=fontSize;memory.set('manuscript-font-size',String(fontSize));}
$('smaller').onclick=()=>setFont(fontSize-1);$('larger').onclick=()=>setFont(fontSize+1);
$('open-file').onclick=()=>{$('file-input').click();closeMenus();};
async function encodeFile(file){const bytes=new Uint8Array(await file.arrayBuffer());let s='';for(let i=0;i<bytes.length;i+=32768)s+=String.fromCharCode(...bytes.subarray(i,i+32768));return btoa(s);}
$('file-input').onchange=async e=>{const file=e.target.files[0];if(!file)return;try{status('正在打开文稿…');if(file.size>16*1024*1024)throw Error('请选择小于16 MB的文稿。');const d=await api('/api/import',{name:file.name,data:await encodeFile(file)});state.documents.unshift(d);fillDocuments();selectDocument(d.id);status('已保存到本机');toast('已打开文稿'+(d.comments.length?'，保留 '+d.comments.length+' 条批注。':'。'));}catch(error){toast(error.message);status('打开失败',true);}finally{e.target.value='';}};
function download(name,text,type='application/json'){const url=URL.createObjectURL(new Blob([text],{type:type+';charset=utf-8'}));const a=el('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),5000);}
$('export-backup').onclick=()=>{closeMenus();download('文稿批注备份-'+new Date().toLocaleDateString('sv-SE')+'.json',JSON.stringify(state,null,2));toast('已下载全部文稿和批注的备份。');};
$('export-comments').onclick=()=>{closeMenus();if(!doc)return;let output='# '+doc.title+' 批注\n\n';
  for(const [i,c] of doc.comments.entries()){const position=doc.blocks.findIndex(b=>b.id===c.anchor.start.blockId),chapter=doc.blocks.slice(0,position+1).reverse().find(b=>b.kind==='h'&&b.level===2);
    output+='## 批注 '+(i+1)+(c.resolved?'（已解决）':'')+'\n\n'+(chapter?chapter.text+'\n\n':'')+c.anchor.quote.split('\n').map(x=>'> '+x).join('\n')+'\n\n'+c.text+'\n\n';
    for(const r of c.replies||[])output+=(r.author||'回复')+'：'+r.text+'\n\n';}
  download(doc.title+'-批注.md',output,'text/markdown');};
$('import-backup').onclick=()=>{closeMenus();$('backup-input').click();};
$('backup-input').onchange=async e=>{const file=e.target.files[0];if(!file)return;try{const data=JSON.parse(await file.text());await api('/api/restore',{workspace:data});const old=doc?.id;state=await api('/api/state');fillDocuments();selectDocument(old);toast('备份已恢复，现有批注已保留。');}catch(error){toast(error.message);}finally{e.target.value='';}};
async function boot(){try{state=await api('/api/state');
  try{for(const c of JSON.parse(memory.get(storageKey)||'[]')){const d=state.documents.find(d=>d.id===c.docId);if(!d)continue;pending.set(c.docId+':'+c.id,c);if(c.action==='delete')d.comments=d.comments.filter(x=>x.id!==c.id);else{const i=d.comments.findIndex(x=>x.id===c.id);if(i<0)d.comments.push(c.comment);else d.comments[i]=c.comment;}}}catch{}
  fillDocuments();setFont(Number(memory.get('manuscript-font-size')||17));selectDocument(memory.get('active-manuscript'));status(pending.size?'正在恢复未保存的批注…':'已保存到本机');if(pending.size)flush();
}catch(error){status('连接未成功',true);reader.replaceChildren(el('p','暂时没有连上本机批注台。请双击「打开文稿批注台」，然后刷新此页。'));}}
// Reuses WordPop's Web Speech approach. Only installed Chinese voices are used.
const readAloud = (() => {
  const synth=window.speechSynthesis,play=$('speech-play'),here=$('speech-here'),rate=$('speech-rate');
  let current=null,parts=[],cursor=0,offset=0,mode='idle',utterance=null,voice=null,epoch=0,finished=false,lastSaved=0;
  let follow=true;
  const progressKey=()=>current?'manuscript-speech-v1-'+current.id:null;
  const savedRate=Number(memory.get('manuscript-speech-rate'));
  if([...rate.options].some(o=>Number(o.value)===savedRate))rate.value=String(savedRate);
  function split(blocks){
    const result=[];
    for(const b of blocks){
      const text=String(b.text||'');if(!/[\p{L}\p{N}]/u.test(text))continue;
      let start=0;
      while(start<text.length){
        while(start<text.length&&/\s/u.test(text[start]))start++;
        if(start===text.length)break;
        let end=Math.min(start+100,text.length);
        if(end<text.length){
          if(/[\uD800-\uDBFF]/.test(text[end-1]))end--;
          const windowText=text.slice(start,end),matches=[...windowText.matchAll(/[。！？；.!?;\n][”’」』）)]*/gu)];
          const last=matches.at(-1),space=windowText.lastIndexOf(' ');
          if(last&&last.index+last[0].length>=20)end=start+last.index+last[0].length;
          else if(space>=30)end=start+space+1;
        }
        result.push({blockId:b.id,start,end,text:text.slice(start,end)});start=end;
      }
    }
    return result;
  }
  function persist(force=false){
    const key=progressKey(),part=parts[cursor];if(!key||!part)return;
    if(!force&&Date.now()-lastSaved<700)return;
    memory.set(key,JSON.stringify({blockId:part.blockId,offset:part.start+offset,finished}));lastSaved=Date.now();
  }
  function update(){
    play.disabled=here.disabled=!parts.length||!synth;
    play.textContent=mode==='playing'?'Ⅱ 暂停':mode==='loading'?'正在准备…':finished?'↻ 重新朗读':mode==='paused'?'▶ 继续':'▶ 朗读';
    play.setAttribute('aria-pressed',String(mode==='playing'));
    $('speech-status').textContent=mode==='playing'?'正在朗读':mode==='paused'?'朗读已暂停':finished?'已读完全文':'';
  }
  function highlight(){
    reader.querySelectorAll('.speech-current').forEach(p=>p.classList.remove('speech-current'));
    if(current?.id!==doc?.id||mode==='idle'||finished)return;
    const part=parts[cursor],target=part&&reader.querySelector('[data-block="'+CSS.escape(part.blockId)+'"]');
    target?.classList.add('speech-current');
    return target;
  }
  function reveal(){
    const target=highlight();if(!target||!follow||activeId||selection)return;
    const rect=target.getBoundingClientRect(),top=document.querySelector('.tools').getBoundingClientRect().bottom+24;
    if(rect.bottom<top||rect.top>innerHeight-70)target.scrollIntoView({block:'center',behavior:'instant'});
  }
  function cancel(){epoch++;utterance=null;if(synth){synth.cancel();if(synth.paused)synth.resume();}}
  function locate(point){
    const candidates=parts.map((part,i)=>({part,i})).filter(x=>x.part.blockId===point?.blockId);
    const found=candidates.find(x=>point.offset<x.part.end)||candidates.at(-1);
    if(!found)return false;
    cursor=found.i;offset=Math.max(0,Math.min(found.part.text.length,Number(point.offset||0)-found.part.start));
    if(offset===found.part.text.length&&cursor<parts.length-1){cursor++;offset=0;}
    return true;
  }
  function finish(){
    finished=true;mode='idle';utterance=null;cursor=parts.length-1;offset=parts[cursor].text.length;
    persist(true);highlight();update();
  }
  function speak(){
    if(mode!=='playing')return;
    if(cursor>=parts.length){finish();return;}
    const part=parts[cursor],start=offset,text=part.text.slice(start);
    if(!text.trim()){cursor++;offset=0;speak();return;}
    const token=epoch,u=new SpeechSynthesisUtterance(text);utterance=u;
    u.voice=voice;u.lang=voice.lang;u.rate=Number(rate.value);
    u.onboundary=e=>{if(token!==epoch)return;offset=start+Math.max(0,Math.min(text.length,e.charIndex||0));persist();};
    u.onstart=()=>{if(token===epoch){persist(true);reveal();}};
    u.onend=()=>{
      if(token!==epoch)return;utterance=null;
      if(cursor===parts.length-1){finish();return;}
      cursor++;offset=0;persist(true);highlight();
      if(mode==='playing')speak();
    };
    u.onerror=e=>{
      if(token!==epoch)return;utterance=null;mode='paused';persist(true);update();
      if(!['canceled','interrupted'].includes(e.error))toast('朗读已暂停，点「继续」可重试。');
    };
    persist(true);reveal();synth.speak(u);
  }
  function chooseVoice(){
    const local=synth?.getVoices().filter(v=>v.localService&&/^zh(?:[-_]|$)/i.test(v.lang))||[];
    return local.find(v=>/^zh[-_]CN$/i.test(v.lang)&&/Tingting|婷婷/i.test(v.name))||local.find(v=>/^zh[-_]CN$/i.test(v.lang))||local[0]||null;
  }
  async function getVoice(){
    const available=chooseVoice();if(available)return available;
    return new Promise(resolve=>{
      const done=()=>{const v=chooseVoice();if(v){clearTimeout(timer);synth.removeEventListener('voiceschanged',done);resolve(v);}};
      const timer=setTimeout(()=>{synth.removeEventListener('voiceschanged',done);resolve(chooseVoice());},1600);
      synth.addEventListener('voiceschanged',done);done();
    });
  }
  async function start(fromHere=false){
    if(!parts.length||!synth)return;
    if(!fromHere&&mode==='playing'){pause();return;}
    if(!fromHere&&mode==='paused'&&utterance){mode='playing';follow=true;synth.resume();reveal();update();return;}
    const wasIdle=mode==='idle';cancel();
    if(fromHere){
      const point=selection?.anchor.start||(()=>{const visible=readingPosition();return visible?{blockId:visible.id,offset:0}:null;})();
      if(!locate(point)){cursor=0;offset=0;}
    }else if(finished){cursor=0;offset=0;}
    else if(wasIdle&&!memory.get(progressKey())){
      const visible=readingPosition();if(visible)locate({blockId:visible.id,offset:0});
    }
    finished=false;follow=true;mode='loading';update();
    const token=epoch;voice=await getVoice();if(token!==epoch)return;
    if(!voice){mode='paused';update();toast('没有找到本机中文声音，请用这台 Mac 的 Safari 或 Chrome 打开批注台。');return;}
    mode='playing';update();speak();
  }
  function pause(){
    if(mode==='loading'){cancel();mode='paused';}
    else if(mode==='playing'){mode='paused';synth.pause();}
    else return;
    persist(true);update();
  }
  function setDocument(next){
    persist(true);cancel();current=next;parts=next?split(next.blocks):[];cursor=offset=0;mode='idle';finished=false;
    try{const saved=JSON.parse(memory.get(progressKey())||'null');if(saved&&locate(saved)){finished=Boolean(saved.finished);mode=finished?'idle':'paused';}}catch{}
    update();
  }
  play.onclick=()=>start();here.onclick=()=>start(true);
  for(const button of [play,here])button.addEventListener('mousedown',e=>e.preventDefault());
  rate.onchange=()=>{
    memory.set('manuscript-speech-rate',rate.value);
    if(mode==='playing'){cancel();speak();}
    else if(mode==='paused'&&utterance)cancel();
  };
  window.addEventListener('wheel',()=>{follow=false;},{passive:true});
  window.addEventListener('touchmove',()=>{follow=false;},{passive:true});
  document.addEventListener('keydown',e=>{if(['PageUp','PageDown','Home','End','ArrowUp','ArrowDown'].includes(e.key))follow=false;});
  window.addEventListener('pagehide',()=>{persist(true);cancel();if(mode==='playing'||mode==='loading')mode='paused';update();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)persist(true);});
  return {setDocument,highlight,pause};
})();
boot();
