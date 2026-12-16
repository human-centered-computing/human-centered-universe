(() => {
  "use strict";
  const requested=new URLSearchParams(location.search);
  const next=new URLSearchParams();
  const lang=requested.get("lang");
  if (["en","tr","de","ar","ku","es","ja","zh-CN","fr","ru"].includes(lang))next.set("lang",lang);
  const story=requested.get("story")??requested.get("context");
  if (/^[A-Z]{3}-[0-9]{4}$/.test(story||""))next.set("story",story);
  location.replace("./write-story.html"+(next.size?"?"+next:""));
})();
