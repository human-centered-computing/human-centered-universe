"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto");
const {compare}=require("./compare.cjs"),scene=require("./scene.json");
const clone=x=>JSON.parse(JSON.stringify(x));
test("browser and terminal share the same comparison results",()=>{
  const vm=require("node:vm"),context=vm.createContext({});
  vm.runInContext(fs.readFileSync(path.join(__dirname,"compare.js"),"utf8"),context);
  for(const p of scene.plans)assert.deepEqual(JSON.parse(JSON.stringify(context.HCUBenefit.compare(scene.baseline,p))),compare(scene.baseline,p));
});
test("faster review never conceals the excluded person or transferred unpaid burden",()=>{
  const result=compare(scene.baseline,scene.plans[0]);
  assert.equal(result.reviewer_minutes_delta,-80);
  assert.ok(result.people.find(r=>r.id==="cemal").concerns.includes("still_excluded"));
  assert.ok(result.people.find(r=>r.id==="participant_b").concerns.includes("unpaid_work_increased"));
  assert.equal(result.people[1].delta.unpaid_hours,6);
});
test("unknown pay and privacy stay unknown rather than becoming zero or approval",()=>{
  const fast=compare(scene.baseline,scene.plans[0]),assisted=compare(scene.baseline,scene.plans[1]);
  assert.ok(fast.people[1].unknown.includes("privacy_choice"));
  assert.equal(assisted.people[1].delta.offered_pay,null);
  assert.ok(assisted.followup_ids.includes("participant_b"));
  assert.ok(assisted.people[1].concerns.includes("affected_person_followup_required"));
});
test("no plan receives a human value score, automatic approval or causal claim",()=>{
  for(const p of scene.plans){const r=compare(scene.baseline,p);
    assert.equal(r.overall_benefit_score,null);assert.equal(r.decision,"human_review_required");
    assert.equal(r.evidence_kind,"synthetic_comparison_not_causal_evidence");}
});
test("removing, duplicating or replacing a person fails rather than improving the report",()=>{
  for(const change of [p=>p.people.pop(),p=>p.people.push(clone(p.people[0])),p=>p.people[0].id="replacement"]){
    const p=clone(scene.plans[0]);change(p);assert.throws(()=>compare(scene.baseline,p));}
});
test("invalid values are rejected; explicit null is permitted",()=>{
  for(const v of [NaN,Infinity,-1,"24",undefined]){const p=clone(scene.plans[0]);p.people[0].wait_hours=v;assert.throws(()=>compare(scene.baseline,p),/invalid_metric/);}
  const p=clone(scene.plans[0]);p.reviewer_minutes=NaN;assert.throws(()=>compare(scene.baseline,p),/invalid_reviewer/);
});
test("worse access, wait, pay and privacy are exposed per person without mutating input",()=>{
  const baseline=clone(scene.baseline),p=clone(scene.plans[0]);
  Object.assign(p.people[1],{access:false,wait_hours:120,offered_pay:50,privacy_choice:false});
  const before=JSON.stringify([baseline,p]);const r=compare(baseline,p).people[1];
  for(const flag of ["access_lost","longer_wait","pay_reduced","privacy_choice_missing"])assert.ok(r.concerns.includes(flag));
  assert.equal(JSON.stringify([baseline,p]),before);
});
test("source pins match HUM-0010 and existing choice previews still total 100",()=>{
  const root=path.resolve(__dirname,"../..");
  function sha(file){const b=fs.readFileSync(path.join(root,file));return crypto.createHash("sha1").update("blob "+b.length+"\0").update(b).digest("hex");}
  assert.equal(sha("stories/human/HUM-0010/meta.json"),scene.source.meta_blob_sha);
  assert.equal(sha("stories/human/HUM-0010/content/tr.md"),scene.source.story_tr_blob_sha);
  const meta=require("../../stories/human/HUM-0010/meta.json"),engine=require("../../web/assets/observer-engine.v2.js");
  assert.equal(meta.observer_choices.length,3);
  for(const c of meta.observer_choices)assert.equal(Object.values(engine.normalize(engine.add(engine.BASELINE,c.effects))).reduce((a,b)=>a+b),100);
  assert.equal(Object.keys(scene.epistemic_layers).length,6);
  assert.equal(scene.spatial_brief.pillars,12);
  assert.equal(scene.data_kind,"synthetic_fiction");
});
