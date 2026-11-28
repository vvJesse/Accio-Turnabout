'use strict';
// node 导出.cjs [--project 工程.json] [--out 新目录]
// Requires Node.js, Playwright, Chrome/Chromium and FFmpeg. Output never overwrites an existing clip.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {pathToFileURL}=require('node:url');
const {spawn,spawnSync}=require('node:child_process');
const {once}=require('node:events');
const {finished}=require('node:stream/promises');
const {parseArgs}=require('node:util');
function automation(){
  try{return require('playwright');}catch(error){
    const bundled=path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
    if(fs.existsSync(bundled))return require(bundled);
    throw error;
  }
}
function chromePath(){
  return [process.env.CHROME_PATH,'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome','/usr/bin/chromium',process.env.PROGRAMFILES&&path.join(process.env.PROGRAMFILES,'Google/Chrome/Application/chrome.exe')].filter(Boolean).find(f=>fs.existsSync(f));
}
async function makeAudio(page,id){
  return Buffer.from(await page.evaluate(async id=>{
    const T=stageTools,samples=48000*T.nodes[id].seconds;
    const audio=new OfflineAudioContext(1,samples,48000);
    for(const at of T.soundEvents(id))T.beep(audio,at);
    const wave=(await audio.startRendering()).getChannelData(0);
    const bytes=new Uint8Array(44+samples*2),v=new DataView(bytes.buffer);
    for(const [at,tag] of [[0,'RIFF'],[8,'WAVE'],[12,'fmt '],[36,'data']])for(let i=0;i<4;i++)bytes[at+i]=tag.charCodeAt(i);
    for(const [at,n] of [[4,bytes.length-8],[16,16],[24,48000],[28,96000],[40,samples*2]])v.setUint32(at,n,true);
    for(const [at,n] of [[20,1],[22,1],[32,2],[34,16]])v.setUint16(at,n,true);
    for(let i=0;i<samples;i++)v.setInt16(44+i*2,Math.round(32767*Math.max(-1,Math.min(1,wave[i]))),true);
    let out='';for(let i=0;i<bytes.length;i+=16384)out+=String.fromCharCode(...bytes.subarray(i,i+16384));return btoa(out);
  },id),'base64');
}
async function renderNode(page,id,seconds,temp,ffmpeg){
  const wav=path.join(temp,id+'.wav'),mp4=path.join(temp,id+'.mp4');
  fs.writeFileSync(wav,await makeAudio(page,id));
  const proc=spawn(ffmpeg,['-v','error','-y','-f','image2pipe','-framerate','30','-c:v','mjpeg','-i','pipe:0','-i',wav,'-c:v','libx264','-threads','3','-preset','veryfast','-crf','17','-pix_fmt','yuv420p','-c:a','aac','-b:a','128k','-movflags','+faststart',mp4],{stdio:['pipe','ignore','inherit']});
  const done=once(proc,'close');done.catch(()=>{});proc.stdin.on('error',()=>{});
  let lastKey=null,frame=null;
  try{
    for(let f=0;f<seconds*30;f++){
      const r=await page.evaluate(({id,f,lastKey})=>{
        const t=f/30,key=stageTools.frameKey(id,t);if(key===lastKey)return {key};
        stageTools.renderFrame(id,t);return {key,jpeg:document.querySelector('canvas').toDataURL('image/jpeg',.95).split(',')[1]};
      },{id,f,lastKey});
      if(r.jpeg){frame=Buffer.from(r.jpeg,'base64');lastKey=r.key;}
      if(proc.exitCode!==null)throw Error('FFmpeg 提前退出');
      if(!proc.stdin.write(frame))await once(proc.stdin,'drain');
    }
    proc.stdin.end();const [code]=await done;if(code!==0)throw Error('FFmpeg '+code);
  }finally{if(proc.exitCode===null)proc.kill();await finished(proc.stdin).catch(()=>{});}
}
async function run(){
  const {values}=parseArgs({options:{project:{type:'string'},out:{type:'string'}}});
  const out=path.resolve(values.out||path.join(__dirname,'片段'));
  const ff=process.env.FFMPEG_PATH||'ffmpeg';if(spawnSync(ff,['-version'],{stdio:'ignore'}).status!==0)throw Error('找不到 FFmpeg');
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'paperhall-export-'));let b;
  try{
    b=await automation().chromium.launch({headless:true,executablePath:chromePath(),args:['--disable-background-networking','--disable-sync','--disable-component-update']});
    const page=await b.newPage({viewport:{width:1280,height:900}});
    await page.goto(pathToFileURL(path.join(__dirname,'礼堂.html')).href);
    await page.evaluate(()=>stageTools.ready);
    if(values.project)await page.evaluate(p=>stageTools.loadProject(p),JSON.parse(fs.readFileSync(values.project,'utf8')));
    const nodes=await page.evaluate(()=>stageTools.nodes);const names=Object.keys(nodes);
    fs.mkdirSync(out,{recursive:true});
    for(const n of [...names.map(id=>id+'.mp4'),'正线.mp4'])if(fs.existsSync(path.join(out,n)))throw Error('文件已存在，请用 --out 指定新目录：'+n);
    for(const [id,n] of Object.entries(nodes))await renderNode(page,id,n.seconds,temp,ff);
    const route=[];let id='feast';
    while(id){route.push(id);id=nodes[id].next||nodes[id].options?.[0]?.[1];}
    const args=route.flatMap(id=>['-i',path.join(temp,id+'.mp4')]);
    const trims=route.flatMap((id,i)=>[
      '['+i+':v]trim=end_frame='+nodes[id].seconds*30+',setpts=PTS-STARTPTS[v'+i+']',
      '['+i+':a]atrim=end_sample='+nodes[id].seconds*48000+',asetpts=PTS-STARTPTS[a'+i+']']);
    const filter=[...trims,route.map((_,i)=>'[v'+i+'][a'+i+']').join('')+'concat=n='+route.length+':v=1:a=1[v][a]'].join(';');
    const mix=spawnSync(ff,['-v','error','-y',...args,'-filter_complex',filter,'-map','[v]','-map','[a]','-c:v','libx264','-threads','3','-preset','veryfast','-crf','17','-c:a','aac','-movflags','+faststart',path.join(temp,'正线.mp4')],{stdio:'inherit'});
    if(mix.status!==0)throw Error('正线导出失败');
    for(const n of [...names.map(id=>id+'.mp4'),'正线.mp4'])fs.copyFileSync(path.join(temp,n),path.join(out,n),fs.constants.COPYFILE_EXCL);
    console.log(out,names.length+' 个分支片段');
  }finally{if(b)await b.close();fs.rmSync(temp,{recursive:true,force:true});}
}
run().catch(e=>{console.error(e.message);process.exitCode=1;});
