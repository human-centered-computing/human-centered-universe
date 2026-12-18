import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const source = fs.readFileSync(new URL("../web/assets/first-vibration-intro.v1.js", import.meta.url), "utf8");

function classList() {
  const values = new Set();
  return {
    add: value => values.add(value),
    remove: value => values.delete(value),
    toggle: (value, force) => force ? values.add(value) : values.delete(value),
    contains: value => values.has(value)
  };
}

function control(dataset = {}) {
  const listeners = {};
  return {
    dataset,
    classList: classList(),
    disabled: false,
    hidden: false,
    textContent: "",
    setAttribute() {},
    addEventListener(type, listener) { listeners[type] = listener; },
    click() { listeners.click?.(); },
    focus() {}
  };
}

function runIntro(storage, search = "") {
  const choices = Object.fromEntries(["HUMAN", "LIGHT", "DARK"].map(center => [center, control({ introCenter: center })]));
  const preview = control();
  preview.hidden = true;
  const status = control();
  const confirm = control();
  const skip = control();
  const intro = {
    dataset: {},
    className: "",
    classList: classList(),
    innerHTML: "",
    setAttribute() {},
    remove() {},
    querySelectorAll(selector) {
      if (selector === "[data-intro-center]") return Object.values(choices);
      if (selector === "button:not([disabled])") return [...Object.values(choices), confirm, skip].filter(item => !item.disabled);
      return [];
    },
    querySelector(selector) {
      return {
        ".intro-preview": preview,
        ".intro-preview-status": status,
        ".intro-confirm": confirm,
        ".intro-skip": skip
      }[selector] || null;
    }
  };
  const localStorage = {
    getItem(key) { return storage.has(key) ? storage.get(key) : null; },
    setItem(key, value) { storage.set(key, String(value)); },
    removeItem(key) { storage.delete(key); }
  };
  const location = {
    href: `https://example.test/?story=BRG-0002${search}`,
    search: `?story=BRG-0002${search}`,
    replace() {}
  };
  const document = {
    readyState: "complete",
    body: { classList: classList(), appendChild() {} },
    createElement() { return intro; },
    getElementById(id) { return id === "first-vibration-intro" ? intro : null; },
    addEventListener() {},
    removeEventListener() {},
    activeElement: null
  };
  vm.runInNewContext(source, {
    document,
    localStorage,
    location,
    URL,
    URLSearchParams,
    console,
    setTimeout: callback => { callback(); return 1; }
  });
  return { choices, preview, status, confirm, markup: intro.innerHTML };
}

const storage = new Map();
const first = runIntro(storage);
first.choices.HUMAN.click();

assert.equal(storage.has("hcu.observerRaw"), false, "Preview must not write observer state");
assert.equal(first.preview.hidden, false, "Choice must reveal the preview");
const previewTotal = [...first.status.textContent.matchAll(/(\d+)%/g)].slice(-3).reduce((sum, match) => sum + Number(match[1]), 0);
assert.equal(previewTotal, 100, "Projected HUMAN/LIGHT/DARK profile must sum to 100");

first.confirm.click();
assert.deepEqual(JSON.parse(storage.get("hcu.observerRaw")), { HUMAN: 36, LIGHT: 33, DARK: 33 });
assert.equal(JSON.parse(storage.get("hcu.choiceLog")).length, 1);
assert.equal(JSON.parse(storage.get("hcu.choiceLog"))[0].source, "first_vibration_intro_v2");

const rawAfterFirstChoice = storage.get("hcu.observerRaw");
const replay = runIntro(storage, "&intro=1");
replay.choices.LIGHT.click();
replay.confirm.click();

assert.equal(storage.get("hcu.observerRaw"), rawAfterFirstChoice, "Re-entering the intro must not add center weight twice");
assert.equal(JSON.parse(storage.get("hcu.choiceLog")).length, 1, "Re-entering the intro must not duplicate the choice log");

console.log("OK: First Vibration preview, 100-point normalization and idempotent choice recording verified.");

const dial=[...first.markup.matchAll(/data-dial-hour="(\d+)" transform="rotate\((\d+) 100 100\)"/g)];
assert.deepEqual(dial.map(match=>Number(match[1])),[12,1,2,3,4,5,6,7,8,9,10,11]);
assert.deepEqual(dial.map(match=>Number(match[2])),Array.from({length:12},(_,i)=>i*30));

const displayLabels = {
  tr: ["Aydınlık Merkez", "Karanlık Merkez", "İnsan Merkezi"],
  en: ["Light Center", "Dark Center", "Human Center"],
  ku: ["Navenda Ronahiyê", "Navenda Tarîtiyê", "Navenda Mirov"],
  ar: ["مركز النور", "مركز الظلام", "مركز الإنسان"],
};
for (const [lang, expected] of Object.entries(displayLabels)) {
  const view = runIntro(new Map(), "&intro=1&lang=" + lang);
  const found = [...view.markup.matchAll(/data-origin-center="(?:LIGHT|DARK|HUMAN)"><strong>([^<]+)/g)].map(m => m[1]);
  assert.deepEqual(found, expected, lang);
  assert.doesNotMatch(view.markup, /Göbekli|Xerawreşk|Girê Miraza/i, lang);
}
assert.doesNotMatch(source, /Göbekli|Xerawreşk|Girê Miraza/i, "Changing language after starting must not reintroduce a site name");
console.log("OK: localized center names replace site names in the animation.");

const fullscreenHelpers = source.slice(source.indexOf("  function activeIntroFullscreen"),source.indexOf("  function closeIntro"));
const nativeDoc = {fullscreenEnabled:true,fullscreenElement:null,exitFullscreen(){this.fullscreenElement=null;}};
let requests=0;
const root={classList:classList(),requestFullscreen(){requests++;nativeDoc.fullscreenElement=this;return Promise.resolve();}};
const {enter,exit}=vm.runInNewContext(fullscreenHelpers+"\n({enter:requestIntroFullscreen,exit:exitIntroFullscreen})",{document:nativeDoc});
enter(root);enter(root);
assert.equal(requests,1);assert.equal(nativeDoc.fullscreenElement,root);
exit(root);assert.equal(nativeDoc.fullscreenElement,null);
nativeDoc.fullscreenElement={elsewhere:true};exit(root);assert.equal(nativeDoc.fullscreenElement.elsewhere,true);
nativeDoc.fullscreenElement=null;nativeDoc.fullscreenEnabled=false;enter(root);assert.equal(requests,1);
nativeDoc.fullscreenEnabled=true;enter({classList:classList(),requestFullscreen(){return Promise.reject(new Error("Denied"));}});
await new Promise(resolve=>setImmediate(resolve));
assert.equal(nativeDoc.fullscreenElement,null);
assert.match(source,/film\.hidden=false;\s*requestIntroFullscreen\(intro\);/);
console.log("First Vibration: fullscreen Start, denial fallback and owned exit verified.");
