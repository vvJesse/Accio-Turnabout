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
      case 'door':value=(slow*.85+wave(118)*.22)*burst(.01,32)+(wave(177+40*t)*.13+slow*.13)*burst(.14,7)+(wave(74)*.54+slow*.75)*burst(.46,15);break;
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
function dialogueTrack(cue,text){
  if(cue.kind!=='speech'&&cue.kind!=='thought')return [];
  const letters=[];let at=40,lastSound=-Infinity;
  for(const char of Array.from(text)){
    const punctuation=/[\p{P}\p{Z}\s]/u.test(char);
    const beep=!punctuation&&at-lastSound>=92;
    if(beep)lastSound=at;
    letters.push({at,char,sound:beep?(cue.kind==='speech'?'voice':'inner'):''});
    at+=/[。！？!?…]/u.test(char)?160:/[，、；：,;:]/u.test(char)?105:48;
  }
  return letters;
}
if(typeof module!=='undefined')module.exports={soundClip,dialogueTrack};
