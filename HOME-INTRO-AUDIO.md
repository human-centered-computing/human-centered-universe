# Home entrance narration (static-only)

This module is for the new **home entrance copy**, not any First Vibration story or animation. It does not use device voices, browser speech, live synthesis, a provider, or autoplay. With no approved recording for the exact selected language and copy, it shows a localized unavailable status. No audio is included in this change.

## Mounting in the home view

Load `./assets/home-narration-manifest.v1.js` and `./assets/home-narration.v1.js` before the app script at the home entry. Include an empty wrapper inside **only** the home entrance and mount after rendering it:

```js
window.HCUHomeNarration?.mount({
  root: document.querySelector("[data-home-narration]"),
  locale: state.locale,
  text: title + "\n\n" + approvedEntranceParagraphs.join("\n\n")
});
```

Call `window.HCUHomeNarration?.destroy()` **before** the app replaces the current view or re-renders after a locale or route change. This closes the old source, resets position, and invalidates in-flight verification/play. Mounting itself also disposes any previous instance. Do not pass an English fallback paragraph as another selected locale's source. For a view that displays fallback copy or lacks its full approved localized text, pass an empty text for this control. Keep non-narrative controls, decorative labels and unrelated content outside the narrated text array.

## Approve and add an exact audio recording

1. Freeze the explicitly approved localized entrance text and Git commit. A human author's approved `author_reading` may use natural variations in delivery and omit the page heading; it is a companion recording, not a verbatim transcript. The page text digest still binds it to that page revision. The exact spoken string is headline, two LF characters, and the exact description (its paragraph breaks are kept); hash its UTF-8 bytes without a final newline. Narrate that text only.
2. Verify the engine/voice model's actual model card, rights and conditions (not just the voices repository's generic license), check spoken quality with a suitably fluent human and independently confirm the text and language. Retain the voice model, voice revision, render recipe and the review decision with the artifact. Draft audio does not become approved by being generated.
3. Add exactly one reviewed MP3 per recorded language as `web/assets/audio/home-intro/<locale>.mp3`. The filename uses the exact supported locale, including `zh-CN`. Add only actually approved records to the manifest `recordings`, with `locale`, `status: "approved_static"`, the 40-hex `copy_revision`, exact `text_sha256` and exact `audio_sha256`. The browser recomputes the copy digest before enabling playback. Repository validation checks the artifact's digest; runtime does not separately download a second copy to verify audio bytes.
4. Run `node scripts/test_home_narration.cjs`. Verify the rendered home route manually using a separately authorized deployment or preview. Confirm the right language start, stop, replay and stop-on-navigation. Story narration workflows generate audio from story files; they do not record this home entrance. Do not dispatch them for this feature.

The existing [HCU Piper configuration](config/tts-voices.json) enables English, Turkish, German, Spanish and French among the ten target locales (also Italian, not in this home set). The [current Piper registry](https://huggingface.co/rhasspy/piper-voices/blob/main/voices.json) additionally lists Arabic, Kurmancî, Japanese, simplified-Chinese and Russian candidates, including `ku_TR-berfin_renas-medium`. Candidate availability is not approval, license clearance or validated pronunciation. The Kurmancî model card specifies noncommercial CC BY-NC 4.0; the repository Turkish voice declaration also identifies a noncommercial dataset. Verify other model cards before using anything, and don't assume commercial permissions from a no-fee local engine. [eSpeak NG](https://github.com/espeak-ng/espeak-ng/blob/master/docs/languages.md) is an alternative local synthesis engine with a documented [Kurmancî voice](https://github.com/espeak-ng/espeak-ng/blob/master/docs/languages/ira/ku.md), not a browser fallback or a quality-verified recording.

## Turkish author reading

`tr` is the author's edited voice performance of the introduction, with original piano accompaniment, no page-turn sound, and no synthetic speech. The source digest points to the associated page, not an assertion of word-for-word identity. The published asset is the approved finished mix only. Other locale previews and raw takes are not stored here.
