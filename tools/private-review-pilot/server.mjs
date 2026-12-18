import { createServer } from 'node:http';
import { randomBytes, randomUUID, createHash } from 'node:crypto';
import { lstat, mkdir, open, readdir, link, unlink } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const WRITER_ORIGIN = 'https://human-centered-computing.github.io';
const ttl = 5 * 60_000;
const maxJson = 7_200_000;
const pngMax = 5_000_000;
const safeToken = /^[A-Za-z0-9_-]{32,64}$/;
const loginPattern = /^[A-Za-z0-9][A-Za-z0-9-]{0,38}$/;
const pngHeader = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
const random = () => randomBytes(32).toString('base64url');
const digest = s => createHash('sha256').update(s).digest('base64url');
const noControl = s => !s.includes('\u0000');
const fail = (status, code) => Object.assign(new Error(code), { status, code });
const invalid = () => fail(400, 'invalid_submission');
const required = (s, max) => typeof s === 'string' && s.length <= max && noControl(s) && !!s.trim();

async function fetchGitHubIdentity(fetchFn, config, code, verifier) {
  const body = new URLSearchParams({ client_id: config.clientId, client_secret: config.clientSecret,
    code, code_verifier: verifier, redirect_uri: config.redirect });
  const tokenResponse = await fetchFn('https://github.com/login/oauth/access_token', {
    method: 'POST', redirect: 'error', body, signal: AbortSignal.timeout(10000),
    headers: { Accept: 'application/json' }
  });
  if (!tokenResponse.ok) throw new Error('GitHub exchange failed');
  const token = (await tokenResponse.json()).access_token;
  if (typeof token !== 'string' || !token || token.length > 300) throw new Error('GitHub returned no token');
  const profile = await fetchFn('https://api.github.com/user', {
    redirect: 'error', signal: AbortSignal.timeout(10000),
    headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json',
      'User-Agent': 'HCU-Private-Review-Pilot', 'X-GitHub-Api-Version': '2022-11-28' }
  });
  if (!profile.ok) throw new Error('GitHub identity failed');
  const { id, login } = await profile.json();
  if (!Number.isSafeInteger(id) || id < 1 || typeof login !== 'string' || !loginPattern.test(login))
    throw new Error('GitHub returned an invalid identity');
  return { id, login };
}

async function readJson(req) {
  const c = req.headers['content-type']?.split(';')[0].trim().toLowerCase();
  if (c !== 'application/json') throw fail(415, 'expected_json');
  if (Number(req.headers['content-length'] || 0) > maxJson) throw fail(413, 'too_large');
  // Stop retaining bytes as soon as the cap is crossed; do not wait for an unlimited body.
  const data = await new Promise((resolveBody, reject) => {
    let size = 0;
    let complete = false;
    const chunks = [];
    req.on('data', chunk => {
      if (complete) return;
      size += chunk.length;
      if (size > maxJson) {
        complete = true;
        reject(fail(413, 'too_large'));
      } else chunks.push(chunk);
    });
    req.once('end', () => {
      if (!complete) { complete = true; resolveBody(Buffer.concat(chunks)); }
    });
    req.once('error', error => { if (!complete) { complete = true; reject(error); } });
    req.once('aborted', () => { if (!complete) { complete = true; reject(invalid()); } });
  });
  try { return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(data)); }
  catch { throw invalid(); }
}

