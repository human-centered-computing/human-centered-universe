"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path");
const {replay, blobSha} = require("./followup.cjs");
const sceneText = fs.readFileSync(path.join(__dirname, "../hum0010-benefit/scene.json"), "utf8");
const scene = JSON.parse(sceneText), fixture = require("./response.json");
const clone = x => JSON.parse(JSON.stringify(x));
const run = x => replay(sceneText, x);
test("source pin rejects drift, including changes outside the selected plan", () => {
  assert.equal(blobSha(sceneText), fixture.scene_blob_sha);
  assert.throws(() => replay(sceneText + " ", fixture), /scene_changed/);
});
test("no response preserves unknown pay and does not imply confirmation", () => {
  const f = clone(fixture); f.events = f.events.slice(0,1);
  const r = run(f), person = r.after.people.find(p => p.id === "participant_b");
  assert.equal(person.after.offered_pay, null);
  assert.equal(person.after.person_confirmed, false);
  assert.ok(r.after.followup_ids.includes("participant_b"));
  assert.deepEqual(r.before, r.after);
});
test("response updates only declared values; confirmation is not plan approval", () => {
  const f = clone(fixture); f.events = f.events.slice(0,2);
  const r = run(f), p = r.after.people.find(p => p.id === "participant_b");
  assert.equal(p.after.offered_pay, 120);
  assert.equal(p.delta.offered_pay, 20);
  assert.equal(p.after.person_confirmed, true);
  assert.equal(r.authority, "human_review_required");
  assert.equal(r.after.decision, "human_review_required");
  assert.equal(r.after.overall_benefit_score, null);
});
test("correction reopens uncertainty and keeps the earlier report in history", () => {
  const r = run(fixture);
  assert.equal(r.history[1].report.people[1].after.offered_pay, 120);
  assert.equal(r.after.people[1].after.offered_pay, null);
  assert.equal(r.after.people[1].delta.offered_pay, null);
  assert.ok(r.after.followup_ids.includes("participant_b"));
  assert.equal(r.revision, 3);
});
test("a metric response cannot silently confirm the person or conceal a privacy objection", () => {
  const f = clone(fixture); f.events = f.events.slice(0,2);
  f.events[1].changes = [f.events[1].changes[0], {field:"privacy_choice", expected_before:true, value:false}];
  const r = run(f), p = r.after.people.find(p => p.id === "participant_b");
  assert.equal(p.after.person_confirmed, false);
  assert.ok(p.concerns.includes("privacy_choice_missing"));
  assert.ok(p.concerns.includes("affected_person_followup_required"));
});
test("replaying is deterministic and never mutates source or event inputs", () => {
  const f = clone(fixture), before = JSON.stringify(f), r = run(f);
  assert.deepEqual(run(f), r);
  assert.equal(JSON.stringify(f), before);
  assert.deepEqual(JSON.parse(sceneText), scene);
  r.history[1].event.changes[0].value = 999;
  assert.equal(f.events[1].changes[0].value, 120);
});
test("duplicate events, stale revisions and stale field values are rejected", () => {
  for (const mutate of [
    f => {f.events[2].id = f.events[1].id;},
    f => {f.events[1].expected_revision = 0;},
    f => {f.events[2].changes[0].expected_before = 119;}
  ]) {const f = clone(fixture); mutate(f); assert.throws(() => run(f));}
});
test("AI output cannot stand in for the simulated participant response", () => {
  const f = clone(fixture); f.events[1].source.kind = "ai_reviewer";
  assert.throws(() => run(f), /participant_response_required/);
  assert.equal(run(fixture).identity_assurance, "none_simulation_only");
});
test("unknown people, plans, duplicated fields and unrecognized fields fail closed", () => {
  for (const mutate of [
    f => {f.plan_id = "other";},
    f => {f.events[1].person_id = "missing";},
    f => {f.events[1].changes.push(clone(f.events[1].changes[0]));},
    f => {f.events[1].changes[0].field = "__proto__";},
    f => {f.events[1].extra = true;}
  ]) {const f = clone(fixture); mutate(f); assert.throws(() => run(f));}
});
test("invalid metric values cannot enter the comparison through a response", () => {
  for (const value of [-1, "120", NaN, Infinity, undefined, true]) {
    const f = clone(fixture); f.events[1].changes[0].value = value;
    assert.throws(() => run(f));
  }
  const f = clone(fixture); f.events[1].changes[1].value = "yes";
  assert.throws(() => run(f));
});
test("empty responses and data carried by silence are rejected", () => {
  const a = clone(fixture); a.events[1].changes = [];
  assert.throws(() => run(a), /invalid_response/);
  const b = clone(fixture); b.events[0].changes = clone(b.events[1].changes);
  assert.throws(() => run(b), /invalid_response/);
});
test("only selected participant changes; original metrics and center choices stay intact", () => {
  const result = run(fixture);
  assert.deepEqual(result.plan.people[0], scene.plans[1].people[0]);
  assert.equal(result.plan.reviewer_minutes, 30);
  assert.equal(result.writes_observer_journey, false);
  assert.equal(result.after.evidence_kind, "synthetic_comparison_not_causal_evidence");
  const meta = require("../../stories/human/HUM-0010/meta.json");
  const engine = require("../../web/assets/observer-engine.v2.js");
  assert.deepEqual(meta.observer_choices.map(c => c.key), [
    "hear_the_unrecorded_person", "test_the_reviewer", "trace_the_unexplained_connection"
  ]);
  for (const c of meta.observer_choices) {
    const profile = engine.normalize(engine.add(engine.BASELINE, c.effects));
    assert.deepEqual(Object.keys(profile).sort(), ["DARK", "HUMAN", "LIGHT"]);
    assert.equal(Object.values(profile).reduce((a,b) => a+b, 0), 100);
  }
  assert.equal(scene.spatial_brief.pillars, 12);
  assert.equal(Object.keys(scene.epistemic_layers).length, 6);
});
