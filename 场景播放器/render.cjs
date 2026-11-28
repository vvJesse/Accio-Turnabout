'use strict';
// node render.cjs --url http://127.0.0.1:18765 --scene SCENE_ID --out scene.mp4
// --chapter N selects a whole chapter. --until CUE_ID includes that cue as the last shot.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {parseArgs}=require('node:util');
const {spawnSync}=require('node:child_process');
const {soundClip,musicVolume}=require('./sound.js');

async function loadMusic(frames,url){
  const tracks=new Map();
  for(const key of new Set(frames.map(f=>f.music).filter(Boolean))){
    const res=await fetch(new URL('/art/'+encodeURIComponent(key),url));
    if(!res.ok)throw Error('找不到背景音乐 '+key);
    const pcm=spawnSync('ffmpeg',['-nostdin','-v','error','-f','wav','-i','pipe:0','-ac','1','-ar','24000','-f','s16le','pipe:1'],
      {input:Buffer.from(await res.arrayBuffer()),maxBuffer:256*1024*1024});
    if(pcm.error||pcm.status!==0||!pcm.stdout.length)throw Error('背景音乐解码失败 '+key);
    tracks.set(key,pcm.stdout);
  }
  return tracks;
}
function wav(frames,tracks) {
  const rate=24000, samplesPerFrame=rate/25;
  const total=frames.reduce((n,f)=>n+f.count*samplesPerFrame,0);
  const bytes=Buffer.alloc(44+total*2);
  bytes.write('RIFF');bytes.writeUInt32LE(bytes.length-8,4);bytes.write('WAVEfmt ',8);
  bytes.writeUInt32LE(16,16);bytes.writeUInt16LE(1,20);bytes.writeUInt16LE(1,22);
  bytes.writeUInt32LE(rate,24);bytes.writeUInt32LE(rate*2,28);bytes.writeUInt16LE(2,32);
  bytes.writeUInt16LE(16,34);bytes.write('data',36);bytes.writeUInt32LE(total*2,40);
  let offset=0;
  const clips=new Map();
  let lastMusic='',musicSample=0;
  // Build the music bed before adding sounds that can extend across frame boundaries.
  for(const f of frames){
    if(f.music!==lastMusic){lastMusic=f.music;musicSample=0;}
    const track=tracks.get(f.music),length=f.count*samplesPerFrame;
    if(track)for(let i=0;i<length;i++){
      bytes.writeInt16LE(Math.round(track.readInt16LE(musicSample*2)*musicVolume),44+2*(offset+i));
      musicSample=(musicSample+1)%(track.length/2);
    }
    offset+=length;
  }
  offset=0;
  for(const f of frames){
    for(const event of f.sounds){
      if(!clips.has(event.kind))clips.set(event.kind,soundClip(event.kind,rate));
      const clip=clips.get(event.kind),start=offset+Math.round(event.at*rate/1000);
      for(let n=0;n<clip.length&&start+n<total;n++){
        const index=44+2*(start+n),sample=bytes.readInt16LE(index)+Math.round(clip[n]*30000);
        bytes.writeInt16LE(Math.max(-32768,Math.min(32767,sample)),index);
      }
    }
    offset+=f.count*samplesPerFrame;
  }
  return bytes;
}
async function render(args) {
  const url=new URL(args.url||'http://127.0.0.1:18765');
  if(!['127.0.0.1','localhost','[::1]'].includes(url.hostname))throw Error('请指定本机工作台地址');
  if(!args.out||!!args.scene===!!args.chapter)throw Error('需要 --out 和 --scene 或 --chapter');
  const out=path.resolve(args.out);
  if(fs.existsSync(out))throw Error('目标文件已经存在');
  const local=path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
  let automation;
  try{automation=require('playwright');}catch(error){if(!fs.existsSync(local))throw error;automation=require(local);}
  const chrome=[process.env.CHROME_PATH,'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium'].find(f=>f&&fs.existsSync(f));
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'scene-render-'));let browser;
  try{
    browser=await automation.chromium.launch({headless:true,executablePath:chrome});
    const page=await browser.newPage({viewport:{width:1280,height:720}});
    url.searchParams.set('mode','edit');await page.goto(url.href);
    await page.waitForFunction(()=>typeof ready!=='undefined'&&ready);
    await page.addStyleTag({content:'#frame{position:fixed!important;inset:0;width:1280px;height:720px;border:0;border-radius:0;z-index:99;box-shadow:none}body{overflow:hidden}'});
    const selected=await page.evaluate(({scene,chapter})=>state.scenes.flatMap((s,si)=>
      (s.id===scene||s.chapter===Number(chapter))?s.cues.map((c,ci)=>({si,ci,id:c.id,choice:c.kind==='choice'})):[]),args);
    if(!selected.length||args.until&&!selected.some(c=>c.id===args.until))throw Error('未找到指定的场次、章节或终点');
    const frames=[];
    const capture=await page.context().newCDPSession(page);
    for(const cue of selected){
      let pagesInCue=1;
      for(let part=0;part<pagesInCue;part++){
        const data=await page.evaluate(async({si,ci,part})=>{
          if(!part)position(si,ci,true);else{pageIndex=part;paint(true);}
          await artWork;
          const total=Math.max(1,Math.round(pageMillis/40),letters.length?Math.ceil(letters.at(-1).at/40)+1:0);
          const events=part||!getCue().sfx?[]:[{at:0,kind:getCue().sfx}];
          for(const l of letters)if(l.sound)events.push({at:l.at,kind:l.sound});
          // One still per distinct on-screen string, kept for its exact number of frames.
          if(animation)events.push(...(animation.clip.sounds||[]));
          const starts=animation||doorMotion?Array.from({length:total},(_,n)=>n):[...new Set([0,...letters.map(l=>Math.ceil(l.at/40))])].filter(n=>n<total);
          return {pages:pages.length,total,starts,events,music:getMusic()};
        },{...cue,part});
        pagesInCue=data.pages;
        for(const [i,start] of data.starts.entries()){
          const end=data.starts[i+1]??data.total;
          await page.evaluate(ms=>revealAt(ms),start*40);
          const name='shot-'+frames.length+'.jpg';
          const {data:jpeg}=await capture.send('Page.captureScreenshot',{format:'jpeg',quality:91,fromSurface:true,optimizeForSpeed:true});
          fs.writeFileSync(path.join(tmp,name),Buffer.from(jpeg,'base64'));
          const sounds=data.events.filter(e=>e.at>=start*40&&e.at<end*40).map(e=>({kind:e.kind,at:e.at-start*40}));
          frames.push({name,count:end-start,sounds,music:data.music});
        }
      }
      if(cue.choice||cue.id===args.until)break;
    }
    await browser.close();browser=null;
    const list=frames.flatMap(f=>["file '"+f.name+"'","duration "+f.count/25]);
    list.push("file '"+frames.at(-1).name+"'");
    fs.writeFileSync(path.join(tmp,'frames.txt'),list.join('\n')+'\n');fs.writeFileSync(path.join(tmp,'track.wav'),wav(frames,await loadMusic(frames,url)));
    const encoded=path.join(tmp,'clip.mp4');
    const duration=(frames.reduce((sum,f)=>sum+f.count,0)/25).toFixed(2);
    const result=spawnSync('ffmpeg',['-nostdin','-v','error','-f','concat','-safe','1','-i','frames.txt','-i','track.wav','-vf','fps=25,format=yuv420p','-c:v','libx264','-tune','stillimage','-preset','veryfast','-crf','20','-c:a','aac','-b:a','96k','-movflags','+faststart','-t',duration,encoded],{cwd:tmp,stdio:'inherit'});
    if(result.error||result.status!==0)throw result.error||Error('视频编码失败');
    fs.copyFileSync(encoded,out,fs.constants.COPYFILE_EXCL);
  }finally{if(browser)await browser.close();fs.rmSync(tmp,{recursive:true,force:true});}
}
const {values}=parseArgs({options:{url:{type:'string'},scene:{type:'string'},chapter:{type:'string'},until:{type:'string'},out:{type:'string'}}});
render(values).catch(error=>{console.error(error.message);process.exitCode=1;});
