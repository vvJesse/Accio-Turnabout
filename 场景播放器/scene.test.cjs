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
  const context=vm.createContext({kinds:{action:'动作',speech:'对白',thought:'心声',reading:'阅读'},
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

test('legacy dialogue keeps the partner available for a variant on a POV or action cue',()=>{
  const {scene,stage}=fixture();
  delete scene.fixed;delete scene.onStage;delete scene.cues[0].onStage;
  stage.assets.smile={role:'actor',variantOf:'actor'};
  assert.equal(stage.portrait(scene,scene.cues[0]),'');
  assert.equal(stage.portrait(scene,scene.cues[1]),'actor');
  scene.cues[2].portraitKey='smile';
  assert.equal(stage.portrait(scene,scene.cues[2]),'smile');
  assert.equal(stage.portrait(scene,scene.cues[3]),'actor');
  scene.cues[3].background='another-room';
  assert.equal(stage.portrait(scene,scene.cues[3]),'');
  scene.cues[1].onStage='';
  assert.equal(stage.portrait(scene,scene.cues[2]),'');
});

test('a look follows the on-stage character while each cue keeps its own expression',()=>{
  const {scene,stage}=fixture();
  Object.assign(stage.assets.actor,{look:'first',looks:{initial:'first',options:{first:'A',second:'B'}}});
  stage.assets.alt={role:'actor',variantOf:'actor',look:'second'};
  stage.assets.smileA={role:'actor',variantOf:'actor',look:'first',expression:'smile'};
  stage.assets.smileB={role:'actor',variantOf:'actor',look:'second',expression:'smile'};
  const [first,second,third]=scene.cues;
  first.portraitLooks={actor:'second'};second.portraitKey='smileA';
  assert.equal(stage.portrait(scene,second),'smileB');
  assert.equal(stage.portrait(scene,third),'alt');
  second.portraitLooks={actor:'first'};
  assert.equal(stage.portrait(scene,second),'smileA');
  assert.equal(stage.portrait(scene,third),'actor');
  second.portraitKey='none';assert.equal(stage.portrait(scene,second),'');
});

test('adjustable reveal timing preserves punctuation pauses at fractional rates',()=>{
  const context=vm.createContext({});
  vm.runInContext(fs.readFileSync(path.join(__dirname,'sound.js'),'utf8'),context);
  for(const kind of ['speech','thought','reading','title']){
    const track=speed=>context.dialogueTrack({kind},'AB，CD',speed);
    assert.deepEqual(track(),track(5));
    for(const speed of [4,5,7.5]){
      const letters=track(speed);
      assert.ok(Math.abs(letters[1].at-letters[0].at-1000/speed)<1e-8);
      assert.ok(letters[3].at-letters[2].at>1000/speed);
      assert.equal(letters[2].sound,'');
      if(kind==='reading')assert.ok(letters.every(glyph=>!glyph.sound));
    }
  }
});

test('reading preserves the source, bracketed text, current partner and picture',()=>{
  const {scene,stage,md,read}=fixture();
  const cue=scene.cues[2];
  Object.assign(cue,{kind:'reading',speaker:'Document',text:'【Notice】'});
  assert.equal(stage.portrait(scene,cue),'actor');
  assert.equal(stage.setting(scene,cue,'evidence'),'photo');
  const draft=read(md(scene),scene);
  assert.deepEqual({...draft.rows[2]},cue);
  assert.equal(draft.notes.length,0);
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

test('authors can move or remove a legacy highlight through a Markdown round trip',()=>{
  const {scene,md,read}=fixture();
  const cue=scene.cues[1];cue.text='One One';cue.highlight='One';
  const source=md(scene);
  assert.ok(source.includes('\n==One== One\n'));
  const draft=read(source.replace('==One== One','One **==One==**'),scene);
  assert.equal(draft.rows[1].text,'One **==One==**');
  assert.equal(draft.rows[1].highlight,undefined);
  assert.equal(read(source.replace('==One== One','One One'),scene).rows[1].highlight,undefined);
});

test('inline emphasis survives Unicode, partial reveal and splitting a styled sentence',()=>{
  const context=vm.createContext({});
  vm.runInContext(fs.readFileSync(path.join(__dirname,'script.js'),'utf8'),context);
  const source='A **bold ==🌙star==** Z';
  const glyphs=context.inlineText(source);
  const style=g=>[g.char,g.bold,g.highlight];
  assert.deepEqual(style(glyphs.find(g=>g.char==='🌙')),['🌙',true,true]);
  const halves=context.splitCueText(source,source.indexOf('star'));
  const joined=[...context.inlineText(halves[0]),...context.inlineText(halves[1])];
  assert.deepEqual(joined.map(style),[...glyphs].map(style));
  assert.equal(context.inlineText('**unfinished').map(g=>g.char).join(''),'**unfinished');
  assert.equal(context.inlineText('\\*\\*literal').map(g=>g.char).join(''),'**literal');
});
