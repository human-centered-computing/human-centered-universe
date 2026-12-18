import {generateKeyPairSync} from "node:crypto";
import test from "node:test";
import assert from "node:assert/strict";
import {githubPublicDraftQueue} from "./github-public-draft-queue.mjs";
const {privateKey}=generateKeyPairSync("rsa",{modulusLength:2048});
const target="human-centered-computing/human-centered-universe", root="/repos/"+target;
const repo={id:1356532738,full_name:target,private:false,visibility:"public",fork:false,archived:false,disabled:false,default_branch:"main"};
const record={receipt:"00001111-2222-3333-4444-555566667777",status:"public_draft_review",
 author:{githubId:7,githubLogin:"synthetic-account"},title:"Synthetic",body:"Synthetic story only."};
const branch="hcu-public-intake/"+record.receipt, url="https://github.com/"+target+"/pull/99";
const pr={number:99,state:"open",draft:true,html_url:url,base:{ref:"main",repo},head:{ref:branch,repo}};
const json=(x,status=200)=>Response.json(x,{status});
function fixture({metadata=repo,scope={},losePr=false}={}) {
 const calls=[]; let created=false, bytes, result;
 const save=githubPublicDraftQueue({appId:1,installationId:2,repoId:1356532738,key:privateKey.export({format:"pem",type:"pkcs8"})},
 {fetchImpl:async (url,init)=>{
   const u=new URL(url);
   assert.equal(u.origin,"https://api.github.com"); assert.equal(init.redirect,"error");
   const body=init.body?JSON.parse(init.body):null;
   calls.push({path:u.pathname,method:init.method,body});
   if(u.pathname===root) return json(metadata);
   if(u.pathname.endsWith("/access_tokens")) {
     assert.deepEqual(body,{repository_ids:[1356532738],permissions:{metadata:"read",contents:"write",pull_requests:"write"}});
     return json({repositories:[repo],repository_selection:"selected",permissions:{contents:"write",pull_requests:"write",metadata:"read"},
       token:"x".repeat(32),expires_at:new Date(Date.now()+600000).toISOString(),...scope},201);
   }
   if(u.pathname===root+"/git/ref/heads/main")
     return json({ref:"refs/heads/main",object:{type:"commit",sha:"a".repeat(40)}});
   if(u.pathname===root+"/git/ref/heads/"+branch)
     return created?json({ref:"refs/heads/"+branch,object:{type:"commit",sha:"a".repeat(40)}}):new Response(null,{status:404});
   if(u.pathname===root+"/git/refs") {
     assert.deepEqual(body,{ref:"refs/heads/"+branch,sha:"a".repeat(40)}); created=true; return json({},201);
   }
   if(u.pathname===root+"/contents/review-intake/"+record.receipt+".json") {
     assert(created);
     if(init.method==="GET"){
       assert.equal(u.searchParams.get("ref"),branch); return bytes?new Response(bytes):new Response(null,{status:404});
     }
     assert.equal(init.method,"PUT"); assert.equal(body.branch,branch); assert.equal(body.sha,undefined);
     bytes=Buffer.from(body.content,"base64").toString(); assert.deepEqual(JSON.parse(bytes),record);
     return json({},201);
   }
   if(u.pathname===root+"/pulls") {
     if(init.method==="GET"){
       assert.equal(u.searchParams.get("head"),"human-centered-computing:"+branch);
       return json(result?[result]:[]);
     }
     assert.equal(init.method,"POST"); assert.equal(body.base,"main"); assert.equal(body.head,branch);
     assert.equal(body.draft,true); assert.equal(body.maintainer_can_modify,false); assert.match(body.body,/synthetic-account.*numeric account 7/);
     result=pr;
     if(losePr) throw Error("mock response lost");
     return json(result,201);
   }
   throw Error("unexpected endpoint");
 }});
 return {save,calls};
}
test("exact public scope, branch-only append and draft PR recovered idempotently",async()=>{
 for(const losePr of [false,true]){
   const f=fixture({losePr}); assert.equal(await f.save(record),url); assert.equal(await f.save(record),url);
   const writes=f.calls.filter(c=>c.method!=="GET"&&!c.path.endsWith("/access_tokens"));
   assert.deepEqual(writes.map(x=>x.method),["POST","PUT","POST"]);
   assert(!f.calls.some(c=>c.path.includes("/merge") || c.path.includes("/deployments") || c.path.includes("/releases")));
   await assert.rejects(f.save({...record,body:"Conflicting receipt payload"}));
 }
});
test("rejects private, wrong repository, alternate branch defaults and expanded grants without writes",async()=>{
 for(const f of [fixture({metadata:{...repo,private:true,visibility:"private"}}),fixture({metadata:{...repo,id:4}}),
   fixture({metadata:{...repo,default_branch:branch}}),fixture({scope:{repositories:[repo,repo]}})]){
   await assert.rejects(f.save(record));
   assert.equal(f.calls.filter(c=>c.method!=="GET"&&!c.path.endsWith("/access_tokens")).length,0);
 }
});
