const assert=require('node:assert/strict');
const fs=require('node:fs');
const engine=require('../web/assets/observer-engine.v2.js');
const meta=JSON.parse(fs.readFileSync('stories/bridges/BRG-0002/meta.json'));
const book=fs.readFileSync('site/first-vibration-book.html','utf8');
const data=JSON.parse(book.split('id="book-data">')[1].split('</script>')[0]);
const rootChoice=meta.observer_choices[0];
const confirm={key:rootChoice.key,label:rootChoice.labels.en,effects:rootChoice.effects};

(async()=>{
 for(const lang of Object.keys(data)){
  assert.deepEqual(data[lang].choices.map(({key,canonicalLabel,effects})=>({key,canonicalLabel,effects})),
   meta.observer_choices.map(c=>({key:c.key,canonicalLabel:c.labels.en,effects:c.effects})));
  assert.ok(data[lang].choiceUi.confirm_choice&&data[lang].choiceUi.cancel);
 }
 const seed={'hcu.quantumPath':'["BRG-0008"]','hcu.lastStory':'BRG-0008','hcu.choiceLog':'[]','hcu.readIds':'["BRG-0008"]'};
 const map=new Map(Object.entries(seed));
 let fail=null;
 const storage={getItem:key=>map.get(key)??null,setItem(key,value){if(fail===key)throw Error('blocked');map.set(key,value)},removeItem:key=>map.delete(key)};
 const original=[...map];
 const preview=engine.originChoiceSnapshot(storage);
 assert.deepEqual([...map],original);
 assert.deepEqual(preview.observerRaw,engine.BASELINE);
 assert.equal((await engine.commitOriginChoice(storage,confirm,{HUMAN:0,LIGHT:0,DARK:0})).reason,'changed');
 assert.deepEqual([...map],original);
 map.set('hcu.choiceLog','{x');
 const malformed=[...map];
 assert.equal((await engine.commitOriginChoice(storage,confirm,preview.observerRaw)).ok,false);
 assert.deepEqual([...map],malformed);
 map.set('hcu.choiceLog','[]');
 fail='hcu.readIds';
 assert.equal((await engine.commitOriginChoice(storage,confirm,preview.observerRaw)).ok,false);
 assert.deepEqual([...map],original);
 fail=null;
 const shared={request:async(name,callback)=>{assert.equal(name,'hcu.origin-observer-choice');return callback()}};
 const attempts=await Promise.all([engine.commitOriginChoice(storage,confirm,preview.observerRaw,shared),engine.commitOriginChoice(storage,confirm,preview.observerRaw,shared)]);
 assert.equal(attempts.filter(x=>x.ok).length,1);
 assert.equal(attempts.find(x=>!x.ok).reason,'duplicate');
 assert.deepEqual(JSON.parse(map.get('hcu.observerRaw')),engine.add(engine.BASELINE,confirm.effects));
 assert.deepEqual(JSON.parse(map.get('hcu.readIds')),['BRG-0008','BRG-0002']);
 assert.equal(map.get('hcu.quantumPath'),seed['hcu.quantumPath']);
 assert.equal(map.get('hcu.lastStory'),seed['hcu.lastStory']);
 assert.equal(JSON.parse(map.get('hcu.choiceLog'))[0].label,confirm.label);
 assert.equal(JSON.parse(map.get('hcu.choiceLog'))[0].source,'story_observer_choice_v2');
 assert.match(book,/const originChoiceFocus=!chapterContext&&bookFocus==="observer-choices"/);
 assert.match(book,/startUrl=new URL\('\.\/first-vibration-book\.html',location\.href\)/);
 console.log('Origin choice: all locale data exact, preview/invalid/stale/blocked states do not write, single confirmation and history preserved.');
})().catch(error=>{console.error(error);process.exitCode=1;});
