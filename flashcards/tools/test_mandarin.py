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
        spoken = {key for lines in script.values() for key in lines}
        self.assertEqual(spoken, set(old) - set(keep))
        self.assertEqual(set(script), set(m.GROUPS))
        self.assertIn("clock", spoken)
        self.assertIn("Look at my rocket!", spoken)
        self.assertEqual(len(keep), 6)
        self.assertTrue(all(k.startswith("fx-") for k in keep))
        self.assertIn("fx-duck", keep)
        self.assertIn("闪电风暴！", spoken)
        self.assertIn("星空", spoken)

    def test_expansion_preserves_published_packs(self):
        with tempfile.TemporaryDirectory() as d:
            pending = Path(d) / "english-next.json"
            pending.write_text('{"en": {}, "stories": {}}')
            self.assertEqual(m.recording_plan(pending), (m.plan(), False))
            pending.write_text('{"en": {"clock": ["word", ""]}, "stories": {}}')
            with self.assertRaisesRegex(ValueError, "Duplicate"):
                m.recording_plan(pending)
            pending.write_text('{"en":{"honey":["word",""]},"stories":{"The bee makes …!":["blank",""]}}')
            script, append = m.recording_plan(pending)
        self.assertTrue(append)
        self.assertEqual([len(script[g]) for g in m.EN_GROUPS], [1, 1])
        _, cues = m.read_index(m.audio.ASSETS / m.INDEX)
        for group, lines in script.items():
            for text, body in lines.items():
                self.assertNotIn(text, cues)
                self.assertEqual(body["voice_setting"]["voice_id"], m.EN_VOICE)
                self.assertEqual(text.count("…"), int(group == "stories"))
                self.assertNotIn("…", body["text"])
                self.assertEqual(body["text"].count("<#0.62#>"), text.count(" … "))

    def test_reading(self):
        script = m.plan()
        for group, lines in script.items():
            for key, body in lines.items():
                self.assertNotIn("…", body["text"])
                self.assertEqual(key.count("……"), body["text"].count("<#0.48#>"))
                self.assertEqual(body["model"], "speech-2.8-hd")
                en = group in m.EN_GROUPS
                self.assertEqual(body["voice_setting"]["voice_id"], m.EN_VOICE if en else m.VOICE)
                self.assertEqual(body["voice_setting"]["pitch"], 0 if en else 1)
                self.assertEqual(body["language_boost"], "English" if en else "Chinese")
                self.assertEqual(body["text"].count("<#0.62#>"), key.count(" … "))
        self.assertEqual(script["zh"]["石"]["pronunciation_dict"]["tone"], ["石/(shi2)"])
        self.assertEqual(script["zh"]["石"]["voice_setting"]["emotion"], "neutral")
        self.assertEqual(script["quest"]["闪电风暴！"]["voice_setting"]["emotion"], "happy")
        with self.assertRaises(ValueError):
            m.request_for("zh", "clock", "word")

    def test_selected_voices(self):
        script = m.plan()
        self.assertEqual(m.VOICE, "Chinese (Mandarin)_Gentle_Youth")
        self.assertEqual(m.EN_VOICE, "Sweet_Girl")
        self.assertEqual(script["en"]["clock"]["text"], "Clock.")
        self.assertEqual(script["en"]["clock"]["voice_setting"]["speed"], .88)
        self.assertEqual(script["en"]["I feel so happy!"]["voice_setting"]["emotion"], "happy")
        self.assertEqual(script["en"]["Look at my rocket!"]["voice_setting"]["speed"], .93)
        self.assertEqual(script["stories"]["Beep! The little … can dance!"]["text"],
                         "Beep! The little <#0.62#> can dance!")
        self.assertEqual(script["stories"]["All aboard the red …!"]["text"], "All aboard the red!")
        for invalid in ("The <#1.0#> … flies!", "The … … flies!", "There is no blank!", "看这里"):
            with self.assertRaises(ValueError):
                m.english_request(invalid, "blank")

    def test_english_readings_keep_keys_and_gaps(self):
        script = m.plan()
        spoken = {**script["en"], **script["stories"]}
        extra, _ = m.recording_plan()
        spoken.update(extra["en"])
        spoken.update(extra["stories"])
        self.assertEqual(spoken["sun"]["text"], "(sʌn).")
        for key in m.EN_READINGS:
            line = spoken[key]["text"]
            self.assertNotIn("…", line)
            self.assertEqual(line.count("<#0.62#>"), key.count(" … "))
            self.assertEqual(spoken[key]["voice_setting"]["voice_id"], "Sweet_Girl")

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
            m.check_order(10, 16001)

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
