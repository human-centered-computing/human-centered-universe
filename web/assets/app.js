const CENTER_KEYS = ["HUMAN", "LIGHT", "DARK"];
const OBSERVER_BASELINE = {HUMAN:34,LIGHT:33,DARK:33};
const OBSERVER_MODEL_VERSION = 2;
const MAX_JOURNEY_IMPORT_BYTES = 1024 * 1024;
const observerEngine = window.HCUObserverEngine;
const bookView=window.parent!==window&&new URLSearchParams(location.search).get("bookView")==="1";
if(bookView)document.documentElement.classList.add("book-view");
const GENERIC_CHOICES = [
  {key:"human_direction", label_key:"generic_choice_human", label:"Follow the human meaning, agency, and relationship in this story.", effects:{HUMAN:10,LIGHT:2,DARK:2}},
  {key:"light_direction", label_key:"generic_choice_light", label:"Seek greater clarity, structure, knowledge, and protection.", effects:{HUMAN:2,LIGHT:10,DARK:2}},
  {key:"dark_direction", label_key:"generic_choice_dark", label:"Follow the unresolved possibility, freedom, and transformation.", effects:{HUMAN:2,LIGHT:2,DARK:10}}
];

function storedJson(key, fallback) {
  try { const value=localStorage.getItem(key); return value===null ? fallback : JSON.parse(value); }
  catch { return fallback; }
}

const storedObserverRaw = storedJson("hcu.observerRaw", null);
const storedReadIds = storedJson("hcu.readIds", []);
const storedChoiceLog = storedJson("hcu.choiceLog", []);
const storedPath = storedJson("hcu.quantumPath", []);
const state = {
  data: null,
  locale: "en",
  mode: "read",
  storyId: null,
  readIds: new Set(Array.isArray(storedReadIds)?storedReadIds:[]),
  observerRaw: storedObserverRaw || {...OBSERVER_BASELINE},
  choiceLog: Array.isArray(storedChoiceLog)?storedChoiceLog:[],
  path: Array.isArray(storedPath)?storedPath:[]
};

const app = document.getElementById("app");
const languageSelect = document.getElementById("language-select");
const githubLink = document.getElementById("github-link");
const modeButtons = [...document.querySelectorAll(".mode-button")];

