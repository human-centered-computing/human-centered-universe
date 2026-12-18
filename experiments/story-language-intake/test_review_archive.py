import io
import json
import unittest
from hashlib import sha256
from zipfile import ZipFile

from review_archive import ROOT, load_catalog, review_archive

DRAFT_ID = "HCU-DRAFT-f9ab17d981124bf591f15f633b562fb2"
SOURCE = b"\xef\xbb\xbf" + "DUMMY ONLY. Çîrok.\r\n".encode()


class InitialReviewArchive(unittest.TestCase):
    def test_full_catalog(self):
        c = load_catalog()
        self.assertEqual(len(c["codes"]), 7925)
        self.assertEqual(c["registry_file_date"], "2026-11-30")
        self.assertNotIn("und", c["codes"])
        self.assertNotIn("qaa", c["codes"])
        payload, manifest = review_archive(SOURCE, "ku", DRAFT_ID, catalog=c)
        self.assertEqual(manifest["source_sha256"], sha256(SOURCE).hexdigest())
        self.assertEqual(manifest["story_ref"], DRAFT_ID)
        self.assertIsNone(manifest["canonical_story_id"])
        self.assertIsNone(manifest["verified_original_author"])
        self.assertEqual(manifest["content_language_count"], 7925)
        self.assertEqual(manifest["pending_translation_count"], 7924)
        self.assertEqual(manifest["submission_status"], "not_submitted")
        with ZipFile(io.BytesIO(payload)) as z:
            self.assertIsNone(z.testzip())
            self.assertEqual(len(z.namelist()), len(set(z.namelist())))
            self.assertEqual(len(z.namelist()), 7926)
            self.assertEqual([x for x in z.namelist() if x.endswith("/source.txt")], [f"{ROOT}/locales/ku/source.txt"])
            self.assertFalse(any(name.startswith("stories/") or name.startswith("web/") for name in z.namelist()))
            self.assertEqual(z.read(f"{ROOT}/locales/ku/source.txt"), SOURCE)
            self.assertEqual(json.loads(z.read(f"{ROOT}/manifest.json")), manifest)
            for code in c["codes"]:
                if code == "ku":
                    continue
                f = json.loads(z.read(f"{ROOT}/locales/{code}/placeholder.json"))
                self.assertEqual(f["locale"], code)
                self.assertEqual(f["status"], "translation_pending")
                self.assertEqual(f["message"], "Translation in progress")
                self.assertEqual(f["author_ref"], manifest["author_ref"])
                self.assertEqual(f["story_ref"], manifest["story_ref"])
                self.assertEqual(f["original_author_identity_status"], "pending_verified_identity")
                self.assertEqual(f["visibility"], "local_review_not_for_publication")
                self.assertEqual(f["source_sha256"], manifest["source_sha256"])
                self.assertEqual(f["source_locale"], "ku")
                self.assertEqual(f["translator_refs"], [])
                self.assertNotIn("body", f)
                self.assertNotIn("author_name", f)

    def test_changed_source_status_and_invalid_paths(self):
        for b, locale in ((b"\xff", "tr"), (b" A\x00B ", "tr"), (b"  ", "tr"), (b"a"*100001, "tr"), (SOURCE, "../tr"), (SOURCE, "zh-cn")):
            with self.subTest(locale=locale):
                with self.assertRaises(ValueError):
                    review_archive(b, locale, DRAFT_ID)
        for invalid in ("../../story", "BRG-0002", "HCU-DRAFT-"+"0"*32, ""):
            with self.subTest(id=invalid):
                with self.assertRaises(ValueError):
                    review_archive(SOURCE, "tr", invalid)

    def test_exact_repack_and_choice(self):
        first, m = review_archive(SOURCE, "zh-CN", DRAFT_ID)
        second, _ = review_archive(SOURCE, "zh-CN", m["story_ref"])
        self.assertEqual(first, second)
        self.assertEqual(m["source_path"], "locales/zh-CN/source.txt")
        self.assertEqual(m["author_ref"], DRAFT_ID+":original-author")
        _, other = review_archive(SOURCE, "zh-CN")
        self.assertNotEqual(other["story_ref"], m["story_ref"])


if __name__ == "__main__":
    unittest.main()
