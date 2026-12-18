import { generateKeyPairSync, verify } from "node:crypto";
import test from "node:test";
import assert from "node:assert/strict";
import { githubPrivateQueue } from "./github-private-queue.mjs";

const {privateKey,publicKey} = generateKeyPairSync("rsa",{modulusLength:2048});
const opts = {appId:1,installationId:2,repoId:3,owner:"example-owner",repo:"dedicated-private-intake",branch:"main",
  key:privateKey.export({type:"pkcs8",format:"pem"})};
const time = Date.parse("2026-12-18T00:00:00Z");
const exact = {id:3, full_name:"example-owner/dedicated-private-intake", private:true};
const details = {...exact,visibility:"private",has_pages:false,fork:false,archived:false,disabled:false};
const path = "/repos/" + exact.full_name;
const record = {receipt:"00001111-2222-3333-4444-555566667777",status:"in_review",title:"Synthetic only",body:"Test."};
const raw = JSON.stringify(record)+"\n";
const json = (body,status=200) => Response.json(body,{status});

function fixture({scope={}, checks=[details], initial, putResult=201, lost=false}={}) {
  let count=0, value=initial;
  const requests=[];
  const enqueue=githubPrivateQueue(opts,{now:()=>time,fetchImpl:async (url,init)=>{
    assert.equal(new URL(url).origin,"https://api.github.com");
    assert.equal(init.redirect,"error"); assert(init.signal);
    const u=new URL(url), req={path:u.pathname,method:init.method,body:init.body}; requests.push(req);
    if (u.pathname.endsWith("/access_tokens")) {
      const [,jwt]=init.headers.Authorization.split(" ");
      const [header,claims,signature]=jwt.split(".");
      assert.equal(JSON.parse(Buffer.from(header,"base64url")).alg,"RS256");
      assert.equal(JSON.parse(Buffer.from(claims,"base64url")).iss,"1");
      assert(verify("RSA-SHA256",Buffer.from(header+"."+claims),publicKey,Buffer.from(signature,"base64url")));
      assert.deepEqual(JSON.parse(init.body),{repository_ids:[3],permissions:{contents:"write",metadata:"read"}});
      return json({token:"ghs_"+ "x".repeat(32),expires_at:new Date(time+3600000).toISOString(),repository_selection:"selected",
        repositories:[exact],permissions:{metadata:"read",contents:"write"},...scope},201);
    }
    if (u.pathname===path) return json(checks[Math.min(count++,checks.length-1)]);
    assert.equal(u.pathname,path+"/contents/intake/"+record.receipt+".json");
    if (init.method==="GET") {
      assert.equal(u.searchParams.get("ref"),"main");
      return value === undefined ? new Response(null,{status:404}) : new Response(value);
    }
    const body=JSON.parse(init.body);
    assert.equal(body.branch,"main"); assert.equal(body.sha,undefined);
    assert(!body.message.includes(record.title));
    assert.equal(Buffer.from(body.content,"base64").toString(),raw);
    if (putResult===201 || lost || putResult===409) value=raw;
    if (lost) throw new Error("mock connection lost");
    return new Response(null,{status:putResult});
  }});
  return {enqueue,requests};
}
const puts=s=>s.requests.filter(r=>r.method==="PUT");
test("scoped installation JWT and append-only private receipt; same-record retry makes no second write",async ()=>{
  const f=fixture(); await f.enqueue(record); await f.enqueue(record); assert.equal(puts(f).length,1);
  const changed=fixture({initial:raw+"tamper"}); await assert.rejects(changed.enqueue(record)); assert.equal(puts(changed).length,0);
});
test("fails closed for broad permission, wrong ID, public/internal, Pages and visibility change before PUT",async ()=>{
  for(const f of [fixture({scope:{permissions:{contents:"write",metadata:"read",issues:"write"}}}),
    fixture({scope:{repositories:[exact,{...exact,id:9}]}}),fixture({scope:{repository_selection:"all"}}),
    fixture({checks:[{...details,id:99}]}),fixture({checks:[{...details,private:false,visibility:"public"}]}),
    fixture({checks:[{...details,visibility:"internal"}]}),fixture({checks:[{...details,has_pages:true}]}),
    fixture({checks:[details,{...details,private:false,visibility:"public"}]})]) {
    await assert.rejects(f.enqueue(record)); assert.equal(puts(f).length,0);
  }
  assert.throws(()=>githubPrivateQueue({...opts,repo:"human-centered-universe"}));
});
test("verifies matching receipt after ambiguous write or create conflict, without overwriting",async ()=>{
  for (const mode of [{lost:true},{putResult:409}]) {
    const f=fixture(mode); await f.enqueue(record); assert.equal(puts(f).length,1);
  }
});
