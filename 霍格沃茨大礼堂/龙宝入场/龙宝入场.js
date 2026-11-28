'use strict';

async function loadLongbao(T) {
  const compressed = Uint8Array.from(atob(LONGBAO_MODEL_GZ), c => c.charCodeAt(0));
  const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream('gzip'));
  const data = await new Response(stream).arrayBuffer();
  const {scene: person} = await new T.GLTFLoader().parseAsync(data, '');
  person.traverse(node => {
    if (!node.isMesh) return;
    node.castShadow = true;
    node.receiveShadow = true;
    const paper = node.material;
    paper.emissiveMap = paper.map;
    paper.emissive.setRGB(.33, .31, .30);
    paper.color.setRGB(.80, .82, .85);
  });
  return person;
}

window.hallExperiment = {
  assetFile: '模型数据.js',
  storageKey: 'great-hall-longbao-bangs-v1',
  initial: 'subject',
  prepare: loadLongbao,
  place(person, hall) {
    const T = window.Hall3D;
    person.position.set(.04, .005, 14.20);
    hall.tables[1].add(person);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 96;
    const ctx = canvas.getContext('2d');
    const shade = ctx.createRadialGradient(48, 48, 7, 48, 48, 46);
    shade.addColorStop(0, 'rgba(51,37,29,.48)');
    shade.addColorStop(.55, 'rgba(51,37,29,.23)');
    shade.addColorStop(1, 'rgba(51,37,29,0)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, 96, 96);
    const contact = new T.Mesh(new T.PlaneGeometry(.66, .44), new T.MeshBasicMaterial({
      map: new T.CanvasTexture(canvas), transparent: true, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -1
    }));
    contact.rotation.x = -Math.PI / 2;
    contact.position.set(.04, .006, 14.20);
    hall.tables[1].add(contact);
  },
  presets: {
    subject: {eye: [-1.92, 1.54, 16.17], aim: [-1.99, 1.33, 14.25], fov: 28, trackTable: 1},
    oblique: {eye: [-.60, 1.54, 15.62], aim: [-1.99, 1.33, 14.25], fov: 28, trackTable: 1},
    profile: {eye: [.88, 1.30, 14.26], aim: [-1.99, .87, 14.25], fov: 38, trackTable: 1},
    opposite: {eye: [-2.10, 1.55, 12.05], aim: [-1.99, 1.16, 14.25], fov: 34, trackTable: 1},
    above: {eye: [-1.99, 4.80, 14.31], aim: [-1.99, 0, 14.25], fov: 31, trackTable: 1},
    entry: {eye: [.32, 2.18, 18.80], aim: [-1.12, 2.18, 5.55], fov: 54}
  }
};
