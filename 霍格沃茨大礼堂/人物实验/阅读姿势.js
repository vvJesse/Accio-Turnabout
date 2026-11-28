'use strict';
async function placeReader(T) {
  const compressed=Uint8Array.from(atob(SCHOOL_MODEL),c=>c.charCodeAt(0));
  const stream=new Blob([compressed]).stream().pipeThrough(new DecompressionStream('gzip'));
  const data=await new Response(stream).arrayBuffer();
  const {scene:body}=await new T.GLTFLoader().parseAsync(data,'');
  const result=new T.Group();result.name='桌边读书';result.add(body);
  const bones=Object.fromEntries(Object.entries(HUMANOID).map(([key,name])=>[key,body.getObjectByName(name)]));
  const vec=(x,y,z)=>new T.Vector3(x,y,z),pos=n=>n.getWorldPosition(vec(0,0,0));
  function rotate(name,x,y,z){const n=bones[name];n.quaternion.multiply(new T.Quaternion().setFromEuler(Object.assign(n.rotation.clone(),{x,y,z})));n.updateWorldMatrix(true,true);}
  function aim(bone,child,target){
    const start=pos(bone),direction=pos(child).sub(start).normalize(),wanted=target.clone().sub(start).normalize();
    const q=bone.getWorldQuaternion(new T.Quaternion()).premultiply(new T.Quaternion().setFromUnitVectors(direction,wanted));
    bone.quaternion.copy(bone.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(q));bone.updateWorldMatrix(true,true);
  }
  function poseArm(side,handTarget,pole){
    const upper=bones[side+'UpperArm'],lower=bones[side+'LowerArm'],hand=bones[side+'Hand'],shoulder=pos(upper);
    const a=shoulder.distanceTo(pos(lower)),b=pos(lower).distanceTo(pos(hand)),direction=handTarget.clone().sub(shoulder);
    const dist=Math.min(direction.length(),a+b-.0001);direction.normalize();
    const lateral=pole.clone().sub(shoulder);lateral.addScaledVector(direction,-lateral.dot(direction)).normalize();
    const along=(a*a-b*b+dist*dist)/(2*dist);
    const elbow=shoulder.clone().addScaledVector(direction,along).addScaledVector(lateral,Math.sqrt(Math.max(0,a*a-along*along)));
    aim(upper,lower,elbow);aim(lower,hand,handTarget);
    const sign=side==='left'?-1:1;
    const x=vec(-sign*.64,.37,-.67).normalize().multiplyScalar(sign);
    const y=vec(sign*.72,-.30,-.62).normalize();const z=x.clone().cross(y).normalize();y.copy(z).cross(x).normalize();
    const wrist=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,z));
    hand.quaternion.copy(hand.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(wrist));
    for(const [finger,curl] of [['Index',.10],['Middle',.17],['Ring',.22],['Little',.27]]) {
      rotate(side+finger+'Proximal',0,0,-sign*curl);rotate(side+finger+'Intermediate',0,0,-sign*curl*.75);
    }
    hand.updateWorldMatrix(true,true);
  }
  // Body weight stays on the right leg. The sternum, neck and eyes each contribute to the reading angle.
  rotate('spine',-.040,.034,-.013);rotate('chest',-.095,-.047,.019);rotate('neck',-.14,.042,.006);rotate('head',-.26,-.019,-.035);
  rotate('leftEye',-.12,.018,0);rotate('rightEye',-.12,-.018,0);
  rotate('leftUpperLeg',-.105,0,-.045);rotate('leftLowerLeg',.12,0,0);rotate('leftFoot',-.015,-.045,.044);
  rotate('rightUpperLeg',.016,0,.064);rotate('rightFoot',-.016,.039,-.061);
  poseArm('left',vec(-.166,1.046,-.200),vec(-.281,1.044,.001));
  poseArm('right',vec(.170,1.069,-.217),vec(.262,1.027,.005));
  const surfaces=new Map();
  body.traverse(m=>{
    if(!m.isMesh)return;
    const src=m.material;let dst=surfaces.get(src);
    if(!dst){
      const hair=/HAIR/i.test(src.name),skin=/SKIN|FACE|EYE/i.test(src.name),decal=/Eyeline|Eyelash|Brow|Highlight|Extra/i.test(src.name);
      const emit=skin?.18:hair?.13:.075;
      dst=new T.MeshStandardMaterial({name:src.name,color:src.color,map:src.map,roughness:hair?.86:.95,
        emissive:src.color,emissiveMap:src.map,emissiveIntensity:emit,side:src.side,alphaTest:src.alphaTest||((decal||hair)?.09:0),
        transparent:decal,depthWrite:!decal});
      if(/HairBack/.test(src.name))dst.alphaTest=.25;surfaces.set(src,dst);
    }
    m.material=dst;m.receiveShadow=!/FaceEyeline|FaceEyelash|EyeHighlight|FaceBrow/.test(dst.name);
    m.castShadow=!dst.transparent;m.frustumCulled=false;
    if(m.morphTargetInfluences&&m.name.toLowerCase().includes('face'))m.morphTargetInfluences[1]=.13;
  });
  body.updateWorldMatrix(true,true);
  // Place the lowest sole on the same stone surface used by the hall renderer.
  let lowest=Infinity;body.traverse(m=>{if(!m.isSkinnedMesh||!/Shoes/i.test(m.material.name))return;
    const p=vec(0,0,0);for(let i=0;i<m.geometry.attributes.position.count;i++){
      m.getVertexPosition(i,p);p.applyMatrix4(m.matrixWorld);lowest=Math.min(lowest,p.y);
    }});
  if(Number.isFinite(lowest))body.position.y=.003-lowest;
  function book(){
    const g=new T.Group(),mat=color=>new T.MeshStandardMaterial({color,roughness:.90});
    const leather=mat('#683e32'),binding=mat('#a17b4f'),pages=mat('#ecdfc4'),ink=mat('#867764'),gold=mat('#c5a471');
    function slab(parent,size,center,surface){const m=new T.Mesh(new T.BoxGeometry(...size),surface);m.position.set(...center);m.castShadow=m.receiveShadow=true;parent.add(m);return m;}
    for(const sign of [-1,1]){
      const leaf=new T.Group();leaf.rotation.y=sign*.24;g.add(leaf);
      slab(leaf,[.148,.193,.006],[sign*.074,0,-.006],leather);
      slab(leaf,[.143,.186,.010],[sign*.071,0,.002],pages);
      for(const y of [-.070,.070])slab(leaf,[.115,.0015,.0007],[sign*.073,y,-.0095],gold);
      for(const x of [.019,.128])slab(leaf,[.0015,.14,.0007],[sign*x,0,-.0095],gold);
      for(let l=0;l<12;l++){const len=.101-(l%4)*.006;slab(leaf,[len,.0011,.0007],[sign*(.018+len/2),.064-l*.010,.0077],ink);}
    }
    slab(g,[.012,.197,.012],[0,0,-.005],binding);g.position.set(.002,1.084+body.position.y,-.263);g.rotation.set(-.72,.045,-.048);return g;
  }
  result.add(book());return result;
}
