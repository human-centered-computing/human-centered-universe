(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.HCUObserverEngine = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const CENTERS = ["HUMAN", "LIGHT", "DARK"];
  const BASELINE = Object.freeze({ HUMAN: 34, LIGHT: 33, DARK: 33 });
  const MODEL_VERSION = 2;

  function raw(value) {
    return Object.fromEntries(CENTERS.map(center => [center, Math.max(0, Number(value?.[center] || 0))]));
  }

  function add(a, b) {
    const left = raw(a); const right = raw(b);
    return Object.fromEntries(CENTERS.map(center => [center, left[center] + right[center]]));
  }

  function equal(a, b) {
    const left = raw(a); const right = raw(b);
    return CENTERS.every(center => left[center] === right[center]);
  }

  function normalize(value) {
    const values = raw(value);
    const total = CENTERS.reduce((sum, center) => sum + values[center], 0);
    if (!total) return { ...BASELINE };
    const exact = Object.fromEntries(CENTERS.map(center => [center, values[center] / total * 100]));
    const result = Object.fromEntries(CENTERS.map(center => [center, Math.floor(exact[center])]));
    let remaining = 100 - CENTERS.reduce((sum, center) => sum + result[center], 0);
    [...CENTERS]
      .sort((a, b) => (exact[b] - result[b]) - (exact[a] - result[a]) || CENTERS.indexOf(a) - CENTERS.indexOf(b))
      .slice(0, remaining)
      .forEach(center => result[center]++);
    return result;
  }

  function isObserverChoice(entry) {
    return Boolean(entry) && !String(entry.source || "").startsWith("first_vibration_intro");
  }

  function totalChoiceEffects(choiceLog = []) {
    return choiceLog
      .filter(isObserverChoice)
      .reduce((total, entry) => add(total, entry.effects), { HUMAN: 0, LIGHT: 0, DARK: 0 });
  }

  function migrateObserverRaw(storedRaw, choiceLog = [], storedVersion = 0) {
    if (!storedRaw) return { value: add(BASELINE, totalChoiceEffects(choiceLog)), migrated: true, reason: "reconstructed_from_log" };
    const value = raw(storedRaw);
    if (Number(storedVersion) >= MODEL_VERSION) return { value, migrated: false, reason: "current_model" };
    const effects = totalChoiceEffects(choiceLog);
    if (equal(value, effects)) return { value: add(BASELINE, value), migrated: true, reason: "legacy_without_baseline" };
    if (equal(value, add(BASELINE, effects))) return { value, migrated: true, reason: "baseline_already_present" };
    return { value, migrated: false, reason: "preserved_unknown_state" };
  }

  function isStoryChoice(entry, storyId) {
    return entry?.story_id === storyId && isObserverChoice(entry);
  }

  function storyChoice(choiceLog = [], storyId) {
    return [...choiceLog].reverse().find(entry => isStoryChoice(entry, storyId)) || null;
  }

  function observerTrajectory(choiceLog = [], currentRaw = null) {
    let running = { ...BASELINE };
    const points = [{
      index: 0,
      kind: "baseline",
      story_id: null,
      key: "baseline",
      source: "observer_baseline_v2",
      chosen_at: null,
      effects: { HUMAN: 0, LIGHT: 0, DARK: 0 },
      raw: { ...running },
      profile: normalize(running)
    }];

    choiceLog.filter(isObserverChoice).forEach(entry => {
      const effects = raw(entry.effects);
      running = add(running, effects);
      points.push({
        index: points.length,
        kind: "choice",
        story_id: entry.story_id || null,
        key: entry.key || null,
        source: entry.source || null,
        chosen_at: entry.chosen_at || null,
        effects,
        raw: { ...running },
        profile: normalize(running)
      });
    });

    if (currentRaw) {
      const current = raw(currentRaw);
      if (!equal(current, running)) {
        points.push({
          index: points.length,
          kind: "current",
          story_id: null,
          key: "current_state",
          source: "preserved_observer_state",
          chosen_at: null,
          effects: null,
          raw: current,
          profile: normalize(current)
        });
      }
    }
    return points;
  }

  function distance(a, b) {
    const left = normalize(a); const right = normalize(b);
    return Math.sqrt(CENTERS.reduce((sum, center) => sum + (left[center] - right[center]) ** 2, 0));
  }

  function primaryCenter(story) {
    if (CENTERS.includes(story?.primary_center)) return story.primary_center;
    const weights = normalize(story?.center_weights);
    return [...CENTERS].sort((a, b) => weights[b] - weights[a] || CENTERS.indexOf(a) - CENTERS.indexOf(b))[0];
  }

  function rankRecommendations({ stories = [], currentId, readIds = [], profile = BASELINE, path = [] }) {
    const read = new Set(readIds);
    const byId = new Map(stories.map(story => [story.id, story]));
    const current = byId.get(currentId);
    const linkedIds = new Set((current?.links || []).map(link => link.target));
    const recentCenters = path.slice(-3).map(id => byId.get(id)).filter(Boolean).map(primaryCenter);
    return stories
      .filter(story => story.id !== currentId && !read.has(story.id))
      .map(story => {
        const center = primaryCenter(story);
        const profileDistance = distance(profile, story.center_weights);
        const linked = linkedIds.has(story.id);
        const repeatCount = recentCenters.filter(recent => recent === center).length;
        const diversityPenalty = repeatCount * 4;
        const linkBonus = linked ? 8 : 0;
        return { story, profileDistance, linked, diversityPenalty, score: profileDistance + diversityPenalty - linkBonus };
      })
      .sort((a, b) => a.score - b.score || a.profileDistance - b.profileDistance || (a.story.observation_order ?? 9999) - (b.story.observation_order ?? 9999));
  }

  function importFailure(reason) {
    return { ok: false, reason };
  }

  function validatedCenterMap(value, maximum = 1000000000) {
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    const result = {};
    for (const center of CENTERS) {
      const number = value[center];
      if (typeof number !== "number" || !Number.isFinite(number) || number < 0 || number > maximum) return null;
      result[center] = number;
    }
    return result;
  }

  function validatedString(value, maximum, required = false) {
    if (value === null || value === undefined || value === "") return required ? null : "";
    if (typeof value !== "string" || value.length > maximum) return null;
    return value;
  }

  function validatedIdList(value, maximumEntries, unique = false) {
    if (!Array.isArray(value) || value.length > maximumEntries) return null;
    const result = [];
    const seen = new Set();
    for (const item of value) {
      const id = validatedString(item, 200, true);
      if (id === null) return null;
      if (!unique || !seen.has(id)) result.push(id);
      seen.add(id);
    }
    return result;
  }

  function validateJourneyImport(payload) {
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) return importFailure("invalid_payload");
    if (payload.schema !== "hcu-observer-journey") return importFailure("invalid_schema");

    const version = Number(payload.version);
    if (!Number.isInteger(version) || ![2, 3].includes(version)) return importFailure("unsupported_version");

    const modelVersion = Number(payload.observer_model_version ?? MODEL_VERSION);
    if (!Number.isInteger(modelVersion) || modelVersion < 1 || modelVersion > MODEL_VERSION) return importFailure("unsupported_model");

    if (!Array.isArray(payload.choices) || payload.choices.length > 5000) return importFailure("invalid_choices");
    const choices = [];
    for (const entry of payload.choices) {
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) return importFailure("invalid_choice");
      const storyId = validatedString(entry.story_id, 200, true);
      const key = validatedString(entry.key, 200, true);
      const label = validatedString(entry.label, 2000);
      const source = validatedString(entry.source, 200);
      const chosenAt = validatedString(entry.chosen_at, 80);
      const effects = validatedCenterMap(entry.effects, 1000000);
      if (storyId === null || key === null || label === null || source === null || chosenAt === null || !effects) return importFailure("invalid_choice");
      choices.push({ story_id: storyId, key, label, effects, source, chosen_at: chosenAt || null });
    }

    const readStoryIds = validatedIdList(payload.read_story_ids, 10000, true);
    const quantumPath = validatedIdList(payload.quantum_path, 10000, false);
    if (!readStoryIds || !quantumPath) return importFailure("invalid_collections");

    const observerRaw = validatedCenterMap(payload.observer_raw);
    const suppliedProfile = validatedCenterMap(payload.observer_profile, 100);
    if (!observerRaw) return importFailure("invalid_observer_raw");
    if (!suppliedProfile) return importFailure("invalid_observer_profile");

    const observerProfile = normalize(observerRaw);
    if (!equal(suppliedProfile, observerProfile)) return importFailure("observer_profile_mismatch");
    if (CENTERS.reduce((sum, center) => sum + observerProfile[center], 0) !== 100) return importFailure("observer_profile_total");

    if (version === 3) {
      if (!Array.isArray(payload.observer_trajectory) || !payload.observer_trajectory.length || payload.observer_trajectory.length > 5001) return importFailure("invalid_trajectory");
      const finalRaw = validatedCenterMap(payload.observer_trajectory[payload.observer_trajectory.length - 1]?.raw);
      if (!finalRaw || !equal(finalRaw, observerRaw)) return importFailure("trajectory_mismatch");
    }

    const reconstructedRaw = add(BASELINE, totalChoiceEffects(choices));
    return {
      ok: true,
      value: {
        schema: "hcu-observer-journey",
        version,
        observer_model_version: MODEL_VERSION,
        observerRaw,
        observerProfile,
        readStoryIds,
        quantumPath,
        choices,
        stateSource: equal(reconstructedRaw, observerRaw) ? "choice_log" : "preserved_snapshot"
      }
    };
  }

  const ORIGIN_KEYS = ["hcu.observerRaw", "hcu.choiceLog", "hcu.readIds", "hcu.observerModelVersion"];

  // Read/migrate in memory only. A preview never moves, saves or marks a page read.
  function originChoiceSnapshot(storage) {
    try {
      const stored = ORIGIN_KEYS.map(key => storage.getItem(key));
      const observer = stored[0] === null ? null : JSON.parse(stored[0]);
      const log = stored[1] === null ? [] : JSON.parse(stored[1]);
      const readIds = stored[2] === null ? [] : JSON.parse(stored[2]);
      const version = stored[3] === null ? 0 : Number(stored[3]);
      const centerMap = value => value && typeof value === "object" && CENTERS.every(k => Number.isFinite(value[k]) && value[k] >= 0);
      if ((observer !== null && !centerMap(observer)) ||
          !Array.isArray(log) || log.some(item => !item || typeof item !== "object" || Array.isArray(item) ||
            (item.effects != null && !centerMap(item.effects))) ||
          !Array.isArray(readIds) || readIds.some(id => typeof id !== "string") ||
          !Number.isInteger(version) || version < 0 || version > MODEL_VERSION) return {ok:false, reason:"invalid"};
      const observerRaw = migrateObserverRaw(observer,log,version).value;
      return {ok:true, stored, observerRaw, log, readIds, recorded:storyChoice(log,"BRG-0002")};
    } catch(_) { return {ok:false, reason:"storage"}; }
  }

  async function commitOriginChoice(storage, choice, expectedRaw, locks) {
    const work = () => {
      const state = originChoiceSnapshot(storage);
      if (!state.ok) return state;
      if (state.recorded) return {ok:false,reason:"duplicate",state};
      if (!expectedRaw || !equal(expectedRaw,state.observerRaw)) return {ok:false,reason:"changed",state};
      if (!choice || typeof choice.key !== "string" || !/^[a-z0-9_]{1,80}$/i.test(choice.key) ||
          typeof choice.label !== "string" || !choice.label.trim() ||
          !CENTERS.every(k => Number.isFinite(choice.effects?.[k]) && choice.effects[k] >= 0 && choice.effects[k] <= 100))
        return {ok:false,reason:"invalid"};
      const effects = Object.fromEntries(CENTERS.map(k=>[k,choice.effects[k]]));
      const next = {
        observerRaw: add(state.observerRaw,effects),
        log: [...state.log,{story_id:"BRG-0002",key:choice.key,label:choice.label,effects,source:"story_observer_choice_v2",chosen_at:new Date().toISOString()}],
        readIds: [...new Set([...state.readIds,"BRG-0002"])]
      };
      const serialized = [JSON.stringify(next.observerRaw),JSON.stringify(next.log),JSON.stringify(next.readIds),String(MODEL_VERSION)];
      let written = 0;
      try {
        for (; written < ORIGIN_KEYS.length; written++) storage.setItem(ORIGIN_KEYS[written],serialized[written]);
      } catch(_) {
        for (let index=written-1; index>=0; index--) {
          try { if(state.stored[index]===null) storage.removeItem(ORIGIN_KEYS[index]); else storage.setItem(ORIGIN_KEYS[index],state.stored[index]); } catch(_) {}
        }
        return {ok:false,reason:"storage"};
      }
      return {ok:true,state:next};
    };
    try {
      if(locks && typeof locks.request==="function") return await locks.request("hcu.origin-observer-choice",work);
      return work();
    } catch(_) { return {ok:false,reason:"storage"}; }
  }

  return { CENTERS, BASELINE, MODEL_VERSION, raw, add, equal, normalize, totalChoiceEffects, migrateObserverRaw, storyChoice, observerTrajectory, distance, rankRecommendations, validateJourneyImport, originChoiceSnapshot, commitOriginChoice };
});
