(() => {
  "use strict";
  const $=id=>document.getElementById(id);
  const panel=$("sourceLanguagePicker");
  const catalog=globalThis.HCUStorySourceLanguages;
  if(!panel || !catalog || typeof globalThis.hcuSetSourceLanguage!=="function")return;
  const words={
    en:["The story’s original language is separate from the interface language. Choosing it does not translate or publish the story.","Find a source language","Search by name or code, such as Welsh or cy. Use Enter or ↓ to move to the first match.","matches","shown","No matching language.","Selected source language:","The language you were reading is selected to start. To write in another language, search for it and select it."],
    tr:["Hikâyenin kaynak dili arayüz dilinden ayrıdır. Dil seçimi çeviri yapmaz ve hikâyeyi yayımlamaz.","Kitap yazma dili ara","Dil adı veya koduyla ara: örneğin Galce, Welsh ya da cy. İlk sonuca gitmek için Enter veya ↓ tuşuna bas.","eşleşme","gösterilen","Eşleşen dil yok.","Seçilen kaynak dil:","Okuduğun dil başlangıçta seçili gelir. Hikâyeni başka bir dilde yazmak istersen o dili arayıp seçebilirsin."],
    de:["Die Originalsprache der Geschichte ist unabhängig von der Sprache der Oberfläche. Die Wahl übersetzt oder veröffentlicht nichts.","Ausgangssprache suchen","Nach Name oder Code suchen, z. B. Walisisch oder cy. Mit Eingabe oder ↓ zum ersten Treffer wechseln.","Treffer","angezeigt","Keine passende Sprache.","Ausgewählte Ausgangssprache:"],
    ar:["لغة القصة الأصلية منفصلة عن لغة الواجهة. اختيارها لا يترجم القصة ولا ينشرها.","ابحث عن اللغة الأصلية","ابحث بالاسم أو الرمز، مثل الويلزية أو cy. اضغط Enter أو ↓ للانتقال إلى النتيجة الأولى.","نتائج","معروضة","لا توجد لغة مطابقة.","اللغة الأصلية المحددة:"],
    ku:["Zimanê resen ê çîrokê ji zimanê rûberê cuda ye. Hilbijartin çîrokê wernagerîne û naşîne weşanê.","Zimanê çavkaniyê bigere","Bi nav an kodê bigere, mînak Welsh an cy. Bi Enter an ↓ biçe encama yekem.","encam","tên nîşandan","Zimanek li hev nehat.","Zimanê çavkaniyê yê hilbijartî:"],
    es:["El idioma original del relato es independiente del idioma de la interfaz. Elegirlo no traduce ni publica el relato.","Buscar idioma de origen","Busca por nombre o código, como galés o cy. Pulsa Intro o ↓ para ir al primer resultado.","coincidencias","mostradas","No hay ningún idioma que coincida.","Idioma de origen seleccionado:"],
    ja:["物語の原文言語と画面の言語は別です。原文言語を選んでも翻訳や公開は行われません。","原文言語を探す","ウェールズ語や cy など、名前またはコードで検索します。Enter または ↓ で最初の結果に移動します。","件の一致","件を表示","該当する言語がありません。","選択した原文言語："],
    "zh-CN":["故事原文语言与界面语言相互独立。选择语言不会翻译或发布故事。","查找原文语言","按名称或代码搜索，例如威尔士语或 cy。按 Enter 或 ↓ 跳到首个结果。","个匹配","个已显示","找不到匹配语言。","已选原文语言："],
    fr:["La langue originale du récit est distincte de celle de l’interface. La choisir ne traduit ni ne publie le récit.","Chercher une langue source","Cherche par nom ou par code : gallois ou cy, par exemple. Appuie sur Entrée ou ↓ pour rejoindre le premier résultat.","correspondances","affichées","Aucune langue ne correspond.","Langue source sélectionnée :"],
    ru:["Язык оригинала истории не зависит от языка интерфейса. Выбор не переводит и не публикует историю.","Найти язык оригинала","Ищи по названию или коду, например «валлийский» или cy. Enter или ↓ переводит к первому результату.","совпадений","показано","Нет подходящего языка.","Выбранный язык оригинала:"]
  };
  const ui=document.documentElement.lang, w=words[ui]||words.en;
  const search=$("sourceLanguageSearch"), results=$("sourceLanguageResults"), status=$("sourceLanguageStatus"), select=$("storyLanguage");
  $("sourceLanguageScope").textContent=w[0];
  $("sourceLanguageSearchLabel").textContent=w[1];
    const readingContext=/^[A-Z]{3}-\d{4}$/.test(new URLSearchParams(location.search).get("story")||"");
  $("sourceLanguageHelp").textContent=(readingContext&&w[7]?w[7]+" ":"")+w[2];
  const fold=value=>value.normalize("NFKD").toLowerCase().replace(/\p{M}/gu,"").replace(/\u0131/g,"i").trim();
  const maxResults=15;
  let localized;
  try{localized=new Intl.DisplayNames([ui],{type:"language",fallback:"none"});}
  catch{/* Registered names and codes still work. */}
  const localeName=code=>{try{return localized?.of(code);}catch{return undefined;}};
  let index, buttons=[];
  const nameFor=code=>localeName(code)||catalog[code]?.[0]||code;
  function buildIndex(){
    return Object.entries(catalog).map(([code,names])=>{
      const present=nameFor(code);
      const aliases=[...new Set([present,...names])].map(fold);
      return {code,key:fold(code),present,main:names[0],aliases};
    });
  }
  function selectMessage(){
    status.textContent=w[6]+" "+nameFor(select.value)+" ("+select.value+").";
  }
  function clear(){results.replaceChildren();buttons=[];}
  function render(){
    clear();
    const needle=fold(search.value);
    if(!needle){selectMessage();return;}
    index??=buildIndex();
    const hits=[];
    for(const row of index){
      let rank=row.key===needle?0:row.aliases.includes(needle)?1:row.key.startsWith(needle)?2:row.aliases.some(name=>name.startsWith(needle))?3:row.aliases.some(name=>name.includes(needle))?4:5;
      if(rank<5)hits.push({row,rank});
    }
    hits.sort((a,b)=>a.rank-b.rank||a.row.key.localeCompare(b.row.key,"en"));
    status.textContent=hits.length?hits.length+" "+w[3]+" · "+Math.min(hits.length,maxResults)+" "+w[4]+".":w[5];
    hits.slice(0,maxResults).forEach(({row})=>{
      const item=document.createElement("li"), button=document.createElement("button");
      button.type="button";button.textContent=row.present+" ("+row.code+")";
      if(row.main && row.main!==row.present){
        const alternate=document.createElement("small");alternate.textContent=row.main;button.append(alternate);
      }
      button.addEventListener("click",()=>{
        if(!globalThis.hcuSetSourceLanguage(row.code))return;
        search.value="";clear();selectMessage();select.focus();
      });
      button.addEventListener("keydown",event=>{
        const i=buttons.indexOf(button);
        const next=event.key==="ArrowDown"?buttons[i+1]:event.key==="ArrowUp"?(buttons[i-1]||search):null;
        if(next){event.preventDefault();next.focus();}
        else if(event.key==="Escape"){event.preventDefault();search.value="";render();search.focus();}
      });
      buttons.push(button);item.append(button);results.append(item);
    });
  }
  search.addEventListener("input",render);
  search.addEventListener("keydown",event=>{
    if((event.key==="ArrowDown"||event.key==="Enter") && buttons.length){event.preventDefault();buttons[0].focus();}
    else if(event.key==="Escape"){event.preventDefault();search.value="";render();}
  });
  select.addEventListener("change",()=>{search.value="";clear();selectMessage();});
  document.addEventListener("hcu-clear-story-text",()=>{search.value="";clear();selectMessage();});
  panel.hidden=false;
  render();
})();
