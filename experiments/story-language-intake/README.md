# Offline story language intake prototype

This isolated experiment creates **7,925 distinct locale directories** in a local review ZIP: one author-selected locale has the exact original source file, and the other **7,924** have an actual `placeholder.json` with the English status **Translation in progress**. The ZIP includes a separate manifest. A placeholder is not a translation or a reader edition, does not claim a language model supports it, and does not trigger any translation work. The ten current reader/UI languages are unchanged.

## Catalog and licensing

The pinned list derives from the official [IANA Language Subtag Registry](https://www.iana.org/assignments/language-subtag-registry/language-subtag-registry), File-Date **2026-11-30**, raw SHA-256 `8e63b8727190f7cf5749eab38213958292d08d81da84efadf252ad2186aad113`. See the [IANA/IETF protocol-registry licensing notice](https://www.iana.org/help/licensing-terms). The [catalog](catalog.json) stores only identifiers, source provenance and the selection rule; it omits descriptions and other registry text. It includes active, atomic primary-language subtags, both individual and macrolanguage where registered. It excludes deprecated, collection, special and private-use entries. The reader already uses `zh-CN`, included as an explicit exception alongside `zh`. It does **not** enumerate BCP 47 script/region/variant permutations or claim to cover every community name, unregistered language or dialect. This is a versioned finite prototype, not a count of localizations.

## Run without uploading or opening a preview

```sh
python3 experiments/story-language-intake/review_archive.py --source draft.txt --locale ku --output review.zip
python3 -m unittest discover -s experiments/story-language-intake -p 'test_*.py'
```

The output sits under `not-for-reader/`. The tool takes the exact prepared UTF-8 source bytes, including byte-order mark/newlines if present; it stores the story body once, never in placeholders. It allocates a stable opaque `HCU-DRAFT-…` identifier and one linked original-author reference that are repeated across locale files. Exporting again from the prior local ZIP via `--allocate-from review.zip` reuses that identity only if the source-locale string and original bytes match. A new filename is required; the prior archive is never overwritten. A draft identifier is not reserved in the active story registry.

Original authorship is deliberately `pending_verified_identity`; the prototype never assumes a name, login, creator account, license, registry ID or permission. The shared source digest supports later exact verification. A real intake would bind the original source to the verified creator once and preserve that credit under the canonical ID; translators and reviewers are separate. That authenticated intake is not installed. No network, external model, GitHub submission, reader registration, story publishing, or automatic approval is performed. This experimental path is not consumed by the reader build.

## Observed local benchmark

An isolated cloud terminal run using a 94,500-byte synthetic source produced a 3,494,381-byte ZIP with 7,926 entries, including the manifest; generation plus full CRC scan took about 2.942 s with 9,038,206 peak Python-traced bytes. This single run is not a mobile/browser performance or accessibility claim. Tests also verify every pending record’s status and common provenance, exact source bytes, full CRC, duplicate-free member paths, rejection of invalid language paths/nontext and reproducible repacking.
