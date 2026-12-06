"""Central HCC project inventory and curated story associations."""
import json
from pathlib import Path
import re

CATALOG_PATH = Path("universe/project-catalog.json")
LANGUAGES = {"en", "tr", "de", "ar"}
PRIVATE_SUFFIX = {
    "en": "Private repository; access required.",
    "tr": "Özel depo; erişim yetkisi gerekir.",
    "de": "Privates Repository; Zugriff erforderlich.",
    "ar": "مستودع خاص؛ يتطلب صلاحية وصول.",
}

def load_catalog(root, story_ids=None):
    data = json.loads((Path(root) / CATALOG_PATH).read_text(encoding="utf-8"))
    if data.get("schema") != "hcu-project-catalog.v1":
        raise ValueError("unsupported project catalogue schema")
    projects = {}
    for p in data["projects"]:
        pid = p["id"]
        if not re.fullmatch(r"[A-Za-z0-9._-]+", pid) or pid in {".", ".."} or pid in projects:
            raise ValueError(f"invalid or duplicate project ID: {pid}")
        if p["github_url"] != f"https://github.com/human-centered-computing/{pid}":
            raise ValueError(f"invalid catalogue URL: {pid}")
        if not p["name"].strip() or p["visibility"] not in {"public", "private"}:
            raise ValueError(f"invalid catalogue name or visibility: {pid}")
        desc = p["description"]
        if set(desc) != LANGUAGES or any(not isinstance(v, str) or not v.strip() for v in desc.values()):
            raise ValueError(f"missing catalogue translations: {pid}")
        projects[pid] = p
    associations = data["story_projects"]
    if story_ids is not None:
        missing = set(story_ids) - set(associations)
        unknown = set(associations) - set(story_ids)
        if missing or unknown:
            raise ValueError(f"catalogue story coverage: missing={sorted(missing)}, unknown={sorted(unknown)}")
    for sid, ids in associations.items():
        if not isinstance(ids, list) or not ids or len(set(ids)) != len(ids):
            raise ValueError(f"invalid or duplicate project associations: {sid}")
        for pid in ids:
            if pid not in projects or projects[pid].get("exclude_from_stories"):
                raise ValueError(f"unknown or excluded project: {sid}/{pid}")
    return projects, associations

def story_projects(meta, catalog):
    """Keep authored links; append catalogue associations without duplicate URLs."""
    projects, associations = catalog
    excluded = {p["github_url"].lower() for p in projects.values() if p.get("exclude_from_stories")}
    result = [p for p in (meta.get("projects") or [])
              if p["github_url"].rstrip("/").lower() not in excluded]
    seen = {p["github_url"].rstrip("/").lower() for p in result}
    for pid in associations.get(meta["id"], []):
        row = projects[pid]
        url = row["github_url"]
        if url.lower() in seen:
            continue
        desc = dict(row["description"])
        if row["visibility"] == "private":
            desc = {lang: text + " " + PRIVATE_SUFFIX[lang] for lang, text in desc.items()}
        result.append({"name": row["name"], "github_url": url, "description": desc})
        seen.add(url.lower())
    return result
