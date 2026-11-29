'use strict';
function soundClip(kind,rate=24000) {
  const duration={voice:.042,inner:.039,door:.77,paper:.34,tap:.12,whistle:.65,chime:.58,message:.39,breath:.36}[kind]||0;
  const samples=new Float32Array(Math.ceil(rate*duration));
  let seed=72,slow=0;
  for(let i=0;i<samples.length;i++){
    const t=i/rate;seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const noise=seed/2147483648-1;slow=.82*slow+.18*noise;
    const burst=(start,decay)=>t<start?0:Math.exp(-(t-start)*decay)*Math.min(1,(t-start)*900);
    const wave=f=>Math.sin(2*Math.PI*f*t);
    let value;
    switch(kind){
      case 'voice':
      case 'inner': {
        const f=kind==='voice'?510:400;
        const triangle=2/Math.PI*Math.asin(wave(f));
        value=(kind==='voice'?.15:.11)*triangle*Math.min(1,t/.003)*Math.exp(-65*t);
        break;
      }
      case 'door':value=(slow*.85+wave(118)*.22)*burst(.01,32)+(wave(177+40*t)*.13+slow*.13)*burst(.14,7)+(wave(74)*.54+slow*.75)*burst(.68,25);break;
      case 'paper':value=noise*.21*(burst(0,16)+burst(.13,18));break;
      case 'tap':value=(wave(240)*.2+noise*.15)*burst(0,43);break;
      case 'whistle':value=(wave(940)*.20+wave(1370)*.08)*burst(.04,3);break;
      case 'breath':value=slow*.18*burst(.01,5);break;
      default:value=wave(660)*.18*burst(0,9)+wave(891)*.20*burst(.12,9);
    }
    samples[i]=value*Math.min(1,(samples.length-i)/(rate*.018));
  }
  return samples;
}
// The browser and the video exporter use the same letter and sound timestamps.
const defaultTextRate=5;
const typesetKinds=new Set(['speech','thought','reading','title']);
function dialogueTrack(cue,text,charsPerSecond=defaultTextRate){
  if(!typesetKinds.has(cue.kind))return [];
  const beat=1000/charsPerSecond;
  const letters=[];let at=40,lastSound=-Infinity;
  for(const char of Array.from(text)){
    const punctuation=/[\p{P}\p{Z}\s]/u.test(char);
    const beep=cue.kind!=='reading'&&!punctuation&&at-lastSound>=92;
    if(beep)lastSound=at;
    letters.push({at,char,sound:beep?(cue.kind==='thought'?'inner':'voice'):''});
    if(/[。！？!?…]/u.test(char))at+=beat+160;
    else if(/[，、；：,;:]/u.test(char))at+=beat+85;
    else if(/[\s（「『“）”』」]/u.test(char))at+=Math.min(60,beat);
    else at+=beat;
  }
  return letters;
}
const musicVolume = .64;
class SceneMusic {
  constructor(context, onError) {
    this.ctx=context; this.onError=onError; this.cache=new Map();
    this.gain=context.createGain(); this.gain.connect(context.destination);
    this.key=''; this.offset=0; this.source=null; this.playing=false; this.ticket=0;
  }
  buffer(key) {
    if(!this.cache.has(key)){
      const task=fetch('/art/'+encodeURIComponent(key)).then(res=>{
        if(!res.ok)throw Error('音乐文件无法读取');
        return res.arrayBuffer();
      }).then(bytes=>this.ctx.decodeAudioData(bytes)).catch(err=>{this.cache.delete(key);throw err;});
      this.cache.set(key,task);
    }
    return this.cache.get(key);
  }
  async update(key,playing,audible) {
    this.gain.gain.setTargetAtTime(audible?musicVolume:0,this.ctx.currentTime,.012);
    if(key===this.key && playing===this.playing)return;
    const ticket=++this.ticket;
    if(this.source){
      this.offset+=this.ctx.currentTime-this.started;
      this.source.stop();this.source.disconnect();this.source=null;
    }
    if(key!==this.key)this.offset=0;
    this.key=key;this.playing=playing;
    if(!key||!playing)return;
    try{
      const buffer=await this.buffer(key);
      if(ticket!==this.ticket)return;
      const source=this.ctx.createBufferSource();
      source.buffer=buffer;source.loop=true;source.connect(this.gain);
      this.started=this.ctx.currentTime;source.start(0,this.offset%buffer.duration);
      this.source=source;
    }catch(error){if(ticket===this.ticket){this.playing=false;this.onError(error);}}
  }
}
if(typeof module!=='undefined')module.exports={soundClip,dialogueTrack,musicVolume};
