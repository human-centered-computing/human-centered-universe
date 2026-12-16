const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const {select,coverAuthor,storySourceUrl}=vm.runInNewContext(read('web/assets/native-folio-data.v1.js')+'\nwindow.HCUNativeFolioData',{window:{}});
const registry=JSON.parse(read('site/data/universe.json'));
let compared=0;
for(const story of registry.stories){
 for(const locale of registry.active_reader_languages){
  const got=select(registry,story.id,locale);
  const expected=story.content?.[locale]?.trim();
  if(!expected){assert.equal(got,null,story.id+' '+locale);continue}
  assert(got,story.id+' '+locale);
  const first=expected.indexOf('\n');
  assert.equal(got.title,expected.slice(0,first).replace(/^#\s+/,'').trim());
  assert.equal(got.pages.flat().join('\n\n'),expected.slice(first).trim().split(/\n\s*\n/).join('\n\n'));
  assert.equal(got.sourcePath,story.content_source_paths[locale]);
  assert(fs.existsSync(path.join(__dirname,'..',got.sourcePath)),story.id+' '+locale+' source missing');
  assert(storySourceUrl(got.sourcePath,'a'.repeat(40),story.id,locale), story.id+' '+locale+' source pathname rejected');
  compared++;
 }
}
const book=read('web/first-vibration-book.html');
const revision='a'.repeat(40);
const src='stories/human/HUM-0008/content/tr.md';
assert.equal(storySourceUrl(src,revision,'HUM-0008','tr'),
 'https://github.com/human-centered-computing/human-centered-universe/blob/'+revision+'/'+src);
for(const wrong of ['https://example.test/'+src,'stories/../HUM-0008/content/tr.md',src.replace('HUM-0008','HUM-0009'),src.replace('tr.md','en.md')])
 assert.equal(storySourceUrl(wrong,revision,'HUM-0008','tr'),undefined);
assert.equal(storySourceUrl(src,'main','HUM-0008','tr'),undefined);
assert.match(book,/storySourceUrl\(d.sourcePath,d.sourceRevision,toolContext,lang.value\)/);
assert(!book.includes("'/blob/main/stories/bridges/BRG-0002/content/'"));
assert.match(book,/writerHref\(lang.value,toolContext\)/);
assert.match(book,/storyURL\(toolContext,'explore'\)/);
assert.match(book,/storyURL\(toolContext,'settings'\)/);
assert.match(book,/x.available===false\?null:storyURL\(x.target\)/);
const dangling=select(registry,'BRG-0014','tr')?.links?.find(row=>row.target==='BRG-0003');
if(dangling&&!registry.stories.some(story=>story.id==='BRG-0003'&&story.content?.tr))assert.equal(dangling.available,false);
assert.match(book,/originChoiceFocus/);
assert(!read('web/assets/app.js').includes('mountStoryFolio'), 'Retired nested story pager remains');
assert.equal(select(registry,'BRG-0004','tr').artPath,'./assets/images/stories/BRG-0004/threshold.svg');
assert.equal(select(registry,'BRG-0006','tr').artPath,'./assets/images/stories/BRG-0006/threshold.svg');
const mockArt={active_reader_languages:['en'],stories:[{id:'BRG-0007',content:{en:'# Verified art slot\n\nContent.'},book_opening_art:'./assets/images/stories/BRG-0007/threshold.svg'}]};
assert.equal(select(mockArt,'BRG-0007','en').artPath,mockArt.stories[0].book_opening_art);
mockArt.stories[0].book_opening_art='./assets/images/stories/BRG-0004/threshold.svg';
assert.equal(select(mockArt,'BRG-0007','en').artPath,undefined);
const creator=(name,github='public-author',roles=['original-author'])=>({name,github,roles});
assert.equal(coverAuthor(undefined),'');
assert.equal(coverAuthor([creator(' '),null,creator('Unlinked name',''),creator('Recent Editor','editor',['editor'])]),'');
assert.equal(coverAuthor([creator('Murat Delen','muratdelen'),creator('Changed Profile','MuratDelen')]),'Murat DELEN');
assert.equal(coverAuthor([creator('Murat Delen','another-author')]),'Murat Delen');
assert.equal(coverAuthor([creator(' Sample Author '),creator('Other Author')]),'Sample Author, Other Author');
mockArt.stories[0].authors=[creator('Sample Author')];
assert.equal(coverAuthor(select(mockArt,'BRG-0007','en').authors),'Sample Author');
assert.equal(coverAuthor(select(registry,'BRG-0002','tr').authors),'Murat DELEN');
assert.equal((book.match(/'rubric',byline/g)||[]).length,1);
assert(!book.includes("c.edition+' · Ⅰ'"));
assert.match(book,/function render\(change=0\)\{\n if\(nativeChapter&&!nativeReady\)return/);
assert.match(book,/key=\[lang.value,d.id\|\|"BRG-0002"/);
assert.match(book,/nativeReady=true;fitKey=''/);
assert.match(book,/bookFocus\?10:null/);
assert.match(book,/nativeChapter=chapterContext && !\['explore','create','settings'\].*includes/);
assert.match(read('web/assets/app.js'),/const useBook=state.mode==="read"&&!originIntro&&!bookCompanion;/);
assert.match(book,/url.searchParams.set\('companion','1'\)/);
assert.match(read('web/assets/codex.v1.css'),/\.book-companion[^\n]*\.story-content/);
assert.equal(select(registry,'BAD-9999','tr'),null);
assert.equal(select(registry,'BRG-0004','pt'),null);
assert.equal(select({active_reader_languages:['ar'],stories:[{id:'BRG-0004',content:{en:'# Wrong language\n\nPlain text'}}]},'BRG-0004','ar'),null);
assert.equal(select(registry,'BRG-0004','tr').pages[0][0],'Xerabreşkê’de gece erken iniyordu.');
console.log('Exact native prose across '+compared+' story/locale entries; mismatch fails closed; page-coordinate/cache and companion guards preserved.');
