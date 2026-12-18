const CENTER_KEYS = ["HUMAN", "LIGHT", "DARK"];
const OBSERVER_BASELINE = {HUMAN:34,LIGHT:33,DARK:33};
const OBSERVER_MODEL_VERSION = 2;
const MAX_JOURNEY_IMPORT_BYTES = 1024 * 1024;
const observerEngine = window.HCUObserverEngine;
const bookView=window.parent!==window&&new URLSearchParams(location.search).get("bookView")==="1";
const bookCompanion=bookView&&new URLSearchParams(location.search).get("companion")==="1";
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
const defaultReaderLocales=["en","tr","de","ar","ku","es","ja","zh-CN","fr","ru"];
const bookTools=new Set(["explore","create","settings"]);
function bookToolUrl(mode){
  const url=new URL("./first-vibration-book.html",location.href);
  url.search=new URLSearchParams({leaf:mode,lang:state.locale,context:state.storyId||"BRG-0002"});
  return url.href;
}
function setMode(mode){
  if(mode==="read"&&state.storyId){(bookView?window.parent.location:location).assign(readingBookUrl(state.storyId,state.locale));return;}
  if(bookTools.has(mode)&&!bookView){location.assign(bookToolUrl(mode));return;}
  state.mode=mode; modeButtons.forEach(b=>b.classList.toggle("active",b.dataset.mode===mode)); setUrl(); render(); }
