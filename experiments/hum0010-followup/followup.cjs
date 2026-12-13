"use strict";
const crypto = require("node:crypto");
const {compare} = require("../hum0010-benefit/compare.js");
const metrics = ["access", "wait_hours", "unpaid_hours", "offered_pay", "privacy_choice", "person_confirmed"];
const copy = x => JSON.parse(JSON.stringify(x));
function fail(code) { throw new Error(code); }
function exact(obj, keys, code) {
  if (!obj || typeof obj !== "object" || Array.isArray(obj) ||
      Object.keys(obj).length !== keys.length || keys.some(k => !Object.hasOwn(obj, k))) fail(code);
}
function text(x) { return typeof x === "string" && /^[a-z0-9_-]{1,80}$/.test(x); }
function blobSha(raw) {
  const b = Buffer.from(raw, "utf8");
  return crypto.createHash("sha1").update("blob " + b.length + "\0").update(b).digest("hex");
}
function replay(sceneText, ledger) {
  exact(ledger, ["schema", "data_kind", "scene_blob_sha", "plan_id", "events"], "invalid_ledger");
  if (ledger.schema !== "hcu-participant-followup.v1" || ledger.data_kind !== "synthetic_fiction") fail("not_a_synthetic_fixture");
  if (blobSha(sceneText) !== ledger.scene_blob_sha) fail("scene_changed");
  const scene = JSON.parse(sceneText);
  if (scene.data_kind !== "synthetic_fiction") fail("not_a_synthetic_scene");
  const original = scene.plans.find(p => p.id === ledger.plan_id);
  if (!original) fail("unknown_plan");
  if (!Array.isArray(ledger.events)) fail("invalid_events");
  let plan = copy(original);
  const beforeReport = compare(scene.baseline, plan), history = [], seen = new Set();
  for (const event of ledger.events) {
    exact(event, ["id", "expected_revision", "person_id", "source", "kind", "changes"], "invalid_event");
    if (!text(event.id) || seen.has(event.id)) fail("duplicate_or_invalid_event");
    if (event.expected_revision !== history.length) fail("stale_revision");
    const person = plan.people.find(p => p.id === event.person_id);
    if (!person) fail("unknown_person");
    exact(event.source, ["kind", "reference"], "invalid_source");
    // A declared source is provenance within a fixture, never identity verification.
    if (event.source.kind !== "simulated_participant" || !text(event.source.reference)) fail("participant_response_required");
    if (!["response", "no_response"].includes(event.kind) || !Array.isArray(event.changes)) fail("invalid_response");
    if ((event.kind === "no_response") !== (event.changes.length === 0)) fail("invalid_response");
    const candidate = copy(plan), target = candidate.people.find(p => p.id === event.person_id), fields = new Set();
    for (const change of event.changes) {
      exact(change, ["field", "expected_before", "value"], "invalid_change");
      if (!metrics.includes(change.field) || fields.has(change.field)) fail("invalid_or_duplicate_field");
      fields.add(change.field);
      if (!Object.is(person[change.field], change.expected_before)) fail("stale_value");
      if (Object.is(change.value, change.expected_before)) fail("no_change");
      target[change.field] = change.value;
    }
    const report = compare(scene.baseline, candidate); // Validate values before accepting this event.
    history.push({revision: history.length + 1, event: copy(event), report});
    seen.add(event.id);
    plan = candidate;
  }
  return {
    data_kind: "synthetic_fiction", revision: history.length, plan,
    before: beforeReport, after: compare(scene.baseline, plan), history,
    authority: "human_review_required",
    identity_assurance: "none_simulation_only",
    writes_observer_journey: false
  };
}
module.exports = {replay, blobSha};
if (require.main === module) {
  const fs = require("node:fs"), path = require("node:path");
  const sceneText = fs.readFileSync(path.join(__dirname, "../hum0010-benefit/scene.json"), "utf8");
  const fixture = JSON.parse(fs.readFileSync(path.join(__dirname, "response.json"), "utf8"));
  console.log(JSON.stringify(replay(sceneText, fixture), null, 2));
}
