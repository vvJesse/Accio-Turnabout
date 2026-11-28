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
  nursery() {
    const g=this.g;this.block(0,0,1280,720,'#52675e');this.block(0,385,1280,335,'#86694e');
    for(let x=0;x<1280;x+=125)this.block(x,384,4,340,'#765b46');
    this.block(0,370,1280,19,'#3c5046');this.block(45,35,360,300,'#a17d54');this.block(58,46,333,274,'#354f68');
    this.oval(318,100,26,26,'#eadbb3');this.polygon([[60,242],[145,160],[229,216],[302,168],[389,201],[389,318],[60,318]],'#344c50');
    this.block(217,44,9,277,'#a88657');this.block(56,176,334,8,'#a88657');
    this.polygon([[0,0],[145,0],[115,122],[75,258],[65,345],[26,356]],'#697e79');
    for(let j=0;j<3;j++){this.block(820,134+j*94,386,13,'#453f33');for(let i=0;i<10;i++){const h=33+(i*17+j*11)%37;this.block(830+i*28,134+j*94-h,19,h,['#a38b5d','#546862','#8b745f'][i%3]);}}
    this.polygon([[163,493],[1000,414],[1217,525],[318,656]],'#bd9266');this.polygon([[318,656],[1217,525],[1208,572],[321,715]],'#75533e');
    this.oval(685,504,196,53,'#48584e');this.oval(681,494,184,48,'#b3a082');
    for(let i=0;i<4;i++)this.polygon([[515+i*48,500],[540+i*48,522],[590+i*44,510],[550+i*47,513]],'#95866d');
    const warm=g.createRadialGradient(526,350,20,526,350,580);warm.addColorStop(0,'#ffce833b');warm.addColorStop(1,'#e9b97600');g.fillStyle=warm;g.fillRect(0,0,1280,720);
    this.block(447,341,7,98,'#9d7955');this.polygon([[415,349],[438,281],[465,280],[488,348]],'#eed597');this.oval(450,442,25,6,'#79634c');
  }
  background(img, key) {
    if (!img) {this.nursery();return;}
    const [cx,cy,cw,ch]=this.assets[key].crop||[0,0,1,1];
    let x=img.width*cx,y=img.height*cy,w=img.width*cw,h=img.height*ch;
    const ar=1280/720;
    if(w/h>ar){const target=h*ar;x+=(w-target)/2;w=target;}else{const target=w/ar;y+=(h-target)/2;h=target;}
    this.g.drawImage(img,x+.5,y+.5,w-1,h-1,0,0,1280,720);
  }
  actor(img,id,cx,active,solo,muted,close) {
    if(!img)return;
    const g=this.g;
    const h=(id==='nick'?576:704)*(solo?1.05:1)*(active?1.035:1)*(close?1.19:1);
    const w=h*img.width/img.height,top=(id==='nick'?99:66)+(active?-4:5);
    g.save();if(muted)g.filter='saturate(.78) brightness(.90)';g.shadowColor='#221c263a';g.shadowBlur=6;g.shadowOffsetX=3;g.drawImage(img,cx-w/2,top,w,h);g.restore();
  }
  desk() {
    this.polygon([[0,538],[168,505],[422,555],[381,636],[0,687]],'#916140');
    this.polygon([[0,546],[168,514],[400,557],[358,610],[0,652]],'#b3875e');
    for(let i=0;i<3;i++)this.polygon([[29+i*4,558-i*3],[141+i*6,538-i*2],[201+i*4,551-i],[83+i*4,576-i]],['#c4ac81','#d3c3a0','#f1dfb8'][i]);
    for(let i=0;i<4;i++)this.polygon([[74+i*8,552+i],[128+i*9,543+i],[130+i*9,545+i],[75+i*8,554+i]],'#9e9a83');
  }
  prop(key,img,bg) {
    const g=this.g;g.save();
    if(key==='egg'&&img){const nursery=bg==='nursery'; const w=nursery?285:370;
      if(!nursery)this.polygon([[410,720],[432,582],[511,485],[638,481],[738,550],[849,720]],'#b7a288');
      g.drawImage(img,nursery?535:440,nursery?254:309,w,w*img.height/img.width);
    } else if(key==='phone'||key==='monitor'||key==='bottle'||key==='paper'||key==='letter'||key==='menu'||key==='note'){
      const x=key==='monitor'?190:677,y=key==='monitor'?430:403; g.translate(x,y);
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
  async draw(scene,cue) {
    const stamp=++this.ticket, key=cue.background||scene.background;
    const cast=cue.cast||scene.cast, prop=cue.prop;
    const sources=await Promise.all([key,...cast,prop].map(k=>this.image(k)));
    if(stamp!==this.ticket)return;
    const g=this.g;g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,1280,720);this.background(sources[0],key);
    if(cue.look==='dusk'){g.fillStyle='#4e405143';g.fillRect(0,0,1280,720);}
    if(cue.look==='memory'){g.fillStyle='#d2bc8a60';g.fillRect(0,0,1280,720);}
    const positions=cast.length===1?[cue.shot==='left'?340:cue.shot==='prop'?855:cue.shot==='near'?650:740]:[335,886];
    cast.forEach((id,i)=>{const speaking=cue.kind==='speech',active=speaking&&this.assets[id]?.label===cue.speaker;
      this.actor(sources[i+1],id,positions[i],active,cast.length===1,speaking&&!active,cue.shot==='near');});
    if(cue.shot==='arrival'){
      g.save();g.translate(330,140);
      this.block(8,164,470,130,'#722e28');this.oval(472,228,61,72,'#602e28');
      this.oval(489,219,44,53,'#303b3a');this.oval(489,219,24,28,'#48504a');
      this.block(437,136,33,47,'#303b37');this.block(430,130,48,10,'#283531');
      this.polygon([[-140,154],[-113,112],[23,106],[31,260],[-135,270]],'#873b32');this.block(-96,130,70,60,'#a7bcc0');
      for(const x of [-82,27,113,199,285,371]){this.oval(x,291,34,35,'#302f2c');this.oval(x,291,24,25,'#8e6452');}
      g.restore();
    }
    if(key==='office')this.desk();
    if(prop)this.prop(prop,sources.at(-1),key);
    const grad=g.createLinearGradient(0,434,0,720);grad.addColorStop(0,'#11242800');grad.addColorStop(1,'#1124285c');g.fillStyle=grad;g.fillRect(0,434,1280,286);
  }
}
