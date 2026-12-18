const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const root=__dirname+'/../web/';
const app=fs.readFileSync(root+'assets/app.js','utf8');
const book=fs.readFileSync(root+'first-vibration-book.html','utf8');
const intro=fs.readFileSync(root+'assets/first-vibration-intro.v1.js','utf8');
const chunk=app.slice(app.indexOf('const bookAnchors='),app.indexOf('function setStory'));
const url=vm.runInNewContext(chunk+'\nreadingBookUrl',{URL,location:{href:'https://example.invalid/human-centered-universe/?mode=read'}});
for(const lang of ['en','tr','de','ar','ku','es','ja','zh-CN','fr','ru']){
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
assert(app.includes('state.mode==="read"&&!originIntro&&!bookCompanion'));
const earlyBook=book.match(/<script>\s*([\s\S]*?)<\/script>/)[1];
function legacyCreation(search){
 const jumped=[];
 vm.runInNewContext(earlyBook,{URLSearchParams,location:{search,replace:url=>jumped.push(url)}});
 return jumped;
}
assert.deepEqual(legacyCreation('?leaf=create&lang=zh-CN&context=HUM-0011'),['./write-story.html?lang=zh-CN&story=HUM-0011']);
assert.deepEqual(legacyCreation('?leaf=create&lang=wrong&context=../bad'),['./write-story.html?lang=en&story=BRG-0002']);
assert.deepEqual(legacyCreation('?leaf=explore&lang=tr&context=BRG-0007'),[]);
assert.match(book,/requestedIndex===8\)\{location.assign\(writerHref\(lang.value,toolContext\)\)/);
assert(!book.includes("storyURL('BRG-0002','create')"));
assert(app.includes('state.storyId===state.data.origin_node&&params.get("intro")==="1"'));
assert(book.includes("searchParams.set('bookView','1')"));
assert(book.includes('settings:9,story:10'));
assert(intro.includes('closeIntro({reload:true});'));
console.log('Book route matrix passed: ten languages, folio, chapter, choice, and intro handoff.');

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
for(const locale of ['en','tr','de','ar','ku','es','ja','zh-CN','fr','ru']){
  for(const mode of ['read','explore','create','settings']){
    assert.deepEqual(shell('?mode='+mode+'&lang='+locale),['codex-routing']);
  }
}
assert.deepEqual(shell('?mode=read&bookView=1&lang=tr',{frame:true}),['book-view']);
assert.deepEqual(shell('?mode=read&bookView=1&lang=tr'),['codex-routing']);
assert.deepEqual(shell('?mode=read',{saved:'fr'}),['codex-routing']);
assert(index.includes('assets/codex.v1.css')&&book.includes('assets/codex.v1.css'));
assert(css.includes('.codex-entry .mode-nav { display: none }'));
assert(app.includes('düzenin içinde ilk titreşim duyuldu ve o ana dek var olmayan bir olasılık doğdu'));
assert(app.includes('escapeHtml(paragraph)'));
console.log('Codex surface verified: cover, ten-language deep links, embedded leaves and fallback.');
const cover=vm.runInNewContext(app.slice(app.indexOf('const entranceCopy='),app.indexOf('const coverCopy='))+'\nentranceCopy');
assert.equal(Object.keys(cover).length,12);
for(const [locale, content] of Object.entries(cover)) {
  assert.equal(content.length,10,locale);
  assert(Array.from(content[2]).length>65,locale);
}
assert.equal(cover.tr[1], 'Zamandan önce bir titreşim vardı.');
assert(cover.tr[2].startsWith('İlk titreşimden önce her yer aydınlıktı. '));
assert(!cover.tr[2].includes('Kuantum zamanında hikâyeni okumaya başla'));
assert.equal(cover.en[1], 'Before there was time, there was a vibration.');
assert(cover.en[2].startsWith('Before the first vibration, everything was light. '));
assert.equal(cover.tr[2].split('\n\n').length, 6);
assert.equal(cover.en[2].split('\n\n').length, 6);
assert(cover.tr[2].includes('bu bağlar üzerinden ilerleyen anlatı zamanına kuantumsal zaman'));
assert(cover.tr[2].includes('altın oranın kurduğu sessiz bir düzen'));
assert(cover.tr[2].includes('İlk aşkın kıvılcımı'));
assert(cover.tr[2].includes('İkisinin de bir parçasıydı'));
assert(cover.tr[2].includes('bir köşesini boş bırakıyorsun'));
assert(cover.tr[2].includes('seni buraya getiren hikâyeye bağlanıyor'));
assert(cover.tr[0].startsWith('Xirabreşk'));
assert(cover.tr[2].includes('herkes kendi dilinde anlatabilsin'));

// Execute the real settings handlers against synthetic state. The reset must leave the
// embedded leaf, retain the locale, and not carry stale page, iframe or fragment state.
const settings=app.slice(app.indexOf('function replaceReaderLocation('),app.indexOf('function render(){'));
function actions({locale='tr',story='BRG-0002',frame=true,approved=true}={}){
 const local=[],parent=[],removed=[],callbacks={};
 const record={readIds:new Set([story,'HUM-0011']),storyId:story,locale,data:{origin_node:'BRG-0002'},choiceLog:['keep'],observerRaw:{HUMAN:34,LIGHT:33,DARK:33}};
 let saves=0,renders=0;
 const location={href:'https://example.invalid/hcu/?mode=settings&story='+story+'&lang='+locale+'&bookView=1&page=9#old',replace:value=>local.push(value)};
 const world={location,URL,URLSearchParams,state:record,bookView:frame,bookLocales:new Set(['en','tr','de','ar','ku','es','ja','zh-CN','fr','ru']),
  window:{parent:{location:{replace:value=>parent.push(value)}},confirm:()=>approved,scrollTo(){}},modeButtons:[],
  app:{},t:(key,fallback)=>fallback,document:{getElementById:id=>({addEventListener:(_,cb)=>{callbacks[id]=cb}})},
  saveObserver:()=>{saves++},setUrl(){},render:()=>{renders++},localStorage:{removeItem:key=>removed.push(key)}};
 vm.runInNewContext(chunk+'\n'+settings+'\nrenderSettings()',world);
 return {record,local,parent,removed,callbacks,saves:()=>saves,renders:()=>renders};
}
for(const language of ['en','tr','de','ar','ku','es','ja','zh-CN','fr']){
 for(const frame of [true,false]){
  const t=actions({locale:language,frame});
  t.callbacks['reset-entire-journey']();
  const navigated=frame?t.parent:t.local;
  assert.equal(navigated.length,1);
  assert.equal((frame?t.local:t.parent).length,0);
  const target=new URL(navigated[0]);
  assert.equal(target.pathname,'/hcu/');
  assert.deepEqual(Object.fromEntries(target.searchParams),{mode:'read',story:'BRG-0002',lang:language,intro:'1'});
  assert.equal(target.hash,'');
  assert.equal(t.removed.length,8);
  assert(!t.removed.includes('hcu.lang'));
 }
}
const cancelled=actions({approved:false});
cancelled.callbacks['reset-entire-journey']();
assert.deepEqual([cancelled.removed.length,cancelled.parent.length,cancelled.local.length],[0,0,0]);
for(const story of ['BRG-0002','BRG-0012']){
 const t=actions({story});
 t.callbacks['restart-current-story']();
 const target=new URL(t.parent[0]);
 assert.equal(target.pathname,'/hcu/first-vibration-book.html');
 if(story==='BRG-0002') assert.equal(target.searchParams.get('page'),'1');
 else {assert.equal(target.searchParams.get('context'),story);assert.equal(target.searchParams.get('page'),'1');}
 assert(!target.searchParams.has('bookView'));
 assert(!t.record.readIds.has(story));
 assert(t.record.readIds.has('HUM-0011'));
 assert.deepEqual(t.record.choiceLog,['keep']);
 assert.equal(t.record.observerRaw.HUMAN,34);
 assert.equal(t.saves(),1);
 assert.equal(t.removed.length,0);
}
const fallback=actions({locale:'fr',story:'HUM-0009',frame:false});
fallback.callbacks['restart-current-story']();
assert.equal(fallback.renders(),0);
assert.equal(new URL(fallback.local[0]).searchParams.get('context'),'HUM-0009');
console.log('Settings actions verified: top-level reset, cancellation, locale and score preservation.');

const stage=intro.slice(intro.indexOf('  function introExitUrl('),intro.indexOf('  function pillars()'));
const exit=vm.runInNewContext(stage+'\nintroExitUrl',{URL,URLSearchParams});
for(const lang of ['en','tr','de','ar','ku','es','ja','zh-CN','fr','ru']){
  const url=new URL(exit('https://example.invalid/hcu/?mode=read&story=BRG-0002&intro=1&lang='+lang));
  assert.equal(url.pathname,'/hcu/first-vibration-book.html');
  assert.deepEqual(Object.fromEntries(url.searchParams),{lang,handoff:'1'});
}
assert.equal(new URL(exit('https://example.invalid/hcu/?mode=read&story=BRG-0002&intro=1&lang=pt')).search,'?lang=en&handoff=1');
assert.deepEqual(shell('?mode=read&intro=1&lang=tr'),['codex-intro']);
const gesture=fs.readFileSync(root+'assets/book-gestures.v1.js','utf8');
const moves=[];
const handlers={};
const mock={window:{},document:{documentElement:{clientWidth:390}}};
vm.runInNewContext(gesture,mock);
const {direction,bind}=mock.window.HCUPageGestures;
assert.equal(direction(-65,5,200),1);
assert.equal(direction(65,5,200),-1);
assert.equal(direction(-65,5,200,true),-1);
assert.equal(direction(-65,60,200),0);
assert.equal(direction(-33,5,200),0);
assert.equal(direction(-70,5,900),0);
const container={addEventListener:(key,cb)=>{handlers[key]=cb}};
bind(container,move=>moves.push(move));
function swipe(opts={}){
  const {type='touch',x=250,blocked=false,cancel=false,multi=false}=opts;
  handlers.pointerdown({pointerType:type,isPrimary:true,pointerId:7,target:{closest:()=>blocked},clientX:x,clientY:123,timeStamp:0});
  if(cancel)handlers.pointercancel();
  if(multi)handlers.pointerdown({pointerType:'touch',isPrimary:false,pointerId:8,target:{}});
  handlers.pointerup({pointerId:7,clientX:x-80,clientY:127,timeStamp:200});
}
swipe(); swipe({type:'mouse'}); swipe({x:10}); swipe({blocked:true}); swipe({cancel:true}); swipe({multi:true});
assert.deepEqual(moves,[1]);
console.log('Touch gestures and direct intro-to-book handoff verified.');
const audioSource=book.slice(book.indexOf('function compiledNarrationUrl('),book.indexOf('function refreshRecording('));
const compiled=vm.runInNewContext(audioSource+'\ncompiledNarrationUrl',{URL,data:{tr:{source_sha256:'current'}}});
const ghRecording={language:'tr',chapters:[{id:'BRG-0002',file:'./BRG-0002.mp3',engine:'Piper'}]};
const reader='https://example.invalid/hcu/first-vibration-book.html?lang=tr';
assert.equal(compiled(ghRecording,'tr',reader),null);
ghRecording.chapters[0].source_sha256='old';
assert.equal(compiled(ghRecording,'tr',reader),null);
ghRecording.chapters[0].source_sha256='current';
assert.equal(compiled(ghRecording,'tr',reader),'https://example.invalid/hcu/assets/audio/tr/BRG-0002.mp3');
assert.equal(compiled(ghRecording,'en',reader),null);
assert.equal(compiled(null,'tr',reader),null);
assert.equal(compiled({language:'tr',chapters:[{id:'BRG-0002',file:'https://example.invalid/external.mp3'}]},'tr',reader),null);
assert(book.indexOf('if(source){\n  try{await narration.play();}') < book.indexOf('spoken=[data[locale].title'));
console.log('Book prefers the matching published GitHub recording over browser speech.');
const typer=book.slice(book.indexOf('const blockParts='),book.indexOf('function repaginate('));
const prose=vm.runInNewContext(typer+'\nnovelBlocks');
const samples=[
 '> “En yoğun karanlık.”',
 'Aydınlık, titreşimi bütünüyle göremiyordu. Çünkü aralarında henüz bir mesafe yoktu. Yine de ona doğru yöneldi.',
 'Merak böyle doğdu.',
 '“Ne gördün?”',
 '“Bir olasılık.”',
 '### Yeni bir bölüm',
 'Karanlık yaklaştı.',
 'Karanlık eskisinden farklı bir boşlukta yürürken aydınlığın sesinin o kadar uzaktan bile duyulabildiğini fark etti.'
];
const grouped=Array.from(prose(samples,'tr'));
assert.equal(grouped.join(' ').replace(/\s+/g,' '),samples.join(' ').replace(/\s+/g,' '));
assert(grouped.some(x=>x.includes('yöneldi. Merak böyle doğdu.')));
assert(grouped.includes('“Ne gördün?”')&&grouped.includes('“Bir olasılık.”'));
assert(grouped.includes('### Yeni bir bölüm')&&grouped.includes('> “En yoğun karanlık.”'));
assert(grouped.length<samples.length);
console.log('Novel typography keeps words and separate dialogue, merging short prose only.');
assert(book.includes("classList.add('title-leaf','frontispiece')"));
assert(css.includes('.frontispiece::before'));
assert(book.includes('frontispiece-place'));

const homeNarrationEntry=fs.readFileSync(root+'index.html','utf8');
assert(homeNarrationEntry.indexOf('home-narration-manifest.v1.js')>=0);
assert(homeNarrationEntry.indexOf('home-narration-manifest.v1.js')<homeNarrationEntry.indexOf('home-narration.v1.js'));
assert(homeNarrationEntry.indexOf('home-narration.v1.js')<homeNarrationEntry.indexOf('./assets/app.js'));
const mountedHome=app.slice(app.indexOf('function renderHome'),app.indexOf('function replaceReaderLocation'));
assert(mountedHome.includes('data-home-narration'));
assert(mountedHome.includes('if(!bookView)window.HCUHomeNarration?.mount'));
assert(mountedHome.includes('text:Object.hasOwn(entranceCopy,state.locale)?title+"\\n\\n"+description:""'));
assert.match(app,/function render\(\)\{ if\(!state\.data\)return; window\.HCUHomeNarration\?\.destroy\(\)/);
require('node:child_process').execFileSync(process.execPath,[require('node:path').join(__dirname,'test_home_narration.cjs')],{stdio:'inherit'});
