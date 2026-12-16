/* On-device only. Never use a remote recognizer, install a language pack, or handle raw audio. */
(() => {
  "use strict";
  const locales={en:"en-US",tr:"tr-TR",de:"de-DE",ar:"ar",ku:"kmr",es:"es-ES",ja:"ja-JP","zh-CN":"zh-CN",fr:"fr-FR",ru:"ru-RU"};
  // Start, checking, recording/stop, unavailable, permission denied, stopped, no speech, text limit.
  const copy={
    en:["Start on-device dictation","Checking local dictation…","Listening on this device. Press to stop.","This language or browser has no available on-device dictation. Use your keyboard’s microphone or Mac Dictation instead.","Microphone permission was denied.","Dictation stopped.","No speech was detected.","The story text is full. Dictation stopped."],
    tr:["Cihazda dikteyi başlat","Cihazda dikte kontrol ediliyor…","Yalnızca bu cihazda dinleniyor. Durdurmak için bas.","Bu dilde veya tarayıcıda cihazda dikte kullanılamıyor. Telefon klavyendeki mikrofonu veya Mac’te Dikte’yi kullan.","Mikrofon izni verilmedi.","Dikte durdu.","Konuşma algılanmadı.","Hikâye metni sınırına ulaştı. Dikte durdu."],
    de:["Diktat auf dem Gerät starten","Diktat auf dem Gerät wird geprüft…","Das Gerät hört zu. Zum Stoppen drücken.","Für diese Sprache oder in diesem Browser ist kein lokales Diktat verfügbar. Nutze das Tastaturmikrofon oder die Diktierfunktion auf dem Mac.","Mikrofonberechtigung verweigert.","Diktat beendet.","Keine Sprache erkannt.","Das Textlimit wurde erreicht. Diktat beendet."],
    ar:["ابدأ الإملاء على الجهاز","جارٍ التحقق من الإملاء المحلي…","الجهاز يستمع. اضغط للإيقاف.","الإملاء على الجهاز غير متاح لهذه اللغة أو لهذا المتصفح. استخدم ميكروفون لوحة المفاتيح أو إملاء Mac.","لم يُمنح إذن الميكروفون.","توقف الإملاء.","لم يُكتشف كلام.","بلغ النص الحد الأقصى. توقف الإملاء."],
    ku:["Dikteya li ser amûrê dest pê bike","Dikteya li ser amûrê tê kontrolkirin…","Tenê li ser vê amûrê tê guhdarîkirin. Ji bo rawestandinê bitikîne.","Dikteya li ser amûrê ji bo vê zimanê an gerokê tune ye. Mîkrofona klavyeyê an Dikteya Mac bikar bîne.","Destûra mîkrofonê nehat dayîn.","Dikte rawestiya.","Axaftin nehat dîtin.","Sînorê nivîsê hat dagirtin. Dikte rawestiya."],
    es:["Iniciar dictado en el dispositivo","Comprobando el dictado local…","Escuchando en este dispositivo. Pulsa para detener.","No hay dictado en el dispositivo para este idioma o navegador. Usa el micrófono del teclado o Dictado del Mac.","Se denegó el permiso del micrófono.","Dictado detenido.","No se detectó voz.","Se alcanzó el límite de texto. Dictado detenido."],
    ja:["端末上の音声入力を開始","端末上の音声入力を確認中…","端末で聞き取っています。押すと停止します。","この言語またはブラウザーでは端末上の音声入力を使えません。キーボードのマイクかMacの音声入力を使ってください。","マイクの使用が許可されませんでした。","音声入力を停止しました。","音声が検出されませんでした。","文字数の上限に達したため音声入力を停止しました。"],
    "zh-CN":["开始设备端听写","正在检查设备端听写…","正在此设备上聆听。按下可停止。","此语言或浏览器无法使用设备端听写，请用键盘麦克风或 Mac 的听写。","麦克风权限被拒绝。","听写已停止。","未检测到语音。","已达到正文长度上限，听写已停止。"],
    fr:["Démarrer la dictée sur l’appareil","Vérification de la dictée locale…","Écoute sur cet appareil. Appuie pour arrêter.","La dictée sur l’appareil n’est pas disponible dans cette langue ou ce navigateur. Utilise le micro du clavier ou la dictée du Mac.","L’accès au micro a été refusé.","Dictée arrêtée.","Aucune parole détectée.","Le texte a atteint la limite. Dictée arrêtée."],
    ru:["Запустить диктовку на устройстве","Проверяем доступность локальной диктовки…","Слушаем на этом устройстве. Нажми, чтобы остановить.","Локальная диктовка недоступна для этого языка или браузера. Используй микрофон клавиатуры или диктовку на Mac.","Доступ к микрофону не разрешён.","Диктовка остановлена.","Речь не распознана.","Достигнут предел длины текста. Диктовка остановлена."]
  };
  const button=document.getElementById("dictate"), field=document.getElementById("storyBody");
  const language=document.getElementById("storyLanguage"), status=document.getElementById("voiceStatus");
  const words=copy[document.documentElement.lang]||copy.en;
  let session, phase="idle", sequence=0;
  const show=(next,message)=>{
    phase=next;
    button.setAttribute("aria-pressed",String(next==="recording"));
    const label=next==="recording"?words[2]:next==="idle"?words[0]:words[1];
    button.setAttribute("aria-label",label);button.title=label;
    if(status.textContent!==message)status.textContent=message;
  };
  function end(message,abort=false){
    const old=session;
    session=undefined;sequence++;show("idle",message);
    if(abort&&old){try{old.abort();}catch{}}
  }
  function append(chunk){
    const transcript=chunk.trim();
    if(!transcript)return;
    const separator=field.value&&!/\s$/u.test(field.value)&&!/^(ja|zh)/.test(language.value)?" ":"";
    const next=field.value+separator+transcript;
    if(field.maxLength>0&&next.length>field.maxLength){end(words[7],true);return;}
    field.value=next;
    field.dispatchEvent(new Event("input",{bubbles:true}));
  }
  button.hidden=false;
  show("idle","");
  button.addEventListener("click",async()=>{
    if(phase==="checking"){end(words[5]);return;}
    if(phase==="stopping")return;
    if(phase==="starting"){end(words[5],true);return;}
    if(phase==="recording"){
      show("stopping",words[5]);
      try{session.stop();}catch{end(words[5],true);}
      return;
    }
    // Fail closed: no promise of local processing from prefixed/legacy-only APIs.
    const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition;
    const lang=locales[language.value];
    if(!window.isSecureContext||!lang||typeof Recognition?.available!=="function"||!Recognition.prototype||!("processLocally" in Recognition.prototype)){
      show("idle",words[3]);return;
    }
    const token=++sequence;
    show("checking",words[1]);
    try {
      const availability=await Recognition.available({langs:[lang],processLocally:true,quality:"dictation"});
      if(token!==sequence)return;
      if(availability!=="available"){end(words[3]);return;}
      const current=new Recognition();
      current.processLocally=true;
      if(current.processLocally!==true){end(words[3]);return;}
      current.lang=lang;
      current.continuous=true;
      current.interimResults=false;
      const inserted=new Set();
      current.onstart=()=>{if(session===current&&phase==="starting")show("recording",words[2]);};
      current.onresult=event=>{
        if(session!==current)return;
        for(let i=event.resultIndex;i<event.results.length&&session===current;i++){
          const result=event.results[i];
          if(!result.isFinal||inserted.has(i))continue;
          inserted.add(i);
          const text=result[0]?.transcript;
          if(typeof text==="string")append(text);
        }
      };
      current.onerror=event=>{
        if(session!==current)return;
        end(event.error==="not-allowed"||event.error==="service-not-allowed"?words[4]:event.error==="no-speech"?words[6]:words[3],true);
      };
      current.onend=()=>{if(session===current)end(words[5]);};
      session=current;
      show("starting",words[1]);
      current.start();
    } catch(error) {
      if(token===sequence)end(error?.name==="NotAllowedError"?words[4]:words[3],true);
    }
  });
  function cancel(){if(phase!=="idle")end(words[5],true);}
  language.addEventListener("change",cancel);
  window.addEventListener("pagehide",cancel);
  document.addEventListener("visibilitychange",()=>{if(document.hidden)cancel();});
})();
