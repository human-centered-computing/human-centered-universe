import {createPrivateKey,sign} from "node:crypto";

const target = "human-centered-computing/human-centered-universe";
const root = "/repos/" + target;
const targetId = 1356532738;
const api = "https://api.github.com";
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const sha = /^[0-9a-f]{40}$/;
const positive = x => /^[1-9]\d*$/.test(String(x)) && Number.isSafeInteger(Number(x));
const unavailable = () => new Error("Public GitHub draft review unavailable");
const b64url = x => Buffer.from(JSON.stringify(x)).toString("base64url");

export function githubPublicDraftQueue({appId,installationId,repoId,key},
    {fetchImpl=globalThis.fetch,now=Date.now}={}) {
  if (![appId,installationId].every(positive) || String(repoId)!==String(targetId) || !key) throw unavailable();
  const pk = createPrivateKey(key);
  if (pk.asymmetricKeyType !== "rsa" || (pk.asymmetricKeyDetails?.modulusLength||0)<2048) throw unavailable();
  const exact = r => r?.id === Number(repoId) && r.full_name === target && r.private === false;
  const request = (path,token,method="GET",data,raw=false) => fetchImpl(api+path,{
    method,redirect:"error",signal:AbortSignal.timeout(10_000),
    headers:{Authorization:"Bearer "+token,Accept:raw?"application/vnd.github.raw+json":"application/vnd.github+json",
      "X-GitHub-Api-Version":"2022-11-28",...(data?{"Content-Type":"application/json"}:{})},
    ...(data?{body:JSON.stringify(data)}:{})
  });
  async function tokenForRepo(){
    const n=Math.floor(now()/1000);
    const encoded=b64url({alg:"RS256",typ:"JWT"})+"."+b64url({iss:String(appId),iat:n-60,exp:n+240});
    const jwt=encoded+"."+sign("RSA-SHA256",Buffer.from(encoded),pk).toString("base64url");
    const res=await request("/app/installations/"+installationId+"/access_tokens",jwt,"POST",{
      repository_ids:[Number(repoId)],permissions:{metadata:"read",contents:"write",pull_requests:"write"}
    });
    if(res.status!==201) throw unavailable();
    const p=await res.json();
    if(p.repository_selection!=="selected" || p.repositories?.length!==1 || !exact(p.repositories[0]) ||
        p.permissions?.metadata!=="read" || p.permissions?.contents!=="write" || p.permissions?.pull_requests!=="write" ||
        Object.keys(p.permissions).some(k=>!["metadata","contents","pull_requests"].includes(k)) ||
        typeof p.token!=="string" || !/^[A-Za-z0-9_-]{24,512}$/.test(p.token) || !(Date.parse(p.expires_at)>now()))
      throw unavailable();
    return p.token;
  }
  async function verifyRepo(token,branch){
    const r=await request(root,token);
    if(r.status!==200) throw unavailable();
    const p=await r.json();
    if(!exact(p) || p.visibility!=="public" || p.archived!==false || p.disabled!==false || p.fork!==false ||
        p.default_branch!=="main" || branch===p.default_branch) throw unavailable();
  }
  async function ref(token,branch){
    const r=await request(root+"/git/ref/heads/"+branch,token);
    if(r.status===404) return null;
    if(r.status!==200) throw unavailable();
    const p=await r.json();
    if(p.ref!=="refs/heads/"+branch || p.object?.type!=="commit" || !sha.test(p.object.sha)) throw unavailable();
    return p.object.sha;
  }
  async function matchFile(token,path,branch,bytes){
    const r=await request(path+"?ref="+branch,token,"GET",undefined,true);
    if(r.status===404) return false;
    if(r.status!==200 || !r.body) throw unavailable();
    const reader=r.body.getReader(); let offset=0;
    try {
      for (;;) {
        const {done,value}=await reader.read();
        if(done) break;
        if(offset+value.length>bytes.length || !bytes.subarray(offset,offset+value.length).equals(Buffer.from(value))) throw unavailable();
        offset+=value.length;
      }
    } finally { void reader.cancel().catch(()=>{}); }
    if(offset!==bytes.length) throw unavailable();
    return true;
  }
  function prUrl(p,branch){
    if(!exact(p?.head?.repo) || !exact(p?.base?.repo) || p.head.ref!==branch || p.base.ref!=="main" ||
        p.state!=="open" || p.draft!==true || !positive(p.number) ||
        p.html_url!=="https://github.com/"+target+"/pull/"+p.number) throw unavailable();
    return p.html_url;
  }
  async function findPr(token,branch){
    const params=new URLSearchParams({state:"all",head:"human-centered-computing:"+branch,base:"main",per_page:"2"});
    const r=await request(root+"/pulls?"+params,token);
    if(r.status!==200) throw unavailable();
    const prs=await r.json();
    if(!Array.isArray(prs) || prs.length>1) throw unavailable();
    return prs.length ? prUrl(prs[0],branch) : null;
  }
  return async record => {
    if(!uuid.test(record?.receipt||"") || record.status!=="public_draft_review" ||
        !positive(record.author?.githubId) || !/^[A-Za-z0-9][A-Za-z0-9-]{0,38}$/.test(record.author?.githubLogin||""))
      throw unavailable();
    const bytes=Buffer.from(JSON.stringify(record)+"\n");
    if(bytes.length>7200000) throw unavailable();
    const branch="hcu-public-intake/"+record.receipt;
    const path=root+"/contents/review-intake/"+record.receipt+".json";
    const token=await tokenForRepo();
    await verifyRepo(token,branch);
    if(!await ref(token,branch)) {
      const base=await ref(token,"main");
      if(!base) throw unavailable();
      await verifyRepo(token,branch);
      let opened;
      try {opened=await request(root+"/git/refs",token,"POST",{ref:"refs/heads/"+branch,sha:base});}
      catch {/* An uncertain response is verified by an exact ref lookup. */}
      if(opened && ![201,409,422].includes(opened.status)) throw unavailable();
      if(!await ref(token,branch)) throw unavailable();
    }
    if(!await matchFile(token,path,branch,bytes)) {
      await verifyRepo(token,branch);
      let written;
      try {written=await request(path,token,"PUT",{
        branch,message:"Add public review intake "+record.receipt,content:bytes.toString("base64")
      });} catch {/* Read the same receipt before continuing. */}
      if(written && ![201,409,422].includes(written.status)) throw unavailable();
      if(!await matchFile(token,path,branch,bytes)) throw unavailable();
    }
    const existing=await findPr(token,branch);
    if(existing) return existing;
    await verifyRepo(token,branch);
    let opened;
    try {opened=await request(root+"/pulls",token,"POST",{
      head:branch,base:"main",draft:true,maintainer_can_modify:false,
      title:"Public story review "+record.receipt,
      body:"Public review draft. Submission by GitHub account `"+record.author.githubLogin+
        "` (verified numeric account "+record.author.githubId+"). This service does not merge or publish to the book."
    });} catch {/* Recover a possibly created draft via its unique head. */}
    if(opened?.status===201) return prUrl(await opened.json(),branch);
    if(opened && ![409,422].includes(opened.status)) throw unavailable();
    const recovered=await findPr(token,branch);
    if(!recovered) throw unavailable();
    return recovered;
  };
}
