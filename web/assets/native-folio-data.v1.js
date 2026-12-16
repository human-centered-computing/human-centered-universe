/* Pure adapter: one exact story and language, no HTML execution or silent fallback. */
(() => {
  const STORY_ID=/^[A-Z]{3}-[0-9]{4}$/;
  function coverAuthor(authors) {
    const names=(Array.isArray(authors)?authors:[])
      .filter(author=>typeof author?.github==="string"&&author.github.trim()&&Array.isArray(author.roles)&&author.roles.includes("original-author"))
      .map(author=>author.github.trim().toLowerCase()==="muratdelen"?"Murat DELEN":
        typeof author.name==="string"?author.name.trim():"")
      .filter(Boolean);
    return [...new Set(names)].join(", ");
  }
  function storySourceUrl(path, revision, id, locale) {
    if (!STORY_ID.test(id) || typeof locale!=="string" || !/^[a-z]{2}(?:-[A-Z]{2})?$/.test(locale) ||
        typeof revision!=="string" || !/^[0-9a-f]{40}$/.test(revision) || typeof path!=="string") return undefined;
    const parts=path.split("/");
    if (parts.length!==5 || parts[0]!=="stories" || !/^[a-z0-9][a-z0-9_-]*$/.test(parts[1]) ||
        parts[2]!==id || parts[3]!=="content" || parts[4]!==locale+".md") return undefined;
    return "https://github.com/human-centered-computing/human-centered-universe/blob/"+revision+"/"+parts.map(encodeURIComponent).join("/");
  }
  function select(registry, id, locale) {
    if (!STORY_ID.test(id) || !registry.active_reader_languages?.includes(locale)) return null;
    const story=registry.stories?.find(item=>item.id===id);
    const text=story?.content?.[locale];
    if (typeof text!=="string" || !text.trim()) return null;
    const titleMatch=text.match(/^#\s+([^\n]+)\r?\n/);
    if (!titleMatch) return null;
    const title=titleMatch[1].trim();
    const blocks=text.slice(titleMatch[0].length).trim().split(/\n\s*\n/);
    if (!blocks.some(leaf=>leaf.trim())) return null;
    const localized=story.localized?.[locale] || {};
    const links=(story.links||[]).filter(row=>STORY_ID.test(row.target)).map(row=>({
      target:row.target,label:registry.stories.find(item=>item.id===row.target)?.localized?.[locale]?.title||row.target,
      available:registry.stories.some(item=>item.id===row.target&&typeof item.content?.[locale]==="string"&&item.content[locale].trim()),
      type:row.type,note:localized.link_notes?.[row.target]||""
    }));
    const artName=typeof story.book_opening_art==="string" ? story.book_opening_art.split('/').at(-1) : "";
    const safeArtName=/^(?:threshold\.svg|[A-Za-z0-9_-]+-book-illustration\.(?:png|webp))$/.test(artName);
    const artPath=safeArtName && story.book_opening_art==="./assets/images/stories/"+id+"/"+artName
      ? story.book_opening_art : undefined;
    const layers=story.choice_epistemic_layers||{};
    const notes=Object.entries(layers.notes||{}).filter(([,value])=>typeof value[locale]==="string")
      .map(([key,value])=>[layers.labels?.[locale]?.[key]||key,value[locale]]);
    const safeUrl=value=>typeof value==="string"&&/^https:\/\//i.test(value);
    const sources=(layers.sources||[]).filter(item=>safeUrl(item.uri));
    const projects=(story.projects||[]).filter(item=>safeUrl(item.github_url)).map(item=>({
      name:item.name,url:item.github_url,description:item.description?.[locale]||""
    }));
    return {
      id, locale, title, pages:[blocks], artPath, authors:story.authors,
      sourcePath:story.content_source_paths?.[locale], sourceRevision:registry.build_version,
      status:story.translations?.[locale]?.status,
      choices:[], notes, sources, incoming:[], editorial_echoes:[], links, projects,
      provenance:story.source_language,
    };
  }
  window.HCUNativeFolioData={select,coverAuthor,storySourceUrl};
})();
