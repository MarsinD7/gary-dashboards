"""Offline regression tests for MiniMax request selection and resumable generation."""
from pathlib import Path
import os
import tempfile
import unittest
from unittest.mock import patch

import mandarin as m


class MandarinTest(unittest.TestCase):
    def test_partition(self):
        script = m.plan()
        old_files, old = m.read_index(m.audio.ASSETS / m.INDEX)
        files, keep = m.preserve()
        for key, (i, *bounds) in keep.items():
            j, *previous = old[key]
            self.assertEqual((files[i], bounds), (old_files[j], previous))
        zh = {key for lines in script.values() for key in lines}
        self.assertEqual(zh, set(old) - set(keep))
        self.assertEqual(set(script), set(m.GROUPS))
        self.assertIn("clock", keep)
        self.assertIn("Look at my rocket!", keep)
        self.assertIn("fx-duck", keep)
        self.assertIn("闪电风暴！", zh)
        self.assertIn("星空", zh)

    def test_reading(self):
        script = m.plan()
        for lines in script.values():
            for key, body in lines.items():
                self.assertNotIn("…", body["text"])
                self.assertEqual(key.count("……"), body["text"].count("<#0.48#>"))
                self.assertEqual(body["model"], "speech-2.8-hd")
                self.assertEqual(body["voice_setting"]["voice_id"], m.VOICE)
        self.assertEqual(script["zh"]["石"]["pronunciation_dict"]["tone"], ["石/(shi2)"])
        self.assertEqual(script["zh"]["石"]["voice_setting"]["emotion"], "neutral")
        self.assertEqual(script["quest"]["闪电风暴！"]["voice_setting"]["emotion"], "happy")
        with self.assertRaises(ValueError):
            m.request_for("en", "clock", "word")

    def test_retakes(self):
        script = {k: v for lines in m.plan().values() for k, v in lines.items()}
        for key, (phrase, py) in m.RETAKES.items():
            self.assertIn(phrase, key)
            self.assertEqual(len(phrase), len(py.split()))
            self.assertLessEqual(script[key]["voice_setting"]["speed"], .90)
            if "……" in key:
                self.assertIn("。<#0.48#>", script[key]["text"])
        self.assertEqual(script["星空"]["voice_setting"]["speed"], .90)

    def test_limit_before_generation(self):
        with patch.dict(os.environ, {"GITHUB_EVENT_NAME": "push"}), \
                patch.object(Path, "read_text", return_value='{"max_new": 27}'):
            m.check_order(27, 642)
            with self.assertRaisesRegex(RuntimeError, "Too many uncached"):
                m.check_order(552, 10923)
        with self.assertRaisesRegex(RuntimeError, "increased size"):
            m.check_order(10, 12001)

    def test_resume_without_resynthesizing(self):
        lines = {s: m.request_for("zh", s, "word") for s in ("星空", "火车")}
        with tempfile.TemporaryDirectory() as d, patch.dict(os.environ, {"MINIMAX_API_KEY": "test"}):
            cache = Path(d)
            with patch.object(m, "synthesize", side_effect=[b"saved", RuntimeError("interrupted")]), \
                    patch.object(m.time, "sleep"):
                with self.assertRaisesRegex(RuntimeError, "interrupted"):
                    m.render({"zh": lines}, cache, "cn")
            os.environ["MINIMAX_API_KEY"] = "test"
            with patch.object(m, "synthesize", return_value=b"saved") as synth:
                m.render({"zh": lines}, cache, "cn")
                m.render({"zh": lines}, cache, "cn")
                synth.assert_called_once_with("cn", "test", lines["火车"])
                self.assertEqual(len(list(cache.glob("*.wav"))), 2)

    def test_bad_key_no_request(self):
        with tempfile.TemporaryDirectory() as d, patch.dict(os.environ, {"MINIMAX_API_KEY": ""}), \
                patch.object(m, "synthesize") as synth:
            with self.assertRaisesRegex(RuntimeError, "MINIMAX_API_KEY"):
                m.render(m.plan(), Path(d), "cn")
            synth.assert_not_called()


if __name__ == "__main__":
    unittest.main()
