const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const vm = require("node:vm");
const source = process.env.HCU_CLIENT_SOURCE ??
  readFileSync(require("node:path").join(__dirname,"../web/assets/story-private-review-pilot.v1.js"),"utf8");
const pilot = "https://example.test", writer = "https://human-centered-computing.github.io";
const canonical="https://github.com/human-centered-computing/human-centered-universe/pull/17";
function editor(config = pilot, origin = writer, prUrl = canonical, reviewStatus = "public_draft_review") {
  const popup = {close(){}}, events = {}, calls = [], timers = new Map();
  let open = 0, count = 0, output;
  const node = () => ({hidden:false,children:[],events:{}, append(...nodes){this.children.push(...nodes);},
    setAttribute(){},focus(){}, addEventListener(type,fn){this.events[type]=fn;},after(n){output=n;}});
  const inputs = Object.fromEntries(["intakeExport","storySignIn","storySignUp","storyGitHubHelp","storyTitle","storyBody","storyLanguage"].map(id=>[id,node()]));
  Object.assign(inputs.storyTitle,{value:"Testing"}); Object.assign(inputs.storyLanguage,{value:"tr"});
  Object.assign(inputs.storyBody,{value:"Private draft never disclosed at sign-in."});
  vm.runInNewContext(source.replace('configuredOrigin = ""','configuredOrigin = '+JSON.stringify(config)), {
    location:{origin}, URL, Uint8Array, AbortSignal, btoa,
    crypto:require("node:crypto").webcrypto, hcuReadReviewCover:()=>({alt:"test cover",blob:new Blob(["fake-test-bytes"])}),
    document:{documentElement:{lang:"tr"},getElementById:id=>inputs[id],createElement:node},
    window:{open(url){open++;calls.push(url);return popup;},addEventListener(type,fn){events[type]=fn;}},
    async fetch(url,init){calls.push({url:String(url),init});if(calls.length===2)throw new Error("response lost");
      return {status:200,json:async()=>({receipt:"01234567-1234-1234-1234-0123456789ab",status:reviewStatus,prUrl})};},
    setTimeout(fn){timers.set(++count,fn);return count;}, clearTimeout(id){timers.delete(id);}
  });
  return {inputs,output,popup,events,calls,count:()=>open};
}
(async ()=>{
  for (const [cfg,origin] of [["",writer],["http://example.test",writer],[pilot+"/path",writer],[pilot,"https://elsewhere.test"]]) {
    const e=editor(cfg,origin);
    assert.equal(e.output,undefined); assert.equal(e.inputs.intakeExport.hidden,false);
    assert.equal(e.count(),0); assert.equal(e.calls.length,0);
  }
  const e=editor();
  const [start,consent,confirm,cancel,status]=e.output.children;
  assert(e.inputs.intakeExport.hidden); assert(e.inputs.storySignIn.hidden); assert(e.inputs.storySignUp.hidden);
  assert(confirm.hidden); assert.equal(start.textContent,"Hikâyemi incelemeye gönder"); assert.match(status.textContent,/Herkese açık GitHub/); await confirm.events.click(); assert.equal(e.calls.length,0);
  start.events.click();
  assert.equal(e.count(),1); const url=new URL(e.calls[0]); assert.equal(url.pathname,"/auth/start");
  assert.deepEqual([...url.searchParams.keys()],["nonce"]);
  const data={type:"hcu-review-auth",nonce:url.searchParams.get("nonce"),ticket:"t".repeat(43),login:"pilot-user"};
  for (const event of [{origin:"https://evil.test",source:e.popup,data},{origin:pilot,source:{},data},
    {origin:pilot,source:e.popup,data:{...data,nonce:"other"}}]) e.events.message(event);
  assert(confirm.hidden); assert.equal(e.calls.length,1);
  e.events.message({origin:pilot,source:e.popup,data});
  assert(!confirm.hidden); assert(start.hidden); assert.equal(confirm.textContent,"Hikâyemi incelemeye gönder"); assert.match(consent.textContent,/@pilot-user.*herkese açık.*Taslak PR/); assert.equal(e.calls.length,1);
  await confirm.events.click();
  const first=e.calls[1];
  assert.equal(first.url,pilot+"/public-pr-submissions");
  assert.equal(first.init.credentials,"omit"); assert.equal(first.init.redirect,"error");
  assert.equal(first.init.headers.Authorization,"Bearer "+data.ticket);
  assert.deepEqual(JSON.parse(first.init.body),{title:"Testing",body:e.inputs.storyBody.value,language:"tr",
    cover:{pngBase64:Buffer.from("fake-test-bytes").toString("base64"),alt:"test cover"},publicDisclosureConsent:true});
  assert(cancel.hidden); assert.equal(e.count(),1); e.inputs.storyBody.value="Never substitute altered contents on retry";
  await confirm.events.click(); assert.equal(e.calls[2].init.body,first.init.body); assert.equal(e.count(),1);
  assert.match(status.textContent,/01234567-1234-1234-1234-0123456789ab/); assert(confirm.hidden); assert(start.hidden); assert.equal(status.children[0].href,canonical);
  for(const [link,outcome] of [[canonical+"?x=1","public_draft_review"],["https://example.test/pull/17","public_draft_review"],["https://github.com/other/repo/pull/17","public_draft_review"],[canonical,"in_review"]]) {
    const bad=editor(pilot,writer,link,outcome);
    const [start,,send,,notice]=bad.output.children;
    start.events.click();
    const nonce=new URL(bad.calls[0]).searchParams.get("nonce");
    bad.events.message({origin:pilot,source:bad.popup,data:{...data,nonce}});
    await send.events.click(); await send.events.click();
    assert.equal(notice.children.length,0);
    assert(!send.hidden); assert.equal(bad.count(),1);
  }
  console.log("PASS: disabled fallback, strict popup binding, explicit consent, sanitized-cover contract, immutable retry and receipt.");
})().catch(error=>{console.error(error);process.exitCode=1;});
