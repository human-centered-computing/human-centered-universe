"use strict";
const {compare}=require("./compare.js");
module.exports={compare};
if(require.main===module){
  const fs=require("node:fs"),path=require("node:path");
  const scene=require("./scene.json");
  const root=path.resolve(__dirname,"../..");
  const meta=JSON.parse(fs.readFileSync(path.join(root,"stories/human/HUM-0010/meta.json"),"utf8"));
  const engine=require("../../web/assets/observer-engine.v2.js");
  console.log(scene.opening.tr);
  console.log(JSON.stringify({data_kind:scene.data_kind,units:scene.units,
    comparisons:scene.plans.map(p=>compare(scene.baseline,p)),
    observer_previews:meta.observer_choices.map(c=>({key:c.key,label:c.labels.tr,profile:engine.normalize(engine.add(engine.BASELINE,c.effects))})),
    note:"Yalnız kurgu verisi. Plan seçilmedi; gerçek fayda kanıtlanmadı; gözlemci kaydı yazılmadı."},null,2));
}
