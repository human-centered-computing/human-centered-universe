import { createPrivateKey, sign } from "node:crypto";

const base = "https://api.github.com";
const apiVersion = "2022-11-28";
const cap = 7_200_000;
const receiptPattern = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/;
const ownerPattern = /^[A-Za-z0-9][A-Za-z0-9-]{0,38}$/;
const repoPattern = /^[A-Za-z0-9_.-]{1,100}$/;
const branchPattern = /^[A-Za-z0-9][A-Za-z0-9_-]{0,99}$/;
const id = s => /^[1-9]\d*$/.test(String(s)) && Number.isSafeInteger(Number(s));
const failure = () => new Error("Private GitHub intake unavailable");

export function githubPrivateQueue(config, {fetchImpl = globalThis.fetch, now = Date.now} = {}) {
  const {appId, installationId, repoId, owner, repo, branch, key} = config;
  if (!id(appId) || !id(installationId) || !id(repoId) || !ownerPattern.test(owner||"") ||
      !repoPattern.test(repo||"") || [".",".."].includes(repo) || !branchPattern.test(branch||"") ||
      repo.toLowerCase() === "human-centered-universe" || !key) throw failure();
  let privateKey;
  try { privateKey = createPrivateKey(key); } catch { throw failure(); }
  if (privateKey.asymmetricKeyType !== "rsa" || (privateKey.asymmetricKeyDetails?.modulusLength||0) < 2048)
    throw failure();

  const fullName = owner + "/" + repo;
  const repoPath = "/repos/" + encodeURIComponent(owner) + "/" + encodeURIComponent(repo);
  const json64 = value => Buffer.from(JSON.stringify(value)).toString("base64url");
  const exactRepo = value => value?.id === Number(repoId) && value.full_name === fullName && value.private === true;
  const request = (path, bearer, {method = "GET", body, raw = false} = {}) =>
    fetchImpl(base + path, {method, redirect:"error",signal:AbortSignal.timeout(12_000),
      headers:{Accept: raw ? "application/vnd.github.raw+json" : "application/vnd.github+json",
        Authorization:"Bearer " + bearer, "X-GitHub-Api-Version":apiVersion,
        ...(body ? {"Content-Type":"application/json"} : {})},
      ...(body ? {body:JSON.stringify(body)} : {})});
  async function mint() {
    const seconds = Math.floor(now()/1000);
    const encoded = json64({alg:"RS256",typ:"JWT"}) + "." +
      json64({iss:String(appId),iat:seconds-60,exp:seconds+240});
    const jwt = encoded + "." + sign("RSA-SHA256",Buffer.from(encoded),privateKey).toString("base64url");
    const res = await request("/app/installations/" + installationId + "/access_tokens",jwt,{
      method:"POST",body:{repository_ids:[Number(repoId)],permissions:{contents:"write",metadata:"read"}}
    });
    if (res.status !== 201) throw failure();
    const p = await res.json();
    if (p.repository_selection !== "selected" || !Array.isArray(p.repositories) ||
        p.repositories.length !== 1 || !exactRepo(p.repositories[0]) ||
        p.permissions?.contents !== "write" || p.permissions?.metadata !== "read" ||
        Object.keys(p.permissions).some(k => !["contents","metadata"].includes(k)) ||
        typeof p.token !== "string" || !/^[A-Za-z0-9_-]{24,512}$/.test(p.token) ||
        !(Date.parse(p.expires_at) > now())) throw failure();
    return p.token;
  }
  async function verify(token) {
    const r = await request(repoPath,token);
    if (r.status !== 200) throw failure();
    const value = await r.json();
    if (!exactRepo(value) || value.visibility !== "private" || value.fork !== false ||
        value.has_pages !== false || value.archived !== false || value.disabled !== false) throw failure();
  }
  async function matchingReceipt(path, token, bytes) {
    // The dedicated queue has no other writers. Compare the exact payload on retry,
    // not just receipt ID, and never send a file SHA to GitHub (would permit replacing it).
    const res = await request(path + "?ref=" + encodeURIComponent(branch),token,{raw:true});
    if (res.status === 404) return false;
    if (res.status !== 200 || !res.body) throw failure();
    const reader = res.body.getReader();
    let offset = 0;
    try {
      for (;;) {
        const {done,value} = await reader.read();
        if (done) break;
        if (offset + value.length > bytes.length ||
            !bytes.subarray(offset,offset+value.length).equals(Buffer.from(value))) throw failure();
        offset += value.length;
      }
      if (offset !== bytes.length) throw failure();
    } finally { void reader.cancel().catch(() => {}); }
    return true;
  }
  return async record => {
    if (!receiptPattern.test(record?.receipt||"") || record.status !== "in_review") throw failure();
    const bytes = Buffer.from(JSON.stringify(record)+"\n");
    if (bytes.length > cap) throw failure();
    const token = await mint();
    const path = repoPath + "/contents/intake/" + record.receipt + ".json";
    await verify(token);
    if (await matchingReceipt(path,token,bytes)) return;
    await verify(token);
    let res;
    try {
      res = await request(path,token,{method:"PUT",body:{
        branch,message:"Record private story review receipt " + record.receipt,content:bytes.toString("base64")
      }});
    } catch {
      // A timeout could hide a completed write. Recovery reads the same receipt.
      await verify(token);
      if (await matchingReceipt(path,token,bytes)) return;
      throw failure();
    }
    if (res.status === 201) return;
    if ([409,422].includes(res.status)) {
      await verify(token);
      if (await matchingReceipt(path,token,bytes)) return;
    }
    throw failure();
  };
}