export function validateSubmission(data, languages) {
  if (!data || typeof data !== 'object' || Array.isArray(data) ||
      Object.keys(data).some(k => !['title','body','language','cover','consent'].includes(k)) ||
      data.consent !== true || !required(data.title,160) || !required(data.body,100000) ||
      typeof data.language !== 'string' || !languages.has(data.language)) throw invalid();
  let cover = null;
  if (data.cover != null) {
    const { pngBase64: b64, alt } = data.cover;
    if (typeof data.cover !== 'object' || Array.isArray(data.cover) ||
        Object.keys(data.cover).some(k => !['pngBase64','alt'].includes(k)) ||
        !required(alt,240) || typeof b64 !== 'string' || b64.length > Math.ceil(pngMax/3)*4 ||
        !/^[A-Za-z0-9+/]+={0,2}$/.test(b64)) throw invalid();
    const bytes = Buffer.from(b64,'base64');
    if (bytes.length < 45 || bytes.length > pngMax || bytes.toString('base64') !== b64 ||
        !bytes.subarray(0,16).equals(pngHeader) ||
        bytes.readUInt32BE(16) < 1 || bytes.readUInt32BE(16) > 4096 ||
        bytes.readUInt32BE(20) < 1 || bytes.readUInt32BE(20) > 4096 ||
        !bytes.subarray(-12).equals(Buffer.from('0000000049454e44ae426082','hex'))) throw invalid();
    // Treat covers as untrusted even if the intended browser sanitized them. No raw preview served.
    cover = { pngBase64:b64, alt:alt.trim() };
  }
  return {title:data.title.trim(),body:data.body,language:data.language,cover};
}

export async function privateFileQueue(path, limit = 200) {
  const folder = resolve(path);
  await mkdir(folder,{recursive:true,mode:0o700});
  const folderInfo = await lstat(folder);
  if (!folderInfo.isDirectory() || (folderInfo.mode & 0o077) !== 0 ||
      (typeof process.getuid === 'function' && folderInfo.uid !== process.getuid()))
    throw new Error('Queue must be an owner-only 0700 directory, not a symlink');
  // Single process only. Count remnants too; full means stop accepting, never delete automatically.
  let slots = (await readdir(folder)).length;
  return async record => {
    if (slots >= limit) throw fail(503,'queue_full');
    slots++;
    const temporary = join(folder,'.tmp-' + randomUUID());
    const destination = join(folder,record.receipt + '.json');
    let exists = false, persisted = false;
    try {
      const handle = await open(temporary,'wx',0o600);
      exists = true;
      try { await handle.writeFile(JSON.stringify(record)+'\n'); await handle.sync(); }
      finally { await handle.close(); }
      await link(temporary,destination);
      persisted = true;
      const directory = await open(folder,'r');
      try { await directory.sync(); } finally { await directory.close(); }
    } finally {
      if (exists) await unlink(temporary).catch(()=>{});
      if (!persisted) slots--;
    }
  };
}

