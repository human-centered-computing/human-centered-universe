"""Verify curated catalogue coverage and reader link resolution."""
import json
from pathlib import Path
import unittest

from project_catalog import load_catalog, story_projects, LANGUAGES

ROOT = Path(__file__).resolve().parents[1]

class ProjectCatalogueTests(unittest.TestCase):
    def test_catalogue_covers_all_stories(self):
        metadata = [json.loads(p.read_text(encoding="utf-8"))
                    for p in (ROOT / "stories").rglob("meta.json")]
        catalog = load_catalog(ROOT, {m["id"] for m in metadata})
        for meta in metadata:
            resolved = story_projects(meta, catalog)
            self.assertTrue(resolved, meta["id"])
            urls = [p["github_url"].rstrip("/").lower() for p in resolved]
            self.assertEqual(len(urls), len(set(urls)), meta["id"])
            self.assertFalse(any(url.endswith("/pii-shield") for url in urls))
        project_map, associations = catalog
        self.assertTrue({"nextcontribution", "nextledger", "nextshield"} <= set(associations["WRK-0001"]))
        new = story_projects({"id": "HUM-0005"}, catalog)
        for p in new:
            self.assertEqual(set(p["description"]), LANGUAGES)
            if project_map[p["github_url"].split("/")[-1]]["visibility"] == "private":
                self.assertIn("access required", p["description"]["en"])

    def test_existing_link_is_retained(self):
        catalog = load_catalog(ROOT)
        authored = {"name": "Custom name",
                    "github_url": "https://github.com/human-centered-computing/human-centered-universe",
                    "description": {"en": "Story-specific link."}}
        resolved = story_projects({"id": "BRG-0002", "projects": [authored]}, catalog)
        self.assertEqual(resolved, [authored])

if __name__ == "__main__":
    unittest.main()
