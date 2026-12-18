const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const source=fs.readFileSync("web/assets/story-draft.v1.js","utf8");
const setup=(query,storage=new Map(),fail=false,clipboardFail=false,session)=>{
  const elements=new Map();
  function el(id){
    if(!elements.has(id))elements.set(id,{
      textContent:"",value:"",hidden:false,open:false,hooks:{},options:[],children:[],
      addEventListener(event,handler){this.hooks[event]=handler;},
      add(item){this.options.push(item);},
      append(item){this.children.push(item);},focus(){}
    });
    return elements.get(id);
  }
  let copies=[];
  const root={};
  vm.runInNewContext(source,{
    document:{getElementById:el,documentElement:root,createElement:()=>el(Symbol()),addEventListener(){}},
    window:{confirm:()=>true},location:{search:query},URLSearchParams,
    Option:function(name,value){this.name=name;this.value=value;},
    navigator:{clipboard:{writeText:async text=>{if(clipboardFail)throw Error("clipboard unavailable");copies.push(text);}}},
    ...(session?{sessionStorage:{getItem:k=>session.get(k)??null,setItem:(k,v)=>session.set(k,v),removeItem:k=>session.delete(k)}}:{}),
    localStorage:{
      getItem:k=>storage.get(k)??null,
      removeItem:k=>storage.delete(k),
      setItem:(k,v)=>{if(fail)throw Error("quota");storage.set(k,v);}
    }
  });
  return {el,root,copies,storage};
};
(async()=>{
  const blockedLocal=new Map(), sameTab=new Map();
  const phone=setup("?lang=tr&story=BRG-0007",blockedLocal,true,false,sameTab);
  phone.el("storyBody").value="Yenilemede kalan metin";
  phone.el("storyBody").hooks.change();
  assert.match(phone.el("status").textContent,/bu sekmede/);
  assert.equal(setup("?lang=tr&story=BRG-0007",blockedLocal,true,false,sameTab).el("storyBody").value,"Yenilemede kalan metin");
  assert.equal(setup("?lang=tr&story=BRG-0008",blockedLocal,true,false,sameTab).el("storyBody").value,"");
  const locales=["en","tr","de","ar","ku","es","ja","zh-CN","fr","ru"];
  const titles=new Set(), dictationHints=new Set();
  for (const locale of locales){
    const app=setup("?lang="+locale);
    titles.add(app.el("heading").textContent);
    dictationHints.add(app.el("dictationHint").textContent);
    assert.equal(app.root.lang,locale);
    assert.equal(app.root.dir,locale==="ar"?"rtl":"ltr");
    assert.equal(app.el("storyLanguage").options.length,10);
    assert(app.el("handoff").hidden);
    assert.equal(app.el("prompt").textContent,"");
  }
  assert.equal(titles.size,10);
  assert.equal(dictationHints.size,10);
  assert(!source.match(/getUserMedia|SpeechRecognition|MediaRecorder|Gemini|ChatGPT|location\.(?:assign|replace)/));
  assert.equal(setup("?lang=unsupported").root.lang,"en");
  const {el,copies,storage}=setup("?lang=tr&story=BRG-0007");
  assert.equal(el("writerGuidance").textContent,"");
  assert.equal(el("bodyLabel").textContent,"Hikâyeni yaz");
  assert.equal(el("dictationHint").textContent,"Konuşarak yazmak için telefon klavyendeki mikrofonu veya Mac’te Dikte’yi kullan.");
  assert.match(el("back").href,/lang=tr.*BRG-0007/);
  el("storyTitle").value="  Bir başlık  ";el("storyTitle").hooks.input();
  assert(el("handoff").hidden);
  const original="  Birinci satır.\n\n<img src=x onerror=alert(1)>\nÇîrok.  \n";
  el("storyLanguage").value="ku";el("storyLanguage").hooks.change();
  el("storyBody").value=original;el("storyBody").hooks.input();
  assert.equal(el("handoff").hidden,false);
  assert.equal(el("previewBody").textContent,original);
  assert.equal(el("previewBody").children.length,0);
  assert.equal(el("guide").textContent,"Hikâyeleştir");
  assert.equal(el("preview").hidden,false);
  assert.equal(el("prompt").textContent,"");
  await el("guide").hooks.click();
  assert.equal(el("prepared").hidden,false);
  assert.equal(el("prepared").open,false);
  const p=copies.pop();
  assert.equal(el("prompt").textContent,p);
  const data=JSON.parse(p.slice(p.lastIndexOf("\n\n")+2));
  assert.deepEqual(data,{source_language:"ku",title:"  Bir başlık  ",story:original,prior_story_context:"BRG-0007"});
  assert.match(p,/interpretive editorial judgments, not measurements/);
  assert.match(p,/314ed53d58c00c650049e2cf843158f79bb0c297/);
  assert.match(p,/falsifiable real-world test/);
  assert.match(p,/Default: no local preview server and no local or extra preview tab/);
  assert.match(p,/Would you also like a local preview\?/);
  assert.match(p,/No answer, uncertainty or a draft PR approval does not grant it; continue any approved GitHub workflow/);
  assert(!p.match(/localhost|127\.0\.0\.1/));
  assert.match(p,/DRAFT PR: only open after the human author explicitly confirms/);
  assert.match(p,/repository and branch, actual PR status and diff, story ID, exact source and creator attribution, license, and actual checks \(pass, pending, or failed\)/);
  assert.match(p,/PUBLIC STORY:.*after human review and deployment.*official host human-centered-computing\.github\.io/);
  assert.match(p,/expected story ID, matching localized title and language, exact deployed build and translation\/source revision/);
  assert.match(p,/give no invented public story URL/);
  assert.match(p,/candidate reference, not a verified relationship or the authorship/);
  for(const path of ["dark-center","light-center","human-center"])assert(p.includes("/314ed53d58c00c650049e2cf843158f79bb0c297/home/"+path+"/README.md"));
  assert(p.includes("https://github.com/human-centered-computing/human-centered-universe"));
  assert.equal(el("copyStatus").textContent,"Kopyalandı. Yapay zekânıza yapıştırabilirsiniz.");
  assert.match(el("privacy").textContent,/yalnızca bu tarayıcıda kalır.*Otomatik gönderilmez/);
  assert.match(el("inlineRules").textContent,/bir insan inceler/);
  assert.equal(el("rules").href,undefined);
  el("storyBody").value=original+" Edit";el("storyBody").hooks.input();
  assert(el("prepared").hidden);assert.equal(el("copyStatus").textContent,"");
  el("storyBody").value=original;el("storyBody").hooks.input();
  const other=setup("?lang=tr&story=BRG-0008",storage);
  assert.equal(other.el("storyBody").value,"");
  const again=setup("?lang=tr&story=BRG-0007",storage);
  assert.equal(again.el("storyBody").value,original);
  assert.equal(again.el("storyLanguage").value,"ku");
  again.el("storyTitle").value="";again.el("storyTitle").hooks.input();
  again.el("storyBody").value="";again.el("storyBody").hooks.input();
  assert(again.el("handoff").hidden);assert(again.el("preview").hidden);
  const failure=setup("?lang=en",new Map(),true,true);
  failure.el("storyTitle").value="Local title";failure.el("storyTitle").hooks.input();
  assert.match(failure.el("status").textContent,/storage is unavailable/);
  failure.el("storyBody").value=original;failure.el("storyBody").hooks.input();
  await failure.el("guide").hooks.click();
  assert.equal(failure.el("prepared").hidden,false);
  assert.equal(failure.el("prepared").open,true);
  assert.match(failure.el("copyStatus").textContent,/Clipboard unavailable/);
  const standalone=failure.el("prompt").textContent;
  assert.equal(JSON.parse(standalone.slice(standalone.lastIndexOf("\n\n")+2)).story,original);
  assert(!standalone.includes("prior_story_context\""));
  assert.equal(failure.el("storyBody").value,original);
  const writerHtml=fs.readFileSync("web/write-story.html","utf8");
  // The writer has no submit form. Local step controls must remain ordinary buttons.
  assert(!/<form\b/i.test(writerHtml));
  const buttons=[...writerHtml.matchAll(/<button\b[^>]*>/g)].map(m=>m[0]);
  assert(buttons.length>=2 && buttons.every(tag=>tag.includes('type="button"')));
  for(const id of ["storyStepOne","storyStepTwo","storyStepThree","guide","dictate","intakeExport"]){
    assert.equal(buttons.filter(tag=>tag.includes('id="'+id+'"')).length,1);
  }
  assert.match(writerHtml,/id="storyReview"[\s\S]*?id="intakeExport"/);
  assert.match(writerHtml,/img-src blob:;/);
  assert(!writerHtml.includes("connect-src"));
  assert.match(fs.readFileSync("web/write-story.html","utf8"),/form-action 'none'/);
  assert.match(fs.readFileSync("web/assets/app.js","utf8"),/target="_top" href="\.\/write-story\.html\?lang=/);
  const createLeaf=fs.readFileSync("web/assets/app.js","utf8").split("function renderCreate(){")[1].split("const entranceCopy=")[0];
  assert.equal((createLeaf.match(/<a /g)||[]).length,1);
  assert(!createLeaf.includes("story-node-builder.html")&&!createLeaf.includes("/issues"));
  assert(!fs.readFileSync("web/write-story.html","utf8").includes("story-node-builder.html"));
  const legacyScript=fs.readFileSync("web/assets/legacy-story-route.v1.js","utf8");
  const legacyHtml=fs.readFileSync("web/story-node-builder.html","utf8");
  assert(!/<(?:form|textarea|input|select)\b/i.test(legacyHtml));
  let destination;
  const alias=query=>{vm.runInNewContext(legacyScript,{URLSearchParams,location:{search:query,replace:url=>{destination=url;}}});return destination;};
  assert.equal(alias("?lang=tr&story=BRG-0007"),"./write-story.html?lang=tr&story=BRG-0007");
  assert.equal(alias("?lang=zh-CN&context=HUM-0011&next=https://example.invalid"),"./write-story.html?lang=zh-CN&story=HUM-0011");
  assert.equal(alias("?lang=unsupported&story=../invalid"),"./write-story.html");
  const legacyStore=new Map([["hcu.story-draft.v1",JSON.stringify({title:"Legacy",body:"Existing unscoped",locale:"ku"})],["other-app","keep"]]);
  assert.equal(setup("?lang=tr&story=BRG-0007",legacyStore).el("storyBody").value,"");
  assert.equal(setup("?lang=tr",legacyStore).el("storyBody").value,"Existing unscoped");
  assert(!legacyStore.has("hcu.story-draft.v1"));assert.equal(legacyStore.get("other-app"),"keep");
  console.log("Story draft: ten locales, unsupported fallback, local autosave/restore/clear, private handoff gating, exact draft text, source URLs, storage error and safe preview passed.");
})().catch(error=>{console.error(error);process.exitCode=1;});
