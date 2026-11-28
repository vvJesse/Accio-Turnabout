'use strict';
function soundClip(kind,rate=24000) {
  const duration={door:.77,paper:.34,tap:.12,whistle:.65,chime:.58,message:.39,breath:.36}[kind]||0;
  const samples=new Float32Array(Math.ceil(rate*duration));
  let seed=72,slow=0;
  for(let i=0;i<samples.length;i++){
    const t=i/rate;seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const noise=seed/2147483648-1;slow=.82*slow+.18*noise;
    const burst=(start,decay)=>t<start?0:Math.exp(-(t-start)*decay)*Math.min(1,(t-start)*900);
    const wave=f=>Math.sin(2*Math.PI*f*t);
    let value;
    switch(kind){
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
if(typeof module!=='undefined')module.exports={soundClip};