export function createPilot({ origin = WRITER_ORIGIN, redirect, clientId, clientSecret, pilotIds,
  languages, enqueue, enqueuePublic, fetchFn = globalThis.fetch, now = Date.now } = {}) {
  if (origin !== WRITER_ORIGIN || !clientId || !clientSecret || typeof enqueue !== 'function' ||
      !pilotIds?.size || !languages?.size) throw new Error('Incomplete opt-in pilot configuration');
  const redirectUrl = new URL(redirect);
  if (redirectUrl.protocol !== 'https:' || redirectUrl.pathname !== '/auth/callback' ||
      redirectUrl.search || redirectUrl.hash || redirectUrl.username || redirectUrl.password)
    throw new Error('Configure the exact public HTTPS callback URL');
  const states = new Map(), tickets = new Map();
  const prune = store => { for (const [key, val] of store) if (val.end <= now() && !val.busy) store.delete(key); };
  const headers = {'Cache-Control':'no-store','Referrer-Policy':'no-referrer',
    'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY'};
  const cors = {'Access-Control-Allow-Origin':origin,Vary:'Origin'};
  const json = (res,status,message,extras={})=>{
    res.writeHead(status,{...headers,...extras,'Content-Type':'application/json; charset=utf-8'});
    res.end(JSON.stringify(message));
  };
  const popup = (res, nonce, payload)=>{
    const scriptNonce = random();
    // Prevent any script-end sequence in browser HTML; rigid payload and fixed target origin.
    const message = JSON.stringify({type:'hcu-review-auth',nonce,...payload}).replaceAll('<','\\u003c');
    res.writeHead(200,{...headers,'Content-Type':'text/html; charset=utf-8',
      'Content-Security-Policy':"default-src 'none'; base-uri 'none'; frame-ancestors 'none'; script-src 'nonce-"+scriptNonce+"'"});
    res.end('<!doctype html><html><meta charset="utf-8"><title>HCU review</title>'+
      '<p>Return to the story editor. / Hikâye formuna dön.</p><script nonce="'+scriptNonce+'">'+
      'if(window.opener)window.opener.postMessage('+message+','+JSON.stringify(origin)+');window.close();</script>');
  };
  const server = createServer(async (req,res)=>{
    prune(states); prune(tickets);
    let responseCors = {};
    try {
      if (!req.url?.startsWith('/') || req.url.startsWith('//')) throw fail(400,'invalid_path');
      const url = new URL(req.url,'https://review.invalid');
      if (url.pathname === '/auth/start' && req.method === 'GET') {
        const nonce = url.searchParams.get('nonce');
        if (!nonce || !safeToken.test(nonce)) throw fail(400,'invalid_nonce');
        if (states.size >= 500 || tickets.size >= 500) throw fail(429,'busy');
        const state = random(), verifier = random();
        states.set(digest(state),{nonce,verifier,end:now()+ttl});
        const target = new URL('https://github.com/login/oauth/authorize');
        target.search = new URLSearchParams({client_id:clientId, redirect_uri:redirect,state,
          code_challenge:digest(verifier),code_challenge_method:'S256'}).toString();
        res.writeHead(302,{...headers,Location:target.toString()}); return res.end();
      }
      if (url.pathname === '/auth/callback' && req.method === 'GET') {
        const state = url.searchParams.get('state');
        if (!state || !safeToken.test(state)) throw fail(400,'invalid_state');
        const key = digest(state), auth = states.get(key);
        if (!auth) throw fail(400,'invalid_state');
        states.delete(key);
        const code = url.searchParams.get('code');
        if (!code || code.length > 200 || url.searchParams.has('error')) return popup(res,auth.nonce,{error:'authorization_cancelled'});
        try {
          const identity = await fetchGitHubIdentity(fetchFn,{redirect,clientId,clientSecret},code,auth.verifier);
          if (!pilotIds.has(identity.id)) return popup(res,auth.nonce,{error:'not_in_pilot'});
          if (tickets.size >= 500) return popup(res,auth.nonce,{error:'busy'});
          const ticket = random();
          tickets.set(digest(ticket),{identity,end:now()+ttl,busy:false,receipt:null});
          return popup(res,auth.nonce,{ticket,login:identity.login});
        } catch { return popup(res,auth.nonce,{error:'github_login_failed'}); }
      }
      const isPublic = url.pathname === '/public-pr-submissions' && typeof enqueuePublic === 'function';
      if (isPublic || url.pathname === '/submissions') {
        if (req.headers.origin !== origin) throw fail(403,'invalid_origin');
        responseCors = cors;
        if (req.method === 'OPTIONS') {
          res.writeHead(204,{...headers,...cors,'Access-Control-Allow-Methods':'POST',
            'Access-Control-Allow-Headers':'content-type, authorization','Access-Control-Max-Age':'300'});
          return res.end();
        }
        if (req.method !== 'POST') throw fail(405,'method_not_allowed');
        const t = req.headers.authorization?.match(/^Bearer ([A-Za-z0-9_-]{32,64})$/)?.[1];
        const session = t && tickets.get(digest(t));
        if (!session || session.end <= now()) throw fail(401,'expired_ticket');
        const mode = isPublic ? 'public_draft_review' : 'in_review';
        if (session.destination && session.destination !== mode) throw fail(409,'submission_destination_changed');
        if (session.receipt) return json(res,200,{receipt:session.receipt,status:mode,
          ...(session.prUrl ? {prUrl:session.prUrl} : {})},cors);
        if (session.busy) throw fail(409,'submission_in_progress');
        session.busy = true;
        try {
          const input = await readJson(req);
          let item;
          if (isPublic) {
            if (!input || input.publicDisclosureConsent !== true || Object.hasOwn(input,'consent')) throw invalid();
            const { publicDisclosureConsent, ...publicFields } = input;
            item = validateSubmission({...publicFields,consent:true},languages);
          } else item = validateSubmission(input,languages);
          if (session.end <= now()) throw fail(401,'expired_ticket');
          // The same valid ticket reuses an immutable record if the queue response is lost.
          session.destination = mode;
          const receipt = session.pendingReceipt ||= randomUUID();
          const itemFingerprint = digest(JSON.stringify(item));
          if (session.pendingFingerprint && session.pendingFingerprint !== itemFingerprint)
            throw fail(409,'submission_payload_changed');
          session.pendingFingerprint = itemFingerprint;
          session.pendingTimestamp ||= new Date(now()).toISOString();
          const record = {receipt,status:mode,submittedAt:session.pendingTimestamp,
            author:{githubId:session.identity.id,githubLogin:session.identity.login},...item};
          if (isPublic) session.prUrl = await enqueuePublic(record);
          else await enqueue(record);
          session.receipt = receipt;
          return json(res,201,{receipt,status:mode,...(session.prUrl ? {prUrl:session.prUrl} : {})},cors);
        } finally { session.busy = false; }
      }
      throw fail(404,'not_found');
    } catch(error) {
      json(res,error.status||503,{error:error.code&&error.status?error.code:'service_unavailable'},responseCors);
    }
  });
  server.requestTimeout = 25_000;
  server.headersTimeout = 10_000;
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  // The catalog is repository-owned and loaded locally. No runtime lookup sends story content out.
  if (!process.env.HCU_PILOT_GITHUB_IDS) throw new Error('HCU_PILOT_GITHUB_IDS is required');
  const queueMode = process.env.HCU_QUEUE_BACKEND ?? 'local';
  let enqueue;
  if (queueMode === 'local') {
    if (!process.env.HCU_QUEUE_DIR) throw new Error('HCU_QUEUE_DIR is required, outside all served directories');
    enqueue = await privateFileQueue(process.env.HCU_QUEUE_DIR);
  } else if (queueMode === 'github-private') {
    const { githubPrivateQueue } = await import('./github-private-queue.mjs');
    enqueue = githubPrivateQueue({appId:process.env.HCU_INTAKE_APP_ID,
      installationId:process.env.HCU_INTAKE_INSTALLATION_ID,repoId:process.env.HCU_INTAKE_REPOSITORY_ID,
      owner:process.env.HCU_INTAKE_OWNER,repo:process.env.HCU_INTAKE_REPOSITORY,
      branch:process.env.HCU_INTAKE_BRANCH,key:process.env.HCU_INTAKE_APP_PEM});
  } else throw new Error('Unknown HCU_QUEUE_BACKEND');
  let enqueuePublic;
  if (process.env.HCU_PUBLIC_DRAFT_PR === 'enabled') {
    const {githubPublicDraftQueue} = await import('./github-public-draft-queue.mjs');
    enqueuePublic = githubPublicDraftQueue({appId:process.env.HCU_PUBLIC_APP_ID,
      installationId:process.env.HCU_PUBLIC_INSTALLATION_ID,repoId:process.env.HCU_PUBLIC_REPOSITORY_ID,
      key:process.env.HCU_PUBLIC_APP_PEM});
  }
  await import('../../web/assets/story-source-languages.v1.js');
  const languages = new Set(Object.keys(globalThis.HCUStorySourceLanguages || {}));
  const ids = (process.env.HCU_PILOT_GITHUB_IDS||'').split(',').map(s=>Number(s.trim())).filter(n=>Number.isSafeInteger(n)&&n>0);
  const server = createPilot({redirect:process.env.HCU_GITHUB_REDIRECT,clientId:process.env.HCU_GITHUB_CLIENT_ID,
    clientSecret:process.env.HCU_GITHUB_CLIENT_SECRET,pilotIds:new Set(ids),languages,
    enqueue,enqueuePublic});
  server.listen(Number(process.env.PORT||8737),'127.0.0.1');
}
