const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {execFileSync} = require('node:child_process');
const read = file => fs.readFileSync(new URL('../'+file, 'file://'+__filename),'utf8');
const expected = ['en','tr','de','ar','ku','es','ja','zh-CN','fr','ru'];
const index=read('web/index.html');
const shell=index.match(/<script>\s*([\s\S]*?)<\/script>/)[1];
for (const locale of [...expected,'it','pt','xx']) {
 const cls=[];
 vm.runInNewContext(shell,{URLSearchParams,window:{parent:{}},location:{search:'?mode=read&story=HUM-0006&lang='+locale},localStorage:{getItem:()=>''},document:{documentElement:{classList:{add:value=>cls.push(value)}}}});
 // A standalone reader is hidden before JavaScript hydration, even on an old locale link.
 // The book iframe's private bookView=1 is the only allowed integration path.
 assert.deepEqual(cls,['codex-routing'],locale);
}
const book=read('site/first-vibration-book.html');
const data=JSON.parse(book.match(/id="book-data">([\s\S]*?)<\/script>/)[1]);
const opt=[...book.matchAll(/<option value="([^"]+)">/g)].map(x=>x[1]);
const registry=JSON.parse(read('site/data/universe.json'));
assert.deepEqual(Object.keys(data),expected);
assert.deepEqual(opt,expected);
assert.deepEqual(registry.active_reader_languages,expected);
for(const id of ['it','pt']) {
 assert(registry.languages.includes(id),'Historical locale removed: '+id);
 assert(registry.stories.find(s=>s.id==='BRG-0002').content[id]);
}
for(const l of expected) assert(data[l].pages.flat().length>4,l);
const app=read('site/assets/app.js');
const src=app.slice(app.indexOf('const bookAnchors='),app.indexOf('function setStory'));
const pathFor=vm.runInNewContext(src+'\nreadingBookUrl',{URL,location:{href:'https://example.invalid/hcu/?mode=read'}});
assert.equal(registry.stories.length,72);
for (const story of registry.stories) {
 for (const locale of expected) {
  const url=new URL(pathFor(story.id,locale));
  assert.equal(url.pathname,'/hcu/first-vibration-book.html');
  assert.equal(url.searchParams.get('lang'),locale);
  if (story.id!==registry.origin_node) {
   assert.equal(url.searchParams.get('leaf'),'story');
   assert.equal(url.searchParams.get('context'),story.id);
  }
 }
}
console.log('One top-level book route and exact ten active locales; historical sources kept.');
