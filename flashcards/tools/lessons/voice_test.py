import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import voice


class VoiceDraft(unittest.TestCase):
    def test_never_rebuild_full_book_or_order_unbounded_batch(self):
        with tempfile.TemporaryDirectory() as d, patch.object(voice.m, "render") as paid:
            file = Path(d) / "takes.json"
            for n in (0, 7):
                file.write_text(json.dumps({"en": {"word"+str(i): ["word", ""] for i in range(n)}, "stories": {}}))
                with self.assertRaises(ValueError):
                    voice.order(Path(d))
            paid.assert_not_called()

    def test_pause_and_chosen_speaker(self):
        with tempfile.TemporaryDirectory() as d:
            (Path(d) / "takes.json").write_text(json.dumps({"en": {"snail": ["word", ""]},
                "stories": {k: ["blank", ""] for k in ["The … is slow!", "A … has a shell!", "Watch the little …!"]}}))
            script = voice.order(Path(d))
            self.assertEqual(script["en"]["snail"]["voice_setting"]["voice_id"], "Sweet_Girl")
            self.assertIn("<#0.62#>", script["stories"]["The … is slow!"]["text"])
            self.assertEqual(script["stories"]["Watch the little …!"]["text"], "Watch the little!")

    def test_review_flags_spoken_answer_and_still_checks_gaps(self):
        import numpy as np
        gap = np.concatenate([np.ones(8000)*.2, np.zeros(8000), np.ones(8000)*.2])
        self.assertFalse(voice.flag("A … is red!", "A IS RED.", gap))
        self.assertTrue(voice.flag("A … is red!", "A FOX IS RED", gap))
        self.assertTrue(voice.flag("A … is red!", "A IS RED", np.ones(16000)*.2))


if __name__ == "__main__":
    unittest.main()
