const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const root=__dirname+'/../web/';
const app=fs.readFileSync(root+'assets/app.js','utf8');
const book=fs.readFileSync(root+'first-vibration-book.html','utf8');
const intro=fs.readFileSync(root+'assets/first-vibration-intro.v1.js','utf8');
const chunk=app.slice(app.indexOf('const bookAnchors='),app.indexOf('function setStory'));
const url=vm.runInNewContext(chunk+'\nreadingBookUrl',{URL,location:{href:'https://example.invalid/human-centered-universe/?mode=read'}});
for(const lang of ['en','tr','de','ar','ku','es','ja','zh-CN']){
  const main=new URL(url('BRG-0002',lang,{page:'11'}));
  assert.equal(main.pathname,'/human-centered-universe/first-vibration-book.html');
  assert.equal(main.searchParams.get('lang'),lang);
  assert.equal(main.searchParams.get('page'),'11');
  assert.equal(main.searchParams.has('leaf'),false);
  const chapter=new URL(url('HUM-0009',lang));
  assert.equal(chapter.searchParams.get('leaf'),'story');
  assert.equal(chapter.searchParams.get('context'),'HUM-0009');
}
const choice=new URL(url('BRG-0002','tr',{hash:'#observer-choices'}));
assert.equal(choice.searchParams.get('focus'),'observer-choices');
assert.equal(choice.searchParams.get('leaf'),'story');
assert.equal(new URL(url('BRG-0002','tr',{hash:'#unknown',page:'bad'})).search,'?lang=tr');
assert(!app.includes('vibration-book-frame'));
assert(app.includes('params.get("intro")!=="1"&&!bookView'));
assert(book.includes("searchParams.set('bookView','1')"));
assert(book.includes('settings:9,story:10'));
assert(intro.includes('closeIntro({reload:true});'));
console.log('Book route matrix passed: eight languages, folio, chapter, choice, and intro handoff.');
