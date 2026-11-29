'use strict';
class PaperStage {
  constructor(canvas, assets) {
    this.g = canvas.getContext('2d');
    this.assets = assets;
    this.images = new Map();
    this.ticket = 0;
  }
  image(key) {
    if (!this.assets[key]?.file) return Promise.resolve(null);
    if (!this.images.has(key)) {
      const img = new Image();
      img.src = '/art/' + encodeURIComponent(key);
      this.images.set(key, img.decode().then(() => img).catch(e => { this.images.delete(key); throw e; }));
    }
    return this.images.get(key);
  }
  polygon(points, fill, edge) {
    const g=this.g;g.beginPath();points.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();g.fillStyle=fill;g.fill();
    if(edge){g.strokeStyle=edge;g.lineWidth=2;g.stroke();}
  }
  oval(x,y,rx,ry,color) {
    const g=this.g;g.fillStyle=color;g.beginPath();g.ellipse(x,y,rx,ry,0,0,Math.PI*2);g.fill();
  }
  block(x,y,w,h,fill){const g=this.g;g.fillStyle=fill;g.fillRect(x,y,w,h);}
  background(img,key) {
    const [cx,cy,cw,ch]=this.assets[key].crop||[0,0,1,1];
    let x=img.width*cx,y=img.height*cy,w=img.width*cw,h=img.height*ch;
    const ar=1280/720;
    if(w/h>ar){const target=h*ar;x+=(w-target)/2;w=target;}else{const target=w/ar;y+=(h-target)/2;h=target;}
    this.g.drawImage(img,x+.5,y+.5,w-1,h-1,0,0,1280,720);
  }
  actorKey(speaker) {
    return Object.keys(this.assets).find(key=>{
      const a=this.assets[key];
      return a.role==='actor' && !a.variantOf && a.label===speaker;
    });
  }
  setting(scene,cue,key,fallback=''){
    let value=scene[key];
    for(const row of scene.cues){
      if(row[key]!=null)value=row[key];
      if(row.id===cue.id)break;
    }
    return value??fallback;
  }
  partner(scene,cue) {
    const explicit=this.setting(scene,cue,'onStage',null);
    if(explicit!==null||scene.fixed)return explicit||'';
    // Older scenes only identify the partner by their first spoken line.
    let actor='',location;
    for(const row of scene.cues){
      const room=this.roomKey(scene,row);
      if(room!==location){actor='';location=room;}
      if(row.kind==='speech'&&row.speaker!==scene.pov)actor=this.actorKey(row.speaker)||actor;
      if(row.id===cue.id)break;
    }
    return actor;
  }
  portraitLook(scene,cue,base,includeCue=true) {
    const looks=this.assets[base].looks;
    let current=looks.initial;
    for(const row of scene.cues){
      if(!includeCue&&row.id===cue.id)break;
      const selected=row.portraitLooks?.[base];
      if(Object.hasOwn(looks.options,selected))current=selected;
      if(row.id===cue.id)break;
    }
    return current;
  }
  portrait(scene,cue) {
    if(cue.kind==='animation'||cue.portraitKey==='none')return '';
    const base=this.partner(scene,cue);
    const actor=this.assets[base];
    if(!actor || actor.role!=='actor'||this.assets[actor.variantOf||base]?.label===scene.pov)return '';
    const root=actor.variantOf||base;
    const variant=this.assets[cue.portraitKey];
    if(this.assets[root]?.looks){
      const look=this.portraitLook(scene,cue,root);
      const expression=(variant?.variantOf===root?variant:actor).expression||'';
      const matching=Object.entries(this.assets).filter(([key,a])=>(key===root||a.variantOf===root)&&a.look===look);
      return (matching.find(([,a])=>(a.expression||'')===expression)||matching.find(([,a])=>!a.expression))?.[0]||root;
    }
    return variant?.role==='actor'&&variant.variantOf===(actor.variantOf||base)?cue.portraitKey:base;
  }
  roomKey(scene,cue) {
    if(cue.kind==='animation'){
      const frames=this.assets[cue.clip]?.frames||[];
      const rooms=new Set(frames.map(f=>f.background).filter(Boolean));
      if(rooms.size===1)return [...rooms][0];
    }
    const key=cue.background||scene.background;
    return key==='station'&&cue.shot==='arrival'&&this.assets.platform?'platform':key;
  }
  visibleAssets(scene,cue) {
    const prop=(!scene.fixed||cue.kind==='record')&&this.assets[cue.prop]?.role==='prop'?cue.prop:'';
    return [...new Set([this.roomKey(scene,cue),this.portrait(scene,cue),prop,
      this.setting(scene,cue,'evidence'),cue.clip].filter(Boolean))];
  }
  evidence(key,img){
    const g=this.g,x=54,y=94,size=178;
    g.save();g.fillStyle='#f6edd7';g.fillRect(x,y,size,size);
    g.strokeStyle='#816d50';g.lineWidth=4;g.strokeRect(x+2,y+2,size-4,size-4);
    if(img){
      const scale=(size-20)/Math.max(img.width,img.height),w=img.width*scale,h=img.height*scale;
      g.drawImage(img,x+(size-w)/2,y+(size-h)/2,w,h);
    }else{
      g.translate(x+size/2,y+size/2);g.scale(.84,.84);g.translate(-640,-382);
      this.prop(key,null,'',{});
    }
    g.restore();
  }
  async loadAnimation(key,scene={}){
    const clip=this.assets[key];
    if(!clip?.frames?.length)throw Error('请选择动画素材');
    const pictures=await Promise.all(clip.frames.map(async f=>{
      if(!f.background)return this.image(f.image);
      const canvas=document.createElement('canvas');canvas.width=1280;canvas.height=720;
      const g=canvas.getContext('2d');
      const set=renderRoom(g,f.background,scene,{shot:f.shot,prop:f.prop},0,this.assets);
      if(!set)return this.image(f.image);
      const subject=await this.image(f.prop);
      if(subject&&set.anchor){
        const foot=set.project(set.anchor),head=set.project([set.anchor[0],set.anchor[1]+.49,set.anchor[2]]);
        if(foot&&head){
          const [x,y,w,h]=this.assets[f.prop].clipBounds||[0,0,subject.width,subject.height];
          const height=foot[1]-head[1],width=height*w/h;
          g.save();g.translate(foot[0],foot[1]);g.scale(width*.45,height*.09);
          const shade=g.createRadialGradient(0,0,0,0,0,1);
          shade.addColorStop(0,'rgba(68,47,28,.48)');shade.addColorStop(1,'rgba(68,47,28,0)');
          g.fillStyle=shade;g.fillRect(-1,-1,2,2);g.restore();
          g.drawImage(subject,x,y,w,h,foot[0]-width/2,foot[1]-height,width,height);
        }
      }
      return canvas;
    }));
    return {clip,pictures,duration:clip.frames.reduce((sum,f)=>sum+f.duration,0)};
  }
  animationFrame(animation,seconds){
    const {clip,pictures,duration}=animation;
    let i=0,t=Math.max(0,seconds);
    while(i<pictures.length-1&&t>=clip.frames[i].duration){t-=clip.frames[i].duration;i++;}
    const g=this.g,local=Math.min(1,t/clip.frames[i].duration);
    const draw=(img,z)=>g.drawImage(img,(1-z)*640,(1-z)*360,1280*z,720*z);
    g.save();draw(pictures[i],1+.025*local);
    if(t<.22&&i){g.globalAlpha=1-t/.22;draw(pictures[i-1],1.025);g.globalAlpha=1;}
    if(duration-seconds<.48){g.fillStyle='rgba(0,0,0,'+Math.min(1,Math.max(0,1-(duration-seconds)/.48))+')';g.fillRect(0,0,1280,720);}
    g.restore();
  }
  actor(img) {
    const h=730, w=h*img.width/img.height;
    this.g.drawImage(img,640-w/2,25,w,h);
  }
  prop(key,img,bg,cue) {
    const g=this.g;g.save();
    if(['bills','desk','clock','coins','wand','charm','sign'].includes(key)){
      g.translate(640,395);
      if(key==='bills'||key==='desk'){
        g.rotate(-.10);this.block(-192,-83,330,170,'#b99f79');this.block(-184,-90,330,168,'#f7eaca');
        this.block(-157,-62,74,8,'#747566');for(let j=0;j<5;j++){this.block(-158,-34+j*20,262,2,'#c5b393');this.block(30,-44+j*20,55-j*4,4,'#928a77');}
        g.translate(152,30);this.block(-39,-68,77,130,'#42564e');this.block(-31,-57,60,22,'#b2c0a4');
        for(let j=0;j<4;j++)for(let i=0;i<3;i++)this.block(-29+i*20,-24+j*18,14,11,'#d7d0b8');
      }else if(key==='sign'){
        g.rotate(-.04);this.block(-165,-56,330,105,'#433a2c');this.block(-158,-50,316,92,'#dfc292');
        g.font='600 44px "Songti SC",serif';g.textAlign='center';g.fillStyle='#3f4740';g.fillText(this.assets[key].caption||this.assets[key].label,0,11);
      }else if(key==='coins'){for(let i=0;i<4;i++){this.oval(i*25-40,0+(i%2)*12,27,12,'#95743c');this.oval(i*25-40,-4+(i%2)*12,25,10,'#dbc27d');}}
      else if(key==='wand'){this.polygon([[-210,52],[-183,30],[185,-58],[195,-55],[-173,46],[-202,62]],'#775032','#c19568');}
      else if(key==='charm'){g.lineWidth=5;g.strokeStyle='#594d43';g.beginPath();g.arc(0,-65,61,0,Math.PI);g.stroke();g.fillStyle='#77a87c';g.beginPath();g.moveTo(3,-18);g.bezierCurveTo(62,-30,62,39,-5,64);g.bezierCurveTo(19,25,-44,30,-22,-7);g.fill();this.oval(9,1,8,8,'#41594e');}
      else{this.oval(0,0,66,66,'#775c42');this.oval(0,0,60,60,'#eadbbb');g.strokeStyle='#3d4a43';g.lineWidth=5;g.beginPath();g.moveTo(-8,-37);g.lineTo(0,0);g.lineTo(27,16);g.stroke();}
    }else if(key==='egg'&&img){const nursery=bg==='nursery'; const w=nursery?285:370;
      if(!nursery)this.polygon([[410,720],[432,582],[511,485],[638,481],[738,550],[849,720]],'#b7a288');
      g.drawImage(img,nursery?535:440,nursery?254:309,w,w*img.height/img.width);
    } else if(key==='phone'||key==='monitor'||key==='bottle'||key==='paper'||key==='letter'||key==='menu'||key==='note'){
      const x=key==='monitor'?190:640,y=key==='monitor'?430:367; g.translate(x,y);if(cue.shot==='object')g.scale(1.9,1.9);
      if(key==='phone'){
        g.rotate(.115);this.polygon([[-46,-74],[39,-74],[44,-68],[44,76],[38,83],[-43,83],[-48,76],[-48,-68]],'#1c3538','#d3b98c');this.block(-41,-62,77,127,'#b2c8b9');
        this.block(-32,-47,56,23,'#e9eee0');this.block(-7,-15,37,18,'#789a8b');this.oval(-3,73,4,4,'#b8b29b');
      }else if(key==='monitor'){
        this.polygon([[-103,-51],[73,-61],[80,55],[-98,68]],'#253b3a');this.polygon([[-95,-43],[65,-52],[71,47],[-91,57]],'#a4bbb0');
        this.block(-21,62,10,25,'#515652');this.block(-55,85,83,7,'#4f5048');
      }else if(key==='bottle'){
        this.polygon([[-16,-50],[16,-50],[16,-27],[32,-11],[29,37],[-31,37],[-33,-12],[-16,-27]],'#aad1b5','#3e6554');this.block(-17,-56,34,12,'#9c7048');this.block(-22,2,44,20,'#eddfbd');
      }else {
        g.rotate(-.09);this.block(-67,-46,130,89,'#e8d7b7');this.block(-54,-34,100,5,'#6d7567');
        for(let i=0;i<5;i++)this.block(-54,-18+i*9,85+(i*11)%20,2,'#a69d85');
      }
    }else if(img){g.fillStyle='#e6d6b0';g.fillRect(536,260,155,218);g.drawImage(img,545,268,136,201);}
    g.restore();
  }
  async draw(scene,cue,view='cue',millis=850) {
    const index=scene.cues.indexOf(cue);
    const inspect=view!=='cue';
    const actorKey=inspect?'':this.portrait(scene,cue);
    const shown=inspect?'':this.setting(scene,cue,'evidence');
    const swing=!inspect&&cue.kind==='action'&&(cue.doorOpen||cue.sfx==='door')&&(cue.background||scene.background)==='office';
    const before=index>0&&swing?this.portrait(scene,scene.cues[index-1]):scene.onStage;
    const key=this.roomKey(scene,cue);
    if(scene.fixed)cue={...cue,prop:'',shot:cue.kind==='action'&&cue.shot==='window'?'window':'',effect:'',look:''};
    if(shown&&shown===cue.prop&&cue.kind!=='record'){
      cue={...cue,prop:'',shot:cue.shot==='object'?'':cue.shot};
    }
    if(inspect)cue={...cue,kind:'action',shot:view,effect:'',survey:true};
    const stamp=++this.ticket;
    const portrait=this.useDraft && this.assets[actorKey]?.preview || actorKey;
    const prop=this.assets[cue.prop]?.role==='prop' ? cue.prop : '';
    const g=this.g;
    const prev=swing&&this.assets[before]?.label!==scene.pov&&(this.useDraft&&this.assets[before]?.preview||before);
    const [background,actor,object,card,priorActor]=await Promise.all([key,portrait,prop,shown,prev].map(k=>this.image(k)));
    if(stamp!==this.ticket)return;
    const drawFrame=(open,figure)=>{
      g.clearRect(0,0,1280,720);
      this.roomView=renderRoom(g,key,scene,cue,open,this.assets);
      if(!this.roomView && background)this.background(background,key);
      if(cue.look==='dusk'){g.fillStyle='#4e405143';g.fillRect(0,0,1280,720);}
      if(cue.look==='memory'){g.fillStyle='#d2bc8a60';g.fillRect(0,0,1280,720);}
      if(figure)this.actor(figure);
      const set=this.roomView;
      if(prop&&!set?.hasProp&&(!set||set.anchor)){
        g.save();
        if(set){
          const foot=set.project(set.anchor);
          if(foot){
            const scale=Math.min(1.55,Math.max(.35,set.lens/(foot[2]*340)));
            g.translate(foot[0],foot[1]);g.scale(scale,scale);g.translate(-640,-412);
          }
        }
        this.prop(prop,object,key,cue);g.restore();
      }
      if(cue.effect==='crack')this.polygon([[635,352],[621,386],[637,383],[619,420],[629,388],[613,395]],'#453938');
      if(cue.effect==='glow'){const light=g.createRadialGradient(661,410,0,661,410,124);light.addColorStop(0,'#ffe7a2bb');light.addColorStop(1,'#ffe7a200');g.fillStyle=light;g.fillRect(535,285,250,250);}


      const grad=g.createLinearGradient(0,434,0,720);grad.addColorStop(0,'#11242800');grad.addColorStop(1,'#1124285c');g.fillStyle=grad;g.fillRect(0,434,1280,286);
      if(!inspect&&prop&&set&&!set.anchor&&cue.kind!=='record'&&!shown)this.evidence(prop,object);
      if(shown)this.evidence(shown,card);
    };
    if(!swing){drawFrame(0,actor);return;}
    let lastStep=-1,lastEntered;
    return elapsed=>{
      if(stamp!==this.ticket)return;
      const t=elapsed/Math.max(1,Math.min(850,millis));
      const u=Math.max(0,Math.min(1,t/.4,(.82-t)/.30));
      const step=Math.round(16*u*u*(3-2*u)),entered=t>=.48;
      if(step===lastStep&&entered===lastEntered)return;
      lastStep=step;lastEntered=entered;drawFrame(step/16,entered?actor:priorActor);
    };
  }
}
