
const assert=require("node:assert/strict"), vm=require("node:vm");
const read=path=>require("node:fs").readFileSync(path,"utf8");
const snippets=["web/assets/story-draft.v1.js","web/assets/story-review-intake.v1.js","web/assets/story-review-flow.v1.js"].map(read);
const html=read("web/write-story.html");
const languageCatalog=read("web/assets/story-source-languages.v1.js");
const languagePicker=read("web/assets/story-source-picker.v1.js");
class El {
 constructor(){this.events={};this.value="";this.textContent="";this.files=[];this.hidden=true;this.attributes={};this.children=[];this.options=[];}
 addEventListener(n,fn){(this.events[n]??=[]).push(fn);}
 async go(n, event){await Promise.all((this.events[n]||[]).map(f=>f(event)));}
 dispatchEvent(event){void this.go(event.type);}
 add(option){this.options.push(option);option.remove=()=>{this.options=this.options.filter(item=>item!==option);};} focus(){this.focused=true;} append(...items){this.children.push(...items);} replaceChildren(){this.children=[];} remove(){this.removed=true;}
 setAttribute(k,v){this.attributes[k]=v;} getAttribute(k){return this.attributes[k]??this[k]??null;}
 removeAttribute(k){delete this[k];delete this.attributes[k];}
}
const rawPNG=Uint8Array.from([137,80,78,71,13,10,26,10,50,1,1]), outputPNG=Uint8Array.from([137,80,78,71,13,10,26,10,88,2,3]);
const pngFile={name:"source.png",size:rawPNG.length,arrayBuffer:async()=>rawPNG.buffer};
const pause=()=>new Promise(resolve=>setImmediate(resolve));
const newEnv=(lang="tr",saved=true,story="BRG-0007",catalog=true,stores=null,view=false)=>{
 const local=stores?.local||new Map(), images=stores?.images||new Map();
 const key="hcu.story-draft.v1:"+(story||"standalone");
 if(saved&&!local.has(key))local.set(key,JSON.stringify({title:"Existing",body:"Existing draft",locale:lang}));
 const storageOpen=()=>{const out={};queueMicrotask(()=>{out.result={transaction(){const tx={objectStore(){return {
 get(k){const req={result:images.get(k)};queueMicrotask(()=>tx.oncomplete());return req;},
 put(value,k){images.set(k,value);const req={result:k};queueMicrotask(()=>tx.oncomplete());return req;},
 delete(k){images.delete(k);const req={};queueMicrotask(()=>tx.oncomplete());return req;}
 };}};return tx;}};out.onsuccess();});return out;};
 const d=new Map(), get=id=>{if(!d.has(id))d.set(id,new El());return d.get(id);};
 const state={writes:[],clipboard:[],urls:[],clicked:[],decode:[],closed:0, width:20};
 const docHooks={};
 const doc={addEventListener(n,f){(docHooks[n]??=[]).push(f);},dispatchEvent(e){for(const f of docHooks[e.type]||[])f(e);},getElementById:get,documentElement:{lang:"en"},body:{append(){},classList:{add(){}}},createElement(tag){
  if(tag==="a") {const e=new El();e.click=()=>state.clicked.push([e.download,e.href]);return e;}
  if(["li","button","small"].includes(tag))return new El();
  assert.equal(tag,"canvas");
  return{getContext(){return {drawImage(b){assert.equal(b.width,state.width);}}},toBlob(resolve,type){resolve(new Blob([outputPNG],{type}));}};
 }};
 const base={document:doc,location:{search:"?lang="+lang+(story?"&story="+story:"")+(view?"&view=preview":"")},hcuStoryReviewCatalog:catalog?{"BRG-0007":{title:"A known story",original_title:"Bilinen hikâye",source_language:"tr",authors:[{name:"Original author",github:"actual-author"}]}}:undefined,URLSearchParams,Option:class{constructor(text,value){this.text=text;this.value=value;}},TextDecoder,TextEncoder,Blob,Event,
 setTimeout:()=>1,indexedDB:{open:storageOpen},window:{confirm:()=>state.confirm!==false},localStorage:{getItem:k=>local.get(k)??null,setItem(k,v){local.set(k,v);state.writes.push([k,v]);},removeItem:k=>local.delete(k)},
 navigator:{clipboard:{async writeText(t){state.clipboard.push(t);}}},URL:{createObjectURL(b){state.urls.push(b);return "blob:synthetic-"+state.urls.length;},revokeObjectURL(){}},
 async createImageBitmap(blob){state.decode.push(new Uint8Array(await blob.arrayBuffer()));return{width:state.width,height:12,close(){state.closed++;}}}};
 const ctx=vm.createContext(base);vm.runInContext(languageCatalog,ctx);snippets.forEach(s=>vm.runInContext(s,ctx));vm.runInContext(languagePicker,ctx);return {get,state,doc,ctx,local,images};
};
(async()=>{
 const sample=newEnv();
 assert.equal(sample.get("storyReviewPreviewSlot").hidden,false);
 assert.equal(sample.get("previewBody").textContent,"Existing draft");
 assert.equal(newEnv("tr",false,null).get("storyReviewPreviewSlot").hidden,true);
 sample.get("storyBody").value="Metin kutusuna yapıştırılan yeni hikâye.";
 await sample.get("storyBody").go("input");
 assert.equal(sample.get("previewBody").textContent,sample.get("storyBody").value);
 assert.equal(sample.state.clicked.length,0);
 const bookOnly=newEnv("tr",false,"BRG-0007",true,{local:sample.local,images:sample.images},true);await pause();
 assert.equal(bookOnly.get("storyStandalonePreview").hidden,false);
 assert.equal(bookOnly.get("storyIdea").hidden,true);
 assert.equal(bookOnly.get("previewBody").textContent,"Metin kutusuna yapıştırılan yeni hikâye.");
 assert.equal(bookOnly.state.clicked.length,0);
 console.log("Preview tab reads same draft without download or public text in URL.");

 const {get,state,doc,ctx,local,images}=newEnv(); await pause();
 assert.equal(get("storyEdit").hidden,false);assert.equal(get("storySteps").hidden,true);assert.equal(ctx.hcuStoryReviewOrigin.verified,true);assert.equal(ctx.hcuStoryReviewOrigin.authors[0].name,"Original author");
 const fresh=newEnv("tr",false,null); await pause();assert.equal(fresh.get("storyIdea").hidden,false);assert.equal(fresh.get("storyReview").hidden,false);assert.equal(fresh.get("storySteps").hidden,true);
 fresh.get("storyFeeling").value="Wonder";await fresh.get("storyIdeaCopy").go("click");assert.match(fresh.state.clipboard[0],/Wonder/);assert.doesNotMatch(fresh.state.clipboard[0],/Existing draft/);assert.equal(fresh.ctx.hcuStoryReviewOrigin,undefined);
 const unknown=newEnv("tr",false,"HUM-9999");assert.equal(unknown.ctx.hcuStoryReviewOrigin.verified,false);assert.match(unknown.get("storySource").textContent,/doğrulanamadı/);assert.equal(newEnv("tr",false,"../unsafe").ctx.hcuStoryReviewOrigin,undefined);assert.equal(newEnv("tr",false,"BRG-0007",false).ctx.hcuStoryReviewOrigin.verified,false);
 for(const lc of ["en","tr","de","ar","ku","es","ja","zh-CN","fr","ru"])assert(newEnv(lc,false,null).get("storyStepOne").textContent.length>4);
 assert.equal(get("reviewIntake").hidden,false); assert.equal(get("reviewIntake").lang,"tr");
 assert.match(get("back").href,/BRG-0007/); assert.equal(get("storyBody").value,"Existing draft");
 const text=get("intakeText"),cover=get("intakeCover"),story=get("storyBody");
 text.files=[{name:"new.md",size:35,arrayBuffer:async()=>new TextEncoder().encode("<script>not markup</script>\r\nKurmancî").buffer}];
 await text.go("change");assert.equal(story.value,"Existing draft");assert.match(get("intakeSample").textContent,/^<script>/);assert.equal(state.writes.length,0);
 await get("intakeCancel").go("click");assert.equal(story.value,"Existing draft");assert.equal(get("intakePending").hidden,true);
 await text.go("change");await get("intakeUse").go("click");assert.equal(get("storyTitle").value,"Existing");assert.equal(story.value,"<script>not markup</script>\nKurmancî");assert.equal(state.writes.length,1);assert.equal(get("previewBody").textContent,story.value);assert.equal(story.focused,true);
 text.files=[{name:"bad.html",size:1,arrayBuffer:async()=>{throw Error("read must not happen");}}];await text.go("change");assert.equal(get("intakePending").hidden,true);assert.match(get("intakeStatus").textContent,/okunamadı/);
 text.files=[{name:"bad.txt",size:1,arrayBuffer:async()=>Uint8Array.of(255).buffer}];await text.go("change");assert.match(get("intakeStatus").textContent,/okunamadı/);
 text.files=[{name:"big.txt",size:100001,arrayBuffer:async()=>new TextEncoder().encode("a".repeat(100001)).buffer}];await text.go("change");assert.match(get("intakeStatus").textContent,/okunamadı/);
 cover.files=[{name:"a.svg",size:1,arrayBuffer:async()=>Uint8Array.of(60,115,118,103).buffer}];await cover.go("change");assert.equal(state.decode.length,0);
 state.width=5000;cover.files=[pngFile];await cover.go("change");assert.equal(state.closed,1);assert.equal(get("intakeCoverReady").hidden,true);
 state.width=20;await cover.go("change");assert.equal(state.closed,2);assert.equal(get("intakeCoverReady").hidden,false);
 await get("intakeExport").go("click");assert.equal(state.clicked.length,0);assert.match(get("intakeExportStatus").textContent,/kapağı açıkla/);
 get("intakeAlt").value="A leaf";await get("intakeAlt").go("input");assert.equal(get("intakePicture").alt,"A leaf");
 const sourceSearch=get("sourceLanguageSearch"), sourceResults=get("sourceLanguageResults"), selector=get("storyLanguage");
 assert.equal(Object.keys(ctx.HCUStorySourceLanguages).length,7925);
 assert.equal(selector.options.length,10);assert.equal(selector.value,"tr");
 assert.match(get("sourceLanguageHelp").textContent,/Okuduğun dil başlangıçta seçili gelir/);
 const direct=newEnv("tr",false,null); assert.equal(direct.get("storyLanguage").value,"tr");assert.doesNotMatch(direct.get("sourceLanguageHelp").textContent,/Okuduğun dil başlangıçta/);
 sourceSearch.value="wélsh";await sourceSearch.go("input");
 assert.match(sourceResults.children[0].children[0].textContent,/\(cy\)$/);
 let prevented=false;await sourceSearch.go("keydown",{key:"ArrowDown",preventDefault(){prevented=true;}});
 assert(prevented);assert.equal(sourceResults.children[0].children[0].focused,true);
 await sourceResults.children[0].children[0].go("click");
 assert.equal(selector.value,"cy");assert.equal(selector.options.length,11);assert.equal(selector.focused,true);
 assert.equal(doc.documentElement.lang,"tr");assert.equal(get("storyBody").lang,"cy");assert.equal(get("storyBody").dir,"auto");
 sourceSearch.value="zh-cn";await sourceSearch.go("input");await sourceResults.children[0].children[0].go("click");
 assert.equal(selector.value,"zh-CN");assert.equal(selector.options.length,10);
 sourceSearch.value="a";await sourceSearch.go("input");assert(sourceResults.children.length===15);
 sourceSearch.value="cY";await sourceSearch.go("input");await sourceResults.children[0].children[0].go("click");
 assert.equal(selector.value,"cy");assert.equal(selector.options.length,11);
 await get("storyToReview").go("click");assert.equal(get("storyReview").hidden,false);assert.equal(get("storyIdeaHeading").focused,true);assert.equal(get("storyReviewCover").alt,"A leaf");assert.equal(get("storyReviewCover").hidden,false);
 assert.equal(images.size,1); const following=newEnv("tr",false,"BRG-0007",true,{local,images}); await pause();
 assert.equal(following.get("storyReview").hidden,false);assert.equal(following.get("storyReviewCover").alt,"A leaf");assert.equal(following.get("storyLanguage").value,"cy");assert.equal(following.doc.documentElement.lang,"tr");
 await get("intakeExport").go("click");assert.equal(state.clicked[0][0],"hcu-story-review.zip");
 await get("guide").go("click");assert.equal(state.clipboard.length,1);assert.match(state.clipboard[0],/not markup/);assert.match(state.clipboard[0],/source_language is cy/);assert.match(state.clipboard[0],/in the selected story language/);assert.doesNotMatch(state.clipboard[0],/A leaf|cover\.png/);
 const covered=Buffer.from(await state.urls.at(-1).arrayBuffer());
 await get("intakeRemove").go("click");assert.equal(get("intakeCoverReady").hidden,true);assert.equal(get("storyReviewCover").hidden,true);await get("intakeExport").go("click");const plain=Buffer.from(await state.urls.at(-1).arrayBuffer());
 assert.equal(newEnv("ar").get("reviewIntake").lang,"en");assert.match(html,/img-src blob:; style-src/);
 assert.match(html,/role="status" aria-live="polite"/);assert.doesNotMatch(snippets[1],/fetch\(|XMLHttpRequest|sendBeacon|navigator\.clipboard/);
 const members=(bytes)=>{const out={};let at=0;while(bytes.readUInt32LE(at)===0x04034b50){const size=bytes.readUInt32LE(at+18), n=bytes.readUInt16LE(at+26), p=at+30+n+bytes.readUInt16LE(at+28);out[bytes.toString("ascii",at+30,at+30+n)]=bytes.subarray(p,p+size);at=p+size;}return out;};
 const m=members(covered), m2=members(plain), meta=JSON.parse(m["review.json"].toString("utf8"));
 assert.deepEqual(Object.keys(m),["story.txt","review.json","cover.png"]);assert.deepEqual(Object.keys(m2),["story.txt","review.json"]);
 assert.equal(meta.source_language,"cy");assert.equal(meta.status,"not_submitted");assert.equal(meta.prior_story_reference.id,"BRG-0007");assert.equal(meta.prior_story_reference.authors[0].github,"actual-author");
 assert.equal(meta.cover.alt,"A leaf");assert.deepEqual([...m["cover.png"]],[...outputPNG]);
 assert.equal(m["story.txt"].toString("utf8"),story.value);assert(!("author" in meta));
 const second=newEnv("tr",true,"BRG-0008",true,{local,images});await pause();
 second.state.width=20; let stopped=false; await second.get("storyEdit").go("paste",{target:second.get("intakePasteHint"),clipboardData:{types:["Files"],items:[{kind:"file",type:"image/png",getAsFile:()=>pngFile}]},preventDefault(){stopped=true;}});
 await pause();assert(stopped);assert.equal(images.has("BRG-0008"),true);
 images.set("BRG-0007",new Blob([outputPNG],{type:"image/png"}));
 local.set("hcu.story-review-alt.v1:BRG-0007","Stored alt");
 const clearTarget=newEnv("tr",false,"BRG-0007",true,{local,images});await pause();
 clearTarget.state.confirm=false;await clearTarget.get("storyClear").go("click");assert(clearTarget.get("storyBody").value);
 clearTarget.state.confirm=true;await clearTarget.get("storyClear").go("click");assert.equal(clearTarget.get("storyBody").value,"");assert.equal(clearTarget.get("storyLanguage").value,"tr");assert.equal(clearTarget.get("storyLanguage").options.length,10);assert.equal(clearTarget.get("storyIdea").hidden,false);assert.equal(local.has("hcu.story-draft.v1:BRG-0007"),false);assert.equal(images.has("BRG-0007"),false);assert.equal(local.has("hcu.story-review-alt.v1:BRG-0007"),false);assert.equal(local.has("hcu.story-review-ui.v1:BRG-0007"),false);assert(local.has("hcu.story-draft.v1:BRG-0008"));assert(images.has("BRG-0008"));
 assert.match(html,/href="https:\/\/github\.com\/login" target="_blank" rel="noopener noreferrer"/);
 assert.match(html,/href="https:\/\/github\.com\/signup" target="_blank" rel="noopener noreferrer"/);assert.doesNotMatch(snippets[2],/fetch\(|XMLHttpRequest|sendBeacon/);
 console.log("Single-page local writer and searchable source languages, all navigation locales, known/unverified origin, no automatic submission, explicit import, safe cover and ZIP passed.");
})().catch(e=>{console.error(e);process.exitCode=1});
