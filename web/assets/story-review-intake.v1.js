(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const panel = $("reviewIntake");
  if (!panel || !(globalThis.TextDecoder && globalThis.TextEncoder && URL.createObjectURL)) return;
  const copy = {
    en: ["Prepare files for GitHub review","Only you choose what to submit to GitHub. This step neither sends nor publishes anything. Check text and image for private information and make sure you can share them.","Choose story text (.txt or .md)","UTF-8, up to 100,000 characters; choosing a file does not change your draft.","Replace story text with this file","Cancel import","Choose a cover (optional)","PNG, JPEG or WebP, up to 5 MB; the packaged copy is recreated as PNG without the original file metadata. The cover and description are saved only in this browser when storage is available. You can also paste an image into the cover area.","Describe the cover for readers who cannot see it","Remove cover","Download review files (.zip)","Review the excerpt, then choose whether to replace the current story text. The title and language will stay as they are.","Story text imported. Check your title and story.","Could not read this text file. Choose non-empty UTF-8 .txt or .md within the limit.","Cover ready. Add a short description.","Could not use this cover. Choose a valid PNG, JPEG or WebP no larger than 5 MB or 4096 × 4096 pixels.","Enter a title and the story before downloading.","Describe the cover or remove it before downloading.","Download requested. Review the ZIP before submitting anything to GitHub.","Could not prepare the download. Nothing was sent.","Wait for the selected cover to finish loading."],
    tr: ["GitHub incelemesi için dosyaları hazırla","GitHub’a ne göstereceğine sen karar verirsin. Buradan hiçbir şey gönderilmez veya yayımlanmaz. Metin ve görseli özel bilgiler açısından kontrol et ve paylaşma hakkın olduğundan emin ol.","Hikâye metni seç (.txt veya .md)","UTF-8, en fazla 100.000 karakter. Dosya seçmek taslağını değiştirmez.","Hikâye metnini bu dosyayla değiştir","İçe aktarmaktan vazgeç","Kapak görseli seç (isteğe bağlı)","PNG, JPEG veya WebP, en fazla 5 MB. Paketteki kopya, özgün dosyanın üst verileri olmadan yeniden PNG olarak oluşturulur. Tarayıcı depolamaya izin verirse kapak ve açıklama yalnız bu tarayıcıda saklanır. Kapak alanına görsel de yapıştırabilirsin.","Kapağı göremeyen okurlar için görseli tarif et","Kapağı kaldır","İnceleme dosyalarını indir (.zip)","Örneği kontrol et, ardından mevcut hikâye metnini değiştirmek isteyip istemediğine karar ver. Başlık ve dil değişmez.","Hikâye metni aktarıldı. Başlığını ve hikâyeni kontrol et.","Metin dosyası okunamadı. Sınırı aşmayan, boş olmayan UTF-8 .txt veya .md dosyası seç.","Kapak hazır. Kısa bir açıklama ekle.","Kapak kullanılamadı. 5 MB’ı veya 4096 × 4096 pikseli aşmayan geçerli bir PNG, JPEG ya da WebP seç.","İndirmeden önce başlık ve hikâye metnini gir.","İndirmeden önce kapağı açıkla veya kaldır.","İndirme başlatıldı. GitHub’a göndermeden önce ZIP dosyasını kontrol et.","Dosya hazırlanamadı. Hiçbir şey gönderilmedi.","Seçtiğin kapağın yüklenmesini bekle."]
  };
  const locale = document.documentElement.lang === "tr" ? "tr" : "en";
  panel.lang = locale;
  panel.dir = "ltr";
  const strings = copy[locale];
  const labelIds = ["intakeHeading","intakeInfo","intakeTextLabel","intakeTextHelp","intakeUse","intakeCancel","intakeCoverLabel","intakeCoverHelp","intakeAltLabel","intakeRemove","intakeExport"];
  labelIds.forEach((id,index) => { $(id).textContent = strings[index]; });
  const say = (index,exportStage=false) => { $(exportStage?"intakeExportStatus":"intakeStatus").textContent = strings[index] || ""; };
  const textInput = $("intakeText"), coverInput = $("intakeCover"), draft = $("storyBody"), alt = $("intakeAlt"), image = $("intakePicture");
  let pending = null, pendingRevision = 0, coverRevision = 0, cover = null, previewUrl = null, coverBusy = false;
  const textLimit = 100000, coverLimit = 5000000, pixelLimit = 4096;
  const storyKey = new URLSearchParams(location.search).get("story");
  const scope = /^[A-Z]{3}-\d{4}$/.test(storyKey||"") ? storyKey : "standalone";
  const altKey = "hcu.story-review-alt.v1:"+scope;
  const documentLang = document.documentElement.lang;
  const storageMessage = {
    en:["Paste a cover image here, or choose a file above.","This cover or its description could not be saved. Keep the page open or download a copy."],
    tr:["Kapak görselini buraya yapıştır veya yukarıdan dosya seç.","Kapak veya açıklaması kaydedilemedi. Sayfayı açık tut veya bir kopya indir."],
    de:["Füge hier ein Coverbild ein oder wähle oben eine Datei.","Das Cover oder die Beschreibung konnte nicht gespeichert werden."],
    ar:["ألصق صورة الغلاف هنا أو اختر ملفًا أعلاه.","تعذر حفظ الغلاف أو وصفه."],
    ku:["Wêneya bergê li vir bizeliqîne an ji jor pelek hilbijêre.","Berg an ravekirina wê nehat tomarkirin."],
    es:["Pega aquí la imagen de portada o elige un archivo arriba.","No se pudo guardar la portada o su descripción."],
    ja:["表紙画像をここに貼り付けるか、上でファイルを選んでください。","表紙または説明を保存できませんでした。"],
    "zh-CN":["在此粘贴封面图片，或在上方选择文件。","无法保存封面或说明。"],
    fr:["Colle une image de couverture ici ou choisis un fichier au-dessus.","La couverture ou sa description n’a pas pu être enregistrée."],
    ru:["Вставь обложку сюда или выбери файл выше.","Не удалось сохранить обложку или её описание."]
  }[documentLang] || ["Paste a cover image here, or choose a file above.","The cover or its description could not be saved."];
  $("intakePasteHint").textContent=storageMessage[0];
  $("intakePasteHint").lang=documentLang;
  $("intakePasteHint").dir=documentLang==="ar"?"rtl":"ltr";
  function warnStorage(){ $("intakeStatus").textContent=storageMessage[1]; }
  let reviewDB;
  function db(){
    if(!reviewDB){
      reviewDB=new Promise((resolve,reject)=>{
        if(!globalThis.indexedDB) return reject(new Error("storage unavailable"));
        const o=indexedDB.open("hcu-story-review-v1",1);
        o.onupgradeneeded=()=>{if(!o.result.objectStoreNames.contains("covers"))o.result.createObjectStore("covers");};
        o.onsuccess=()=>resolve(o.result);
        o.onblocked=o.onerror=()=>reject(o.error||new Error("storage unavailable"));
      });
    }
    return reviewDB;
  }
  async function coverInStore(mode,value){
    const connection=await db();
    return new Promise((resolve,reject)=>{
      const tx=connection.transaction("covers",mode==="read"?"readonly":"readwrite");
      const os=tx.objectStore("covers");
      const req=mode==="read"?os.get(scope):mode==="clear"?os.delete(scope):os.put(value,scope);
      tx.oncomplete=()=>resolve(req.result);
      tx.onabort=tx.onerror=()=>reject(tx.error||new Error("storage operation failed"));
    });
  }
  const announceCover = () => document.dispatchEvent(new Event("hcu-cover-changed"));
  const removePending = () => {
    pending = null; textInput.value = ""; $("intakeSample").textContent = ""; $("intakePending").hidden = true;
  };
  function removeCover() {
    cover = null;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = null; image.removeAttribute("src"); image.alt = ""; alt.value = ""; $("intakeCoverReady").hidden = true; announceCover();
  }
  function normalizeText(buffer) {
    const s = new TextDecoder("utf-8",{fatal:true,ignoreBOM:true}).decode(buffer).replace(/^\uFEFF/,"").replace(/\r\n?/g,"\n");
    if (!s.trim() || s.length > textLimit || /[\x00-\x08\x0B\x0C\x0E-\x1F]/.test(s)) throw new Error("text");
    return s;
  }
  textInput.addEventListener("change", async () => {
    const file = textInput.files[0], revision = ++pendingRevision;
    removePending();
    if (!file) return;
    try {
      if (!/\.(txt|md)$/i.test(file.name) || file.size > textLimit * 4 + 3) throw new Error("size or format");
      const next = normalizeText(await file.arrayBuffer());
      if (revision !== pendingRevision) return;
      pending = next;
      $("intakeSample").textContent = next.slice(0,1000) + (next.length > 1000 ? "\n…" : "");
      $("intakePending").hidden = false;
      say(11);
    } catch { if (revision === pendingRevision) say(13); }
  });
  $("intakeCancel").addEventListener("click", () => { ++pendingRevision; removePending(); say(); textInput.focus(); });
  $("intakeUse").addEventListener("click", () => {
    if (pending === null) return;
    draft.value = pending;
    ++pendingRevision; removePending();
    draft.dispatchEvent(new Event("input",{bubbles:true}));
    say(12); draft.focus();
  });
  function rasterType(b) {
    const match=(i,...a)=>a.every((v,j)=>b[i+j]===v);
    if (match(0,137,80,78,71,13,10,26,10)) return "image/png";
    if (match(0,255,216,255)) return "image/jpeg";
    if (match(0,82,73,70,70) && match(8,87,69,66,80)) return "image/webp";
    throw new Error("not a raster");
  }
  async function sanitizeCover(file) {
    if (!file.size || file.size > coverLimit) throw new Error("input size");
    const bytes = await file.arrayBuffer(), type = rasterType(new Uint8Array(bytes));
    if (!["image/png","image/jpeg","image/webp"].includes(type)) throw new Error("format");
    if (typeof createImageBitmap !== "function") throw new Error("decoder");
    const bitmap = await createImageBitmap(new Blob([bytes],{type}));
    try {
      if (!bitmap.width || !bitmap.height || bitmap.width > pixelLimit || bitmap.height > pixelLimit) throw new Error("dimensions");
      const canvas = document.createElement("canvas");
      canvas.width = bitmap.width; canvas.height = bitmap.height;
      const ctx=canvas.getContext("2d");
      if (!ctx) throw new Error("canvas");
      ctx.drawImage(bitmap,0,0);
      const png = await new Promise(resolve=>canvas.toBlob(resolve,"image/png"));
      if (!png || png.type !== "image/png" || png.size > 20000000) throw new Error("encoded size");
      return png;
    } finally { bitmap.close(); }
  }
  function showCover(blob,description=""){
    removeCover();
    cover=blob;previewUrl=URL.createObjectURL(cover);image.src=previewUrl;
    alt.value=description;image.alt=description;
    $("intakeCoverReady").hidden=false;announceCover();
  }
  async function chooseCover(file) {
    const revision = ++coverRevision;
    coverBusy = Boolean(file);
    if (!file) return;
    try {
      const next = await sanitizeCover(file);
      if (revision !== coverRevision) return;
      showCover(next);
      say(14);
      try { localStorage.removeItem(altKey);await coverInStore("write",next); }
      catch { if(revision===coverRevision)warnStorage(); }
    } catch { if (revision === coverRevision) say(15); }
    finally { if (revision === coverRevision) coverBusy = false; }
  }
  // Paste is handled only in the edit step and only for a user-initiated clipboard event.
  $("storyEdit").addEventListener("paste",event=>{
    const data=event.clipboardData;
    if($("storyEdit").hidden||!data)return;
    if(event.target!==$("intakePasteHint") && Array.from(data.types||[]).includes("text/plain"))return;
    const item=Array.from(data.items||[]).find(item=>item.kind==="file" && item.type.startsWith("image/"));
    const file=item?.getAsFile();
    if(!file)return;
    event.preventDefault();
    $("reviewIntake").open=true;
    void chooseCover(file);
  });
  coverInput.addEventListener("change", () => {
    const file=coverInput.files[0];
    coverInput.value="";
    if(file)return chooseCover(file);
  });
  alt.addEventListener("input", () => {
    image.alt=alt.value;
    try{if(cover)localStorage.setItem(altKey,alt.value);}
    catch{warnStorage();}
  });
  async function eraseCover(){
    ++coverRevision;coverBusy=false;coverInput.value="";removeCover();
    let ok=true;
    try{localStorage.removeItem(altKey);}catch{ok=false;}
    try{await coverInStore("clear");}catch{ok=false;}
    return ok;
  }
  $("intakeRemove").addEventListener("click",async () => {
    say();coverInput.focus();if(!await eraseCover())warnStorage();
  });
  globalThis.hcuClearReviewIntake = async () => {
    ++pendingRevision;removePending();say();say(undefined,true);
    return eraseCover();
  };
  const restoreRevision = coverRevision;
  void coverInStore("read").then(blob=>{
    if(!blob || restoreRevision!==coverRevision)return;
    if(!(blob instanceof Blob)||blob.type!=="image/png"||blob.size>20000000)return;
    let description="";
    try{description=(localStorage.getItem(altKey)||"").slice(0,240);}catch{warnStorage();}
    showCover(blob,description);
  }).catch(()=>{/* Draft text remains usable without cover storage. */});
  const encoder = new TextEncoder();
  const crcTable = Uint32Array.from({length:256},(_,n)=>{
    for(let i=0;i<8;i++) n=(n>>>1)^((n&1)?0xedb88320:0);
    return n>>>0;
  });
  const crc32 = b => {
    let n=0xffffffff;
    for (const v of b) n=(n>>>8)^crcTable[(n^v)&255];
    return (n^0xffffffff)>>>0;
  };
  // ZIP STORE (no compression): only fixed ASCII member names and bounded lengths.
  function makeZip(files) {
    const local=[], central=[]; let offset=0, directorySize=0;
    for(const [name,bytes] of files) {
      const key=encoder.encode(name), sum=crc32(bytes), size=bytes.length;
      const a=new Uint8Array(30+key.length), b=new Uint8Array(46+key.length);
      const av=new DataView(a.buffer), bv=new DataView(b.buffer);
      av.setUint32(0,0x04034b50,true); av.setUint16(4,20,true); av.setUint16(12,33,true);
      av.setUint32(14,sum,true); av.setUint32(18,size,true); av.setUint32(22,size,true);
      av.setUint16(26,key.length,true); a.set(key,30);
      bv.setUint32(0,0x02014b50,true); bv.setUint16(4,20,true); bv.setUint16(6,20,true); bv.setUint16(14,33,true);
      bv.setUint32(16,sum,true); bv.setUint32(20,size,true); bv.setUint32(24,size,true);
      bv.setUint16(28,key.length,true); bv.setUint32(42,offset,true); b.set(key,46);
      local.push(a,bytes); central.push(b); offset+=a.length+size; directorySize+=b.length;
    }
    const end=new Uint8Array(22), view=new DataView(end.buffer);
    view.setUint32(0,0x06054b50,true); view.setUint16(8,files.length,true); view.setUint16(10,files.length,true);
    view.setUint32(12,directorySize,true); view.setUint32(16,offset,true);
    return new Blob([...local,...central,end],{type:"application/zip"});
  }
  $("intakeExport").addEventListener("click", async () => {
    const title=$("storyTitle").value, text=draft.value, language=$("storyLanguage").value, description=alt.value.trim();
    if (!title.trim() || !text.trim()) return say(16,true);
    if (coverBusy) return say(20,true);
    const selected=cover;
    if (selected && !description) return say(17,true);
    try {
      const origin=globalThis.hcuStoryReviewOrigin;
      const data={...(origin?{prior_story_reference:origin}:{}),format:"hcu-local-review-v1",status:"not_submitted",title,source_language:language,story:"story.txt",cover:selected?{file:"cover.png",alt:description}:null};
      const files=[["story.txt",encoder.encode(text)],["review.json",encoder.encode(JSON.stringify(data,null,2)+"\n")]];
      if (selected) files.push(["cover.png",new Uint8Array(await selected.arrayBuffer())]);
      const url=URL.createObjectURL(makeZip(files)), link=document.createElement("a");
      link.href=url; link.download="hcu-story-review.zip"; document.body.append(link); link.click(); link.remove();
      setTimeout(()=>URL.revokeObjectURL(url),60000); say(18,true);
    } catch { say(19,true); }
  });
  panel.hidden = false;
})();
