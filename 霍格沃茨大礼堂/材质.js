/* All patterns are drawn locally. The model uses no photographic backgrounds. */
'use strict';
function hallSurfaces(T) {
  let seed = 1077;
  function random() { seed = (Math.imul(1664525, seed) + 1013904223) >>> 0; return seed / 4294967296; }
  function surface(width, height, draw) {
    const c = document.createElement('canvas'); c.width = width; c.height = height;
    draw(c.getContext('2d'), width, height);
    const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 4;
    return tex;
  }
  function noise(g,w,h,base,range) {
    const im = g.createImageData(w,h);
    for (let i=0;i<im.data.length;i+=4) {
      const value = base + random()*range;
      im.data[i]=im.data[i+1]=im.data[i+2]=value; im.data[i+3]=255;
    }
    g.putImageData(im,0,0);
  }
  const paper = surface(144,144,(g,w,h)=>noise(g,w,h,225,30));
  const stone = surface(256,128,(g,w,h)=>{
    noise(g,w,h,211,42);
    for(let i=0;i<38;i++){
      const x=random()*w,y=random()*h,r=8+random()*55;
      const a=g.createRadialGradient(x,y,0,x,y,r);
      a.addColorStop(0,'rgba(107,92,73,.14)');a.addColorStop(1,'rgba(116,103,80,0)');
      g.fillStyle=a;g.fillRect(0,0,w,h);
    }
    g.fillStyle='rgba(66,49,35,.13)';g.fillRect(0,h-2,w,2);
    g.fillStyle='rgba(255,249,216,.4)';g.fillRect(0,0,w,2);
  });
  const wood = surface(128,512,(g,w,h)=>{
    noise(g,w,h,205,46);
    for(let i=0;i<290;i++) {
      const x=random()*w,y=random()*h;
      g.strokeStyle=i%4?'rgba(88,58,40,.20)':'rgba(255,242,201,.42)';g.lineWidth=random()*1.2+.3;
      g.beginPath();g.moveTo(x,y);g.bezierCurveTo(x+3,y+33,x-3,y+69,x+.5,y+117);g.stroke();
    }
    for(let i=0;i<6;i++){const x=random()*w,y=random()*h;g.strokeStyle='rgba(119,82,53,.23)';for(let k=1;k<=3;k++){g.beginPath();g.ellipse(x,y,1+k*1.6,5+k*5,.05,0,Math.PI*2);g.stroke();}}
  });
  const glass = surface(256,650,(g,w,h)=>{
    const bg=g.createLinearGradient(0,0,0,h);bg.addColorStop(0,'#7797ac');bg.addColorStop(.47,'#ccd8d2');bg.addColorStop(.72,'#e7d9ae');bg.addColorStop(1,'#91a399');
    g.fillStyle=bg;g.fillRect(0,0,w,h);
    const dx=8,dy=13;
    for(let j=-1;j<h/dy+2;j++)for(let i=-1;i<w/dx/2+2;i++){
      const x=(i*2+(j%2))*dx,y=j*dy;
      g.beginPath();g.moveTo(x,y-dy);g.lineTo(x+dx,y);g.lineTo(x,y+dy);g.lineTo(x-dx,y);g.closePath();
      g.fillStyle=['rgba(250,227,154,.19)','rgba(102,148,160,.20)','rgba(203,229,215,.31)','rgba(254,245,199,.26)'][Math.floor(random()*4)];g.fill();
      g.strokeStyle='rgba(54,69,66,.70)';g.lineWidth=1.05;g.stroke();
    }
  });
  const sky = surface(1024,512,(g,w,h)=>{
    const bg=g.createLinearGradient(0,0,0,h);bg.addColorStop(0,'#152438');bg.addColorStop(.50,'#31465a');bg.addColorStop(1,'#546777');g.fillStyle=bg;g.fillRect(0,0,w,h);
    const hash=(x,y)=>{const n=Math.sin(x*127.1+y*311.7)*43758.5453;return n-Math.floor(n);};
    function cloud(x,y){let i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j;u=u*u*(3-2*u);v=v*v*(3-2*v);return (1-v)*((1-u)*hash(i,j)+u*hash(i+1,j))+v*((1-u)*hash(i,j+1)+u*hash(i+1,j+1));}
    const rgba=g.getImageData(0,0,w,h);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){const n=cloud(x/140,y/48)*.57+cloud(x/51,y/19)*.28+cloud(x/17,y/8)*.15;
      const f=Math.max(0,n-.39)*1.15,idx=4*(y*w+x);for(let c=0;c<3;c++)rgba.data[idx+c]+=f*[111,98,95][c];}
    g.putImageData(rgba,0,0);
    for(let i=0;i<440;i++){g.fillStyle='rgba(255,237,201,'+(.21+random()*.54)+')';const r=.55+random()*.8;g.beginPath();g.arc(random()*w,random()*h,r,0,Math.PI*2);g.fill();}
  });
  const halo=surface(64,64,(g)=>{
    const grad=g.createRadialGradient(32,32,0,32,32,32);
    for(const [p,c] of [[0,'rgba(255,248,208,.98)'],[.12,'rgba(255,218,143,.9)'],[.28,'rgba(255,177,78,.43)'],[.6,'rgba(255,163,60,.1)'],[1,'rgba(255,149,55,0)']])grad.addColorStop(p,c);
    g.fillStyle=grad;g.fillRect(0,0,64,64);
  });
  const standard=(map,roughness=.9,extra={})=>new T.MeshStandardMaterial({color:0xffffff,map,roughness,flatShading:true,...extra});
  const basic=(map,extra={})=>new T.MeshBasicMaterial({map,side:T.DoubleSide,...extra});
  return {random,mats:{stone:standard(stone),wood:standard(wood),paper:standard(paper),metal:standard(paper,.44,{metalness:.28}),glass:basic(glass),sky:basic(sky),hot:basic(null),silk:standard(paper,.83,{side:T.DoubleSide})},halo};
}
