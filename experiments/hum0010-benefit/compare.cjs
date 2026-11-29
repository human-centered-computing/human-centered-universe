"use strict";
const numeric=["wait_hours","unpaid_hours","offered_pay"];
const boolean=["access","privacy_choice","person_confirmed"];
const known=x=>x!==null;
function validate(plan){
  if(!Number.isFinite(plan.reviewer_minutes)||plan.reviewer_minutes<0) throw Error("invalid_reviewer_time");
  if(!Array.isArray(plan.people)||!plan.people.length) throw Error("missing_people");
  const ids=new Set();
  for(const p of plan.people){
    if(typeof p.id!=="string"||!p.id||ids.has(p.id)) throw Error("invalid_person_id");
    ids.add(p.id);
    for(const key of numeric) if(p[key]!==null&&(typeof p[key]!=="number"||!Number.isFinite(p[key])||p[key]<0)) throw Error("invalid_metric:"+key);
    for(const key of boolean) if(p[key]!==null&&typeof p[key]!=="boolean") throw Error("invalid_flag:"+key);
  }
}
function compare(baseline,plan){
  validate(baseline);validate(plan);
  const before=new Map(baseline.people.map(p=>[p.id,p]));
  if(before.size!==plan.people.length||plan.people.some(p=>!before.has(p.id))) throw Error("population_mismatch");
  const rows=plan.people.map(after=>{
    const prior=before.get(after.id),delta={},unknown=[],concerns=[];
    for(const key of numeric){
      delta[key]=known(prior[key])&&known(after[key])?after[key]-prior[key]:null;
      if(delta[key]===null) unknown.push(key);
    }
    for(const key of boolean) if(!known(prior[key])||!known(after[key])) unknown.push(key);
    if(after.access!==true) concerns.push(after.access===false?"still_excluded":"access_unknown");
    if(prior.access===true&&after.access===false) concerns.push("access_lost");
    if(delta.wait_hours>0) concerns.push("longer_wait");
    if(delta.unpaid_hours>0) concerns.push("unpaid_work_increased");
    if(delta.offered_pay!==null&&delta.offered_pay<0) concerns.push("pay_reduced");
    if(after.privacy_choice===false) concerns.push("privacy_choice_missing");
    if(after.person_confirmed!==true) concerns.push("affected_person_followup_required");
    return {id:after.id,before:{...prior},after:{...after},delta,unknown,concerns};
  });
  return {plan_id:plan.id,reviewer_minutes_delta:plan.reviewer_minutes-baseline.reviewer_minutes,
    people:rows,followup_ids:rows.filter(r=>r.unknown.length||r.concerns.length).map(r=>r.id),
    overall_benefit_score:null,decision:"human_review_required",evidence_kind:"synthetic_comparison_not_causal_evidence"};
}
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
