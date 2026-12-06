"""Resolve reviewed NextAgora topic associations without private network access."""
import json
from pathlib import Path
import re

CATALOG_PATH = Path("universe/agora-story-links.json")
LANGUAGES = {"en", "tr", "de", "ar"}
SOURCE_TYPES = {"discussion", "idea", "research", "article"}
ROOT_URL = "https://github.com/human-centered-computing/nextagora/blob/main/"

def load_agora_catalog(root, story_ids=None):
    data = json.loads((Path(root) / CATALOG_PATH).read_text(encoding="utf-8"))
    if data.get("schema") != "nextagora-story-links.v1" or data.get("source_repository") != "human-centered-computing/nextagora":
        raise ValueError("invalid Agora catalogue schema")
    topics = {}
    for topic in data["topics"]:
        tid = topic["id"]
        if not re.fullmatch(r"[a-z][a-z0-9-]*", tid) or tid in topics:
            raise ValueError(f"invalid or repeated Agora topic: {tid}")
        for field in ("title", "description"):
            value = topic[field]
            if set(value) != LANGUAGES or any(not isinstance(v, str) or not v.strip() for v in value.values()):
                raise ValueError(f"missing Agora topic translation: {tid}/{field}")
        sources = topic["sources"]
        if "discussion" not in sources or not set(sources) <= SOURCE_TYPES:
            raise ValueError(f"invalid Agora sources: {tid}")
        for kind, localized in sources.items():
            if "en" not in localized or not set(localized) <= LANGUAGES:
                raise ValueError(f"missing Agora source: {tid}/{kind}")
            for path in localized.values():
                if not re.fullmatch(r"Next(?:Discussion|Ideas|Research|Article)/(?:[A-Za-z0-9_-]+/)*[A-Za-z0-9_.-]+\.md(?:#[a-z0-9-]+)?", path):
                    raise ValueError(f"invalid Agora source path: {path}")
        topics[tid] = topic
    associations = data["story_topics"]
    if story_ids is not None and set(associations) - set(story_ids):
        raise ValueError("Agora catalogue references an unknown story")
    for sid, entries in associations.items():
        if not isinstance(entries, list) or not entries:
            raise ValueError(f"invalid Agora associations: {sid}")
        seen = set()
        for entry in entries:
            tid = entry["topic"]
            if tid not in topics or tid in seen or entry["relation"] not in {"documented", "thematic"}:
                raise ValueError(f"invalid Agora association: {sid}/{tid}")
            seen.add(tid)
    return topics, associations

def story_agora_topics(story_id, catalog):
    topics, associations = catalog
    result = []
    for entry in associations.get(story_id, []):
        topic = topics[entry["topic"]]
        result.append({"id": topic["id"], "title": topic["title"],
                       "description": topic["description"], "relation": entry["relation"],
                       "sources": {kind: {lang: ROOT_URL + path for lang, path in localized.items()}
                                   for kind, localized in topic["sources"].items()}})
    return result
