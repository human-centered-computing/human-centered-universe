(() => {
  "use strict";

  const INTRO_KEY_V1 = "hcu.firstVibrationIntro.v1";
  const INTRO_KEY_V2 = "hcu.firstVibrationIntro.v2";
  const ORIGIN_ID = "BRG-0002";
  const BASELINE = { HUMAN: 34, LIGHT: 33, DARK: 33 };
  const CENTER_KEYS = ["HUMAN", "LIGHT", "DARK"];
  const centers = {
    HUMAN: {
      key: "touch_stone",
      en: "Touch the stone",
      meaning: "Remember the hand that left the trace.",
      effects: { HUMAN: 2, LIGHT: 0, DARK: 0 }
    },
    LIGHT: {
      key: "follow_light",
      en: "Read the pattern",
      meaning: "Seek the order carried by the symbol.",
      effects: { HUMAN: 0, LIGHT: 2, DARK: 0 }
    },
    DARK: {
      key: "approach_dark",
      en: "Follow the vibration",
      meaning: "Enter the possibility that has no name yet.",
      effects: { HUMAN: 0, LIGHT: 0, DARK: 2 }
    }
  };

  function readJson(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key) || JSON.stringify(fallback)); }
    catch { return fallback; }
  }

  function observerRaw() {
    const raw = readJson("hcu.observerRaw", BASELINE);
    const normalized = Object.fromEntries(CENTER_KEYS.map(key => [key, Math.max(0, Number(raw?.[key] || 0))]));
    const total = CENTER_KEYS.reduce((sum, key) => sum + normalized[key], 0);
    return total > 0 ? normalized : { ...BASELINE };
  }

  function normalize(raw) {
    const values = Object.fromEntries(CENTER_KEYS.map(key => [key, Math.max(0, Number(raw?.[key] || 0))]));
    const total = CENTER_KEYS.reduce((sum, key) => sum + values[key], 0);
    if (!total) return { ...BASELINE };
    const exact = Object.fromEntries(CENTER_KEYS.map(key => [key, values[key] / total * 100]));
    const result = Object.fromEntries(CENTER_KEYS.map(key => [key, Math.floor(exact[key])]));
    let remaining = 100 - CENTER_KEYS.reduce((sum, key) => sum + result[key], 0);
    CENTER_KEYS.slice().sort((a, b) => (exact[b] - result[b]) - (exact[a] - result[a])).forEach(key => {
      if (remaining > 0) { result[key] += 1; remaining -= 1; }
    });
    return result;
  }

  function projectedProfile(center) {
    const raw = observerRaw();
    const effects = centers[center].effects;
    return normalize(Object.fromEntries(CENTER_KEYS.map(key => [key, raw[key] + effects[key]])));
  }

  function formatProfile(profile) {
    return CENTER_KEYS.map(key => `${key} ${profile[key]}%`).join(" · ");
  }

  function existingIntroChoice(log) {
    return log.find(item => item?.story_id === ORIGIN_ID && (
      item?.source === "first_vibration_intro" ||
      item?.source === "first_vibration_intro_v2" ||
      String(item?.key || "").startsWith("intro_")
    ));
  }

  function choiceCenter(choice) {
    if (!choice?.effects) return null;
    return CENTER_KEYS.slice().sort((a, b) => Number(choice.effects[b] || 0) - Number(choice.effects[a] || 0))[0];
  }

  function shouldOpen() {
    const params = new URLSearchParams(location.search);
    if (!params.has("story") && !params.has("mode") && params.get("intro") !== "1") return false;
    if (params.get("bookView")==="1"&&typeof window!=="undefined"&&window.parent!==window) return false;
    const story = params.get("story") || ORIGIN_ID;
    if (params.has("mode") && params.get("mode") !== "read") return false;
    const completed = localStorage.getItem(INTRO_KEY_V2) || localStorage.getItem(INTRO_KEY_V1);
    return story === ORIGIN_ID && (params.get("intro") === "1" || !completed);
  }

  function saveChoice(center) {
    const log = readJson("hcu.choiceLog", []);
    const existing = existingIntroChoice(log);
    if (existing) {
      const preservedCenter = choiceCenter(existing);
      localStorage.setItem(INTRO_KEY_V2, JSON.stringify({
        center: preservedCenter,
        migrated_from: existing.source || "legacy_intro_choice",
        completed_at: new Date().toISOString()
      }));
      return { saved: false, center: preservedCenter };
    }

    const raw = observerRaw();
    const item = centers[center];
    CENTER_KEYS.forEach(key => { raw[key] += item.effects[key]; });
    localStorage.setItem("hcu.observerRaw", JSON.stringify(raw));
    log.push({
      story_id: ORIGIN_ID,
      key: `intro_${item.key}`,
      label: item.en,
      effects: item.effects,
      source: "first_vibration_intro_v2"
    });
    localStorage.setItem("hcu.choiceLog", JSON.stringify(log));
    const record = { center, completed_at: new Date().toISOString() };
    localStorage.setItem(INTRO_KEY_V1, JSON.stringify(record));
    localStorage.setItem(INTRO_KEY_V2, JSON.stringify(record));
    return { saved: true, center };
  }

  function introExitUrl(href) {
    const url = new URL(href);
    const requested = url.searchParams.get("lang");
    const lang = ["en","tr","de","ar","ku","es","ja","zh-CN","fr","ru"].includes(requested) ? requested : "en";
    const book = new URL("./first-vibration-book.html",url);
    book.search = new URLSearchParams({lang,handoff:"1"});
    return book.href;
  }

  function activeIntroFullscreen() {
    return document.fullscreenElement || document.webkitFullscreenElement || null;
  }

  function exitIntroFullscreen(intro) {
    if (activeIntroFullscreen() !== intro) return;
    const leave = document.exitFullscreen || document.webkitExitFullscreen;
    if (typeof leave !== "function") return;
    try { void Promise.resolve(leave.call(document)).catch(() => {}); } catch { /* Optional native mode. */ }
  }

  function requestIntroFullscreen(intro) {
    if (activeIntroFullscreen()) return;
    const enter = (document.fullscreenEnabled !== false && intro.requestFullscreen)
      || (document.webkitFullscreenEnabled !== false && intro.webkitRequestFullscreen);
    if (typeof enter !== "function") return;
    try {
      // Keep this in the Start gesture. Denial leaves the existing viewport layout alone.
      void Promise.resolve(enter.call(intro)).then(() => {
        if (intro.classList.contains("is-leaving")) exitIntroFullscreen(intro);
      }).catch(() => {});
    } catch { /* Native mode denied or unavailable. */ }
  }

  function closeIntro({ reload = false } = {}) {
    const intro = document.getElementById("first-vibration-intro");
    if (!intro || intro.classList.contains("is-leaving")) return;
    intro.cleanup?.();
    intro.classList.add("is-leaving");
    const delay = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ? 0 : 650;
    setTimeout(() => {
      // Keep the dimmed scene mounted until the new document replaces it.
      if (reload) { location.replace(introExitUrl(location.href)); return; }
      intro.remove();
      document.body.classList.remove("intro-open");
      document.documentElement.classList.remove("codex-intro");
      const url = new URL(location.href);
      url.searchParams.delete("intro");
      window.history?.replaceState(window.history.state,"",url);
    }, delay);
  }

  function pillars() {
    return Array.from({ length: 12 }, (_, index) =>
      `<span class="pillar" style="--i:${index}" aria-hidden="true"><i></i></span>`).join("");
  }

  const ORIGIN_MUSIC_LEVEL=.56;

  function stoneFlute(context) {
    const master=context.createGain();
    master.gain.setValueAtTime(0,context.currentTime);
    master.gain.setTargetAtTime(ORIGIN_MUSIC_LEVEL,context.currentTime,.65);
    master.connect(context.destination);

    // An original, kaval-inspired phrase, synthesized at a modest sample rate.
    const rate=24000, length=rate*36;
    const track=context.createBuffer(2,length,rate);
    const left=track.getChannelData(0), right=track.getChannelData(1);
    const phrase=[
      [4.1,3.2,0],[7.2,2.7,3],[9.8,4.4,2],
      [14.9,3.1,-2],[17.9,4.8,0],
      [23.3,3.4,7],[26.6,2.5,5],[29.0,2.4,3],[31.3,4.2,0]
    ];
    let random=9317, air=0, breath=0;
    const tau=2*Math.PI;
    for(const [start,duration,note] of phrase){
      const base=Math.round(start*rate), count=Math.round(duration*rate);
      const pitch=261.6256*2**(note/12);
      let phase=0;
      for(let i=0;i<count;i++){
        const t=i/rate;
        const attack=Math.min(1,t/.29), release=Math.min(1,(duration-t)/.47);
        const shape=.13*Math.sin(attack*Math.PI/2)**2*Math.sin(release*Math.PI/2)**2;
        const swell=.84+.15*Math.sin(Math.PI*t/duration);
        phase+=tau*pitch*(1-.012*Math.exp(-t*12)+.0022*Math.sin(tau*4.2*t)*attack)/rate;
        random=(Math.imul(random,1664525)+1013904223)>>>0;
        air=.74*air+.26*(random/2147483648-1);
        breath=.94*breath+.06*air;
        const x=shape*swell*(Math.sin(phase)+.13*Math.sin(2*phase+.2)+.045*Math.sin(3*phase)+.095*(air-breath));
        const at=base+i;
        left[at]+=x;right[at]+=.98*x;
        left[(at+Math.round(rate*.14))%length]+=.12*x;
        right[(at+Math.round(rate*.21))%length]+=.14*x;
        left[(at+Math.round(rate*.33))%length]+=.05*x;
        right[(at+Math.round(rate*.39))%length]+=.05*x;
      }
    }
    // Still, low air under the breath melody. Full cycles and a periodic envelope
    // meet at the loop boundary without a cut, even on headphones.
    const cycle=length/rate, twopi=2*Math.PI;
    const bins=[65.4064,98.0,130.8128].map(v=>Math.round(v*cycle)/cycle);
    for(let i=0;i<length;i++){
      const t=i/rate, p=twopi*t/cycle;
      const light=.56-.32*Math.cos(p);
      const root=.029*Math.sin(twopi*bins[0]*t)*light;
      const fifth=.016*Math.sin(twopi*bins[1]*t)*(.6-.38*Math.cos(p-.75));
      const sheen=.008*Math.sin(twopi*bins[2]*t)*(.54-.34*Math.cos(p-1.15));
      left[i]+=root+fifth+sheen;
      right[i]+=root+fifth*.94+sheen*.78;
    }
    const flute=context.createBufferSource();
    flute.buffer=track;
    flute.loop=true;
    flute.connect(master);
    flute.start();
    return master;
  }

  // name, language, sound, start, title, caption, light, dark, human, branch, mute, unmute, center group
  const ORIGIN_LANGS={
    en:["English","Language","Sound","Start","First Vibration","Darkness from within the light. From between them, the human.","Light Center","Dark Center","Human Center","Begin the story here","Mute sound","Enable sound","Three Centers"],
    tr:["Türkçe","Dil","Ses","Başla","İlk Titreşim","Karanlık aydınlığın içinde belirdi; insanda ise ikisinin de izi kaldı.","Aydınlık Merkez","Karanlık Merkez","İnsan Merkezi","Hikâyeye buradan başla","Sesi kapat","Sesi aç","Üç Merkez"],
    de:["Deutsch","Sprache","Ton","Starten","Erste Schwingung","Aus dem Licht entsteht Dunkelheit. Dazwischen der Mensch.","Lichtzentrum","Dunkelzentrum","Menschliches Zentrum","Hier beginnt die Geschichte","Ton aus","Ton an","Drei Zentren"],
    es:["Español","Idioma","Sonido","Empezar","Primera vibración","De la luz nace la oscuridad. Entre ambas, el ser humano.","Centro de la Luz","Centro de la Oscuridad","Centro Humano","Empieza aquí la historia","Silenciar","Activar sonido","Tres centros"],
    fr:["Français","Langue","Son","Commencer","Première vibration","La nuit naît de la lumière. Entre les deux, l’humain.","Centre de la Lumière","Centre de l’Obscurité","Centre Humain","Commencer l’histoire ici","Couper le son","Activer le son","Trois centres"],
    it:["Italiano","Lingua","Audio","Inizia","Prima vibrazione","Dalla luce nasce il buio. Tra i due, l’essere umano.","Centro della Luce","Centro dell’Oscurità","Centro Umano","Inizia qui la storia","Disattiva audio","Attiva audio","Tre centri"],
    ru:["Русский","Язык","Звук","Начать","Первая вибрация","Из света рождается тьма. Между ними — человек.","Центр Света","Центр Тьмы","Центр Человека","Начать историю здесь","Выключить звук","Включить звук","Три центра"],
    "zh-CN":["简体中文","语言","声音","开始","第一次振动","黑暗诞生于光明之中。人诞生于两者之间。","光明中心","黑暗中心","人类中心","从这里开始故事","关闭声音","开启声音","三个中心"],
    ja:["日本語","言語","音声","始める","最初の振動","光の中から闇が生まれ、その間から人が生まれる。","光の中心","闇の中心","人の中心","ここから物語を始める","音を消す","音を出す","三つの中心"],
    ar:["العربية","اللغة","الصوت","ابدأ","الاهتزاز الأول","من النور يولد الظلام، ومن بينهما يولد الإنسان.","مركز النور","مركز الظلام","مركز الإنسان","ابدأ الحكاية من هنا","أوقف الصوت","شغّل الصوت","المراكز الثلاثة"],
    ku:["Kurmancî","Ziman","Deng","Dest pê bike","Lerza yekem","Ji nav ronahiyê tarîtî çêdibe. Di navbera wan de mirov çêdibe.","Navenda Ronahiyê","Navenda Tarîtiyê","Navenda Mirov","Çîrokê ji vir dest pê bike","Deng bigire","Deng veke","Sê Navend"],
    pt:["Português","Idioma","Som","Começar","Primeira vibração","Da luz nasce a escuridão. Entre as duas, o ser humano.","Centro da Luz","Centro da Escuridão","Centro Humano","Comece a história aqui","Desativar som","Ativar som","Três centros"]
  };

  function mount() {
    if (!shouldOpen() || document.body.classList.contains("intro-open")) return;
    const copy = {
      title: "First Vibration",
      threshold: "Open your eyes. You are standing among twelve stones.",
      voice: "There was light everywhere. The first vibration opened a gap. Darkness appeared there.",
      prompt: "Choose your first echo",
      note: "Light and Dark are not good and evil. Every choice keeps all three centers alive.",
      skip: "Skip intro",
      confirm: "Leave this trace",
      continue: "Continue with my first trace",
      scene: "Interactive First Vibration: Three Centers"
    };
    const requestedLang = new URLSearchParams(location.search).get("lang") || localStorage.getItem("hcu.lang");
    const activeIntroLocales=["en","tr","de","ar","ku","es","ja","zh-CN","fr","ru"];
    let introLang=activeIntroLocales.includes(requestedLang)?requestedLang:"en";
    if (introLang === "tr") Object.assign(copy, {
      title:"İlk Titreşim",threshold:"Gözlerini aç. On iki taşın tam ortasındasın.",voice:"Her yer aydınlıktı. İlk titreşim bir aralık açtı. Karanlık orada belirdi.",prompt:"İlk yankını seç",note:"Aydınlık ve karanlık, iyi ve kötü demek değildir. Her seçim üç merkezi de açık tutar.",skip:"Kitabı aç",confirm:"Bu izi bırak",continue:"İlk izimle devam et",scene:"İlk Titreşim: Üç Merkez"
    });
    const initialWords=ORIGIN_LANGS[introLang];
    const prior = existingIntroChoice(readJson("hcu.choiceLog", []));
    let selectedCenter = null;

    const intro = document.createElement("section");
    intro.id = "first-vibration-intro";
    intro.className = "vibration-intro";
    intro.setAttribute("role", "dialog");
    intro.setAttribute("aria-modal", "true");
    intro.setAttribute("aria-label", copy.scene);
    intro.innerHTML = `
      <div class="vibration-sky" aria-hidden="true"><div class="neural-echo"></div></div>
      <div class="vibration-ground" aria-hidden="true"></div>
      <div class="pillar-field" aria-label="12 T-shaped stone pillars">${pillars()}</div>
      <div class="first-pulse" aria-hidden="true"><span></span></div>
      <div class="intro-content">
        <p class="intro-eyebrow">BRG-0002 · ${initialWords[12]}</p>
        <h1>${copy.title}</h1>
        <div class="reality-threshold"><p>${copy.threshold}</p><blockquote>“${copy.voice}”</blockquote></div>
        <div class="intro-choice-stage">
          <button type="button" class="intro-tone" aria-pressed="false">${introLang==="tr"?"Titreşimi duy":"Hear the vibration"}</button>
          <p class="intro-tone-status sr-only" role="status"></p>
          <h2>${copy.prompt}</h2><p>${copy.note}</p>
          <div class="intro-choices">
            ${Object.entries(centers).map(([center, item]) => `<button type="button" data-intro-center="${center}" class="intro-choice ${center}" aria-pressed="false"><span></span><strong>${initialWords[6+["LIGHT","DARK","HUMAN"].indexOf(center)]}</strong><small>${item.meaning}</small></button>`).join("")}
          </div>
          <div class="intro-preview" hidden>
            <p class="intro-preview-status" aria-live="polite"></p>
            <button type="button" class="intro-confirm">${prior ? copy.continue : copy.confirm}</button>
          </div>
        </div>
      </div>
      <form class="origin-setup" aria-labelledby="origin-setup-title">
        <div class="origin-setup-card">
          <p class="origin-place">${initialWords[12]}</p>
          <h2 id="origin-setup-title"></h2>
          <label class="origin-language"><span></span><select name="language">${activeIntroLocales.map(lang=>[lang,ORIGIN_LANGS[lang]]).map(([lang,words])=>`<option value="${lang}">${words[0]}</option>`).join("")}</select></label>
          <label class="origin-sound"><input name="sound" type="checkbox" checked><span></span></label>
          <button type="submit" class="origin-start"></button>
        </div>
      </form>
      <div class="origin-film" hidden aria-labelledby="origin-film-title">
        <div class="origin-white" aria-hidden="true"></div>
        <div class="origin-scene" aria-hidden="true">
          <div class="origin-light"></div><div class="origin-dark"></div>
          <div class="origin-human">
            <svg viewBox="0 0 200 200" focusable="false">
              <circle class="origin-rim" cx="100" cy="100" r="88"/><circle class="origin-inner-rim" cx="100" cy="100" r="70"/>
              ${Array.from({length:12},(_,i)=>`<path class="origin-stone" data-dial-hour="${i||12}" transform="rotate(${i*30} 100 100)" d="M90 20h20v8h-7v18h-6V28h-7Z"/>`).join("")}
            </svg>
          </div>
          <span class="origin-word origin-word-light">${initialWords[6]}</span>
          <span class="origin-word origin-word-dark">${initialWords[7]}</span>
          <span class="origin-word origin-word-human">${initialWords[8]}</span>
        </div>
        <div class="origin-film-caption">
          <h2 id="origin-film-title">${introLang==="tr"?"İlk Titreşim":"First Vibration"}</h2>
          <p>${introLang==="tr"?"Karanlık aydınlığın içinde belirdi; insanda ise ikisinin de izi kaldı.":"Darkness from within the light. From between them, the human."}</p>
        </div>
        <div class="origin-pick" aria-label="${introLang==="tr"?"Hikâyeye nereden gireceksin?":"Where will you enter the story?"}">
          ${["LIGHT","DARK","HUMAN"].map((center,index)=>`<button type="button" class="origin-center origin-center-${center.toLowerCase()}" data-origin-center="${center}"><strong>${initialWords[6+index]}</strong><small>${introLang==="tr"?"Hikâyeye buradan başla":"Begin the story here"}</small></button>`).join("")}
        </div>
        <div class="origin-film-controls"><button type="button" class="origin-mute" aria-pressed="false">${introLang==="tr"?"Sesi aç":"Enable sound"}</button></div>
      </div>
      <button type="button" class="intro-skip">${copy.skip}</button>`;
    document.body.appendChild(intro);
    document.body.classList.add("intro-open");

    const film=intro.querySelector(".origin-film");
    const choicesArea=intro.querySelector(".intro-content");
    const skipButton=intro.querySelector(".intro-skip");
    const muteButton=intro.querySelector(".origin-mute");
    const setup=intro.querySelector(".origin-setup");
    const muteState={bus:null,muted:false};
    let started=false;
    let context;
    const syncAudioButton=()=>{
      if(!muteButton)return;
      const audible=context?.state==="running"&&!muteState.muted&&Boolean(muteState.bus);
      muteButton.textContent=ORIGIN_LANGS[introLang][audible?10:11];
      muteButton.setAttribute("aria-pressed",String(audible));
    };
    function stopScore(){
      const active=context;context=null;muteState.bus=null;
      if(active&&active.state!=="closed") active.close().catch(()=>{});
    }
    async function startScore(){
      const AudioCtor=window.AudioContext||window.webkitAudioContext;
      if(!started||!AudioCtor||muteState.muted)return;
      try{
        context ||= new AudioCtor();
        const active=context;
        await active.resume();
        if(active!==context||active.state!=="running"||muteState.bus||muteState.muted)return;
        muteState.bus=stoneFlute(active);syncAudioButton();
      }catch{/* Allows a subsequent user gesture to unlock sound. */}
    }
    const unlock=event=>{if(!muteState.muted&&event.target!==muteButton)startScore();};
    if(film){
      if(choicesArea)choicesArea.inert=true;
      if(skipButton)skipButton.inert=true;
      intro.addEventListener("pointerdown",unlock,true);
      intro.addEventListener("keydown",unlock,true);
      intro.addEventListener("click",unlock,true);
      muteButton?.addEventListener("click",()=>{
        muteState.muted=context?.state==="running"&&Boolean(muteState.bus)&&!muteState.muted;
        if(muteState.muted&&muteState.bus&&context)muteState.bus.gain.setTargetAtTime(0,context.currentTime,.025);
        syncAudioButton();
        if(!muteState.muted){
          if(muteState.bus&&context)muteState.bus.gain.setTargetAtTime(ORIGIN_MUSIC_LEVEL,context.currentTime,.25);
          startScore();
        }
      });
      const language=setup.elements.language;
      language.value=introLang;
      const setCopy=target=>{
        const words=ORIGIN_LANGS[introLang];
        target.lang=introLang;
        target.dir=introLang==="ar"?"rtl":"ltr";
        return words;
      };
      const localizeSetup=()=>{
        introLang=Object.hasOwn(ORIGIN_LANGS,language.value)?language.value:"en";
        const words=setCopy(setup);
        setup.querySelector("h2").textContent=words[4];
        setup.querySelector(".origin-place").textContent=words[12];
        setup.querySelector(".origin-language span").textContent=words[1];
        setup.querySelector(".origin-sound span").textContent=words[2];
        setup.querySelector("button").textContent=words[3];
        intro.setAttribute("aria-label",words[4]);
      };
      language.addEventListener("change",localizeSetup);
      localizeSetup();
      language.focus({preventScroll:true});
      setup.addEventListener("submit",event=>{
        event.preventDefault();
        if(started)return;
        started=true;
        muteState.muted=!setup.elements.sound.checked;
        const words=setCopy(film);
        // Keep the spatial layout unchanged for RTL, but let localized labels read naturally.
        film.dir="ltr";
        film.querySelector("h2").textContent=words[4];
        film.querySelector(".origin-film-caption p").textContent=words[5];
        film.querySelector(".origin-pick").setAttribute("aria-label",words[9]);
        film.querySelectorAll(".origin-word").forEach((label,index)=>{label.textContent=words[6+index];});
        film.querySelectorAll("[data-origin-center]").forEach((button,index)=>{
          button.dir=introLang==="ar"?"rtl":"ltr";
          button.querySelector("strong").textContent=words[6+index];
          button.querySelector("small").textContent=words[9];
        });
        localStorage.setItem("hcu.lang",introLang);
        const url=new URL(location.href);
        url.searchParams.set("lang",introLang);
        window.history.replaceState(window.history.state,"",url);
        const readerLanguage=document.getElementById("language-select");
        if(readerLanguage?.querySelector(`option[value="${introLang}"]`)){
          readerLanguage.value=introLang;
          readerLanguage.dispatchEvent(new Event("change"));
        }
        setup.hidden=true;
        film.hidden=false;
        requestIntroFullscreen(intro);
        syncAudioButton();
        if(!muteState.muted)startScore();
        muteButton?.focus({preventScroll:true});
      });
    }
    const preview = intro.querySelector(".intro-preview");
    const status = intro.querySelector(".intro-preview-status");
    const confirm = intro.querySelector(".intro-confirm");
    intro.querySelectorAll("[data-intro-center]").forEach(button => button.addEventListener("click", () => {
      selectedCenter = button.dataset.introCenter;
      intro.querySelectorAll("[data-intro-center]").forEach(item => {
        const selected = item === button;
        item.classList.toggle("is-chosen", selected);
        item.setAttribute("aria-pressed", String(selected));
      });
      preview.hidden = false;
      if (prior) {
        const preservedCenter = choiceCenter(prior);
        status.textContent = `Your first trace already exists in ${preservedCenter}. Re-entering the threshold will not rewrite it.`;
      } else {
        status.textContent = `Current balance: ${formatProfile(normalize(observerRaw()))}. Possible trace: ${formatProfile(projectedProfile(selectedCenter))}.`;
      }
      confirm.focus({ preventScroll: true });
    }));

    film?.querySelectorAll("[data-origin-center]").forEach(button=>button.addEventListener("click",()=>{
      selectedCenter=button.dataset.originCenter;
      confirm.click();
    }));
    confirm.addEventListener("click", () => {
      if (!selectedCenter || intro.dataset.chosen) return;
      intro.dataset.chosen = selectedCenter;
      const result = saveChoice(selectedCenter);
      status.textContent = result.saved
        ? `The ${result.center} trace entered your path. The other centers remain possible.`
        : `Your existing ${result.center} trace remains unchanged.`;
      confirm.disabled = true;
      setTimeout(() => closeIntro({ reload: true }), 1100);
    });

    intro.querySelector(".intro-skip").addEventListener("click", () => {
      const record = { skipped: true, completed_at: new Date().toISOString() };
      if(!prior&&!localStorage.getItem(INTRO_KEY_V2)){
        localStorage.setItem(INTRO_KEY_V1, JSON.stringify(record));
        localStorage.setItem(INTRO_KEY_V2, JSON.stringify(record));
      }
      closeIntro({reload:true});
    });
    const onKeyDown = event => {
      if (event.key === "Escape") {
        if (activeIntroFullscreen() === intro) { exitIntroFullscreen(intro); return; }
        intro.querySelector(".intro-skip")?.click();
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = [...intro.querySelectorAll("button:not([disabled]),select:not([disabled]),input:not([disabled])")].filter(btn=>!btn.closest?.("[inert],[hidden]"));
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    intro.cleanup = () => { stopScore(); exitIntroFullscreen(intro); document.removeEventListener("keydown", onKeyDown); };
    document.addEventListener("keydown", onKeyDown);
  }

  if(typeof window!=="undefined") window.HCUOpenOrigin=mount;
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount, { once: true });
  else mount();
})();