const bookAnchors=new Set(["observer-choices","fv3d-title","story-projects-heading","story-agora-heading"]);
function readingBookUrl(id, locale, {hash="", page=""}={}){
  const url=new URL("./first-vibration-book.html",location.href);
  url.searchParams.set("lang",locale);
  const focus=hash.replace(/^#/,"");
  if(id!=="BRG-0002"||bookAnchors.has(focus)){
    url.searchParams.set("leaf","story");
    url.searchParams.set("context",id);
    if(bookAnchors.has(focus))url.searchParams.set("focus",focus);
  }
  if(/^[1-9][0-9]{0,3}$/.test(page))url.searchParams.set("page",page);
  return url.href;
}
function setStory(id){
  if(!storyById(id)) return;
  (bookView?window.parent.location:location).assign(readingBookUrl(id,state.locale));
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
  if(story.id==="BRG-0002"){
    if(!observerEngine?.commitOriginChoice) return false;
    return observerEngine.commitOriginChoice(localStorage,
      {key:choice.key,label:choiceLabel(choice,"en"),effects:choice.effects},state.observerRaw,navigator.locks).then(saved=>{
      if(saved.state){
        state.observerRaw=saved.state.observerRaw;
        state.choiceLog=saved.state.log;
        state.readIds=new Set(saved.state.readIds);
        render();
      }
      return saved.ok;
    });
  }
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
    window.parent.location.assign(url.href);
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

function renderRead(){
  const story=currentStory(); if(!story) return;
  state.storyId=story.id; recordPath(story.id);
  const requested=story.content?.[state.locale]; const fallbackLang=story.source_language||state.data?.fallback_language||"en"; const content=requested||story.content?.[fallbackLang]||story.content?.en||""; const fallback=!requested;
  const textLocale=requested?state.locale:(story.content?.[fallbackLang]?fallbackLang:"en");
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

  app.innerHTML=`<section class="reader-layout">
    <article class="reader-card${bookView && story.id==="BRG-0006"?" four-names":""}">
      ${fallback?`<div class="fallback">${t("translation_unavailable")} <bdi lang="${escapeHtml(textLocale)}">${escapeHtml(displayLanguageName(textLocale))}</bdi></div>`:""}
      <div class="story-kicker"><span class="badge ${p}">${escapeHtml(centerLabel(p))}</span><span>${escapeHtml(story.id)}</span><span>·</span><span>${escapeHtml(textLocale)} · ${story.id==="BRG-0002"&&["tr","en"].includes(state.locale)?(state.locale==="tr"?"Yeni editoryal metin":"New editorial text"):translationStatus(story,textLocale)}</span></div>
      ${workHeading||standardHeading}
      ${storyCredit}
      <div class="story-profile"><strong>${t("center_profile","Center profile")}</strong>${weightBars(w)}</div>
      ${bookCompanion ? "" : storyHero(story)}
      ${scene3d}
      ${story.id==="BRG-0002"?choicePanel:""}
      ${notch3d}
      ${story.id==="HUM-0008"?choicePanel:""}
      <div class="story-content" lang="${escapeHtml(textLocale)}" dir="${textLocale==="ar"?"rtl":"ltr"}" data-text-sha256="${escapeHtml(story.content_sha256?.[textLocale]||"")}">${renderedContent}</div>
      ${["BRG-0002","HUM-0008"].includes(story.id)?"":choicePanel}
      ${storyProjectsPanel}
      ${storyAgoraPanel}
      ${renderEditorialLeaves(story)}
      <div class="reader-toolbar"><button class="action-button" id="back-path" ${!backId?"disabled":""}>← ${t("back_in_path","Back in my path")}</button><button class="action-button" id="mark-read">${state.readIds.has(story.id)?t("read_again","Read again"):t("mark_read","Mark as read")}</button><button class="action-button primary" id="open-explore">${t("other_possibilities","Explore other possibilities")}</button></div>
      ${recommendation}
    </article>
    ${renderObserverCard()}
    <aside class="side-card"><strong>${t("story_connections","Story connections")}</strong><div class="connection-list">${connections}</div></aside>
  </section>`;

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
    document.getElementById("confirm-choice")?.addEventListener("click",async event=>{
      const button=event.currentTarget;button.disabled=true;
      if((await applyChoice(story,c))&&(objectionRequired||authorityRequired)){
        const status=document.querySelector(".choice-recorded");
        status?.setAttribute("tabindex","-1"); status?.focus();
      }
      button.disabled=false;
    });
    document.getElementById("cancel-choice")?.addEventListener("click",()=>{ fv3d?.setMode(sceneMode); tn3d?.setMode(sceneMode); if(objection) objection.cancel(); if(authority) authority.cancel(); preview.hidden=true; preview.innerHTML=""; el.focus(); });
    document.getElementById("confirm-choice")?.focus();
    preview.scrollIntoView({behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth",block:"nearest"});
  }));
  document.getElementById("back-path")?.addEventListener("click",()=>{ if(backId){ state.path.pop(); saveObserver(); setStory(backId); } });
  document.getElementById("mark-read")?.addEventListener("click",()=>markRead(story.id));
  document.getElementById("open-explore")?.addEventListener("click",()=>setMode("explore"));
  const section=location.hash.slice(1);
  if(["observer-choices","fv3d-title","story-projects-heading","story-agora-heading"].includes(section)){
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
  const simpleTitle=({en:"Write your story",tr:"Kendi hikâyeni yaz",de:"Schreib deine Geschichte",ar:"اكتب قصتك",ku:"Çîroka xwe binivîse",es:"Escribe tu historia",ja:"自分の物語を書く","zh-CN":"书写你的故事",fr:"Écris ton histoire",ru:"Напиши свою историю"})[state.locale]||"Write your story";
  app.innerHTML=`<section><div class="create-grid">
    <article class="create-card"><h1>${simpleTitle}</h1><a class="action-button primary" target="_top" href="./write-story.html?lang=${encodeURIComponent(state.locale)}&amp;story=${encodeURIComponent(state.storyId)}">${simpleTitle}</a></article>
  </div></section>`;
}
const entranceCopy={
  en:["Xirabreşk · The first leaf","Before there was time, there was a vibration.","Before the first vibration, everything was light. The golden ratio held that light in a quiet order. Then the first vibration sounded within that order, and a possibility arose that had not existed before: light could make room for something other than itself. Darkness appeared in the opening the vibration made. Light did not pull away; it stayed. In that opening, the first spark of love caught.\n\nThe human did not stand outside light and darkness looking in. They were a part of both. The part that resembled light wanted to share what it could see; the part that resembled darkness could make room for what had not yet been seen. There was as much darkness in the human as light, and as much light as darkness. And the human could do something neither could do alone: bring what they saw and what they imagined together in a story.\n\nNow you are standing among the stones. You open the first leaf. Through a translation, a story someone told in their own language reaches you in yours. Its first voice is not lost. Perhaps you pause and think, ‘I would have taken a different path from here.’ The story you write in your own language is linked to the one that brought you here. The next reader can follow the path you opened or return to the story that set it in motion.\n\nIn linear time, you turn the leaves in order. In this book, one story need not finish before another can begin. While the first story is giving rise to others, a story written years later can lead you back to that first leaf and let you read it with fresh eyes. At the threshold of the age of AI, this is one way to write together: while one of us is still working on a story, someone else can follow a path it opens. We call this way of moving through connected stories quantum time. It lies at the heart of the book.\n\nBefore you write your first sentence on the new leaf, you note the name of the story that led you here in the margin, so whoever comes next can see where the words began. AI might point out a door you missed. Whether you go through it is your choice, and what you leave behind if you do is your responsibility. As you close the leaf, you leave one corner blank. Someone coming after you might write a sentence there, in their own language, that never occurred to you.\n\nWe are building the Human-Centered Universe so anyone can tell a story in their own language and read another person’s story in theirs. Just as light once made room for something other than itself, each story here can make room for another voice. This universe grows when we can reach one another in our own voices, not when we all speak the same language.","Open the first leaf","Continue reading","Open the story atlas","Three ways to look","What might we be missing?","What becomes clearer?","Whose life changes?"],
  tr:["Xirabreşk · İlk yaprak","Zamandan önce bir titreşim vardı.","İlk titreşimden önce her yer aydınlıktı. Aydınlığın içinde altın oranın kurduğu sessiz bir düzen vardı. Sonra düzenin içinde ilk titreşim duyuldu ve o ana dek var olmayan bir olasılık doğdu: Aydınlık, kendinden başka bir şeye yer açabilirdi. Titreşimin açtığı aralıkta karanlık belirdi. Aydınlık ondan çekilmedi; yanında kaldı. İlk aşkın kıvılcımı, o aralıkta yandı.\n\nİnsan, aydınlıkla karanlığa dışarıdan bakmadı. İkisinin de bir parçasıydı. Aydınlığa benzeyen yanı, gördüğünü paylaşmak isterdi. Karanlığa benzeyen yanıysa henüz görülmemiş olana yer açardı. İçinde karanlık olduğu kadar aydınlık, aydınlık olduğu kadar karanlık vardı. Ama insan, ikisinden de farklı bir şey yapabiliyordu: Gördüğüyle hayal ettiğini bir hikâyede buluşturabiliyordu.\n\nŞimdi taşların arasında duran sensin. İlk yaprağı açıyorsun. Birinin kendi dilinde anlattığı hikâye, çeviriyle senin dilinde sana ulaşıyor. Hikâyenin ilk sesi kaybolmuyor. Belki bir yerde durup “Ben olsaydım buradan başka türlü devam ederdim,” diyorsun. Kendi dilinde yazdığın yeni hikâye, seni buraya getiren hikâyeye bağlanıyor. Sonraki okur ister senin açtığın yolu izler, ister o yolu doğuran hikâyeye geri döner.\n\nDoğrusal zamanda yapraklar sırayla çevrilir. Bu kitapta ise bir hikâyeyi bitirmen, ötekinin başlaması için şart değil. İlk hikâye başka hikâyeler doğururken, yıllar sonra yazılan bir hikâye seni ilk yaprağa geri götürüp onu başka gözle okutabilir. Yapay zekâ çağının eşiğinde birlikte yazmanın böyle bir yolu var: Birimiz bir hikâye üzerinde çalışırken, başka biri onun açtığı yoldan ilerleyebilir. Biz bu bağlar üzerinden ilerleyen anlatı zamanına kuantumsal zaman diyoruz. Bu kitabın kalbinde o var.\n\nYeni yaprağa ilk cümleni yazmadan önce, seni buraya getiren hikâyenin adını kenara not ediyorsun. Bir başkası geldiğinde hangi sözün nereden geldiğini bilsin. Yapay zekâ sana gözden kaçırdığın bir kapıyı gösterebilir. O kapıdan geçip geçmemek de, geçersen ardında ne bıraktığının sorumluluğu da sana ait. Yaprağı kapatırken bir köşesini boş bırakıyorsun. Senden sonra gelen biri oraya kendi dilinde, senin aklına gelmeyen bir cümle yazabilsin.\n\nİnsan Merkezli Evren’i, herkes kendi dilinde anlatabilsin ve başkasının hikâyesini yine kendi dilinde okuyabilsin diye kuruyoruz. Başlangıçta aydınlık nasıl kendinden başka bir şeye yer açtıysa, burada da her hikâye bir başka sese yer açabilir. Bu evren, hepimiz aynı dili konuştuğumuzda değil, kendi sesimizle birbirimize ulaşabildiğimizde büyür.","İlk yaprağı aç","Okumaya devam et","Hikâye atlasını aç","Üç ayrı bakış","Neyi gözden kaçırıyoruz?","Ne daha açık görünüyor?","Kimin hayatı değişiyor?"],
  de:["Xirabreşk · Das erste Blatt","Vor der Zeit war eine Schwingung.","Vor der ersten Schwingung war überall Licht. Der Goldene Schnitt hielt das Licht in einer stillen Ordnung. Dann erklang in dieser Ordnung die erste Schwingung, und eine Möglichkeit entstand, die es zuvor nicht gegeben hatte: Das Licht konnte etwas anderem als sich selbst Raum geben. In der Öffnung, die die Schwingung geschaffen hatte, erschien die Dunkelheit. Das Licht wich ihr nicht aus; es blieb bei ihr. In dieser Öffnung fing der erste Funke der Liebe Feuer.\n\nDer Mensch blickte nicht von außen auf Licht und Dunkelheit. Er war Teil von beidem. Was in ihm dem Licht glich, wollte teilen, was es sah. Was der Dunkelheit glich, konnte dem noch Ungesehenen Raum geben. Im Menschen war so viel Dunkelheit wie Licht und so viel Licht wie Dunkelheit. Doch der Mensch konnte etwas, was keines von beiden allein konnte: das Gesehene und das Vorgestellte in einer Geschichte zusammenführen.\n\nJetzt stehst du zwischen den Steinen. Du schlägst das erste Blatt auf. Eine Geschichte, die jemand in der eigenen Sprache erzählt hat, erreicht dich durch eine Übersetzung in deiner. Ihre erste Stimme geht dabei nicht verloren. Vielleicht hältst du inne und denkst: «Ich wäre von hier aus einen anderen Weg gegangen.» Die Geschichte, die du in deiner Sprache schreibst, verbindet sich mit der Geschichte, die dich hierhergeführt hat. Wer nach dir liest, kann dem von dir eröffneten Weg folgen oder zu der Geschichte zurückkehren, aus der er entstanden ist.\n\nIn linearer Zeit blätterst du der Reihe nach um. In diesem Buch muss eine Geschichte nicht enden, damit eine andere beginnen kann. Während aus der ersten Geschichte weitere entstehen, kann eine Jahre später geschriebene Geschichte dich zum ersten Blatt zurückführen und es dich mit neuen Augen lesen lassen. An der Schwelle zum Zeitalter der künstlichen Intelligenz ist das eine Art, gemeinsam zu schreiben: Während einer von uns an einer Geschichte arbeitet, kann jemand anderes dem Weg folgen, den sie öffnet. Diese Erzählzeit, die den Verbindungen zwischen Geschichten folgt, nennen wir Quantenzeit. Sie liegt im Herzen dieses Buches.\n\nBevor du deinen ersten Satz auf das neue Blatt schreibst, notierst du am Rand den Namen der Geschichte, die dich hierhergeführt hat. So kann jemand nach dir sehen, wo die Worte ihren Anfang nahmen. Künstliche Intelligenz kann dich auf eine Tür aufmerksam machen, die du übersehen hast. Ob du hindurchgehst, entscheidest du. Und wenn du hindurchgehst, trägst du die Verantwortung dafür, was du zurücklässt. Beim Schließen des Blattes lässt du eine Ecke frei. Vielleicht schreibt dort jemand nach dir in der eigenen Sprache einen Satz, der dir nie eingefallen wäre.\n\nWir bauen das Menschenzentrierte Universum, damit alle eine Geschichte in ihrer eigenen Sprache erzählen und die Geschichte eines anderen Menschen in ihrer eigenen Sprache lesen können. Wie das Licht einst etwas anderem als sich selbst Raum gab, so kann jede Geschichte hier einer anderen Stimme Raum geben. Dieses Universum wächst, wenn wir einander mit unseren eigenen Stimmen erreichen, nicht wenn wir alle dieselbe Sprache sprechen.","Das erste Blatt öffnen","Weiterlesen","Geschichtenatlas öffnen","Drei Betrachtungsweisen","Was übersehen wir?","Was wird klarer?","Wessen Leben verändert sich?"],
  es:["Xirabreşk · La primera hoja","Antes del tiempo hubo una vibración.","Antes de la primera vibración, todo era luz. La proporción áurea mantenía esa luz en un orden silencioso. Entonces se oyó la primera vibración dentro de ese orden y nació una posibilidad que hasta entonces no existía: la luz podía hacerle sitio a algo distinto de sí misma. La oscuridad apareció en la abertura que dejó la vibración. La luz no se apartó; se quedó a su lado. En aquella abertura prendió la primera chispa del amor.\n\nEl ser humano no miraba desde fuera la luz y la oscuridad. Formaba parte de ambas. Su parte parecida a la luz quería compartir lo que veía; su parte parecida a la oscuridad podía hacer sitio a lo que aún no se había visto. Había en él tanta oscuridad como luz y tanta luz como oscuridad. Pero podía hacer algo que ninguna de las dos podía hacer por sí sola: reunir en una historia lo que veía y lo que imaginaba.\n\nAhora eres tú quien está entre las piedras. Abres la primera hoja. Gracias a una traducción, una historia que alguien contó en su lengua te llega en la tuya. Su primera voz no se pierde. Quizá te detengas y pienses: «Yo habría seguido por otro camino desde aquí». La historia que escribes en tu lengua se enlaza con la que te trajo hasta aquí. Quien lea después de ti podrá seguir el camino que abriste o volver a la historia que le dio origen.\n\nEn el tiempo lineal, se pasan las hojas en orden. En este libro, una historia no tiene que acabar para que otra empiece. Mientras la primera da lugar a otras, una historia escrita años después puede devolverte a la primera hoja y hacer que la leas con otros ojos. En el umbral de la era de la inteligencia artificial, esta es una manera de escribir en conjunto: mientras uno de nosotros trabaja en una historia, otra persona puede seguir un camino que esta abre. Llamamos tiempo cuántico a este tiempo narrativo que avanza por los vínculos entre las historias. Está en el corazón del libro.\n\nAntes de escribir tu primera frase en la hoja nueva, anotas en el margen el nombre de la historia que te trajo hasta aquí, para que quien venga después sepa de dónde partieron las palabras. La inteligencia artificial puede señalarte una puerta que no viste. Cruzarla o no es decisión tuya; si la cruzas, lo que dejes atrás es tu responsabilidad. Al cerrar la hoja, dejas una esquina en blanco. Quizá alguien que venga después escriba allí en su lengua una frase que nunca se te ocurrió.\n\nEstamos construyendo el Universo centrado en las personas para que cualquiera pueda contar una historia en su lengua y leer en su propia lengua la de otra persona. Así como la luz hizo sitio una vez a algo distinto de sí misma, cada historia puede hacer sitio a otra voz. Este universo crece cuando podemos llegar unos a otros con nuestras propias voces, no cuando todos hablamos la misma lengua.","Abre la primera hoja","Sigue leyendo","Abre el atlas de relatos","Tres miradas","¿Qué se nos escapa?","¿Qué se vuelve más claro?","¿La vida de quién cambia?"],
  fr:["Xirabreşk · Le premier feuillet","Avant le temps, il y eut une vibration.","Avant la première vibration, tout baignait dans la lumière. Le nombre d’or y avait instauré un ordre silencieux. Puis la première vibration a retenti dans cet ordre, et une possibilité jusque-là inexistante est née : la lumière pouvait faire place à autre chose qu’elle-même. L’obscurité est apparue dans l’ouverture créée par la vibration. La lumière ne s’en est pas écartée ; elle est restée auprès d’elle. Dans cette ouverture a jailli la première étincelle d’amour.\n\nL’être humain ne regardait pas la lumière et l’obscurité de l’extérieur. Il faisait partie de l’une et de l’autre. Ce qui en lui ressemblait à la lumière voulait partager ce qu’il voyait ; ce qui ressemblait à l’obscurité pouvait faire place à ce qu’on n’avait pas encore vu. Il y avait en lui autant d’obscurité que de lumière, et autant de lumière que d’obscurité. Pourtant, il pouvait faire ce qu’aucune des deux ne pouvait faire seule : réunir dans une histoire ce qu’il voyait et ce qu’il imaginait.\n\nÀ présent, c’est toi qui te tiens parmi les pierres. Tu ouvres le premier feuillet. Par la traduction, une histoire que quelqu’un a racontée dans sa langue te parvient dans la tienne. Sa voix première ne se perd pas. Peut-être t’arrêtes-tu en te disant : « À partir d’ici, j’aurais suivi un autre chemin. » L’histoire que tu écris dans ta langue se lie à celle qui t’a mené jusqu’ici. La personne qui lira après toi pourra suivre le chemin que tu as ouvert ou revenir à l’histoire qui l’a fait naître.\n\nDans le temps linéaire, on tourne les feuillets dans l’ordre. Dans ce livre, une histoire n’a pas besoin de finir pour qu’une autre commence. Tandis que le premier récit en fait naître d’autres, un récit écrit des années plus tard peut te ramener au premier feuillet et te le faire relire d’un œil neuf. Au seuil de l’ère de l’intelligence artificielle, c’est une façon d’écrire ensemble : pendant que l’un de nous travaille sur une histoire, quelqu’un d’autre peut suivre un chemin qu’elle ouvre. Nous appelons temps quantique ce temps du récit qui suit les liens entre les histoires. Il est au cœur de ce livre.\n\nAvant d’écrire ta première phrase sur le nouveau feuillet, tu notes en marge le nom de l’histoire qui t’a mené ici, pour que la personne suivante sache d’où viennent les mots. L’intelligence artificielle peut te montrer une porte que tu n’avais pas remarquée. À toi de choisir de la franchir ou non, et si tu la franchis, ce que tu laisses derrière toi relève de ta responsabilité. En refermant le feuillet, tu laisses un coin vide. Quelqu’un après toi pourra y écrire dans sa langue une phrase qui ne t’était jamais venue à l’esprit.\n\nNous construisons l’Univers centré sur l’humain pour que chacun puisse raconter une histoire dans sa langue et lire dans sa propre langue celle d’une autre personne. Comme la lumière a un jour fait place à autre chose qu’elle-même, chaque histoire peut ici faire place à une autre voix. Cet univers grandit quand nos voix nous permettent de nous rejoindre, non quand nous parlons tous la même langue.","Ouvrir le premier feuillet","Continuer à lire","Ouvrir l’atlas des récits","Trois regards","Qu’est-ce qui nous échappe ?","Qu’est-ce qui devient plus clair ?","La vie de qui change ?"],
  it:["Xirabreşk · Il primo foglio","Prima del tempo ci fu una vibrazione.","All’inizio tutto era luce. Poi nell’ordine nacque una possibilità. Nello spiraglio che aprì, il buio divenne visibile per la prima volta dentro la luce. Quando si separarono, apparvero le pietre di Xirabreşk (Göbekli Tepe). Ora sei tra quelle pietre. Attraverserai le porte che le storie aprono riunendo passato, presente e futuro in un solo tempo. Comincia a leggere la tua storia nel tempo quantistico.","Apri il primo foglio","Continua a leggere","Apri l’atlante dei racconti","Tre sguardi","Che cosa ci sfugge?","Che cosa diventa più chiaro?","La vita di chi cambia?"],
  ru:["Xirabreşk · Первый лист","До времени была вибрация.","До первой вибрации повсюду был свет. Золотое сечение удерживало этот свет в безмолвном порядке. Затем в этом порядке прозвучала первая вибрация, и возникла возможность, которой прежде не было: свет мог дать место чему-то отличному от него самого. В просвете, открытом вибрацией, появилась тьма. Свет не отступил; он остался рядом. В этом просвете вспыхнула первая искра любви.\n\nЧеловек не смотрел на свет и тьму со стороны. Он был частью и того и другой. То, что было в нём подобно свету, хотело поделиться увиденным, а то, что было подобно тьме, могло дать место ещё не увиденному. В человеке было столько же тьмы, сколько света, и столько же света, сколько тьмы. Но человек мог то, чего ни свет, ни тьма не могли по отдельности: соединить в одной истории увиденное и воображаемое.\n\nТеперь среди камней стоишь ты. Ты открываешь первый лист. История, рассказанная кем-то на своём языке, приходит к тебе в переводе на твой. Её первый голос не теряется. Возможно, ты остановишься и подумаешь: «Я бы отсюда пошёл другим путём». История, которую ты пишешь на своём языке, связывается с той, что привела тебя сюда. Следующий читатель может пойти открытым тобой путём или вернуться к истории, из которой он возник.\n\nВ линейном времени листы перелистывают по порядку. В этой книге одной истории не нужно заканчиваться, чтобы началась другая. Пока первая история даёт начало другим, история, написанная годы спустя, может вернуть тебя к первому листу и дать прочитать его по-новому. На пороге эпохи искусственного интеллекта это один из способов писать вместе: пока один из нас работает над историей, другой может пойти по открывшемуся в ней пути. Мы называем это время повествования, идущее по связям между историями, квантовым временем. Оно лежит в сердце книги.\n\nПрежде чем написать первую фразу на новом листе, ты отмечаешь на полях название истории, которая привела тебя сюда, чтобы следующий человек знал, с каких слов всё началось. Искусственный интеллект может показать тебе дверь, которую ты не заметил. Войти или нет, решаешь ты; если войдёшь, за то, что оставишь после себя, отвечаешь тоже ты. Закрывая лист, ты оставляешь один уголок пустым. Тот, кто придёт после тебя, сможет написать там на своём языке фразу, которая не пришла тебе в голову.\n\nМы создаём человекоцентричную вселенную, чтобы каждый мог рассказать историю на своём языке и прочитать на своём языке историю другого человека. Как когда-то свет дал место чему-то отличному от него самого, так и каждая история здесь может дать место другому голосу. Эта вселенная растёт, когда мы слышим друг друга, сохраняя свой голос, а не когда все говорим на одном языке.","Открыть первый лист","Читать дальше","Открыть атлас историй","Три взгляда","Что мы упускаем?","Что становится яснее?","Чья жизнь меняется?"],
  "zh-CN":["Xirabreşk · 第一页","在时间之前，先有一次振动。","第一次振动之前，到处都是光。黄金比例使光保持着一种静默的秩序。后来，第一次振动在这秩序中响起，一个从未有过的可能由此诞生：光可以为不同于自身的事物留出空间。黑暗在振动打开的间隙里显现。光没有退开，而是留在黑暗身边。在那道间隙里，爱最初的火花燃了起来。\n\n人并没有站在外面看着光与黑暗。人是两者的一部分。身上像光的那一面，想分享自己看见的东西；像黑暗的那一面，能给尚未被看见的事物留出位置。人心中有多少光，就有多少黑暗；有多少黑暗，就有多少光。但人能做到光或黑暗单独做不到的事：把所见与所想放进同一个故事。\n\n此刻，站在石头之间的是你。你翻开第一页。有人用自己的语言讲了一个故事，它经由翻译，用你的语言来到你面前。它最初的声音没有消失。也许你会停下来想：“换作我，会从这里走另一条路。”你用自己的语言写下的故事，与带你来到这里的故事相连。下一位读者可以沿着你开出的路走，也可以回到那条路诞生的故事。\n\n在线性时间里，你按顺序翻页。在这本书里，一个故事不必结束，另一个故事就能开始。第一个故事还在生出新的故事时，多年后写成的故事也能带你回到第一页，让你用新的眼光再读一遍。站在人工智能时代的门槛上，这是一种共同写作的方式：我们中的一个人还在写故事，另一个人已经可以沿着它打开的路往前走。我们把这种循着故事之间的联系前行的叙事时间称为量子时间。它就在这本书的核心。\n\n在新的一页上写第一句话之前，你先在页边记下带你到这里的故事的名字，让后来的人知道这些话从哪里开始。人工智能也许会为你指出一扇你没留意的门。进不进去由你决定；如果进去了，留下什么也由你负责。合上这一页时，你留出一角空白。后来的人或许会用自己的语言在那里写一句你从没想到过的话。\n\n我们建设这个以人为中心的宇宙，是为了让每个人都能用自己的语言讲故事，也能用自己的语言读到别人的故事。就像光曾为不同于自身的事物腾出位置，这里的每个故事也能给另一个声音留出位置。这个宇宙在我们能用各自的声音抵达彼此时生长，而不是在我们都说同一种语言时生长。","翻开第一页","继续阅读","打开故事图谱","三种视角","我们忽略了什么？","什么变得更清楚了？","谁的生活因此改变？"],
  ja:["Xirabreşk · 最初の頁","時が生まれる前に、振動があった。","最初の振動が起こる前、どこも光に満ちていた。光の中には、黄金比が形づくる静かな秩序があった。やがて、その秩序の内で最初の振動が響き、それまでなかった可能性が生まれた。光は、自分とは異なるものに場所をゆずることができる。振動が開いたすき間に闇が現れた。光は退かず、闇のそばにとどまった。そのすき間に、愛の最初の火花が灯った。\n\n人間は、光と闇を外から眺めていたのではない。どちらの一部でもあった。光に似たところは、自分に見えるものを分かち合おうとした。闇に似たところは、まだ見えていないもののために場所を空けることができた。人間の内には、光と同じだけ闇があり、闇と同じだけ光があった。けれど人間には、どちらか一方だけではできないことがあった。見たものと想像したものを、一つの物語の中で出会わせることだ。\n\nいま、石のあいだに立っているのはあなた。最初の頁を開く。誰かが自分の言葉で語った物語が、翻訳を通して、あなたの言葉で届く。その最初の声は失われない。ふと立ち止まり、「私ならここから違う道を行くだろう」と思うかもしれない。あなたが自分の言葉で書く物語は、ここへ導いてくれた物語とつながる。次の読者は、あなたが開いた道をたどってもいい。その道を生んだ物語に戻ってもいい。\n\n直線的な時間では、頁を順にめくる。この本では、一つの物語が終わらなくても、別の物語が始まる。最初の物語からいくつもの物語が生まれる一方で、何年もあとに書かれた物語があなたを最初の頁へ連れ戻し、新しい目で読み直させてくれることがある。人工知能の時代の入り口で、これは一緒に書く一つの方法だ。私たちの一人が物語を書いているあいだに、別の誰かが、その物語の開く道を進める。物語どうしのつながりをたどるこの語りの時間を、私たちは量子的な時間と呼ぶ。それはこの本の心臓部にある。\n\n新しい頁に最初の一文を書く前に、ここへ導いてくれた物語の題を余白に書き留める。次の人に、言葉がどこから来たのか伝わるように。人工知能は、あなたが見落とした扉を教えてくれるかもしれない。その扉を通るかどうかはあなたが決める。通るなら、あとに何を残すかもあなたの責任だ。頁を閉じるとき、片隅を空けておく。あとから来る誰かがそこに、あなたの思いつかなかった一文を、自分の言葉で書けるように。\n\n誰もが自分の言葉で物語を語り、誰かの物語を自分の言葉で読めるように、私たちは人間を中心とする宇宙をつくっている。かつて光が自分とは異なるものに場所を空けたように、ここでは一つ一つの物語が、別の声に場所を空けられる。この宇宙は、皆が同じ言葉を話すときではなく、それぞれの声で互いに届くときに広がっていく。","最初の頁を開く","続きを読む","物語の地図を開く","三つの視点","何を見落としている？","何がはっきり見えてきた？","誰の暮らしが変わる？"],
  ar:["Xirabreşk · الورقة الأولى","قبل الزمن كان هناك اهتزاز.","قبل الاهتزاز الأول، كان النور في كل مكان. وفي النور كان ثمة نظام هادئ أقامته النسبة الذهبية. ثم سُمع الاهتزاز الأول في ذلك النظام، فولد احتمال لم يكن موجودًا من قبل: أن يفسح النور مكانًا لشيء غيره. ظهر الظلام في الفسحة التي فتحها الاهتزاز. لم يبتعد عنه النور، بل بقي إلى جانبه. وفي تلك الفسحة اشتعلت شرارة الحب الأولى.\n\nلم ينظر الإنسان إلى النور والظلام من الخارج، بل كان جزءًا من كليهما. ما يشبه النور فيه أراد أن يشارك ما يراه، وما يشبه الظلام فيه كان يفسح مكانًا لما لم يُرَ بعد. كان فيه من الظلام قدر ما فيه من النور، ومن النور قدر ما فيه من الظلام. لكن الإنسان استطاع أن يفعل ما لا يستطيع أيٌّ منهما فعله وحده: أن يجمع في قصة واحدة ما يراه وما يتخيّله.\n\nالآن أنت من يقف بين الحجارة. تفتح الورقة الأولى. قصة رواها شخص بلغته تصل إليك من خلال الترجمة بلغتك أنت. ولا يضيع صوتها الأول. لعلّك تتوقف وتقول: «لو كنت مكانه، لسلكت من هنا طريقًا آخر». ترتبط القصة التي تكتبها بلغتك بالقصة التي أتت بك إلى هنا. وللقارئ التالي أن يتبع الطريق الذي فتحته أو أن يعود إلى القصة التي ولد منها ذلك الطريق.\n\nفي الزمن الخطي، تُقلّب الأوراق بالترتيب. أما في هذا الكتاب، فليس على قصة أن تنتهي كي تبدأ أخرى. وبينما تلد القصة الأولى قصصًا أخرى، قد تعيدك قصة كُتبت بعد سنوات إلى الورقة الأولى فتقرؤها بعين جديدة. على عتبة عصر الذكاء الاصطناعي، هذه إحدى طرق الكتابة معًا: بينما يعمل أحدنا على قصة، يمكن لآخر أن يمضي في الطريق الذي تفتحه. نسمّي هذا الزمن السردي القائم على الروابط بين القصص الزمن الكمومي. وهو في قلب هذا الكتاب.\n\nقبل أن تكتب جملتك الأولى على الورقة الجديدة، تدوّن في الهامش اسم القصة التي أتت بك إلى هنا، كي يعرف من يأتي بعدك من أين بدأت الكلمات. قد يدلّك الذكاء الاصطناعي على باب لم تنتبه إليه. أن تعبره أو لا تعبره قرارك، وما تتركه وراءك إن عبرته مسؤوليتك. وحين تطوي الورقة، تترك فيها زاوية خالية، لعلّ من يأتي بعدك يكتب فيها بلغته جملة لم تخطر لك.\n\nنبني الكون المتمحور حول الإنسان ليتمكّن كل شخص من رواية قصة بلغته ومن قراءة قصة شخص آخر بلغته هو. وكما أفسح النور يومًا مكانًا لشيء غيره، تستطيع كل قصة هنا أن تفسح مكانًا لصوت آخر. يكبر هذا الكون حين نصل بعضنا إلى بعض بأصواتنا، لا حين نتحدث جميعًا بلغة واحدة.","افتح الورقة الأولى","تابع القراءة","افتح أطلس الحكايات","ثلاث زوايا للنظر","ما الذي يغيب عنّا؟","ما الذي صار أوضح؟","حياة من تتغير؟"],
  ku:["Xirabreşk · Rûpela yekem","Berî demê lerzek hebû.","Berî lerizîna yekem, her der ronî bû. Di ronahiyê de rêzeke bêdeng hebû ku rêjeya zêrîn ava kiribû. Paşê di nav wê rêzê de lerizîna yekem hat bihîstin û îhtîmaleke ku berê tunebû çêbû: Ronahî dikaribû ji tiştekî ji xwe cuda re cih veke. Tarî di navbera ku lerizînê vekiribû de xuya bû. Ronahî jê dûr neket; li kêleka wê ma. Di wê navberê de çirûska evîna yekem geş bû.\n\nMirov ji derve li ronahî û tariyê nenêrî. Ew beşek ji her duyan bû. Aliyê wî yê ku dişibihe ronahiyê dixwest ya ku dibîne bi yên din re parve bike. Aliyê wî yê ku dişibihe tariyê ji ya ku hîn nehatibû dîtin re cih vedikir. Di hundirê mirov de bi qasî ronahiyê tarî, bi qasî tariyê ronahî hebû. Lê mirov dikaribû tiştekî bike ku yek ji wan bi tenê nikaribû: Ya ku dibîne û ya ku di xeyala xwe de dibîne di çîrokekê de bîne cem hev.\n\nNiha tu yî ku di nav keviran de rawestiyayî. Tu rûpela yekem vedikî. Çîroka ku yekî bi zimanê xwe vegotiye, bi wergerê bi zimanê te digihîje te. Dengê wê yê yekem winda nabe. Dibe ku tu li cihekî bisekinî û bibêjî: «Ez bûma, ji vir bi rêyeke din diçûm.» Çîroka ku tu bi zimanê xwe dinivîsî bi çîroka ku te anî vir ve tê girêdan. Xwendevanê piştî te dikare li pey rêya ku te vekir biçe an vegere çîroka ku ew rê jê çêbû.\n\nDi dema xêzî de rûpel bi rêz tên wergerandin. Lê di vê pirtûkê de ne hewce ye ku çîrokek biqede da ku ya din dest pê bike. Dema çîroka yekem çîrokên din diafirîne, çîrokeke ku sal şûnda hatiye nivîsandin dikare te vegerîne rûpela yekem, da ku tu wê bi çavekî nû bixwînî. Li ber deriyê serdema zîrekiya çêkirî, ev yek ji rêyên nivîsandina bi hev re ye: Gava yek ji me li ser çîrokekê dixebite, kesekî din dikare li pey rêya ku ew vedike biçe. Em ji vê dema vegotinê ya ku bi girêdanên navbera çîrokan pêş ve diçe re dibêjin dema kuantûmî. Ew di dilê vê pirtûkê de ye.\n\nBerî ku tu hevoka xwe ya yekem li ser rûpela nû binivîsî, navê çîroka ku te anî vir li kêlekê qeyd dikî, da ku kesê ku piştî te tê bizane gotin ji ku dest pê kirin. Zîrekiya çêkirî dikare deriyekî ku te nedîtiye nîşanî te bide. Bijartina derbaskirinê ya te ye; heke tu derbas bibî, berpirsiyariya tiştê ku tu li pey xwe dihêlî jî ya te ye. Dema ku tu rûpelê digirî, goşeyekê vala dihêlî. Dibe ku kesê piştî te li wir bi zimanê xwe hevokeke ku nehatiye bîra te binivîse.\n\nEm Gerdûna Mirov-Navendî ava dikin da ku her kes bikare bi zimanê xwe çîrokekê vebêje û çîroka kesekî din jî bi zimanê xwe bixwîne. Çawa ku ronahiyê berê ji tiştekî ji xwe cuda re cih vekir, her çîrok li vir dikare ji dengekî din re cih veke. Ev gerdûn dema mezin dibe ku em bi dengê xwe bigihîjin hev, ne dema ku em hemû bi heman zimanî diaxivin.","Rûpela yekem veke","Xwendinê bidomîne","Atlasa çîrokan veke","Sê awayên nêrînê","Em çi ji ber çavan derdixin?","Çi zelaltir dibe?","Jiyana kê diguhere?"],
  pt:["Xirabreşk · A primeira folha","Antes do tempo, houve uma vibração.","No início, tudo era luz. Então nasceu uma possibilidade dentro da ordem. Na abertura que ela criou, a escuridão tornou-se visível pela primeira vez dentro da luz. Quando as duas se separaram, apareceram as pedras de Xirabreşk (Göbekli Tepe). Agora estás entre elas. Vais atravessar as portas que as histórias abrem ao reunir passado, presente e futuro num só tempo. Começa a ler a tua história no tempo quântico.","Abra a primeira folha","Continue a ler","Abra o atlas de histórias","Três olhares","O que nos escapa?","O que fica mais claro?","De quem é a vida que muda?"]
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
const homeWritingCopy = {
  "en": [
    "This page is yours",
    "You can write your own story, in your own language. The first line is yours.",
    "Write your story"
  ],
  "tr": [
    "Bu sayfa senin",
    "Burada kendi hikâyeni, kendi dilinde yazabilirsin. İlk satır senden.",
    "Kendi hikâyeni yaz"
  ],
  "de": [
    "Diese Seite gehört dir",
    "Hier kannst du deine eigene Geschichte in deiner Sprache schreiben. Die erste Zeile gehört dir.",
    "Schreib deine Geschichte"
  ],
  "es": [
    "Esta página es tuya",
    "Aquí puedes escribir tu propia historia en tu idioma. La primera línea es tuya.",
    "Escribe tu historia"
  ],
  "fr": [
    "Cette page est à toi",
    "Tu peux y écrire ton histoire dans ta propre langue. La première ligne est à toi.",
    "Écris ton histoire"
  ],
  "it": [
    "Questa pagina è tua",
    "Qui puoi scrivere la tua storia nella tua lingua. La prima riga spetta a te.",
    "Scrivi la tua storia"
  ],
  "pt": [
    "Esta página é sua",
    "Aqui você pode escrever sua própria história, no seu idioma. A primeira linha é sua.",
    "Escreva sua história"
  ],
  "ru": [
    "Эта страница твоя",
    "Здесь ты можешь написать свою историю на родном языке. Первая строка за тобой.",
    "Напиши свою историю"
  ],
  "zh-CN": [
    "这一页属于你",
    "你可以用自己的语言写下自己的故事。第一行，由你来写。",
    "写下你的故事"
  ],
  "ja": [
    "このページはあなたのもの",
    "ここに、あなた自身の言葉で、あなたの物語を書けます。最初の一行は、あなたから。",
    "あなたの物語を書く"
  ],
  "ar": [
    "هذه الصفحة لك",
    "يمكنك أن تكتب قصتك هنا بلغتك أنت. السطر الأول لك.",
    "اكتب قصتك"
  ],
  "ku": [
    "Ev rûpel ya te ye",
    "Tu dikarî çîroka xwe bi zimanê xwe li vir binivîsî. Rêza yekem ya te ye.",
    "Çîroka xwe binivîse"
  ]
};
function renderHome(){
  const [kicker,title,description,,resume,explore,centerHeading,...questions]=entranceCopy[state.locale]||entranceCopy.en;
  const lang=encodeURIComponent(state.locale);
  const last=storyById(localStorage.getItem("hcu.lastStory"));
  const origin=encodeURIComponent(state.data.origin_node||"BRG-0002");
  const [openBook,experience,contents]=coverCopy[state.locale]||coverCopy.en;
  const bookHref=`./first-vibration-book.html?lang=${lang}`;
  const entries=[
    [explore,`?mode=explore&lang=${lang}`],
    [t("create","Create"),`?mode=create&story=${origin}&lang=${lang}`],
    [t("settings","Settings"),`?mode=settings&story=${origin}&lang=${lang}`]
  ];
  const centers=["DARK","LIGHT","HUMAN"];
  const [writingTitle,writingPrompt,writingAction]=homeWritingCopy[state.locale]||homeWritingCopy.en;
  app.innerHTML=`<section class="universe-entrance" aria-labelledby="entrance-title">
    <header class="home-seal-header">
    <figure class="entrance-art"><svg aria-hidden="true" viewBox="0 0 500 500">
      <defs><radialGradient id="pulse"><stop stop-color="#dca55f" stop-opacity=".38"/><stop offset="1" stop-color="#dca55f" stop-opacity="0"/></radialGradient></defs>
      <circle cx="250" cy="245" r="238" fill="url(#pulse)"/>
      <g class="plate-grid"><circle cx="250" cy="245" r="202"/><circle cx="250" cy="245" r="161"/><circle cx="250" cy="245" r="105"/><path d="M28 245H472M250 23V467M90 85l320 320m0-320L90 405"/></g>
      <g class="plate-pillars">${Array.from({length:12},(_,i)=>`<path transform="rotate(${30*i} 250 245)" d="M234 66h32v11h-11v29h-10V77h-11z"/>`).join("")}</g>
      <path class="plate-triangle" d="M160 195h180l-90 146z"/><circle class="plate-dark" cx="160" cy="195" r="8"/><circle class="plate-light" cx="340" cy="195" r="8"/><circle class="plate-human" cx="250" cy="341" r="9"/>
      <path class="plate-wave" d="M207 248h24l7-13 10 28 10-36 8 21h27"/>
    </svg><figcaption>${centers.map(x=>`<span class="seal-${x.toLowerCase()}">${escapeHtml(centerLabel(x))}</span>`).join("")}</figcaption></figure>
      <section class="home-writing-leaf" aria-labelledby="home-writing-title">
        <h2 id="home-writing-title">${escapeHtml(writingTitle)}</h2>
        <p>${escapeHtml(writingPrompt)}</p>
        <a href="${entries[1][1]}">${escapeHtml(writingAction)} <span aria-hidden="true">↗</span></a>
      </section>
    </header>
    <div class="entrance-text"><p class="edition-kicker">${escapeHtml(kicker)}</p><h1 id="entrance-title">${escapeHtml(title)}</h1>
    <div class="entrance-actions home-narration-control" data-home-narration></div>
    <div class="entrance-summary">${description.split("\n\n").map(paragraph=>`<p class="entrance-description">${escapeHtml(paragraph)}</p>`).join("")}</div>
    <div class="entrance-actions"><a class="cover-read" href="${bookHref}">${escapeHtml(openBook)} <span aria-hidden="true">↗</span></a>
    <a class="entry-button" href="?mode=read&story=${origin}&lang=${lang}&intro=1">${escapeHtml(experience)} <span aria-hidden="true">→</span></a>
    ${last?`<a href="?mode=read&story=${encodeURIComponent(last.id)}&lang=${lang}">${escapeHtml(resume)}</a>`:""}</div></div>
    </section>
    <div class="codex-reference"><section class="cover-index" aria-labelledby="cover-index-title">
      <h2 id="cover-index-title">${escapeHtml(contents)}</h2>
      <ol>${entries.map(([label,href],i)=>`<li><a href="${href}"><span aria-hidden="true">${["Ⅰ","Ⅱ","Ⅲ"][i]}</span>${escapeHtml(label)} <b aria-hidden="true">↗</b></a></li>`).join("")}</ol>
    </section>
    <section class="entrance-centers" aria-labelledby="entrance-centers-title">
      <h2 id="entrance-centers-title">${escapeHtml(centerHeading)}</h2>
      <ul>${centers.map((center,i)=>`<li class="seal-${center.toLowerCase()}"><span>${["Ⅰ","Ⅱ","Ⅲ"][i]}</span><h3>${escapeHtml(centerLabel(center))}</h3><p>${escapeHtml(questions[i])}</p></li>`).join("")}</ul>
    </section></div>`;
  if(!bookView)window.HCUHomeNarration?.mount({
    root:app.querySelector("[data-home-narration]"),
    locale:state.locale,
    text:Object.hasOwn(entranceCopy,state.locale)?title+"\n\n"+description:""
  });
  app.querySelector(".entry-button")?.addEventListener("click",event=>{
    if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||!window.HCUOpenOrigin)return;
    event.preventDefault();
    location.assign(event.currentTarget.href);
  });
}

function replaceReaderLocation(url){
  // A settings leaf is an iframe; the reader and first vibration belong at the top level.
  (bookView ? window.parent.location : location).replace(url);
}
function readerIntroUrl(id,locale){
  const url=new URL("./",location.href);
  url.search=new URLSearchParams({mode:"read",story:id,lang:locale,intro:"1"});
  return url.href;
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
    state.readIds.delete(state.storyId); saveObserver();
    replaceReaderLocation(readingBookUrl(state.storyId,state.locale,{page:"1"}));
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
    replaceReaderLocation(readerIntroUrl(state.data.origin_node||"BRG-0002",state.locale));
  });
}
function render(){ if(!state.data)return; window.HCUHomeNarration?.destroy(); window.HCUFirstVibration3D?.destroy(); window.HCUThirteenthNotch3D?.destroy(); updateStaticUi(); document.body.dataset.universeMode=state.mode; document.documentElement.classList.toggle("codex-entry",state.mode==="home"&&!bookView); if(state.mode==="home")renderHome(); else if(state.mode==="explore")renderExplore(); else if(state.mode==="create")renderCreate(); else if(state.mode==="settings")renderSettings(); else renderRead(); setUrl(); }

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
  const readerLocales=state.data.active_reader_languages||defaultReaderLocales;
  state.locale=readerLocales.includes(requested)?requested:"en";
  languageSelect.innerHTML=readerLocales.map(code=>`<option value="${escapeHtml(code)}">${escapeHtml(displayLanguageName(code))} — ${escapeHtml(code)}</option>`).join("");
  languageSelect.value=state.locale; languageSelect.addEventListener("change",()=>{ state.locale=languageSelect.value; localStorage.setItem("hcu.lang",state.locale); render(); window.dispatchEvent(new CustomEvent("hcu:languagechange",{detail:{lang:state.locale}})); });
  const requestedStory=params.get("story"); const last=localStorage.getItem("hcu.lastStory");
  state.storyId=storyById(requestedStory)?.id || storyById(last)?.id || state.data.origin_node;
  const requestedMode=params.get("mode"); state.mode=["home","read","explore","create","settings"].includes(requestedMode)?requestedMode:(requestedStory||params.get("intro")==="1"?"read":"home");
  modeButtons.forEach(button=>{ button.classList.toggle("active",button.dataset.mode===state.mode); button.addEventListener("click",()=>setMode(button.dataset.mode)); });
  if(state.mode==="read")recordPath(state.storyId);
  if(bookTools.has(state.mode)&&!bookView){
    location.replace(bookToolUrl(state.mode));
    return;
  }
  const originIntro=state.storyId===state.data.origin_node&&params.get("intro")==="1";
  const useBook=state.mode==="read"&&!originIntro&&!bookCompanion;
  if(useBook){
    replaceReaderLocation(readingBookUrl(state.storyId,state.locale,{hash:location.hash,page:params.get("page")||""}));
    return;
  }
  document.documentElement.classList.remove("codex-routing");
  render();
}
boot().catch(error=>{ document.documentElement.classList.remove("codex-routing"); console.error(error); app.innerHTML=`<section class="empty-card">${escapeHtml(error.message)}</section>`; });
