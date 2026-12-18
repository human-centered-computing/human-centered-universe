(() => {
  "use strict";
  // Disabled until a reviewed pilot deployment exists. Only an exact HTTPS origin
  // is accepted. Add that same origin to this document's CSP connect-src first.
  const configuredOrigin = "";
  const writerOrigin = "https://human-centered-computing.github.io";
  let api;
  try { api = new URL(configuredOrigin); } catch { return; }
  if (api.protocol !== "https:" || api.origin !== configuredOrigin ||
      location.origin !== writerOrigin || !globalThis.crypto?.getRandomValues) return;

  const $ = id => document.getElementById(id);
  const fallback = $("intakeExport"), signIn = $("storySignIn"), signUp = $("storySignUp");
  if (!fallback || !signIn || typeof globalThis.hcuReadReviewCover !== "function") return;
  const tr = document.documentElement.lang === "tr";
  const msg = {
    login: tr ? "Hikâyemi incelemeye gönder" : "Send my story for review",
    first: tr ? "Herkese açık GitHub incelemesine göndermek için önce hesabınla giriş yap. Giriş yapmak hikâyeni göndermez." : "Sign in with GitHub first to send for public review. Signing in does not send your story.",
    consent: tr ? "Onaylarsan başlık, hikâye, dil, varsa kapak ve görünen GitHub kimliğin herkese açık human-centered-computing/human-centered-universe deposuna gönderilir. İnceleme dalı, taslak PR açılamasa bile herkese görünür ve kopyalanabilir. Taslak PR da açıktır. Hikâyen kitaba otomatik yayımlanmaz ve ana dalla birleştirilmez." : "If you confirm, your title, story, language, optional cover and the displayed GitHub identity go to the public human-centered-computing/human-centered-universe repository. The review branch can be seen or copied even if the draft pull request fails to open. An opened draft pull request is public too. Nothing is automatically published to the book or merged to main.",
    confirm: tr ? "Hikâyemi incelemeye gönder" : "Send my story for review",
    cancel: tr ? "Vazgeç" : "Cancel",
    waiting: tr ? "Girişi açılan pencerede tamamla." : "Complete sign-in in the popup.",
    blocked: tr ? "Giriş penceresi açılamadı." : "The sign-in popup could not open.",
    failed: tr ? "Giriş tamamlanamadı. Bu hesap pilotta olmayabilir." : "Sign-in did not complete. This account may not be in the pilot.",
    invalid: tr ? "Başlık, hikâye ve dili kontrol et. Kapak varsa yüklenmiş, en fazla 5 MB ve açıklamalı olmalı." : "Check the title, story and language. A cover must finish loading, be at most 5 MB and have a description.",
    expired: tr ? "Giriş süresi doldu. Önceki gönderimin sonucunu görmediysen yeniden göndermeden önce GitHub’da inceleme dalını veya taslağı kontrol et." : "Sign-in expired. If you did not receive a result for an earlier attempt, check GitHub for the review branch or draft before submitting again.",
    unknown: tr ? "Gönderim sonucu doğrulanamadı. Aynı gönderimi tekrar kontrol et; yeni bir gönderim başlatma." : "Could not verify the result. Retry this submission; do not start a new one.",
    retry: tr ? "Aynı gönderimi tekrar kontrol et" : "Retry this submission",
    done: tr ? "Herkese açık inceleme taslağı oluşturuldu. Kayıt numarası:" : "Public review draft opened. Receipt:",
    open: tr ? "GitHub inceleme taslağını aç" : "Open the GitHub review draft"
  };
  const btn = label => Object.assign(document.createElement("button"), {type:"button",textContent:label});
  const start = btn(msg.login), confirm = btn(msg.confirm), cancel = btn(msg.cancel);
  start.className = confirm.className = "primary";
  $("storyIdeaCopy")?.classList.add("primary");
  const panel = document.createElement("div"), consent = document.createElement("p"), status = document.createElement("p");
  panel.lang = tr ? "tr" : "en"; panel.dir = "ltr";
  status.setAttribute("role","status");
  panel.append(start,consent,confirm,cancel,status);
  panel.id = "privateReviewPilot";
  signIn.after(panel);
  fallback.hidden = true;
  signIn.hidden = true;
  if (signUp) signUp.hidden = true;
  const help = $("storyGitHubHelp");
  if (help) help.hidden = true;
  let popup, nonce, ticket, snapshot, timer, pending = false, uncertain = false;
  const validToken = /^[A-Za-z0-9_-]{32,64}$/;
  const set = value => {status.textContent = value;};
  const deadline = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (pending) return; // The fetch has its own hard timeout.
      if (uncertain) { reset(msg.expired); start.hidden = true; }
      else reset(msg.expired);
    }, 300000);
  };
  function reset(message = "") {
    clearTimeout(timer);
    try { popup?.close(); } catch {}
    popup = nonce = ticket = snapshot = undefined; uncertain = false;
    confirm.hidden = cancel.hidden = consent.hidden = true;
    confirm.textContent = msg.confirm;
    start.hidden = false; start.disabled = confirm.disabled = cancel.disabled = false;
    set(message);
  }
  reset(msg.first);

  function draft() {
    const title = $("storyTitle").value.trim(), body = $("storyBody").value,
      language = $("storyLanguage").value, cover = globalThis.hcuReadReviewCover();
    if (!title || title.length > 160 || !body.trim() || body.length > 100000 ||
        title.includes("\0") || body.includes("\0") || !language || cover.busy ||
        (cover.blob && (cover.blob.size > 5000000 || !cover.alt || cover.alt.length > 240)))
      throw new Error("draft");
    return {title,body,language,cover};
  }
  start.addEventListener("click",() => {
    try { draft(); } catch { return set(msg.invalid); }
    reset();
    nonce = Array.from(crypto.getRandomValues(new Uint8Array(32)),v=>v.toString(16).padStart(2,"0")).join("");
    const next = new URL("/auth/start",api); next.searchParams.set("nonce",nonce);
    popup = window.open(next.href,"_blank","popup,width=620,height=730");
    if (!popup) return reset(msg.blocked);
    start.hidden = true; cancel.hidden = false; set(msg.waiting); deadline();
  });
  cancel.addEventListener("click",() => { if (!pending && !uncertain) reset(msg.first); });
  window.addEventListener("message",event=>{
    if (!popup || event.source !== popup || event.origin !== api.origin || !nonce) return;
    const data = event.data;
    if (data?.type !== "hcu-review-auth" || data.nonce !== nonce) return;
    if (typeof data.ticket !== "string" || !validToken.test(data.ticket) ||
        typeof data.login !== "string" || !/^[A-Za-z0-9][A-Za-z0-9-]{0,38}$/.test(data.login))
      return reset(msg.failed);
    ticket = data.ticket; popup = nonce = undefined;
    consent.textContent = "@" + data.login + " · " + msg.consent;
    consent.hidden = confirm.hidden = false; set(""); deadline(); confirm.focus();
  });
  confirm.addEventListener("click", async () => {
    if (!ticket || pending) return;
    pending = true; confirm.disabled = cancel.disabled = true;
    try {
      if (!snapshot) {
        let input;
        try { input = draft(); } catch { return set(msg.invalid); }
        const {title,body,language,cover} = input;
        let file;
        if (cover.blob) {
          const bin = new Uint8Array(await cover.blob.arrayBuffer());
          let binary = "";
          for (let i=0;i<bin.length;i+=8192) binary += String.fromCharCode(...bin.subarray(i,i+8192));
          file = {pngBase64:btoa(binary),alt:cover.alt};
        }
        snapshot = JSON.stringify({title,body,language,...(file ? {cover:file} : {}),publicDisclosureConsent:true});
      }
      uncertain = true;
      const res = await fetch(new URL("/public-pr-submissions",api),{method:"POST",
        headers:{Authorization:"Bearer "+ticket,"Content-Type":"application/json"},body:snapshot,
        credentials:"omit",cache:"no-store",redirect:"error",referrerPolicy:"no-referrer",
        signal:AbortSignal.timeout(15000)});
      if (res.status === 401) { reset(msg.expired); start.hidden = true; return; }
      if (res.status === 400 || res.status === 413) {
        snapshot = undefined; uncertain = false; set(msg.invalid); return;
      }
      if (![200,201].includes(res.status)) throw new Error("receipt");
      const result = await res.json();
      if (result?.status !== "public_draft_review" || typeof result.receipt !== "string" ||
          !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/.test(result.receipt) ||
          typeof result.prUrl !== "string" ||
          !/^https:\/\/github\.com\/human-centered-computing\/human-centered-universe\/pull\/[1-9][0-9]*$/.test(result.prUrl)) throw new Error("receipt");
      reset(msg.done + " " + result.receipt + " "); start.hidden = true;
      const link = document.createElement("a");
      Object.assign(link,{href:result.prUrl,textContent:msg.open,target:"_blank",rel:"noopener noreferrer"});
      status.append(link);
    } catch {
      if (uncertain) { cancel.hidden = true; confirm.textContent = msg.retry; set(msg.unknown); }
      else set(msg.invalid);
    } finally { pending = false; confirm.disabled = cancel.disabled = false; }
  });
})();
