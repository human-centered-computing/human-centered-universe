"""Offline proof of HCU's one-source, actual per-language review archive."""
from argparse import ArgumentParser
from hashlib import sha256
from io import BytesIO
from pathlib import Path
import json
import re
from uuid import UUID, uuid4
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

CATALOG = Path(__file__).with_name("catalog.json")
HCU_READER_CODES = {"en", "tr", "de", "ar", "ku", "es", "ja", "zh-CN", "fr", "ru"}
ROOT = "not-for-reader"
SOURCE_LIMIT = 400_003  # no more than 100,000 Unicode scalars plus a UTF-8 BOM
ID_PATTERN = re.compile(r"HCU-DRAFT-[0-9a-f]{32}\Z")


def load_catalog(path=CATALOG):
    registry = json.loads(path.read_text(encoding="utf-8"))
    codes = registry["codes"]
    if (
        not codes or len(codes) != len({code.casefold() for code in codes})
        or not HCU_READER_CODES <= set(codes)
        or not all(re.fullmatch(r"[a-z]{2,8}", code) or code == "zh-CN" for code in codes)
        or codes != sorted(codes, key=str.lower)
    ):
        raise ValueError("Invalid or ambiguous language identifiers")
    return registry


def archive_info(filename):
    info = ZipInfo(f"{ROOT}/{filename}")
    info.compress_type = ZIP_DEFLATED
    info.external_attr = 0o100644 << 16
    return info


def file_json(value):
    return (json.dumps(value, ensure_ascii=False, sort_keys=True, indent=2) + "\n").encode("utf-8")


def allocate_story_ref():
    return "HCU-DRAFT-" + uuid4().hex


def review_archive(source, source_locale, story_ref=None, *, catalog=None):
    """Return ZIP bytes and a stable local review ID. Does not authenticate or write files."""
    if not isinstance(source, bytes) or not source or len(source) > SOURCE_LIMIT:
        raise ValueError("Choose a non-empty, bounded UTF-8 source")
    body = source.decode("utf-8-sig", errors="strict")
    if not body.strip() or len(body) > 100_000 or re.search(r"[\x00-\x08\x0b\x0c\x0e-\x1f]", body):
        raise ValueError("Choose 1–100,000 text characters, with no binary controls")
    registry = catalog if catalog is not None else load_catalog()
    codes = registry["codes"]
    if source_locale not in codes:
        raise ValueError("The author-selected source locale must match a catalog identifier")
    story_ref = allocate_story_ref() if story_ref is None else story_ref
    if not isinstance(story_ref, str) or not ID_PATTERN.fullmatch(story_ref):
        raise ValueError("Review ID must use the HCU-DRAFT UUID format")
    opaque = UUID(hex=story_ref.removeprefix("HCU-DRAFT-"))
    if opaque.version != 4:
        raise ValueError("Review ID must use a version 4 UUID")
    source_sha = sha256(source).hexdigest()
    shared = {
        "story_ref": story_ref,
        "author_ref": f"{story_ref}:original-author",
        "source_locale": source_locale,
        "source_sha256": source_sha,
        "visibility": "local_review_not_for_publication",
        "original_author_identity_status": "pending_verified_identity",
    }
    manifest = {
        "format": "hcu-language-intake-prototype-v1",
        **shared,
        "catalog_id": registry["catalog_id"],
        "registry_file_date": registry["registry_file_date"],
        "registry_sha256": registry["registry_sha256"],
        "source_path": f"locales/{source_locale}/source.txt",
        "content_language_count": len(codes),
        "pending_translation_count": len(codes) - 1,
        "canonical_story_id": None,
        "verified_original_author": None,
        "submission_status": "not_submitted",
        "translator_credit_policy": "Separate from original authorship; no person is credited before verified contribution.",
    }
    archive = BytesIO()
    with ZipFile(archive, "w") as z:
        z.writestr(archive_info("manifest.json"), file_json(manifest))
        for code in codes:
            if code == source_locale:
                z.writestr(archive_info(f"locales/{code}/source.txt"), source)
                continue
            record = {
                **shared,
                "locale": code,
                "status": "translation_pending",
                "message": "Translation in progress",
                "translator_refs": [],
            }
            z.writestr(archive_info(f"locales/{code}/placeholder.json"), file_json(record))
    return archive.getvalue(), manifest


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, required=True, help="exact local UTF-8 story text; nothing will be sent")
    parser.add_argument("--locale", required=True, help="author-selected catalog identifier")
    parser.add_argument("--output", type=Path, required=True, help="new local ZIP path; existing files are never overwritten")
    parser.add_argument("--allocate-from", type=Path, help="prior local ZIP; reuse its exact identity only if source bytes and locale match")
    args = parser.parse_args()
    try:
        with args.source.open("rb") as f:
            source = f.read(SOURCE_LIMIT + 1)
        prior = None
        if args.allocate_from is not None:
            with ZipFile(args.allocate_from) as previous:
                info = previous.getinfo(f"{ROOT}/manifest.json")
                if info.file_size > 16_000:
                    raise ValueError("Prior manifest exceeds the size limit")
                prior = json.loads(previous.read(info))
            if (
                prior.get("format") != "hcu-language-intake-prototype-v1"
                or prior.get("source_locale") != args.locale
                or prior.get("source_sha256") != sha256(source).hexdigest()
            ):
                raise ValueError("Re-export must keep the prior original's exact bytes and source locale")
        data, manifest = review_archive(source, args.locale, None if prior is None else prior["story_ref"])
        with args.output.open("xb") as out:
            out.write(data)
    except (OSError, ValueError, KeyError) as err:
        parser.exit(2, f"Review archive not created: {err}\n")
    print(
        f'Local review ZIP: {manifest["story_ref"]}, '
        f'{manifest["content_language_count"]} languages, '
        f'{manifest["pending_translation_count"]} pending; not submitted or published.'
    )


if __name__ == "__main__":
    main()
