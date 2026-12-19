"""Validate one in-record contribution byline per story and protect creator credit on PRs."""
from argparse import ArgumentParser
import hashlib
import json
from pathlib import Path
import re
from subprocess import check_output

ROOT = Path(__file__).resolve().parents[1]
REGISTRY = "stories/authorship.json"
HEX40 = re.compile(r"[a-f0-9]{40}\Z")


def blob_id(path):
    data = path.read_bytes()
    return hashlib.sha1(f"blob {len(data)}\0".encode() + data).hexdigest()


def repo_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def git(*args):
    return check_output(["git", "-C", str(ROOT), *args], text=True, encoding="utf-8")


def legacy_creator(meta, path, registry, revision):
    story_id = meta["id"]
    from_registry = story_id in registry
    raw = registry[story_id].get("authors", []) if from_registry else meta.get("authors", [])
    people = [
        {**p, "name": "Murat DELEN" if p.get("github", "").lower() == "muratdelen" else p.get("name")}
        for p in raw
    ]
    return {
        "state": "preserved_repository_credit" if people else "historical_identity_unknown",
        "people": people,
        "provenance": {
            "kind": "repository_registry" if from_registry else "story_metadata",
            "path": REGISTRY if from_registry else path,
            "revision": revision,
        },
    }


def expected_edition(meta, locale, actual_blob):
    source = locale == meta["source_language"]
    old = meta.get("translations", {}).get(locale, {})
    result = {
        "kind": "declared_source" if source else "translated_edition",
        "git_blob": actual_blob,
        "edition_status": old.get("status"),
    }
    if old.get("source_language"):
        result["recorded_source_locale"] = old["source_language"]
    if not source:
        result["translation_approval"] = {
            "state": "legacy_review_recorded_not_bound" if old.get("human_reviewed") is True else "not_recorded"
        }
    return result


def validate_record(meta, present, path):
    rec = meta.get("contribution")
    if not isinstance(rec, dict):
        return [f"{path}: missing contribution record"]
    if set(rec) != {"schema", "story_id", "creator", "declared_source_locale", "editions"}:
        return [f"{path}: unexpected contribution fields"]
    if rec["schema"] != 1 or rec["story_id"] != meta.get("id") or rec["declared_source_locale"] != meta.get("source_language"):
        return [f"{path}: contribution schema/ID/source mismatch"]
    problems = []
    creator = rec["creator"]
    allowed = {"preserved_repository_credit", "historical_identity_unknown", "pending_verified_identity"}
    if not isinstance(creator, dict) or set(creator) != {"state", "people", "provenance"} or creator["state"] not in allowed:
        problems.append(f"{path}: creator record invalid or verification not enabled")
    else:
        people, evidence = creator["people"], creator["provenance"]
        if not isinstance(people, list) or bool(people) != (creator["state"] == "preserved_repository_credit"):
            problems.append(f"{path}: creator people/status mismatch")
        elif creator["state"] == "pending_verified_identity" and evidence is not None:
            problems.append(f"{path}: pending creator has claimed evidence")
        elif creator["state"] != "pending_verified_identity" and (
            not isinstance(evidence, dict) or evidence.get("kind") not in {"repository_registry", "story_metadata"}
            or not HEX40.fullmatch(str(evidence.get("revision"))) or not isinstance(evidence.get("path"), str)
        ):
            problems.append(f"{path}: missing historical credit provenance")
    expected = {locale: expected_edition(meta, locale, digest) for locale, digest in present.items()}
    if rec["declared_source_locale"] not in present:
        problems.append(f"{path}: declared source file does not exist")
    if rec["editions"] != expected:
        problems.append(f"{path}: contribution editions do not match actual bytes/public metadata or claim unverified approval")
    return problems


def compare_creator(path, today, old, old_path, registry, base):
    creator = today["contribution"]["creator"]
    if old is None:
        if creator != {"state": "pending_verified_identity", "people": [], "provenance": None}:
            return [f"{path}: a PR author/committer does not verify original creator identity"]
        if today.get("status") in {"canon", "core"}:
            return [f"{path}: new public story requires verified creator intake; no verifier is configured"]
        return []
    prev = old.get("contribution", {}).get("creator")
    expected = prev if prev is not None else legacy_creator(old, old_path, registry, base)
    if creator != expected:
        return [f"{path}: creator credit/provenance changed; ordinary PRs cannot change first credit"]
    return []


def inventory(base=None):
    result = {}
    if base:
        paths = [p for p in git("ls-tree", "-r", "--name-only", base, "stories").splitlines() if p.startswith("stories/") and p.endswith("/meta.json")]
        for p in paths:
            info = json.loads(git("show", f"{base}:{p}"))
            if info["id"] in result:
                raise ValueError("duplicate story ID in comparison tree")
            result[info["id"]] = (p, info)
    else:
        for p in sorted((ROOT / "stories").rglob("meta.json")):
            info = repo_json(p)
            if info["id"] in result:
                raise ValueError("duplicate story ID")
            result[info["id"]] = (p.relative_to(ROOT).as_posix(), info)
    return result


def main():
    p = ArgumentParser(description=__doc__)
    p.add_argument("--base", help="trusted pull-request base commit SHA, provided by GitHub Actions")
    args = p.parse_args()
    base = args.base or None
    if base and not HEX40.fullmatch(base):
        p.error("expected the exact base Git commit SHA")
    today = inventory()
    previous = inventory(base) if base else {}
    old_registry = json.loads(git("show", f"{base}:{REGISTRY}"))["stories"] if base else {}
    issues = []
    editions = 0
    for id_, (path, meta) in today.items():
        current = {f.stem: blob_id(f) for f in (ROOT / path).parent.joinpath("content").glob("*.md")}
        editions += len(current)
        errors = validate_record(meta, current, path)
        if base and not errors:
            old_path, old = previous.get(id_, (None, None))
            errors += compare_creator(path, meta, old, old_path, old_registry, base)
        issues.extend(errors)
    if base:
        removed = set(previous) - set(today)
        issues.extend(f"{id_}: ordinary PRs cannot remove a registered story contribution" for id_ in sorted(removed))
    if issues:
        p.exit(1, "\n".join(issues) + "\n")
    print(f"Story contribution records verified: {len(today)} stories; {editions} present editions.")


if __name__ == "__main__":
    main()
