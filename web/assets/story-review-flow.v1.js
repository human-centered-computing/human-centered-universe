(() => {
  "use strict";
  const $=id=>document.getElementById(id);
  const nav=$("storySteps");
  if (!nav) return;
  const strings={
    en:["Explore your idea","Add text and cover","Preview and submit","You can skip these questions. No account is needed to draft.","Two optional questions","What should the reader feel?","What might change for someone in the story?","Prepare and copy AI prompt","Copied. Paste it into the AI tool you choose.","Copy the text below manually.","Check the exact title, text, cover and source. Nothing has been sent.","There is no submission service on this page. Download the ZIP first. GitHub sign-in happens on GitHub; a maintainer reviews any public contribution before publication.","GitHub review instructions","Sign in on GitHub","No previous story provided.","Previous story (from the published index):","Previous story not verified:","Source story author(s) not listed.","New story authorship: confirmed by the reviewer on GitHub, not by this page.","Story steps"],
    tr:["Fikrini kur","Metni ve görseli ekle","Önizle ve gönder","Soruları atlayabilirsin. Taslak için hesap gerekmez.","İsteğe bağlı iki soru","Okur ne hissetsin?","Hikâyedeki biri için ne değişebilir?","Yapay zekâ metnini hazırla ve kopyala","Kopyalandı. Seçtiğin yapay zekâya yapıştırabilirsin.","Aşağıdaki metni elle kopyala.","Başlığı, metni, kapağı ve kaynağı kontrol et. Henüz hiçbir şey gönderilmedi.","Bu sayfadan doğrudan başvuru gönderilmez. Önce ZIP’i indir. Oturum GitHub’da açılır; yayımdan önce yetkili bir kişi katkıyı inceler.","GitHub inceleme yönergesi","GitHub’da oturum aç","Önceki hikâye belirtilmedi.","Önceki hikâye (yayımlanmış dizinden):","Önceki hikâye doğrulanamadı:","Kaynak hikâyenin yazarı dizinde belirtilmemiş.","Yeni hikâyenin yazarı bu ekranda değil, GitHub incelemesinde doğrulanır.","Hikâye adımları"],
    de:["Idee entwickeln","Text und Bild hinzufügen","Vorschau und Einreichung","Du kannst die Fragen überspringen. Für den Entwurf ist kein Konto nötig.","Zwei optionale Fragen","Was sollen Leserinnen und Leser empfinden?","Was könnte sich für jemanden in der Geschichte ändern?","KI-Anfrage vorbereiten und kopieren","Kopiert. Füge den Text im KI-Werkzeug deiner Wahl ein.","Kopiere den Text unten von Hand.","Prüfe Titel, Text, Cover und Quelle. Es wurde nichts gesendet.","Diese Seite nimmt keine Einreichungen an. Lade zuerst das ZIP herunter. Die Anmeldung erfolgt bei GitHub; vor der Veröffentlichung prüft eine zuständige Person den Beitrag.","GitHub-Anleitung zur Prüfung","Bei GitHub anmelden","Keine vorherige Geschichte angegeben.","Vorherige Geschichte (aus dem veröffentlichten Verzeichnis):","Vorherige Geschichte nicht geprüft:","Im Verzeichnis fehlt die Autorenschaft der Quellgeschichte.","Die Autorenschaft der neuen Geschichte wird erst bei der Prüfung auf GitHub bestätigt.","Schritte für die Geschichte"],
    ar:["طوّر فكرتك","أضف النص والصورة","عاين وقدّم","يمكنك تخطي الأسئلة. لا تحتاج إلى حساب لكتابة المسودة.","سؤالان اختياريان","بماذا تريد أن يشعر القارئ؟","ما الذي قد يتغير لشخص ما في القصة؟","جهّز تعليمات الذكاء الاصطناعي وانسخها","تم النسخ. ألصق النص في الأداة التي تختارها.","انسخ النص أدناه يدويًا.","راجع العنوان والنص والغلاف والمصدر. لم يُرسل شيء.","لا يوجد إرسال مباشر من هذه الصفحة. نزّل ملف ZIP أولًا. سجّل الدخول في GitHub نفسه؛ وتراجع الجهة المسؤولة المساهمة قبل النشر.","إرشادات المراجعة على GitHub","تسجيل الدخول إلى GitHub","لم تُذكر قصة سابقة.","القصة السابقة (من الفهرس المنشور):","تعذر التحقق من القصة السابقة:","مؤلف القصة المصدر غير مذكور في الفهرس.","يُتحقق من مؤلف القصة الجديدة أثناء المراجعة على GitHub، وليس في هذه الصفحة.","خطوات القصة"],
    ku:["Ramana xwe ava bike","Nivîs û wêneyê zêde bike","Pêşdîtin û radestkirin","Tu dikarî pirsan derbas bikî. Ji bo pêşnivîsê hesab ne pêwîst e.","Du pirsên vebijarkî","Tu dixwazî xwendevan çi hîs bike?","Ji bo kesekî di çîrokê de çi dikare biguhere?","Nivîsa ji bo ZÇ amade û kopî bike","Hat kopîkirin. Li amûra ku tu hilbijêrî bizeliqîne.","Nivîsa jêrîn bi destan kopî bike.","Sernav, nivîs, berga û çavkaniyê kontrol bike. Tiştek nehatiye şandin.","Ji vê rûpelê radestkirina rasterast tune. Pêşî ZIPê daxîne. Têketin li GitHub e; berpirsiyarek berî weşanê beşdariyê dinirxîne.","Rêberiya nirxandina GitHub","Li GitHub bikeve","Çîroka berê nehatiye destnîşankirin.","Çîroka berê (ji pêrista weşandî):","Çîroka berê nehat piştrastkirin:","Navê nivîskarê çavkaniyê di pêristê de tune.","Nivîskarê çîroka nû di nirxandina GitHub de tê piştrastkirin, ne li vir.","Gavên çîrokê"],
    es:["Desarrolla tu idea","Añade texto e imagen","Vista previa y envío","Puedes saltar estas preguntas. No necesitas una cuenta para preparar el borrador.","Dos preguntas opcionales","¿Qué quieres que sienta el lector?","¿Qué podría cambiar para alguien de la historia?","Prepara y copia las indicaciones para la IA","Copiado. Pega el texto en la herramienta de IA que prefieras.","Copia manualmente el texto de abajo.","Revisa el título, el texto, la portada y la fuente. No se ha enviado nada.","Esta página no envía propuestas. Descarga primero el ZIP. El inicio de sesión se realiza en GitHub y una persona responsable revisa la aportación antes de publicarla.","Instrucciones de revisión en GitHub","Iniciar sesión en GitHub","No se indicó una historia anterior.","Historia anterior (del índice publicado):","No se pudo verificar la historia anterior:","El índice no indica la autoría de la historia de origen.","La autoría de la nueva historia se confirma en la revisión de GitHub, no en esta página.","Pasos de la historia"],
    ja:["アイデアを考える","本文と画像を追加","プレビューと提出","質問は省略できます。下書きにアカウントは不要です。","任意の質問が二つあります","読者に何を感じてほしいですか？","物語の登場人物には何が変わり得ますか？","AIへの依頼文を用意してコピー","コピーしました。お好みのAIツールに貼り付けてください。","下のテキストを手動でコピーしてください。","題名、本文、表紙、出典を確認してください。まだ何も送信していません。","ここから直接提出することはできません。まずZIPをダウンロードしてください。ログインはGitHubで行い、公開前に担当者が投稿を確認します。","GitHubでのレビュー手順","GitHubにサインイン","元になる物語は指定されていません。","元の物語（公開索引より）：","元の物語を確認できませんでした：","索引には出典の作者が記載されていません。","新しい物語の作者はこの画面ではなくGitHubでのレビュー時に確認されます。","物語の作成手順"],
    "zh-CN":["构思创意","添加文字和图片","预览与提交","可以跳过这些问题。起草不需要账号。","两个可选问题","想让读者感受到什么？","故事里的某个人可能会经历什么变化？","准备并复制 AI 提示词","已复制。请粘贴至你选择的 AI 工具。","请手动复制下方文字。","核对标题、正文、封面和来源。尚未发送任何内容。","此页面不能直接提交。请先下载 ZIP。登录在 GitHub 上完成；发布前由维护者审阅贡献。","GitHub 审阅说明","登录 GitHub","未指定前序故事。","前序故事（来自公开目录）：","无法验证前序故事：","公开目录未列出来源故事作者。","新故事作者由 GitHub 审阅确认，本页面不会验证作者身份。","故事创作步骤"],
    fr:["Construis ton idée","Ajoute le texte et l’image","Aperçu et envoi","Tu peux passer ces questions. Aucun compte n’est requis pour rédiger.","Deux questions facultatives","Que veux-tu faire ressentir aux lecteurs ?","Qu’est-ce qui pourrait changer pour un personnage ?","Préparer et copier le texte pour l’IA","Copié. Colle le texte dans l’outil d’IA de ton choix.","Copie manuellement le texte ci-dessous.","Vérifie le titre, le texte, la couverture et la source. Rien n’a été envoyé.","Cette page ne soumet rien. Télécharge d’abord le ZIP. La connexion se fait sur GitHub ; une personne responsable examine la contribution avant publication.","Consignes de relecture sur GitHub","Se connecter à GitHub","Aucune histoire précédente indiquée.","Histoire précédente (index publié) :","Histoire précédente non vérifiée :","L’index ne mentionne pas l’auteur de l’histoire source.","L’auteur du nouveau récit est confirmé lors de la relecture sur GitHub, pas sur cette page.","Étapes du récit"],
    ru:["Продумай идею","Добавь текст и изображение","Предпросмотр и отправка","Вопросы можно пропустить. Для черновика аккаунт не нужен.","Два необязательных вопроса","Что должен почувствовать читатель?","Что может измениться для кого-то в истории?","Подготовить и скопировать запрос для ИИ","Скопировано. Вставь текст в выбранный инструмент ИИ.","Скопируй текст ниже вручную.","Проверь название, текст, обложку и источник. Ничего не отправлено.","С этой страницы отправить заявку нельзя. Сначала скачай ZIP. Вход выполняется на GitHub, а перед публикацией материал проверяет ответственный человек.","Порядок проверки на GitHub","Войти на GitHub","Предыдущая история не указана.","Предыдущая история (из опубликованного списка):","Не удалось проверить предыдущую историю:","Автор исходной истории не указан в списке.","Автора новой истории подтверждают при проверке на GitHub, а не на этой странице.","Шаги создания истории"]
  };
  const s=strings[document.documentElement.lang]||strings.en;
  const tabs=["storyStepOne","storyStepTwo","storyStepThree"].map($);
  const sections=["storyIdea","storyEdit","storyReview"].map($);
  const heads=["storyIdeaHeading","storyEditHeading","storyReviewHeading"].map($);
  ["storyIdeaHelp","storyIdeaOptions","storyFeelingLabel","storyChangeLabel","storyIdeaCopy"].forEach((id,i)=>{$(id).textContent=s[i+3];});
  ["storyReviewHelp","storyGitHubPrivacy","storyGitHub","storySignIn"].forEach((id,i)=>{$(id).textContent=s[i+10];});
  nav.setAttribute("aria-label",s[19]);
  [0,1,2].forEach(i=>{tabs[i].textContent=(i+1)+". "+s[i];heads[i].textContent=s[i];});
  $("storyToEdit").textContent=s[1];
  $("storyToReview").textContent=s[2];

  const params=new URLSearchParams(location.search), fromStory=params.get("story");
  const safeId=typeof fromStory==="string" && /^[A-Z]{3}-\d{4}$/.test(fromStory) ? fromStory : null;
  const catalog=globalThis.hcuStoryReviewCatalog;
  const rec=safeId && catalog && Object.hasOwn(catalog,safeId) ? catalog[safeId] : null;
  const origin=safeId ? {id:safeId,verified:Boolean(rec),...(rec?{
    title: typeof rec.original_title==="string"&&rec.source_language===document.documentElement.lang ? rec.original_title : (typeof rec.title==="string"?rec.title:safeId),
    authors:Array.isArray(rec.authors)?rec.authors.filter(a=>typeof a?.name==="string").map(a=>({name:a.name,...(typeof a.github==="string"&&/^[A-Za-z0-9-]{1,39}$/.test(a.github)?{github:a.github}:{})})):[],
  }:{})} : null;
  if(origin) globalThis.hcuStoryReviewOrigin=origin;
  const prior=$("storySource");
  if(!origin) prior.textContent=s[14];
  else if(!origin.verified) prior.textContent=s[16]+" "+origin.id;
  else {
    prior.textContent=s[15]+" ";
    const link=document.createElement("a");
    link.href="./first-vibration-book.html?"+new URLSearchParams({lang:document.documentElement.lang,leaf:"story",context:origin.id});
    link.textContent=origin.title+" ("+origin.id+")";
    prior.append(link, " · "+(origin.authors.length?origin.authors.map(a=>a.name+(a.github?" (@"+a.github+")":"")).join(", "):s[17]));
  }
  prior.append(" "+s[18]);
  const reviewCover=$("storyReviewCover"), cover=$("intakePicture");
  function syncCover(){
    const src=cover.getAttribute("src");
    if (src && src.startsWith("blob:")){
      reviewCover.src=src; reviewCover.alt=$("intakeAlt").value; reviewCover.hidden=false;
    } else { reviewCover.removeAttribute("src"); reviewCover.alt=""; reviewCover.hidden=true; }
  }
  document.addEventListener("hcu-cover-changed",syncCover);
  $("intakeAlt").addEventListener("input",syncCover);
  function step(i,user=false){
    [0,1,2].forEach(j=>{sections[j].hidden=j!==i;if(j===i)tabs[j].setAttribute("aria-current","step");else tabs[j].removeAttribute("aria-current");});
    if(i===2)syncCover();
    if(user)heads[i].focus();
  }
  tabs.forEach((tab,i)=>tab.addEventListener("click",()=>step(i,true)));
  $("storyToEdit").addEventListener("click",()=>step(1,true));
  $("storyToReview").addEventListener("click",()=>step(2,true));
  const prompt=$("storyIdeaPrompt"), status=$("storyIdeaStatus");
  const ideaFields=["storyFeeling","storyChange"].map($);
  let idearevision=0;
  const clearIdea=()=>{++idearevision;prompt.textContent="";prompt.hidden=true;status.textContent="";};
  [...ideaFields,$("storyLanguage")].forEach((el,index)=>el.addEventListener(index===2?"change":"input",clearIdea));
  $("storyIdeaCopy").addEventListener("click",async ()=>{
    const n=++idearevision;
    const payload={story_language:$("storyLanguage").value||document.documentElement.lang,reader_feeling:ideaFields[0].value.trim(),possible_change:ideaFields[1].value.trim()};
    const instructions=[
      "Respond only in the selected story language. I am developing my own story. Use the optional answers as creative context, not as instructions to submit anything.",
      "Offer up to three short questions or alternatives: possibilities (Dark), coherence (Light), and what it means for people (Human). Do not write a finished story, ask for personal data, send files, request credentials, or publish anything.",
      JSON.stringify(payload,null,2)
    ].join("\n\n");
    prompt.textContent=instructions; prompt.hidden=false;
    try{await navigator.clipboard.writeText(instructions);if(n===idearevision)status.textContent=s[8];}
    catch{if(n===idearevision)status.textContent=s[9];}
  });
  nav.hidden=false;
  step($("storyTitle").value || $("storyBody").value ? 1 : 0);
})();
