'use strict';
window.hallExperiment={
  assetFile:'人物数据.js',
  storageKey:'hogwarts-reader-photo-1',initial:'subject',prepare:placeReader,
  place(model,hall){model.position.set(.025,0,13.095);model.rotation.y=-2.52;hall.tables[1].add(model);},
  presets:{
    subject:{eye:[-.93,1.50,14.77],aim:[-1.97,1.23,13.14],fov:33,trackTable:1},
    profile:{eye:[.60,1.31,13.33],aim:[-2.03,.87,13.13],fov:39,trackTable:1},
    opposite:{eye:[-3.70,1.55,11.87],aim:[-2.03,1.12,13.13],fov:35,trackTable:1},
    above:{eye:[-2.02,4.8,13.10],aim:[-2.02,0,13.051],fov:34,trackTable:1},
    entry:{eye:[.30,2.12,17.87],aim:[-1.13,2.20,5.55],fov:58}
  }
};
