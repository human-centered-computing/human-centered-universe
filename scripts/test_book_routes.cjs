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

// Initial paint must not expose a second application toolbar on the cover or in a book leaf.
const index=fs.readFileSync(root+'index.html','utf8');
const css=fs.readFileSync(root+'assets/codex.v1.css','utf8');
const initial=index.match(/<script>\s*([\s\S]*?)<\/script>/)[1];
function shell(search,{saved='',frame=false}={}){
  const classes=[];
  const top={};
  const window={parent:top};
  if(!frame)window.parent=window;
  vm.runInNewContext(initial,{URLSearchParams,location:{search},window,
    localStorage:{getItem:()=>saved},document:{documentElement:{classList:{add:k=>classes.push(k)}}}});
  return classes;
}
assert.deepEqual(shell(''),['codex-entry']);
assert.deepEqual(shell('?mode=home&lang=tr'),['codex-entry']);
for(const locale of ['en','tr','de','ar','ku','es','ja','zh-CN']){
  for(const mode of ['read','explore','create','settings']){
    assert.deepEqual(shell('?mode='+mode+'&lang='+locale),['codex-routing']);
  }
}
assert.deepEqual(shell('?mode=read&bookView=1&lang=tr',{frame:true}),['book-view']);
assert.deepEqual(shell('?mode=read&bookView=1&lang=tr'),['codex-routing']);
assert.deepEqual(shell('?mode=read',{saved:'fr'}),[]);
assert(index.includes('assets/codex.v1.css')&&book.includes('assets/codex.v1.css'));
assert(css.includes('.codex-entry .mode-nav { display: none }'));
assert(app.includes('düzenin içinde bir olasılık doğdu'));
assert(app.includes('Kuantum zamanında hikâyeni okumaya başla.'));
console.log('Codex surface verified: cover, eight-language deep links, embedded leaves and fallback.');
const cover=vm.runInNewContext(app.slice(app.indexOf('const entranceCopy='),app.indexOf('const coverCopy='))+'\nentranceCopy');
assert.equal(Object.keys(cover).length,12);
for(const [locale, content] of Object.entries(cover)) {
  assert.equal(content.length,10,locale);
  assert(Array.from(content[2]).length>65,locale);
}
assert(cover.tr[2].includes('Geçmişi, bugünü ve geleceği tek bir zamanda'));
assert(cover.tr[0].startsWith('Xirabreşk'));
assert(cover.tr[2].includes('Xirabreşk’te (Göbeklitepe)'));