function escapeHtml(value = "") {
  return String(value).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
}
function inlineMarkdown(value) {
  let s = escapeHtml(value);
  s = s.replace(/\*\*(.+?)\*\*/g,"<strong>$1</strong>");
  s = s.replace(/`(.+?)`/g,"<code>$1</code>");
  s = s.replace(/\*(.+?)\*/g,"<em>$1</em>");
  return s;
}
function markdownToHtml(md="") {
  const lines = md.replace(/\r/g,"").split("\n");
  const out=[]; let para=[];
  const flush=()=>{ if(para.length){ out.push(`<p>${inlineMarkdown(para.join(" "))}</p>`); para=[]; } };
  for(const raw of lines){
    const line=raw.trimEnd();
    if(!line.trim()){ flush(); continue; }
    if(line.startsWith("# ")){ flush(); out.push(`<h1>${inlineMarkdown(line.slice(2))}</h1>`); continue; }
    if(line.startsWith("## ")){ flush(); out.push(`<h2>${inlineMarkdown(line.slice(3))}</h2>`); continue; }
    if(line.startsWith("### ")){ flush(); out.push(`<h3>${inlineMarkdown(line.slice(4))}</h3>`); continue; }
    if(line.startsWith("> ")){ flush(); out.push(`<blockquote>${inlineMarkdown(line.slice(2))}</blockquote>`); continue; }
    if(line.trim()==="---"){ flush(); out.push("<hr>"); continue; }
    const illustration=line.trim().match(/^!\[([^\]]*)\]\((\.\/assets\/images\/stories\/[A-Za-z0-9_-]+\/[A-Za-z0-9_.-]+\.(?:webp|png|jpe?g))\)$/);
    if(illustration){ flush(); out.push(`<figure class="story-hero"><img src="${escapeHtml(illustration[2])}" alt="${escapeHtml(illustration[1])}" loading="lazy"></figure>`); continue; }
    para.push(line.trim());
  }
  flush(); return out.join("\n");
}
function t(key,fallback=key){ return state.data?.locales?.[state.locale]?.[key] || state.data?.locales?.en?.[key] || fallback; }
window.HCUI18n = { t: (key,fallback=key) => t(key,fallback), get locale(){ return state.locale; } };
function storyById(id){ return state.data?.stories?.find(s=>s.id===id); }
function orderedStories(){ return [...(state.data?.stories||[])].sort((a,b)=>(a.observation_order??9999)-(b.observation_order??9999)||a.id.localeCompare(b.id)); }
function currentStory(){ return storyById(state.storyId) || storyById(state.data?.origin_node) || orderedStories()[0]; }
function storyTitle(story){
  const content=story?.content?.[state.locale];
  if(content){ const m=content.match(/^#\s+(.+)$/m); if(m) return m[1].trim(); }
  return story?.localized?.[state.locale]?.title || story?.title || story?.id || "";
}
function storySummary(story){ return story?.localized?.[state.locale]?.summary || story?.summary || ""; }
function storySeriesTitle(story){
  return story?.series?.title?.[state.locale] || story?.series?.title?.en || "";
}
function storySubtitle(story){
  return story?.localized?.[state.locale]?.subtitle || story?.localized?.en?.subtitle || "";
}
function storyAuthors(story){
  return (Array.isArray(story?.authors)?story.authors:[]).filter(author=>author&&author.name);
}
function storyAuthorLine(story){
  return storyAuthors(story).map(author=>String(author.name)).join(" · ");
}
function storyWeights(story){
  const w=story?.center_weights || {};
  return {HUMAN:Number(w.HUMAN||0),LIGHT:Number(w.LIGHT||0),DARK:Number(w.DARK||0)};
}
function primaryCenter(story){
  if(CENTER_KEYS.includes(story?.primary_center)) return story.primary_center;
  const w=storyWeights(story); return [...CENTER_KEYS].sort((a,b)=>w[b]-w[a])[0];
}
function centerLabel(center){
  if(center==="HUMAN") return t("human_center","Human Center");
  if(center==="LIGHT") return t("light_center","Light Center");
  return t("dark_center","Dark Center");
}
function normalize(raw){
  if(observerEngine) return observerEngine.normalize(raw);
  const vals={HUMAN:Math.max(0,Number(raw.HUMAN||0)),LIGHT:Math.max(0,Number(raw.LIGHT||0)),DARK:Math.max(0,Number(raw.DARK||0))};
  const total=vals.HUMAN+vals.LIGHT+vals.DARK;
  if(!total) return {HUMAN:34,LIGHT:33,DARK:33};
  const exact={HUMAN:vals.HUMAN/total*100,LIGHT:vals.LIGHT/total*100,DARK:vals.DARK/total*100};
  const floor={HUMAN:Math.floor(exact.HUMAN),LIGHT:Math.floor(exact.LIGHT),DARK:Math.floor(exact.DARK)};
  let remain=100-floor.HUMAN-floor.LIGHT-floor.DARK;
  Object.keys(exact).sort((a,b)=>(exact[b]-floor[b])-(exact[a]-floor[a])).slice(0,remain).forEach(k=>floor[k]++);
  return floor;
}
function observerState(){ return normalize(state.observerRaw); }
function observerTrajectory(){
  if(observerEngine?.observerTrajectory) return observerEngine.observerTrajectory(state.choiceLog,state.observerRaw);
  const profile=observerState();
  return [{index:0,kind:"current",story_id:null,key:"current_state",source:"observer_fallback",chosen_at:null,effects:null,raw:{...state.observerRaw},profile}];
}
function dominantCenter(profile=observerState()){
  return [...CENTER_KEYS].sort((a,b)=>profile[b]-profile[a] || CENTER_KEYS.indexOf(a)-CENTER_KEYS.indexOf(b))[0];
}
function profileDistance(a,b){ return Math.sqrt(CENTER_KEYS.reduce((sum,c)=>sum+(Number(a[c]||0)-Number(b[c]||0))**2,0)); }
function projectedObserver(effects){
  const next={...state.observerRaw};
  CENTER_KEYS.forEach(c=>next[c]=Number(next[c]||0)+Number(effects?.[c]||0));
  return normalize(next);
}
function recordedStoryChoice(storyId){
  if(observerEngine) return observerEngine.storyChoice(state.choiceLog,storyId);
  return [...state.choiceLog].reverse().find(entry=>entry.story_id===storyId&&!String(entry.source||"").startsWith("first_vibration_intro"))||null;
}
function saveObserver(){
  localStorage.setItem("hcu.observerRaw",JSON.stringify(state.observerRaw));
  localStorage.setItem("hcu.choiceLog",JSON.stringify(state.choiceLog));
  localStorage.setItem("hcu.quantumPath",JSON.stringify(state.path));
  localStorage.setItem("hcu.readIds",JSON.stringify([...state.readIds]));
}
function storyHero(story){
  const hero=story?.hero_image; if(!hero?.src) return "";
  const alt=hero.alt?.[state.locale]||hero.alt?.en||storyTitle(story);
  const caption=hero.caption?.[state.locale]||hero.caption?.en||"";
  return `<figure class="story-hero"><img src="${escapeHtml(hero.src)}" alt="${escapeHtml(alt)}" loading="eager">${caption?`<figcaption>${escapeHtml(caption)}</figcaption>`:""}</figure>`;
}
function linkNote(sourceStory,link){ return sourceStory?.localized?.[state.locale]?.link_notes?.[link.target] || link?.note || ""; }
function linkTypeLabel(type){ return t(`link_${type}`,type); }
function translationStatus(story,lang){
  if(lang===story.source_language && story.translation_policy==="source_only_until_reviewed") return state.locale==="tr"?"Özgün Türkçe metin":"Turkish original";
  const s=story.translations?.[lang]?.status;
  if(s==="canonical") return t("canonical","Canonical");
  if(s==="reviewed") return t("reviewed_translation","Reviewed Translation");
  if(s==="community") return t("community_translation","Community Translation");
  return s||"";
}
function shortCenterLabel(center){
  if(center==="HUMAN") return t("human_short","Human");
  if(center==="LIGHT") return t("light_short","Light");
  return t("dark_short","Dark");
}
function formatWeights(w){
  return `${shortCenterLabel("HUMAN")} ${w.HUMAN}% · ${shortCenterLabel("LIGHT")} ${w.LIGHT}% · ${shortCenterLabel("DARK")} ${w.DARK}%`;
}
function weightBars(w){
  return `<div class="weight-bars">
    <div><span>${escapeHtml(centerLabel("HUMAN"))}</span><b>${w.HUMAN}%</b><i><em class="HUMAN" style="width:${w.HUMAN}%"></em></i></div>
    <div><span>${escapeHtml(centerLabel("LIGHT"))}</span><b>${w.LIGHT}%</b><i><em class="LIGHT" style="width:${w.LIGHT}%"></em></i></div>
    <div><span>${escapeHtml(centerLabel("DARK"))}</span><b>${w.DARK}%</b><i><em class="DARK" style="width:${w.DARK}%"></em></i></div>
  </div>`;
}
function recordPath(id){
  if(!id) return;
  if(state.path[state.path.length-1]!==id){ state.path.push(id); saveObserver(); }
}
function setUrl(){
  const url=new URL(location.href); url.searchParams.set("mode",state.mode);
  if(state.storyId&&state.mode!=="home") url.searchParams.set("story",state.storyId);
  else url.searchParams.delete("story");
  url.searchParams.set("lang",state.locale); history.replaceState({},"",url);
}
const bookLocales=new Set(["en","tr","de","ar","ku","es","ja","zh-CN"]);
const bookTools=new Set(["explore","create","settings"]);
function bookToolUrl(mode){
  const url=new URL("./first-vibration-book.html",location.href);
  url.search=new URLSearchParams({leaf:mode,lang:state.locale,context:state.storyId||"BRG-0002"});
  return url.href;
}
function clearStoryRibbon(){
  if(!["#story-text","#observer-choices","#story-connections","#story-observer","#story-companions"].includes(location.hash))return;
  const url=new URL(location.href);url.hash="";history.replaceState({},"",url);
}
function setMode(mode){
  if(bookTools.has(mode)&&bookLocales.has(state.locale)&&!bookView){location.assign(bookToolUrl(mode));return;}
  if(state.mode!==mode)clearStoryRibbon();
  state.mode=mode; modeButtons.forEach(b=>b.classList.toggle("active",b.dataset.mode===mode)); setUrl(); render(); }
function setStory(id,{record=true}={}){
  if(!storyById(id)) return;
  if(state.storyId!==id)clearStoryRibbon();
  state.storyId=id; localStorage.setItem("hcu.lastStory",id); state.mode="read";
  if(record) recordPath(id);
  modeButtons.forEach(b=>b.classList.toggle("active",b.dataset.mode==="read")); setUrl(); render(); window.scrollTo({top:0,behavior:"smooth"});
}
function markRead(id){ state.readIds.add(id); saveObserver(); render(); }
function choicesFor(story){
  const choices=story?.observer_choices;
  return Array.isArray(choices)&&choices.length ? choices : GENERIC_CHOICES;
}
function choiceLabel(choice, locale=state.locale){
  if(!choice) return "";
  if(choice.labels && typeof choice.labels==="object"){
    return choice.labels[locale] || choice.labels.en || choice.label || choice.key || "";
  }
  if(choice.localized?.[locale]?.label) return choice.localized[locale].label;
  if(choice.label_key){
    return state.data?.locales?.[locale]?.[choice.label_key]
      || state.data?.locales?.en?.[choice.label_key]
      || choice.label
      || choice.key
      || "";
  }
  return choice.label || choice.key || "";
}
function choiceMatchesRecord(choice, record){
  if(!choice||!record) return false;
  return choice.key===record.key || (Array.isArray(choice.legacy_keys)&&choice.legacy_keys.includes(record.key));
}
function localizedChoiceValue(value, locale=state.locale){
  if(value&&typeof value==="object") return value[locale] || value.en || Object.values(value)[0] || "";
  return value || "";
}
function epistemicPanel(story){
  const layers=story?.choice_epistemic_layers;
  if(!layers?.notes) return "";
  const labels=layers.labels?.[state.locale] || layers.labels?.en || {};
  const order=["established_science","real_engineering","interpretation","philosophy","belief_cultural_meaning","science_fiction","quantum_note"];
  const items=order.filter(key=>layers.notes[key]).map(key=>`<div class="epistemic-row"><dt>${escapeHtml(labels[key]||key.replaceAll("_"," "))}</dt><dd>${escapeHtml(localizedChoiceValue(layers.notes[key]))}</dd></div>`).join("");
  return `<details class="epistemic-notes"><summary>${escapeHtml(labels.heading||"How this scene knows what it knows")}</summary><dl>${items}</dl></details>`;
}
function branchOutcome(story, choice){
  const branch=choice?.branch; if(!branch) return "";
  const target=storyById(branch.target);
  const heading=localizedChoiceValue(branch.heading) || "The vibration answers";
  const outcome=localizedChoiceValue(branch.outcome);
  const cta=localizedChoiceValue(branch.cta) || "Follow this echo";
  return `<section class="branch-outcome" aria-live="polite"><span class="branch-kicker">FIRST VIBRATION</span><h3>${escapeHtml(heading)}</h3><p>${escapeHtml(outcome)}</p>${epistemicPanel(story)}${target?`<button type="button" class="action-button primary" data-story="${escapeHtml(target.id)}">${escapeHtml(cta)} → ${escapeHtml(storyTitle(target))}</button>`:""}</section>`;
}
function recommendNext(currentId){
  const ranked=observerEngine?.rankRecommendations({stories:orderedStories(),currentId,readIds:[...state.readIds],profile:observerState(),path:state.path});
  if(ranked) return ranked[0]||null;
  const candidates=orderedStories().filter(s=>s.id!==currentId&&!state.readIds.has(s.id));
  return candidates.map(story=>({story,profileDistance:profileDistance(observerState(),storyWeights(story)),linked:false,diversityPenalty:0})).sort((a,b)=>a.profileDistance-b.profileDistance)[0]||null;
}
function applyChoice(story,choice){
  if(recordedStoryChoice(story.id)) return false;
  if(story.id==="HUM-0009"&&story.objection_scene&&["tr","en"].includes(state.locale)&&
    !window.HCUObjectionReader?.canConfirm(story.id,choice.key)) return false;
  if(story.id==="HUM-0011"&&story.authority_scene&&["tr","en"].includes(state.locale)&&
    !window.HCUAuthorityReader?.canConfirm(story.id,choice.key)) return false;
  const effects=choice.effects||{};
  CENTER_KEYS.forEach(c=>state.observerRaw[c]=Number(state.observerRaw[c]||0)+Number(effects[c]||0));
  state.readIds.add(story.id);
  state.choiceLog.push({story_id:story.id,key:choice.key,label:choiceLabel(choice,"en"),effects:{HUMAN:Number(effects.HUMAN||0),LIGHT:Number(effects.LIGHT||0),DARK:Number(effects.DARK||0)},source:"story_observer_choice_v2",chosen_at:new Date().toISOString()});
  saveObserver();
  render();
  return true;
}
function updateStaticUi(){
  document.documentElement.lang=state.locale;
  const projectName=t("project_name","Human-Centered Universe"); document.title=projectName;
  document.querySelector(".brand strong").textContent=projectName;
  modeButtons.forEach(button=>{
    button.textContent=t(button.dataset.mode,button.dataset.mode==="home"&&state.locale==="tr"?"Başlangıç":button.textContent);
    if(button.dataset.mode===state.mode) button.setAttribute("aria-current","page");
    else button.removeAttribute("aria-current");
  });
  const live=document.getElementById("live-status"); if(live) live.textContent=t("live_universe","Live universe");
  const spans=document.querySelectorAll("footer span"); if(spans[0]) spans[0].textContent=projectName; if(spans[2]) spans[2].textContent=t("creation_unfinished","Creation is unfinished.");
}
function bindStoryNavigation(root=app){
  function openStory(id){
    if(!bookView){setStory(id);return;}
    if(!storyById(id))return;
    const url=new URL("./",location.href);url.search=new URLSearchParams({mode:"read",story:id,lang:state.locale});
    window.open(url.href,"_blank","noopener");
  }
  root.querySelectorAll("[data-story]").forEach(el=>{
    el.addEventListener("click",()=>openStory(el.dataset.story));
    el.addEventListener("keydown",event=>{
      if(event.key!=="Enter"&&event.key!==" ") return;
      event.preventDefault(); openStory(el.dataset.story);
    });
  });
}
function recommendationReason(result){
  if(!result) return "";
  const reasons=[t("recommendation_profile_match","Matches your complete HUMAN/LIGHT/DARK profile")];
  if(result.linked) reasons.push(t("recommendation_connected","connected to this story"));
  if(result.diversityPenalty===0) reasons.push(t("recommendation_diversity","opens a less-repeated center in your recent path"));
  return reasons.join(" · ");
}

function renderObserverCard(){
  const profile=observerState(); const dom=dominantCenter(profile);
  const pathTitles=state.path.slice(-8).map(id=>storyById(id)).filter(Boolean).map(s=>`<button data-story="${s.id}">${escapeHtml(storyTitle(s))}</button>`).join("");
  return `<aside class="side-card observer-card">
    <strong>${t("observer_state","Observer State")}</strong>
    ${weightBars(profile)}
    <p class="dominant"><span class="badge ${dom}">${escapeHtml(centerLabel(dom))}</span></p>
    <strong>${t("quantum_path","Quantum Path")}</strong>
    <div class="path-list">${pathTitles||`<span class="muted">${t("start_reading","Start at First Vibration")}</span>`}</div>
  </aside>`;
}

function renderEditorialLeaves(story){
  const lang=state.locale;
  const echoes=(state.data.editorial_echoes||[]).filter(x=>x.source===story.id&&x.text?.[lang]).map(edge=>{
    const target=storyById(edge.target);
    return target?`<button type="button" class="connection" data-story="${escapeHtml(target.id)}"><strong>${escapeHtml(storyTitle(target))}</strong><small>${escapeHtml(edge.text[lang])}</small></button>`:"";
  }).join("");
  const questions=(state.data.editorial_module_questions||[]).filter(x=>x.story===story.id&&x.question?.[lang]).map(item=>
    `<li><strong>${escapeHtml(item.module)}</strong> <span>${escapeHtml(item.question[lang])}</span></li>`).join("");
  if(!echoes&&!questions)return "";
  const tr=lang==="tr";
  return `<section class="editorial-leaves" aria-label="${tr?"Ek yapraklar":"Companion leaves"}">
    ${echoes?`<h2>${tr?"Başka hikâyelere açılan kapılar":"Doorways into other stories"}</h2><p>${tr?"Bunlar edebî bağlar, bir zaman sırası değil.":"These are literary connections, not a timeline."}</p><div class="connection-list">${echoes}</div>`:""}
    ${questions?`<h2>${tr?"Hikâyeden Next Life’a":"From the story to Next Life"}</h2><ul>${questions}</ul>`:""}
  </section>`;
}

const storyRibbonCopy={
  en:["Book ribbons","Read the story","Choose a path","Story connections","Observer State","Companion leaves"],
  tr:["Kitap ayıraçları","Hikâyeyi oku","Yolunu seç","Hikâye bağları","Gözlemci durumu","Ek yapraklar"],
  de:["Lesezeichen","Geschichte lesen","Weg wählen","Verbundene Geschichten","Beobachterstatus","Beiblätter"],
  ar:["علامات الكتاب","اقرأ الحكاية","اختر مسارًا","روابط الحكايات","حالة المراقب","أوراق ملحقة"],
  ku:["Nîşanên pirtûkê","Çîrokê bixwîne","Rêya xwe hilbijêre","Girêdanên çîrokan","Rewşa çavdêr","Pelên pêvek"],
  es:["Marcapáginas","Leer el relato","Elegir un camino","Relatos relacionados","Estado del observador","Hojas complementarias"],
  ja:["しおり","物語を読む","道を選ぶ","関連する物語","観測者の状態","補遺"],
  "zh-CN":["书签","阅读故事","选择道路","故事关联","观察者状态","附页"]
};
function storyRibbons(hasExtras){
  const [label,read,choice,links,observer,extras]=storyRibbonCopy[state.locale]||storyRibbonCopy.en;
  const items=[["story-text",read],["observer-choices",choice],["story-connections",links],["story-observer",observer]];
  if(hasExtras)items.push(["story-companions",extras]);
  return `<nav aria-label="${escapeHtml(label)}" class="story-ribbons">${items.map(([id,name],i)=>
    `<a href="#${id}"><span aria-hidden="true">${["Ⅰ","Ⅱ","Ⅲ","Ⅳ","Ⅴ"][i]}</span>${escapeHtml(name)}</a>`
  ).join("")}</nav>`;
}

function renderRead(){
  const story=currentStory(); if(!story) return;
  state.storyId=story.id; recordPath(story.id);
  const requested=story.content?.[state.locale]; const fallbackLang=story.source_language||state.data?.fallback_language||"en"; const content=requested||story.content?.[fallbackLang]||story.content?.en||""; const fallback=!requested;
  const seriesTitle=storySeriesTitle(story);
  const readingContent=content.replace(/^#\s+[^\n]+\n*/,"");
  const renderedContent=markdownToHtml(readingContent);
  const storyProjectsPanel=window.HCUStoryProjects?.renderStoryProjects(story,state.locale,t,escapeHtml)||"";
  const storyAgoraPanel=window.HCUStoryProjects?.renderStoryAgora(story,state.locale,t,escapeHtml)||"";
  const authorLabel=({tr:"Yazar",en:"Author",de:"Autor",es:"Autor",fr:"Auteur",it:"Autore",ru:"Автор","zh-CN":"作者",ja:"著者",ar:"المؤلف",ku:"Nivîskar",pt:"Autor"})[state.locale]||"Author";
  const authorLinks=storyAuthors(story).map(author=>{
    const displayName=escapeHtml(String(author.name));
    const handle=String(author.github||"");
    return /^[A-Za-z0-9-]{1,39}$/.test(handle)?`<a href="https://github.com/${handle}" target="_blank" rel="noopener noreferrer">${displayName}</a>`:displayName;
  }).join(" · ");
  const storyCredit=authorLinks?`<div class="story-credit" aria-label="${escapeHtml(authorLabel)}"><span class="story-credit-label">${escapeHtml(authorLabel)}:</span> <strong>${authorLinks}</strong></div>`:"";
  const workHeading=seriesTitle?`<header class="work-heading"><h1>${escapeHtml(seriesTitle)}</h1><h2>${escapeHtml(storyTitle(story))}</h2>${storySubtitle(story)?`<p>${escapeHtml(storySubtitle(story))}</p>`:""}</header>`:"";
  const standardHeading=seriesTitle?"":`<header class="story-heading"><h1>${escapeHtml(storyTitle(story))}</h1></header>`;
  const related=(story.links||[]).map(link=>({link,story:storyById(link.target)})).filter(x=>x.story);
  const w=storyWeights(story); const p=primaryCenter(story); const nextResult=recommendNext(story.id); const next=nextResult?.story;
  const choices=choicesFor(story);
  const recorded=recordedStoryChoice(story.id);
  const objectionRequired=story.id==="HUM-0009"&&Boolean(story.objection_scene)&&["tr","en"].includes(state.locale);
  const objection=objectionRequired?window.HCUObjectionReader?.begin(story,state.locale,state.observerRaw,state.choiceLog):null;
  const objectionHtml=objection?.html(escapeHtml)||(objectionRequired?
    '<p role="status">'+escapeHtml(state.locale==="tr"?"İtiraz sahnesi yüklenemedi; seçimi kaydetmeden yeniden yüklemeliyim.":"The objection scene did not load; I must reload before recording a choice.")+'</p>':"");
  const authorityRequired=story.id==="HUM-0011"&&Boolean(story.authority_scene)&&["tr","en"].includes(state.locale);
  const authority=authorityRequired?window.HCUAuthorityReader?.begin(story,state.locale,state.observerRaw,state.choiceLog):null;
  const authorityHtml=authority?.html(escapeHtml)||(authorityRequired?
    '<p role="status">'+escapeHtml(state.locale==="tr"?"Yetki sahnesi yüklenemedi; seçimi kaydetmeden yeniden yüklemeliyim.":"The authority scene did not load; I must reload before recording a choice.")+'</p>':"");
  const backId=state.path.length>1 ? state.path[state.path.length-2] : null;
  const linkedIds=new Set(related.map(({story:target})=>target.id));
  const linkedFrom=(state.data.stories||[]).filter(source=>source.id!==story.id&&!linkedIds.has(source.id)&&(source.links||[]).some(link=>link.target===story.id));
  const connectionCard=(target,kind,note="")=>`<button class="connection" data-story="${escapeHtml(target.id)}"><span class="badge ${primaryCenter(target)}">${escapeHtml(kind)}</span><strong>${escapeHtml(storyTitle(target))}</strong>${note?`<small>${escapeHtml(note)}</small>`:""}</button>`;
  const connections=related.map(({link,story:target})=>connectionCard(target,linkTypeLabel(link.type),linkNote(story,link))).concat(
    linkedFrom.map(source=>connectionCard(source,state.locale==="tr"?"Bu hikâyeye açılan kapı":"A doorway into this story"))
  ).join("")||`<p class="muted">${t("no_results","No matching stories.")}</p>`;
  const choiceButtons=choices.map(c=>{
    const projected=projectedObserver(c.effects||{}); const selected=choiceMatchesRecord(c,recorded);
    return `<button class="observer-choice${selected?" selected":""}" data-choice="${escapeHtml(c.key)}" ${recorded||(objectionRequired&&!objection?.ready())||(authorityRequired&&!authority?.ready())?"disabled":""} aria-pressed="${selected}"><strong>${escapeHtml(choiceLabel(c))}</strong><small>${escapeHtml(t("projected_observer_state","Projected Observer State"))}: ${formatWeights(projected)}</small></button>`;
  }).join("");
  const recordedDefinition=recorded?choices.find(choice=>choiceMatchesRecord(choice,recorded)):null;
  const choiceStatus=recorded?`<div class="choice-recorded" role="status"><strong>${escapeHtml(t("choice_recorded","Choice recorded"))}</strong><span>${escapeHtml(recordedDefinition?choiceLabel(recordedDefinition):(recorded.label||recorded.key||""))}</span></div>`:"";
  const branchStatus=recordedDefinition?branchOutcome(story,recordedDefinition):"";
  const choicePanel=`<section class="choice-panel" id="observer-choices"><h2>${t("choose_path","Choose what calls you next")}</h2><p class="muted">${t("choice_help","Preview how a choice changes your Observer State, then confirm it once. The recommendation uses your complete profile, story connections, and recent path; you remain free to choose any node.")}</p>${choiceStatus}${branchStatus}${objectionHtml}${authorityHtml}<div class="choice-grid">${choiceButtons}</div><div id="choice-preview" class="choice-preview" hidden></div></section>`;
  const sceneEngine=window.HCUFirstVibration3D;
  const sceneCopy=sceneEngine?.copyFor(state.locale)||sceneEngine?.copyFor("en")||{};
  const sceneMode=recordedDefinition?.key||"NEUTRAL";
  const scene3d=story.id==="BRG-0002"?`<section class="fv3d-card" aria-labelledby="fv3d-title"><div class="fv3d-head"><div><span>WEBGL · 12 PILLARS</span><h2 id="fv3d-title">${escapeHtml(sceneCopy.title||"FIRST VIBRATION — 3D observation")}</h2></div><button type="button" class="action-button" id="fv3d-reset">${escapeHtml(sceneCopy.reset||"Reset view")}</button></div><canvas id="first-vibration-3d" class="fv3d-canvas" tabindex="0" aria-describedby="fv3d-help fv3d-note" aria-label="${escapeHtml(sceneCopy.title||"FIRST VIBRATION — 3D observation")}"></canvas><p id="fv3d-help" class="fv3d-help">${escapeHtml(sceneCopy.help||"Drag or use arrow keys to orbit.")}</p><p id="fv3d-note" class="fv3d-note">${escapeHtml(sceneCopy.note||"Symbolic 3D interpretation; not an archaeological reconstruction.")}</p><p class="fv3d-fallback" hidden>${escapeHtml(sceneCopy.fallback||"WebGL is unavailable. The story and every choice remain available as text.")}</p></section>`:"";
  const notchEngine=window.HCUThirteenthNotch3D;
  const notchCopy=notchEngine?.copyFor(state.locale)||notchEngine?.copyFor("en")||{};
  const notch3d=story.id==="HUM-0008"?`<section class="tn3d-card" aria-labelledby="tn3d-title"><div class="tn3d-head"><div><span>WEBGL · 13 NOTCHES · 13 PEOPLE</span><h2 id="tn3d-title">${escapeHtml(notchCopy.title||"THE THIRTEENTH NOTCH — 3D observation")}</h2></div><button type="button" class="action-button" id="tn3d-reset">${escapeHtml(notchCopy.reset||"Reset view")}</button></div><canvas id="thirteenth-notch-3d" class="tn3d-canvas" tabindex="0" aria-describedby="tn3d-help tn3d-note" aria-label="${escapeHtml(notchCopy.title||"THE THIRTEENTH NOTCH — 3D observation")}"></canvas><p class="tn3d-legend">${escapeHtml(notchCopy.legend||"Your choice changes the relation between the notch and the uncounted thirteenth person.")}</p><p id="tn3d-help" class="tn3d-help">${escapeHtml(notchCopy.help||"Drag or use arrow keys to orbit.")}</p><p id="tn3d-note" class="tn3d-note">${escapeHtml(notchCopy.note||"Symbolic science-fiction interpretation; not an archaeological reconstruction.")}</p><p class="tn3d-fallback" hidden>${escapeHtml(notchCopy.fallback||"WebGL is unavailable. The story and choices remain available as text.")}</p></section>`:"";
  const recommendation=next?`<div class="recommendation"><span>${t("recommended_next","Recommended next story")}</span><button data-story="${next.id}"><strong>${escapeHtml(storyTitle(next))}</strong><small>${centerLabel(primaryCenter(next))} · ${formatWeights(storyWeights(next))}</small><small class="recommendation-reason">${escapeHtml(recommendationReason(nextResult))}</small></button></div>`:"";

  const originBook=story.id==="BRG-0002"&&bookLocales.has(state.locale);
  const companionLeaves=storyProjectsPanel+storyAgoraPanel+renderEditorialLeaves(story);
  app.innerHTML=`<section class="reader-layout">${originBook?"":storyRibbons(Boolean(companionLeaves))}
    <article class="reader-card">
      ${fallback?`<div class="fallback">${t("translation_unavailable")}</div>`:""}
      <div class="story-kicker"><span class="badge ${p}">${escapeHtml(centerLabel(p))}</span><span>${escapeHtml(story.id)}</span><span>·</span><span>${escapeHtml(requested?state.locale:fallbackLang)} · ${story.id==="BRG-0002"&&["tr","en"].includes(state.locale)?(state.locale==="tr"?"Yeni editoryal metin":"New editorial text"):translationStatus(story,requested?state.locale:fallbackLang)}</span></div>
      ${workHeading||standardHeading}
      ${storyCredit}
      <div class="story-profile"><strong>${t("center_profile","Center profile")}</strong>${weightBars(w)}</div>
      ${storyHero(story)}
      ${scene3d}
      ${story.id==="BRG-0002"?choicePanel:""}
      ${notch3d}
      ${story.id==="HUM-0008"?choicePanel:""}
      <div class="story-content">${renderedContent}</div>
      ${["BRG-0002","HUM-0008"].includes(story.id)?"":choicePanel}
      ${companionLeaves?`<div id="story-companions" class="story-companions" tabindex="-1">${companionLeaves}</div>`:""}
      <div class="reader-toolbar"><button class="action-button" id="back-path" ${!backId?"disabled":""}>← ${t("back_in_path","Back in my path")}</button><button class="action-button" id="mark-read">${state.readIds.has(story.id)?t("read_again","Read again"):t("mark_read","Mark as read")}</button><button class="action-button primary" id="open-explore">${t("other_possibilities","Explore other possibilities")}</button></div>
      ${recommendation}
    </article>
    ${renderObserverCard()}
    <aside class="side-card" id="story-connections" tabindex="-1"><strong>${t("story_connections","Story connections")}</strong><div class="connection-list">${connections}</div></aside>
  </section>`;

  const textLeaf=app.querySelector(".story-content");
  if(!originBook&&textLeaf){textLeaf.id="story-text";textLeaf.tabIndex=-1;}
  const observerCard=app.querySelector(".observer-card");
  if(observerCard){observerCard.id="story-observer";observerCard.tabIndex=-1;}
  const choiceBookmark=app.querySelector("#observer-choices");
  if(choiceBookmark)choiceBookmark.tabIndex=-1;
  if(!originBook) mountStoryFolio(app.querySelector(".story-content"));
  if(originBook){
    const storyBody=app.querySelector(".story-content");
    const fr=document.createElement("iframe");
    app.querySelector(".reader-layout")?.classList.add("book-edition");
    fr.className="vibration-book-frame";
    fr.title=state.locale==="tr"?"İlk Titreşim · Kitap":"First Vibration · Book";
    const path=new URL("./first-vibration-book.html",location.href);
    path.search=new URLSearchParams({lang:state.locale,embedded:"1"});
    fr.src=path.href;
    if (storyBody) {
      const alt=document.createElement("details");
      const label=document.createElement("summary");
      label.textContent=state.locale==="tr"?"Metin görünümü":"Text view";
      storyBody.replaceWith(alt);
      alt.append(label,storyBody);
    }
    const heading=app.querySelector(".story-credit,.work-heading,.story-heading");
    (app.querySelector(".story-credit")||heading)?.after(fr);
  }
  bindStoryNavigation();
  const fv3d=story.id==="BRG-0002"?sceneEngine?.mount({canvas:document.getElementById("first-vibration-3d"),fallback:document.querySelector(".fv3d-fallback"),mode:sceneMode}):null;
  const tn3d=story.id==="HUM-0008"?notchEngine?.mount({canvas:document.getElementById("thirteenth-notch-3d"),fallback:document.querySelector(".tn3d-fallback"),mode:sceneMode}):null;
  document.getElementById("fv3d-reset")?.addEventListener("click",()=>fv3d?.reset());
  document.getElementById("tn3d-reset")?.addEventListener("click",()=>tn3d?.reset());
  objection?.bind(app,ready=>{
    app.querySelectorAll("[data-choice]").forEach(button=>{button.disabled=Boolean(recordedStoryChoice(story.id))||!ready;});
  });
  authority?.bind(app,ready=>{
    app.querySelectorAll("[data-choice]").forEach(button=>{button.disabled=Boolean(recordedStoryChoice(story.id))||!ready;});
  });
  app.querySelectorAll("[data-choice]").forEach(el=>el.addEventListener("click",()=>{
    const c=choices.find(x=>x.key===el.dataset.choice); if(!c||recordedStoryChoice(story.id)) return;
    if(objectionRequired){
      if(!objection?.ready()) return;
      objection.preview(c.key);
    }
    if(authorityRequired){
      if(!authority?.ready()) return;
      authority.preview(c.key);
    }
    fv3d?.setMode(c.key);
    tn3d?.setMode(c.key);
    const preview=document.getElementById("choice-preview"); const projected=projectedObserver(c.effects||{});
    preview.hidden=false;
    preview.innerHTML=`<strong>${escapeHtml(t("confirm_observer_choice","Confirm this Observer choice?"))}</strong><p>${escapeHtml(choiceLabel(c))}</p>${weightBars(projected)}${authority?.planHtml(c.key,escapeHtml)||""}<div class="create-actions"><button type="button" class="action-button primary" id="confirm-choice">${escapeHtml(t("confirm_choice","Confirm choice"))}</button><button type="button" class="action-button" id="cancel-choice">${escapeHtml(t("cancel","Cancel"))}</button></div>`;
    document.getElementById("confirm-choice")?.addEventListener("click",()=>{
      if(applyChoice(story,c)&&(objectionRequired||authorityRequired)){
        const status=document.querySelector(".choice-recorded");
        status?.setAttribute("tabindex","-1"); status?.focus();
      }
    });
    document.getElementById("cancel-choice")?.addEventListener("click",()=>{ fv3d?.setMode(sceneMode); tn3d?.setMode(sceneMode); if(objection) objection.cancel(); if(authority) authority.cancel(); preview.hidden=true; preview.innerHTML=""; el.focus(); });
    document.getElementById("confirm-choice")?.focus();
    preview.scrollIntoView({behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth",block:"nearest"});
  }));
  document.getElementById("back-path")?.addEventListener("click",()=>{ if(backId){ state.path.pop(); saveObserver(); setStory(backId,{record:false}); } });
  document.getElementById("mark-read")?.addEventListener("click",()=>markRead(story.id));
  document.getElementById("open-explore")?.addEventListener("click",()=>setMode("explore"));
  const section=location.hash.slice(1);
  if(["observer-choices","fv3d-title","story-projects-heading","story-agora-heading","story-text","story-connections","story-observer","story-companions"].includes(section)){
    requestAnimationFrame(()=>document.getElementById(section)?.scrollIntoView({block:"start"}));
  }
}

function trianglePoint(w){
  const H={x:300,y:45}, L={x:55,y:455}, D={x:545,y:455};
  return {x:(w.HUMAN*H.x+w.LIGHT*L.x+w.DARK*D.x)/100,y:(w.HUMAN*H.y+w.LIGHT*L.y+w.DARK*D.y)/100};
}
function renderExplore(){
  const stories=orderedStories();
  const categoryCounts=CENTER_KEYS.reduce((acc,center)=>{ acc[center]=stories.filter(s=>primaryCenter(s)===center).length; return acc; },{});
  const trajectory=observerTrajectory();
  const latestTrajectory=trajectory[trajectory.length-1];
  const trajectoryCoordinates=trajectory.map(step=>({...trianglePoint(step.profile),step}));
  const trajectoryLine=trajectoryCoordinates.map(point=>`${point.x},${point.y}`).join(" ");
  const trajectorySvg=trajectoryCoordinates.length?`<g class="observer-trail" aria-hidden="true">${trajectoryCoordinates.length>1?`<polyline points="${trajectoryLine}" class="observer-trail-line"/>`:""}${trajectoryCoordinates.map((point,index)=>`<g class="observer-trail-step"><circle cx="${point.x}" cy="${point.y}" r="${index===trajectoryCoordinates.length-1?10:7}" class="observer-trail-point ${index===0?"baseline":""} ${index===trajectoryCoordinates.length-1?"current":""}"/><text x="${point.x}" y="${point.y+3}" text-anchor="middle" class="observer-trail-index">${index}</text></g>`).join("")}</g>`:"";
  const trajectoryItems=trajectory.map((step,index)=>{
    const story=step.story_id?storyById(step.story_id):null;
    const label=index===0?t("observer_state","Observer State"):(story?storyTitle(story):(step.kind==="current"?t("observer_state","Observer State"):(step.story_id||step.key||"")));
    return `<li class="${index===trajectory.length-1?"current":""}"><span><b>${index}</b><strong>${escapeHtml(label)}</strong></span><small>${escapeHtml(formatWeights(step.profile))}</small></li>`;
  }).join("");
  const points=stories.map(s=>{ const pt=trianglePoint(storyWeights(s)); const read=state.readIds.has(s.id); const label=`${storyTitle(s)} · ${formatWeights(storyWeights(s))}`; return `<g class="triangle-node" data-story="${s.id}" tabindex="0" role="button" aria-label="${escapeHtml(label)}"><circle cx="${pt.x}" cy="${pt.y}" r="${s.id===state.data.origin_node?9:6}" class="${primaryCenter(s)} ${read?"read":""}"><title>${escapeHtml(label)}</title></circle></g>`; }).join("");
  const cards=stories.map(s=>`<article class="story-node" data-story="${s.id}" tabindex="0" role="button"><div><span class="node-id">${escapeHtml(s.id)}</span><span class="badge ${primaryCenter(s)}">${escapeHtml(centerLabel(primaryCenter(s)))}</span>${state.readIds.has(s.id)?`<span class="read-dot">${t("read_status","Read")}</span>`:""}</div>${storySeriesTitle(s)?`<small class="series-label">${escapeHtml(storySeriesTitle(s))}</small>`:""}<h3>${escapeHtml(storyTitle(s))}</h3>${storyAuthorLine(s)?`<small class="story-byline">${escapeHtml(storyAuthorLine(s))}</small>`:""}<p>${escapeHtml(storySubtitle(s)||storySummary(s))}</p>${weightBars(storyWeights(s))}</article>`).join("");
  app.innerHTML=`<section>
    <div class="explore-head"><div><h1>${t("explore","Explore")}</h1><p>${t("explore_triangle_intro","HUMAN + LIGHT + DARK = 100. Every node occupies a position in the same triangular state space.")}</p></div><input id="story-search" class="search-box" type="search" placeholder="${t("search","Search stories")}"></div>
    <div class="explore-counts" aria-label="Story counts by category">${CENTER_KEYS.map(center=>`<div class="explore-count"><span class="badge ${center}">${escapeHtml(centerLabel(center))}</span><strong>${categoryCounts[center]}</strong><small>${escapeHtml(t("stories_count_label","stories"))}</small></div>`).join("")}</div>
    <div class="triangle-card"><div class="observer-trajectory-head"><div><strong id="observer-trajectory-title">${escapeHtml(t("observer_state","Observer State"))} · ${escapeHtml(t("quantum_path","Quantum Path"))}</strong><small>HUMAN + LIGHT + DARK = 100</small></div><span class="badge ${dominantCenter(latestTrajectory.profile)}">${escapeHtml(centerLabel(dominantCenter(latestTrajectory.profile)))}</span></div><svg viewBox="0 0 600 500" role="img" aria-labelledby="observer-trajectory-title observer-trajectory-desc"><desc id="observer-trajectory-desc">${escapeHtml(formatWeights(latestTrajectory.profile))}</desc><polygon points="300,45 55,455 545,455" class="triangle-shape"/><text x="300" y="27" text-anchor="middle" class="triangle-label HUMAN">${escapeHtml(centerLabel("HUMAN")).toUpperCase()}</text><text x="45" y="485" text-anchor="start" class="triangle-label LIGHT">${escapeHtml(centerLabel("LIGHT")).toUpperCase()}</text><text x="555" y="485" text-anchor="end" class="triangle-label DARK">${escapeHtml(centerLabel("DARK")).toUpperCase()}</text>${trajectorySvg}${points}</svg><ol class="observer-trajectory-list">${trajectoryItems}</ol></div>
    <div id="node-grid" class="node-grid">${cards}</div>
  </section>`;
  bindStoryNavigation();
  document.getElementById("story-search")?.addEventListener("input",e=>{
    const q=e.target.value.trim().toLowerCase(); document.querySelectorAll(".story-node").forEach(node=>{
      const s=storyById(node.dataset.story); const hay=`${s.id} ${storyTitle(s)} ${storySummary(s)} ${primaryCenter(s)}`.toLowerCase(); node.style.display=!q||hay.includes(q)?"":"none";
    });
  });
}

function renderCreate(){
  const repo=state.data.repository;
  app.innerHTML=`<section><div class="explore-head"><div><h1>${t("create","Create")}</h1><p>${t("create_intro")}</p></div></div><div class="create-grid">
    <article class="create-card"><h2>${t("story_builder","Story Node Builder")}</h2><p>${t("story_builder_description","Create a multilingual story package, calculate HUMAN/LIGHT/DARK position from 30 criteria, generate localized observer choices, and export GitHub-ready files.")}</p><a class="action-button primary" href="./story-node-builder.html">${t("story_builder","Story Node Builder")}</a></article>
    <article class="create-card"><h2>${t("open_repository","Open repository")}</h2><p>${t("git_narrative_description","Git is part of the narrative architecture: commit creates reality; connection transforms meaning.")}</p><div class="create-actions"><a class="action-button primary" href="${repo}" target="_blank" rel="noopener">${t("open_repository")}</a><a class="action-button" href="${repo}/fork" target="_blank" rel="noopener">${t("fork_universe")}</a></div></article>
    <article class="create-card"><h2>${t("contribution_guide","Contribution guide")}</h2><p>${t("language_policy_description","English is the canonical source; any language can be a source or translation layer under the same story ID.")}</p><div class="create-actions"><a class="action-button primary" href="${repo}/blob/main/CONTRIBUTING.md" target="_blank" rel="noopener">${t("contribution_guide")}</a><a class="action-button" href="${repo}/issues" target="_blank" rel="noopener">${t("issues","Issues")}</a></div></article>
  </div></section>`;
}
const folioCopy={
  en:["← Previous leaf","Next leaf →","Leaf"],tr:["← Önceki yaprak","Sonraki yaprak →","Yaprak"],
  de:["← Voriges Blatt","Nächstes Blatt →","Blatt"],ar:["الورقة السابقة","الورقة التالية","الورقة"],
  ku:["← Rûpela berê","Rûpela din →","Rûpel"],es:["← Hoja anterior","Hoja siguiente →","Hoja"],
  ja:["← 前のページ","次のページ →","ページ"],"zh-CN":["← 上一页","下一页 →","页"]
};
function mountStoryFolio(content){
  if(!content||content.children.length<2)return;
  const [prevLabel,nextLabel,pageLabel]=folioCopy[state.locale]||folioCopy.en;
  const nodes=[...content.childNodes].filter(node=>node.nodeType===1||node.textContent.trim());
  const groups=[];let items=[],length=0;
  for(const node of nodes){
    const size=node.textContent.trim().length;
    if(items.length&&length+size>1650&&!/^H[1-6]$/.test(items.at(-1).nodeName)){
      groups.push(items);items=[];length=0;
    }
    items.push(node);length+=size;
  }
  if(items.length)groups.push(items);
  if(groups.length<2)return;
  const pages=groups.map(group=>{
    const page=document.createElement("div");
    page.className="story-folio-leaf";
    page.append(...group);return page;
  });
  const nav=document.createElement("div");nav.className="story-folio-nav";
  const prev=document.createElement("button"),next=document.createElement("button"),status=document.createElement("output");
  for(const button of [prev,next]){button.type="button";button.className="action-button";}
  prev.textContent=prevLabel;next.textContent=nextLabel;status.setAttribute("aria-live","polite");
  nav.append(prev,status,next);content.replaceChildren(...pages,nav);
  let position=0;
  const display=()=>{pages.forEach((page,i)=>page.hidden=i!==position);prev.disabled=position===0;next.disabled=position===pages.length-1;status.textContent=pageLabel+" "+(position+1)+" / "+pages.length;};
  prev.addEventListener("click",()=>{position--;display(); if(prev.disabled)next.focus({preventScroll:true});});
  next.addEventListener("click",()=>{position++;display(); if(next.disabled)prev.focus({preventScroll:true});});
  // Keeping all text in the DOM preserves access for the existing copy and read-aloud controls.
  display();
}
const entranceCopy={
  en:["Göbekli Tepe · The first leaf","Before there was time, there was a vibration.","Light filled everything. Then it opened a space for darkness. Between the two, among the stones of Göbekli Tepe, the human story begins. Read where a connection takes you, not where a timeline tells you to go.","Open the first leaf","Continue reading","Open the story atlas","Three ways to look","What might we be missing?","What becomes clearer?","Whose life changes?"],
  tr:["Göbeklitepe · İlk yaprak","Zamandan önce bir titreşim vardı.","Her yer aydınlıktı. Sonra aydınlığın içinde karanlığa yer açıldı. İkisinin arasında, Göbeklitepe’nin taşları arasında, insanın hikâyesi başlar. Bu kitapta bir çağdan ötekine tarihlerle değil, hikâyelerin birbirine açtığı kapılarla geçersin.","İlk yaprağı aç","Okumaya devam et","Hikâye atlasını aç","Üç ayrı bakış","Neyi gözden kaçırıyoruz?","Ne daha açık görünüyor?","Kimin hayatı değişiyor?"],
  de:["Göbekli Tepe · Das erste Blatt","Vor der Zeit war eine Schwingung.","Licht erfüllte alles. Dann öffnete sich darin ein Raum für die Dunkelheit. Zwischen beiden, inmitten der Steine von Göbekli Tepe, beginnt die Geschichte des Menschen. Hier führen Verbindungen weiter, keine Zeitleiste.","Das erste Blatt öffnen","Weiterlesen","Geschichtenatlas öffnen","Drei Betrachtungsweisen","Was übersehen wir?","Was wird klarer?","Wessen Leben verändert sich?"],
  es:["Göbekli Tepe · La primera hoja","Antes del tiempo hubo una vibración.","La luz lo llenaba todo. Después se abrió un espacio para la oscuridad. Entre ambas, entre las piedras de Göbekli Tepe, empieza la historia humana. Sigue las conexiones entre relatos, no el orden de las fechas.","Abre la primera hoja","Sigue leyendo","Abre el atlas de relatos","Tres miradas","¿Qué se nos escapa?","¿Qué se vuelve más claro?","¿La vida de quién cambia?"],
  fr:["Göbekli Tepe · Le premier feuillet","Avant le temps, il y eut une vibration.","La lumière emplissait tout. Puis elle fit place à l’obscurité. Entre les deux, parmi les pierres de Göbekli Tepe, commence l’histoire humaine. Suivez les liens entre les récits, pas l’ordre des dates.","Ouvrir le premier feuillet","Continuer à lire","Ouvrir l’atlas des récits","Trois regards","Qu’est-ce qui nous échappe ?","Qu’est-ce qui devient plus clair ?","La vie de qui change ?"],
  it:["Göbekli Tepe · Il primo foglio","Prima del tempo ci fu una vibrazione.","La luce riempiva ogni cosa. Poi si aprì uno spazio per il buio. Tra i due, fra le pietre di Göbekli Tepe, inizia la storia umana. Segui i legami tra le storie, non la successione delle date.","Apri il primo foglio","Continua a leggere","Apri l’atlante dei racconti","Tre sguardi","Che cosa ci sfugge?","Che cosa diventa più chiaro?","La vita di chi cambia?"],
  ru:["Гёбекли-Тепе · Первый лист","До времени была вибрация.","Свет заполнял всё. Затем в нём появилось место для тьмы. Между ними, среди камней Гёбекли-Тепе, начинается история человека. Дальше ведут связи между историями, а не даты.","Открыть первый лист","Читать дальше","Открыть атлас историй","Три взгляда","Что мы упускаем?","Что становится яснее?","Чья жизнь меняется?"],
  "zh-CN":["哥贝克力石阵 · 第一页","在时间之前，先有一次振动。","光曾充满一切。后来，光中为黑暗留出了一处空间。两者之间，在哥贝克力的石柱里，人的故事开始了。在这里，指引你前行的是故事之间的联系，而不是时间顺序。","翻开第一页","继续阅读","打开故事图谱","三种视角","我们忽略了什么？","什么变得更清楚了？","谁的生活因此改变？"],
  ja:["ギョベクリ・テペ · 最初の頁","時が生まれる前に、振動があった。","光がすべてを満たしていた。やがて光の中に、闇の居場所が生まれた。その間、ギョベクリ・テペの石のあいだで、人の物語が始まる。年代順ではなく、物語どうしのつながりをたどろう。","最初の頁を開く","続きを読む","物語の地図を開く","三つの視点","何を見落としている？","何がはっきり見えてきた？","誰の暮らしが変わる？"],
  ar:["غوبيكلي تبه · الورقة الأولى","قبل الزمن كان هناك اهتزاز.","كان النور يملأ كل شيء. ثم انفتح فيه مكان للظلام. وبينهما، بين حجارة غوبيكلي تبه، تبدأ حكاية الإنسان. اتبع الروابط بين الحكايات، لا ترتيب التواريخ.","افتح الورقة الأولى","تابع القراءة","افتح أطلس الحكايات","ثلاث زوايا للنظر","ما الذي يغيب عنّا؟","ما الذي صار أوضح؟","حياة من تتغير؟"],
  ku:["Girê Miraza · Rûpela yekem","Berî demê lerzek hebû.","Ronahiyê her tişt dagirtibû. Paşê di nav wê de cih ji tarîtiyê re vebû. Di navbera wan de, di nav kevirên Girê Miraza de, çîroka mirov dest pê dike. Li şûna rêza dîrokan, pey girêdanên çîrokan bikeve.","Rûpela yekem veke","Xwendinê bidomîne","Atlasa çîrokan veke","Sê awayên nêrînê","Em çi ji ber çavan derdixin?","Çi zelaltir dibe?","Jiyana kê diguhere?"],
  pt:["Göbekli Tepe · A primeira folha","Antes do tempo, houve uma vibração.","A luz preenchia tudo. Então abriu-se nela um espaço para a escuridão. Entre as duas, no meio das pedras de Göbekli Tepe, começa a história humana. Siga as ligações entre as histórias, não a ordem das datas.","Abra a primeira folha","Continue a ler","Abra o atlas de histórias","Três olhares","O que nos escapa?","O que fica mais claro?","De quem é a vida que muda?"]
};
const coverCopy={
  en:["Open the book","Experience the first vibration","Leaves of the codex"],
  tr:["Kitabı aç","İlk titreşimi yaşa","Kitabın yaprakları"],
  de:["Das Buch öffnen","Die erste Schwingung erleben","Blätter des Kodex"],
  ar:["افتح الكتاب","اختبر الاهتزاز الأول","أوراق المخطوط"],
  ku:["Pirtûkê veke","Lerza yekem hîs bike","Pelên destnivîsê"],
  es:["Abre el libro","Siente la primera vibración","Hojas del códice"],
  ja:["本を開く","最初の振動を体験する","写本のページ"],
  "zh-CN":["打开书","体验初次振动","手抄本的书页"],
  fr:["Ouvrir le livre","Ressentir la première vibration","Feuillets du codex"],
  it:["Apri il libro","Vivi la prima vibrazione","Fogli del codice"],
  pt:["Abra o livro","Sinta a primeira vibração","Folhas do códice"],
  ru:["Открыть книгу","Почувствовать первую вибрацию","Листы кодекса"]
};
function renderHome(){
  const [kicker,title,description,,resume,explore,centerHeading,...questions]=entranceCopy[state.locale]||entranceCopy.en;
  const lang=encodeURIComponent(state.locale);
  const last=storyById(localStorage.getItem("hcu.lastStory"));
  const origin=encodeURIComponent(state.data.origin_node||"BRG-0002");
  const [openBook,experience,contents]=coverCopy[state.locale]||coverCopy.en;
  const directBook=bookLocales.has(state.locale);
  const bookHref=directBook?`./first-vibration-book.html?lang=${lang}`:`?mode=read&story=${origin}&lang=${lang}`;
  const entries=[
    [explore,`?mode=explore&lang=${lang}`],
    [t("create","Create"),`?mode=create&story=${origin}&lang=${lang}`],
    [t("settings","Settings"),`?mode=settings&story=${origin}&lang=${lang}`]
  ];
  const centers=["DARK","LIGHT","HUMAN"];
  app.innerHTML=`<section class="universe-entrance" aria-labelledby="entrance-title">
    <div class="entrance-text"><p class="edition-kicker">${escapeHtml(kicker)}</p><h1 id="entrance-title">${escapeHtml(title)}</h1>
    <p class="entrance-description">${escapeHtml(description)}</p>
    <div class="entrance-actions"><a class="cover-read" href="${bookHref}">${escapeHtml(openBook)} <span aria-hidden="true">↗</span></a>
    <a class="entry-button" href="?mode=read&story=${origin}&lang=${lang}&intro=1">${escapeHtml(experience)} <span aria-hidden="true">→</span></a>
    ${last?`<a href="?mode=read&story=${encodeURIComponent(last.id)}&lang=${lang}">${escapeHtml(resume)}</a>`:""}</div></div>
    <figure class="entrance-art"><svg aria-hidden="true" viewBox="0 0 500 500">
      <defs><radialGradient id="pulse"><stop stop-color="#dca55f" stop-opacity=".38"/><stop offset="1" stop-color="#dca55f" stop-opacity="0"/></radialGradient></defs>
      <circle cx="250" cy="245" r="238" fill="url(#pulse)"/>
      <g class="plate-grid"><circle cx="250" cy="245" r="202"/><circle cx="250" cy="245" r="161"/><circle cx="250" cy="245" r="105"/><path d="M28 245H472M250 23V467M90 85l320 320m0-320L90 405"/></g>
      <g class="plate-pillars">${Array.from({length:12},(_,i)=>`<path transform="rotate(${30*i} 250 245)" d="M234 66h32v11h-11v29h-10V77h-11z"/>`).join("")}</g>
      <path class="plate-triangle" d="M160 195h180l-90 146z"/><circle class="plate-dark" cx="160" cy="195" r="8"/><circle class="plate-light" cx="340" cy="195" r="8"/><circle class="plate-human" cx="250" cy="341" r="9"/>
      <path class="plate-wave" d="M207 248h24l7-13 10 28 10-36 8 21h27"/>
    </svg><figcaption>${centers.map(x=>`<span class="seal-${x.toLowerCase()}">${escapeHtml(centerLabel(x))}</span>`).join("")}</figcaption></figure>
    </section>
    <section class="cover-index" aria-labelledby="cover-index-title">
      <h2 id="cover-index-title">${escapeHtml(contents)}</h2>
      <ol>${entries.map(([label,href],i)=>`<li><a href="${href}"><span aria-hidden="true">${["Ⅰ","Ⅱ","Ⅲ"][i]}</span>${escapeHtml(label)} <b aria-hidden="true">↗</b></a></li>`).join("")}</ol>
    </section>
    <section class="entrance-centers" aria-labelledby="entrance-centers-title">
      <h2 id="entrance-centers-title">${escapeHtml(centerHeading)}</h2>
      <ul>${centers.map((center,i)=>`<li class="seal-${center.toLowerCase()}"><span>${["Ⅰ","Ⅱ","Ⅲ"][i]}</span><h3>${escapeHtml(centerLabel(center))}</h3><p>${escapeHtml(questions[i])}</p></li>`).join("")}</ul>
    </section>`;
  app.querySelector(".entry-button")?.addEventListener("click",event=>{
    if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||!window.HCUOpenOrigin)return;
    event.preventDefault();
    setStory(state.data.origin_node||"BRG-0002");
    const url=new URL(location.href);url.searchParams.set("intro","1");history.replaceState(history.state,"",url);
    window.HCUOpenOrigin();
  });
}

function renderSettings(){
  app.innerHTML=`<section class="settings-page"><div class="explore-head"><div><h1>${t("settings","Settings")}</h1><p>${t("settings_intro","Manage reading progress and your Observer journey on this device.")}</p></div></div>
    <div class="settings-grid">
      <article class="create-card"><h2>${t("reading_progress","Reading Progress")}</h2><p>${t("restart_story_description","Mark the current story as unread and return to its beginning. Observer choices and scores are preserved.")}</p><button type="button" class="action-button" id="restart-current-story">${t("restart_current_story","Restart Current Story")}</button></article>
      <article class="create-card"><h2>${t("export_journey","Export Journey")}</h2><p>${t("export_journey_description","Download a portable JSON record of your Observer profile, choices, read stories, and Quantum Path.")}</p><button type="button" class="action-button primary" id="export-journey">${t("download_journey_json","Download Journey JSON")}</button></article>
      <article class="create-card import-card"><h2>${t("import_journey","Import Journey")}</h2><p>${t("import_journey_description","Restore an HCU journey JSON. The file is checked locally and nothing is uploaded.")}</p><label class="action-button" for="import-journey-file">${t("choose_journey_json","Choose Journey JSON")}</label><input class="sr-only" type="file" id="import-journey-file" accept=".json,application/json"><div class="import-status" id="import-journey-status" role="status" aria-live="polite"></div></article>
      <article class="create-card danger-card"><h2>${t("journey_data","Journey Data")}</h2><p>${t("reset_journey_description","Clear reading history, choices, HUMAN/LIGHT/DARK scores, Quantum Path, and the First Vibration intro record on this device.")}</p><button type="button" class="action-button danger-button" id="reset-entire-journey">${t("reset_entire_journey","Reset Entire Journey")}</button></article>
    </div></section>`;
  document.getElementById("restart-current-story")?.addEventListener("click",()=>{
    state.readIds.delete(state.storyId); saveObserver(); state.mode="read";
    modeButtons.forEach(b=>b.classList.toggle("active",b.dataset.mode==="read")); setUrl(); render(); window.scrollTo({top:0,behavior:"smooth"});
  });
  document.getElementById("export-journey")?.addEventListener("click",()=>{
    const profile=observerState();
    const payload={schema:"hcu-observer-journey",version:3,exported_at:new Date().toISOString(),observer_model_version:OBSERVER_MODEL_VERSION,observer_profile:profile,observer_raw:{...state.observerRaw},dominant_center:dominantCenter(profile),observer_trajectory:observerTrajectory(),read_story_ids:[...state.readIds],quantum_path:[...state.path],choices:state.choiceLog.map(entry=>({...entry}))};
    const blob=new Blob([JSON.stringify(payload,null,2)+"\n"],{type:"application/json"});
    const url=URL.createObjectURL(blob); const anchor=document.createElement("a");
    anchor.href=url; anchor.download=`hcu-observer-journey-${new Date().toISOString().slice(0,10)}.json`; anchor.click();
    setTimeout(()=>URL.revokeObjectURL(url),0);
  });
  const importInput=document.getElementById("import-journey-file");
  const importStatus=document.getElementById("import-journey-status");
  importInput?.addEventListener("change",async()=>{
    const file=importInput.files?.[0]; if(!file||!importStatus) return;
    const showFailure=key=>{ importStatus.innerHTML=`<p class="import-error">${escapeHtml(t(key,key==="import_too_large"?"Journey file must be 1 MB or smaller.":"This file is not a valid HCU journey."))}</p>`; };
    if(file.size>MAX_JOURNEY_IMPORT_BYTES){ showFailure("import_too_large"); importInput.value=""; return; }
    let validation;
    try {
      const payload=JSON.parse(await file.text());
      validation=observerEngine?.validateJourneyImport(payload);
    } catch {
      validation=null;
    }
    if(!validation?.ok){ showFailure("import_invalid"); importInput.value=""; return; }
    const imported=validation.value;
    importStatus.innerHTML=`<section class="import-preview" aria-labelledby="import-preview-title"><strong id="import-preview-title">${escapeHtml(t("import_preview","Import preview"))}</strong>${weightBars(imported.observerProfile)}<dl><div><dt>${escapeHtml(t("import_choices_count","Choices"))}</dt><dd>${imported.choices.length}</dd></div><div><dt>${escapeHtml(t("import_read_count","Read stories"))}</dt><dd>${imported.readStoryIds.length}</dd></div><div><dt>${escapeHtml(t("import_path_count","Path steps"))}</dt><dd>${imported.quantumPath.length}</dd></div></dl><p>${escapeHtml(t("import_replace_warning","Confirming replaces the current journey data on this device."))}</p><button type="button" class="action-button primary" id="confirm-import">${escapeHtml(t("confirm_import","Replace with this journey"))}</button></section>`;
    document.getElementById("confirm-import")?.addEventListener("click",()=>{
      const knownStoryIds=new Set((state.data.stories||[]).map(story=>story.id));
      state.observerRaw={...imported.observerRaw};
      state.choiceLog=imported.choices.map(entry=>({...entry,effects:{...entry.effects}}));
      state.readIds=new Set(imported.readStoryIds.filter(id=>knownStoryIds.has(id)));
      state.path=imported.quantumPath.filter(id=>knownStoryIds.has(id));
      const restoredStory=[...state.path].reverse().find(id=>knownStoryIds.has(id)) || state.data.origin_node;
      state.storyId=restoredStory;
      localStorage.setItem("hcu.observerModelVersion",String(observerEngine.MODEL_VERSION));
      localStorage.setItem("hcu.lastStory",restoredStory);
      saveObserver();
      importStatus.innerHTML=`<p class="import-success">${escapeHtml(t("import_success","Journey imported on this device."))}</p>`;
      importInput.value="";
    },{once:true});
  });
  document.getElementById("reset-entire-journey")?.addEventListener("click",()=>{
    const warning=t("reset_journey_warning","Reset your entire journey? Reading progress, choices, and Observer State will be permanently cleared on this device.");
    if(!window.confirm(warning)) return;
    ["hcu.readIds","hcu.observerRaw","hcu.observerModelVersion","hcu.choiceLog","hcu.quantumPath","hcu.lastStory","hcu.firstVibrationIntro.v1","hcu.firstVibrationIntro.v2"].forEach(key=>localStorage.removeItem(key));
    const url=new URL(location.href); url.searchParams.set("mode","read"); url.searchParams.set("story",state.data.origin_node||"BRG-0002"); url.searchParams.set("intro","1"); url.searchParams.set("lang",state.locale); location.replace(url);
  });
}
function render(){ if(!state.data)return; window.HCUFirstVibration3D?.destroy(); window.HCUThirteenthNotch3D?.destroy(); updateStaticUi(); document.body.dataset.universeMode=state.mode; if(state.mode==="home")renderHome(); else if(state.mode==="explore")renderExplore(); else if(state.mode==="create")renderCreate(); else if(state.mode==="settings")renderSettings(); else renderRead(); setUrl(); }

function displayLanguageName(code){
  try { return new Intl.DisplayNames(["en"],{type:"language"}).of(code) || code; } catch { return code; }
}
async function boot(){
  const response=await fetch("./data/universe.json",{cache:"no-store"}); if(!response.ok) throw new Error("Universe data could not be loaded.");
  state.data=await response.json(); githubLink.href=state.data.repository;
  if(observerEngine){
    const migration=observerEngine.migrateObserverRaw(storedObserverRaw,state.choiceLog,localStorage.getItem("hcu.observerModelVersion"));
    state.observerRaw=migration.value;
    localStorage.setItem("hcu.observerRaw",JSON.stringify(state.observerRaw));
    localStorage.setItem("hcu.observerModelVersion",String(observerEngine.MODEL_VERSION));
  }
  const params=new URLSearchParams(location.search); const stored=localStorage.getItem("hcu.lang"); const requested=params.get("lang")||stored||state.data.default_language||"en";
  state.locale=(state.data.languages||["en"]).includes(requested)?requested:"en";
  languageSelect.innerHTML=(state.data.languages||["en"]).map(code=>`<option value="${escapeHtml(code)}">${escapeHtml(displayLanguageName(code))} — ${escapeHtml(code)}</option>`).join("");
  languageSelect.value=state.locale; languageSelect.addEventListener("change",()=>{ state.locale=languageSelect.value; localStorage.setItem("hcu.lang",state.locale); render(); window.dispatchEvent(new CustomEvent("hcu:languagechange",{detail:{lang:state.locale}})); });
  const requestedStory=params.get("story"); const last=localStorage.getItem("hcu.lastStory");
  state.storyId=storyById(requestedStory)?.id || storyById(last)?.id || state.data.origin_node;
  const requestedMode=params.get("mode"); state.mode=["home","read","explore","create","settings"].includes(requestedMode)?requestedMode:(requestedStory||params.get("intro")==="1"?"read":"home");
  modeButtons.forEach(button=>{ button.classList.toggle("active",button.dataset.mode===state.mode); button.addEventListener("click",()=>setMode(button.dataset.mode)); });
  if(state.mode==="read")recordPath(state.storyId);
  if(bookTools.has(state.mode)&&bookLocales.has(state.locale)&&!bookView&&!location.hash){
    location.replace(bookToolUrl(state.mode));
    return;
  }
  const useBook=requestedMode==="read"&&requestedStory==="BRG-0002"&&state.storyId==="BRG-0002"&&
    bookLocales.has(state.locale)&&
    params.get("intro")!=="1"&&!location.hash&&!bookView;
  if(useBook){
    const cover=new URL("./first-vibration-book.html",location.href);
    cover.searchParams.set("lang",state.locale);
    const page=params.get("page");
    if(page&&/^[1-9][0-9]{0,3}$/.test(page))cover.searchParams.set("page",page);
    location.replace(cover.href);
    return;
  }
  render();
}
boot().catch(error=>{ console.error(error); app.innerHTML=`<section class="empty-card">${escapeHtml(error.message)}</section>`; });
