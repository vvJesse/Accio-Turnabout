'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {webcrypto}=require('node:crypto');

function fixture(){
  const scene={id:'scene',title:'Scene',fixed:true,pov:'A',onStage:'',cues:[
    {id:'entry',kind:'action',text:'Enter',speaker:'',onStage:'actor'},
    {id:'show',kind:'speech',speaker:'B',text:'Show',evidence:'photo'},
    {id:'reply',kind:'thought',speaker:'A',text:'Reply'},
    {id:'close',kind:'action',speaker:'',text:'Close',evidence:''}
  ]};
  const context=vm.createContext({kinds:{action:'动作',speech:'对白',thought:'心声'},
    state:{scenes:[scene],notes:[]},scriptSettings:()=>'',crypto:webcrypto,structuredClone});
  for(const file of ['stage.js','script.js']){
    vm.runInContext(fs.readFileSync(path.join(__dirname,file),'utf8'),context);
  }
  const stage=vm.runInContext('new PaperStage({getContext(){return null;}},{actor:{role:"actor",label:"B"}})',context);
  return {scene,stage,md:context.editableScript,read:context.readScript};
}

test('inserting a POV turn keeps the partner and exhibit until an explicit change',()=>{
  const {scene,stage}=fixture();
  const inserted={id:'new',kind:'speech',speaker:'A',text:'New'};
  scene.cues.splice(2,0,inserted);
  assert.equal(stage.portrait(scene,inserted),'actor');
  assert.equal(stage.setting(scene,inserted,'evidence'),'photo');
  scene.cues.splice(2,1);
  assert.equal(stage.setting(scene,scene.cues.at(-1),'evidence'),'');
  assert.equal(stage.portrait(scene,scene.cues.at(-1)),'actor');
  scene.cues.at(-1).onStage='';
  assert.equal(stage.portrait(scene,scene.cues.at(-1)),'');
});

test('Markdown reordering preserves stable identities, staging and separate comments',()=>{
  const {scene,md,read}=fixture();
  const chunks=md(scene).split(/^## /m);
  [chunks[2],chunks[3]]=[chunks[3],chunks[2]];
  chunks[3]=chunks[3].replace('\nShow\n','\nEdited\ncomment: Review image\n');
  const result=read(chunks.join('## '),scene);
  assert.equal(result.rows[1].id,'reply');
  assert.equal(result.rows[2].id,'show');
  assert.equal(result.rows[2].evidence,'photo');
  assert.equal(result.rows[2].text,'Edited');
  assert.equal(result.notes[0].cue,'show');
  const previous=md(scene);
  scene.cues[0].text='Changed elsewhere';
  assert.throws(()=>read(previous,scene),/已修改/);
});
