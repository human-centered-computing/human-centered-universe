(() => {
  "use strict";
  const allowed=new Set(["en","tr","de","ar","ku","es","ja","zh-CN","fr","ru"]);
  const digest=/^[a-f0-9]{64}$/;
  const copies={
    en:["Play introduction","Stop introduction","No approved recording is available in this language.","The recording could not be played. Try again.","Checking the recording…"],
    tr:["Girişi sesli dinle","Seslendirmeyi durdur","Bu dilde onaylı ses kaydı henüz yok.","Ses kaydı oynatılamadı. Yeniden deneyebilirsin.","Ses kaydı kontrol ediliyor…"],
    de:["Einführung anhören","Einführung stoppen","Für diese Sprache ist keine freigegebene Aufnahme verfügbar.","Die Aufnahme konnte nicht abgespielt werden. Versuche es erneut.","Aufnahme wird geprüft…"],
    ar:["استمع إلى المقدمة","أوقف المقدمة","لا يوجد تسجيل معتمد بهذه اللغة بعد.","تعذر تشغيل التسجيل. حاول مرة أخرى.","جارٍ التحقق من التسجيل…"],
    ku:["Li destpêkê guhdarî bike","Dengê destpêkê rawestîne","Hîn qeydeke dengî ya pejirandî bi vî zimanî tune.","Qeyda dengî nexebitî. Ji nû ve biceribîne.","Qeyda dengî tê kontrolkirin…"],
    es:["Escuchar la introducción","Detener la introducción","Aún no hay una grabación aprobada en este idioma.","No se pudo reproducir la grabación. Inténtalo de nuevo.","Comprobando la grabación…"],
    ja:["導入を聞く","朗読を止める","この言語の承認済み音声はまだありません。","音声を再生できませんでした。もう一度お試しください。","音声を確認中…"],
    "zh-CN":["收听导语","停止朗读","此语言尚无已批准的录音。","无法播放录音。请重试。","正在检查录音…"],
    fr:["Écouter l’introduction","Arrêter la lecture","Aucun enregistrement approuvé n’est encore disponible dans cette langue.","Impossible de lire l’enregistrement. Réessaie.","Vérification de l’enregistrement…"],
    ru:["Прослушать вступление","Остановить озвучку","Для этого языка пока нет утверждённой записи.","Не удалось воспроизвести запись. Попробуй ещё раз.","Проверка записи…"]
  };
  let current=null;
  function destroy(){current?.destroy();current=null;}
  async function sha256(text){
    const bytes=new TextEncoder().encode(text);
    const hash=await crypto.subtle.digest("SHA-256",bytes);
    return Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,"0")).join("");
  }
  function mount({root,locale,text,manifest=window.HCUHomeNarrationManifest}={}) {
    destroy(); if(!root)return null;
    const c=copies[locale]||copies.en;
    const button=document.createElement("button"), status=document.createElement("span");
    button.type="button";
    button.className="action-button";
    button.textContent=c[0];
    button.disabled=true;
    status.setAttribute("role","status");status.setAttribute("aria-live","polite");
    status.className="home-narration-status";
    root.append(button,status);
    let disposed=false, clip=null, scene=0, ready=false;
    function stop(){
      scene++;
      if(clip){try{clip.pause();clip.currentTime=0;}catch{/* Empty audio still becomes inactive. */}}
      button.textContent=c[0];
    }
    function release(){
      if(!clip)return;
      const recording=clip;
      clip=null;
      recording.removeAttribute("src");
      try{recording.load();}catch{/* Not yet attached or unsupported. */}
    }
    function cleanup(){
      if(disposed)return;disposed=true;stop();release();button.remove();status.remove();
    }
    current={destroy:cleanup};
    // Only an exact whitelisted locale and expressly approved, recorded digest may enable playback.
    const recording=allowed.has(locale)&&manifest?.version===1&&manifest?.recordings&&Object.hasOwn(manifest.recordings,locale)?manifest.recordings[locale]:null;
    if(!recording||recording.locale!==locale||recording.status!=="approved_static"||
       !digest.test(recording.text_sha256)||!digest.test(recording.audio_sha256)||
       !/^[a-f0-9]{40}$/.test(recording.copy_revision)||
       typeof text!=="string"||!text.trim()||!globalThis.crypto?.subtle||!globalThis.TextEncoder){
      status.textContent=c[2];
      return current;
    }
    status.textContent=c[4];
    void sha256(text).then(actual=>{
      if(disposed)return;
      if(actual!==recording.text_sha256){status.textContent=c[2];return;}
      ready=true;button.disabled=false;status.textContent="";
    }).catch(()=>{if(!disposed)status.textContent=c[2];});
    function onEnded(player){
      if(!disposed&&player===clip){stop();release();}
    }
    function onError(player){
      if(!disposed&&player===clip){stop();release();status.textContent=c[3];}
    }
    button.addEventListener("click",()=>{
      if(disposed||!ready)return;
      if(clip){stop();release();status.textContent="";return;}
      const next=new Audio();
      next.preload="none";
      // Route is fixed to an exact locale: a manifest cannot supply an arbitrary URL.
      next.src="./assets/audio/home-intro/"+locale+".mp3?v="+recording.audio_sha256.slice(0,12);
      next.addEventListener("ended",()=>onEnded(next));
      next.addEventListener("error",()=>onError(next));
      clip=next;
      const run=++scene;
      button.textContent=c[1];status.textContent="";
      try{
        Promise.resolve(next.play()).catch(()=>{if(run===scene)onError(next);});
      }catch{if(run===scene)onError(next);}
    });
    return current;
  }
  window.addEventListener?.("pagehide",destroy);
  window.HCUHomeNarration={mount,destroy};
})();
