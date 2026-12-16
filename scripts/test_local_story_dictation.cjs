const A=require("node:assert/strict");
const vm=require("node:vm");
const fs=require("node:fs");
const script=fs.readFileSync("web/assets/local-story-dictation.v1.js","utf8");
function setup({available="available",secure=true,local=true,missing=false,locale="tr",selected="tr"}={}){
  let queries=[], instances=[],inputs=0;
  const elements=new Map(),winEvents={},docEvents={};
  const el=id=>{
    if(!elements.has(id))elements.set(id,{textContent:"",hidden:true,maxLength:100000,value:id==="storyLanguage"?selected:"",attrs:{},hooks:{},
      setAttribute(k,v){this.attrs[k]=v;},addEventListener(e,cb){this.hooks[e]=cb;},dispatchEvent(){inputs++;}});
    return elements.get(id);
  };
  class Recognition {
    static available(options){queries.push(options);return typeof available==="function"?available():Promise.resolve(available);}
    constructor(){instances.push(this);}
    start(){this.started=true;}
    stop(){this.stopped=true;}
    abort(){this.aborted=true;}
  }
  if(local)Recognition.prototype.processLocally=false;
  const window={isSecureContext:secure,addEventListener(e,cb){winEvents[e]=cb;}};
  if(!missing)window.SpeechRecognition=Recognition;
  vm.runInNewContext(script,{window,document:{documentElement:{lang:locale},getElementById:el,addEventListener(e,cb){docEvents[e]=cb;}},Event:class{}});
  return {el,queries,instances,winEvents,docEvents,get inputs(){return inputs;}};
}
const result=(text,isFinal)=>Object.assign([{transcript:text}],{isFinal});
(async()=>{
  for(const locales of ["en","tr","de","ar","ku","es","ja","zh-CN","fr","ru"]){
    const {el}=setup({locale:locales});
    A(el("dictate").attrs["aria-label"]);
  }
  for(const options of [{missing:true},{secure:false},{local:false}]){
    const app=setup(options);
    A.equal(app.queries.length,0);
    await app.el("dictate").hooks.click();
    A.equal(app.instances.length,0);A.equal(app.queries.length,0);
    A.match(app.el("voiceStatus").textContent,/kullanılamıyor/);
  }
  for(const available of ["unavailable","downloadable","downloading",true]){
    const app=setup({available});
    await app.el("dictate").hooks.click();A.equal(app.instances.length,0);
    A.equal(app.queries.length,1);
  }
  const live=setup({selected:"ku"});
  const field=live.el("storyBody");field.value="Xwendekar";
  await live.el("dictate").hooks.click();
  A.equal(JSON.stringify(live.queries[0]),'{"langs":["kmr"],"processLocally":true,"quality":"dictation"}');
  const rec=live.instances[0];A(rec.started);A(rec.processLocally);A.equal(rec.lang,"kmr");
  rec.onstart();A.equal(live.el("dictate").attrs["aria-pressed"],"true");
  rec.onresult({resultIndex:0,results:[result("ignored",false)]});A.equal(field.value,"Xwendekar");
  rec.onresult({resultIndex:0,results:[result(" dibêje",true)]});
  rec.onresult({resultIndex:0,results:[result(" dibêje",true),result("silav",true)]});
  A.equal(field.value,"Xwendekar dibêje silav");A.equal(live.inputs,2);
  await live.el("dictate").hooks.click();A(rec.stopped);
  rec.onend();A.equal(live.el("dictate").attrs["aria-pressed"],"false");
  await live.el("dictate").hooks.click();
  const denied=live.instances[1];denied.onerror({error:"not-allowed"});
  A.match(live.el("voiceStatus").textContent,/izni/);
  A(denied.aborted);A.equal(field.value,"Xwendekar dibêje silav");
  await live.el("dictate").hooks.click();
  const interrupted=live.instances[2];live.winEvents.pagehide();
  A(interrupted.aborted);
  interrupted.onresult({resultIndex:0,results:[result("must not insert",true)]});
  A.equal(live.inputs,2);
  let resolve;
  const slow=setup({available:()=>new Promise(done=>{resolve=done;})});
  const pending=slow.el("dictate").hooks.click();
  slow.el("storyLanguage").hooks.change();resolve("available");await pending;
  A.equal(slow.instances.length,0);
  A(!/getUserMedia|MediaRecorder|\.install\s*\(|\bfetch\s*\(/.test(script));
  console.log("Local dictation: capability/locale gating, no cloud/install, final results only, existing prose, start/stop, denial and stale-session protection passed.");
})().catch(error=>{console.error(error);process.exitCode=1;});
