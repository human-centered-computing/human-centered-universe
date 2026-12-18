"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const {createHash,webcrypto}=require("node:crypto");
const playerCode=fs.readFileSync("web/assets/home-narration.v1.js","utf8");
const manifestCode=fs.readFileSync("web/assets/home-narration-manifest.v1.js","utf8");
const defined=["en","tr","de","ar","ku","es","ja","zh-CN","fr","ru"];
const hash=t=>createHash("sha256").update(t,"utf8").digest("hex");
const wait=()=>new Promise(resolve=>setImmediate(resolve));
class Elem{
  constructor(tag){this.tagName=tag;this.children=[];this.textContent="";this.disabled=false;this.attrs={};this.events={};}
  setAttribute(k,v){this.attrs[k]=v;}
  append(...nodes){this.children.push(...nodes);}
  addEventListener(k,f){this.events[k]=f;}
  remove(){this.removed=true;}
  click(){this.events.click?.();}
}
function testEnv({fail=false}={}){
  const players=[];
  class Media{
    constructor(){this.events={};this.currentTime=0;this.plays=0;players.push(this);}
    addEventListener(k,f){this.events[k]=f;}
    play(){this.plays++;return fail?Promise.reject(new Error("decode")):Promise.resolve();}
    pause(){this.paused=true;}
    removeAttribute(k){delete this[k];}
    load(){this.unloaded=true;}
  }
  const window={};
  vm.runInNewContext(manifestCode+"\n"+playerCode,{
    window,crypto:{subtle:{digest:async(algorithm,bytes)=>{assert.equal(algorithm,"SHA-256");return new Uint8Array(createHash("sha256").update(bytes).digest()).buffer;}}},TextEncoder,Audio:Media,document:{createElement:t=>new Elem(t)}
  });
  return {media:players,app:window.HCUHomeNarration,manifest:window.HCUHomeNarrationManifest};
}
const synthManifest=(locale,text)=>({version:1,recordings:{
  [locale]:{status:"approved_static",locale,text_sha256:hash(text),audio_sha256:"a".repeat(64),copy_revision:"c".repeat(40)}
}});
(async()=>{
  assert.equal(Buffer.from(await webcrypto.subtle.digest("SHA-256",new TextEncoder().encode("Giriş"))).toString("hex"),hash("Giriş"));
  const {media,app,manifest}=testEnv();
  assert.equal(manifest.version,1);
  for(const [locale,recording] of Object.entries(manifest.recordings)){
    assert(defined.includes(locale));
    assert.equal(recording.locale,locale);
    assert.equal(recording.status,"approved_static");
    assert.match(recording.copy_revision,/^[a-f0-9]{40}$/);
    assert.match(recording.text_sha256,/^[a-f0-9]{64}$/);
    assert.equal(hash(fs.readFileSync("web/assets/audio/home-intro/"+locale+".mp3")),recording.audio_sha256);
  }
  // The missing-recording suite uses an empty manifest whether or not the site has recordings.
  for(const locale of defined){
    const root=new Elem("div");
    app.mount({root,locale,text:"sample",manifest:{version:1,recordings:{}}});
    assert(root.children[0].disabled);
    assert(root.children[1].textContent);
    assert.equal(root.children[1].attrs.role,"status");
    assert.equal(root.children[1].attrs["aria-live"],"polite");
    root.children[0].click();
  }
  assert.equal(media.length,0);
  const body="Artêş\n\nDengê Kurmancî.";
  let root=new Elem("div");
  app.mount({root,locale:"ku",text:body,manifest:synthManifest("tr",body)});
  await wait();
  assert(root.children[0].disabled);assert.equal(media.length,0);
  root=new Elem("div");
  app.mount({root,locale:"ku",text:body+" ",manifest:synthManifest("ku",body)});
  await wait();
  assert(root.children[0].disabled);assert.equal(media.length,0);
  root=new Elem("div");
  app.mount({root,locale:"ku",text:body,manifest:synthManifest("ku",body)});
  await wait();
  const [button,status]=root.children;
  assert.equal(status.textContent,"");assert(!button.disabled);
  assert.equal(media.length,0);
  button.click();assert.equal(media.length,1);
  assert.equal(media[0].src,"./assets/audio/home-intro/ku.mp3?v=aaaaaaaaaaaa");
  assert.equal(media[0].plays,1);
  media[0].currentTime=2;
  button.click();assert(media[0].paused&&media[0].unloaded);assert.equal(media[0].currentTime,0);
  button.click();assert.equal(media.length,2);
  const replacement=new Elem("div");
  app.mount({root:replacement,locale:"en",text:"new page"});
  assert(media[1].paused&&media[1].unloaded);assert(button.removed);
  assert(!replacement.children[0].removed);assert(replacement.children[0].disabled);
  app.destroy();assert(replacement.children[0].removed);
  const late=new Elem("div");
  app.mount({root:late,locale:"zh-CN",text:"三",manifest:synthManifest("zh-CN","三")});
  app.destroy();await wait();assert(late.children[0].disabled);assert.equal(media.length,2);
  const p=testEnv({fail:true}), f=new Elem("div");
  p.app.mount({root:f,locale:"en",text:"Read this.",manifest:synthManifest("en","Read this.")});
  await wait();f.children[0].click();await wait();
  assert.match(f.children[1].textContent,/could not be played/);assert(p.media[0].unloaded);
  f.children[0].click();assert.equal(p.media.length,2);
  assert(!/speechSynthesis|SpeechSynthesisUtterance|autoplay|fetch\(/.test(playerCode));
  console.log("Home narration: ten localized disabled controls, exact locale/text gating, no autoplay, click/stop/restart, disposal, stale digest and media failure passed.");
})().catch(error=>{console.error(error);process.exitCode=1;});
