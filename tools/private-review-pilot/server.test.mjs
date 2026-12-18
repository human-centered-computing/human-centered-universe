import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createHash } from 'node:crypto';
import { WRITER_ORIGIN, createPilot, validateSubmission } from './server.mjs';

const hash = value => createHash('sha256').update(value).digest('base64url');
const nonce = 'A'.repeat(43);
const redirect = 'https://review.example/auth/callback';
const language = new Set(['tr','cy']);
const payload = {title:'Örnek', body:'Bir fener yandı.', language:'cy',consent:true};
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a/9kAAAAASUVORK5CYII=', 'base64').toString('base64');

test('limits, consent, catalog, and client identity rejection',()=>{
  assert.deepEqual(validateSubmission(payload,language),{title:payload.title,body:payload.body,language:'cy',cover:null});
  assert.deepEqual(validateSubmission({...payload,cover:{pngBase64:png,alt:'A light'}},language).cover,{pngBase64:png,alt:'A light'});
  for(const patch of [
    {consent:false},{language:'xx'},{author:{id:1}},{body:'x'.repeat(100001)},{title:' '},
    {cover:{alt:'',pngBase64:png}},{cover:{alt:'x',pngBase64:'YQ=='}}
  ]) assert.throws(()=>validateSubmission({...payload,...patch},language),/invalid_submission/);
});

test('GitHub state and PKCE, origin, explicit consent, private receipt, expiry and retry',async t=>{
  let time = Date.now(), profileId = 1234, challenge;
  const writes=[], publicWrites=[], outbound=[];
  const fetchFn = async (url, opts) => {
    outbound.push(url);
    if(url==='https://github.com/login/oauth/access_token'){
      assert.equal(opts.body.get('redirect_uri'),redirect);
      assert.equal(hash(opts.body.get('code_verifier')),challenge);
      assert.equal(opts.body.get('client_secret'),'fake-secret-for-test');
      assert.equal(opts.body.get('code'),'test-only');
      return new Response(JSON.stringify({access_token:'fake-github-token'}),{status:200});
    }
    assert.equal(url,'https://api.github.com/user');
    assert.equal(opts.headers.Authorization,'Bearer fake-github-token');
    return new Response(JSON.stringify({id:profileId,login:'example-user',email:'unused@example.test'}),{status:200});
  };
  const server=createPilot({redirect,clientId:'example-client',clientSecret:'fake-secret-for-test',
    languages:language,pilotIds:new Set([1234]),now:()=>time,enqueue:async x=>writes.push(x),enqueuePublic:async item=>{publicWrites.push(item);return 'https://github.com/human-centered-computing/human-centered-universe/pull/99';},fetchFn});
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>server.close());
  const base='http://127.0.0.1:'+server.address().port;
  const get=(route)=>fetch(base+route,{redirect:'manual'});
  const start=async()=>{
    const r=await get('/auth/start?nonce='+nonce);
    assert.equal(r.status,302);
    const u=new URL(r.headers.get('Location'));
    assert.equal(u.origin,'https://github.com');
    assert.equal(u.searchParams.get('scope'),null);
    assert.equal(u.searchParams.get('code_challenge_method'),'S256');
    challenge=u.searchParams.get('code_challenge');
    assert.ok(challenge);
    return '/auth/callback?state='+u.searchParams.get('state')+'&code=test-only';
  };
  const post=(ticket,obj,origin=WRITER_ORIGIN,path='/submissions')=>fetch(base+path,{method:'POST',headers:{
    Origin:origin,'Content-Type':'application/json',Authorization:'Bearer '+ticket},body:JSON.stringify(obj)});
  assert.equal((await get('/auth/callback?state='+nonce+'&code=test-only')).status,400);
  assert.equal(outbound.length,0);
  const callback=await start(), result=await get(callback);
  const frame=await result.text();
  assert.match(frame,/window.opener.postMessage/);
  assert.match(frame,/human-centered-computing\.github\.io/);
  assert.doesNotMatch(frame,/fake-(github-token|secret)/);
  assert.match(result.headers.get('Cache-Control'),/no-store/);
  const ticket=frame.match(/"ticket":"([A-Za-z0-9_-]+)"/)[1];
  assert.equal((await get(callback)).status,400);
  assert.equal(outbound.length,2);
  assert.equal((await post(ticket,payload,'https://wrong.example')).status,403);
  assert.equal((await post(ticket,{...payload,consent:false})).status,400);
  assert.equal(writes.length,0);
  const first=await post(ticket,payload);
  assert.equal(first.status,201);
  assert.equal(first.headers.get('Access-Control-Allow-Origin'),WRITER_ORIGIN);
  const receipt=await first.json();
  assert.equal(receipt.status,'in_review');
  assert.equal(writes[0].author.githubId,1234);
  assert.equal(writes[0].author.githubLogin,'example-user');
  assert.equal(writes[0].body,payload.body);
  assert.doesNotMatch(JSON.stringify(writes),/unused@example|fake-/);
  assert.deepEqual(await (await post(ticket,payload)).json(),receipt);
  assert.equal(writes.length,1);
  const publicPath='/public-pr-submissions';
  const publicTicket=(await (await get(await start())).text()).match(/"ticket":"([A-Za-z0-9_-]+)"/)[1];
  const {consent:discard, ...fields}=payload;
  assert.equal((await post(publicTicket,payload,WRITER_ORIGIN,publicPath)).status,400);
  assert.equal((await post(publicTicket,{...fields,publicDisclosureConsent:true})).status,400);
  assert.equal(publicWrites.length,0);
  const publicFields={...fields,publicDisclosureConsent:true};
  const publicResult=await post(publicTicket,publicFields,WRITER_ORIGIN,publicPath);
  assert.equal(publicResult.status,201);
  const publicReceipt=await publicResult.json();
  assert.equal(publicReceipt.status,'public_draft_review');
  assert.match(publicReceipt.prUrl,/\/pull\/99$/);
  assert.equal(publicWrites[0].author.githubLogin,'example-user');
  assert.equal((await post(publicTicket,payload)).status,409);
  assert.deepEqual(await (await post(publicTicket,publicFields,WRITER_ORIGIN,publicPath)).json(),publicReceipt);
  assert.equal(publicWrites.length,1);
  time += 310000;
  assert.equal((await post(ticket,payload)).status,401);
  profileId=4321;
  const denied=await (await get(await start())).text();
  assert.match(denied,/not_in_pilot/);
  assert.doesNotMatch(denied,/"ticket"/);
  assert.equal(writes.length,1);
});
