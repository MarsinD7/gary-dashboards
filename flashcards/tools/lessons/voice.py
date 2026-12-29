"""Build one English supplement. Never regenerate the full book or accept a remote script."""
import base64
import html
import json
from pathlib import Path
import re
import shutil
import sys

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import mandarin as m


def order(work):
    book = json.loads((work / "takes.json").read_text())
    count = len(book["en"])
    if not 1 <= count <= 6 or len(book["stories"]) != 3 * count:
        raise ValueError("Expected one small English supplement")
    script, append = m.recording_plan(work / "takes.json")
    units = sum(len(body["text"]) for lines in script.values() for body in lines.values())
    if not append or units > 1600:
        raise ValueError("Recording budget exceeded")
    m.check_order(4 * count, units)
    return script


def recipes(work):
    # Retain the optional Kokoro dictionary as well as the current MiniMax keys.
    from importlib.resources import files
    data = files("misaki") / "data"
    lex = {**json.loads((data / "us_silver.json").read_text()),
           **json.loads((data / "us_gold.json").read_text()),
           "the": "ðə", "a": "ə", "i": "I", "to": "tə", "is": "ɪz", "my": "mI",
           "of": "əv", "can": "kæn", "and": "ænd", "wind": "wˈɪnd", "dino": "dˈInO"}

    def pronounce(match):
        w = match[0].lower()
        val = lex.get(w)
        if isinstance(val, dict):
            val = val.get("DEFAULT")
        if not val and w.endswith("ies") and isinstance(lex.get(w[:-3]+"y"), str):
            val = lex[w[:-3]+"y"] + "z"
        if not val and w.endswith("s") and isinstance(lex.get(w[:-1]), str):
            stem = lex[w[:-1]]
            val = stem + ("ᵻz" if stem[-1] in "szʃʒʧʤ" else "s" if stem[-1] in "ptkfθ" else "z")
        if not val:
            raise ValueError("Please review the fallback pronunciation before recording")
        return val

    book = json.loads((work / "takes.json").read_text())
    for group, lines in book.items():
        for text, recipe in lines.items():
            line = re.sub("[A-Za-z]+", pronounce, text).replace("…!", "…")
            recipe[1] = line + ("." if group == "en" else "")
    (work / "recipes.json").write_text(json.dumps(book, ensure_ascii=False))


def include(work, cache):
    script = order(work)
    out = work / "output"
    previous, old = m.read_index(m.audio.ASSETS / m.INDEX)
    m.build(script, cache, out, append=True)
    names, cues = m.read_index(out / m.INDEX)
    if names[:len(previous)] != previous or any(cues[k] != v for k, v in old.items()):
        raise ValueError("Old pack changed")
    registry = m.audio.HERE / "pronunciations.json"
    source = registry.read_text()
    additions = json.loads((work / "recipes.json").read_text())
    for group, lines in additions.items():
        if set(lines) != set(script[group]):
            raise ValueError("Script changed")
        end = source.index("\n  }", source.index('  "' + group + '": {'))
        rows = ["    " + json.dumps(k, ensure_ascii=False) + ": " + json.dumps(v, ensure_ascii=False)
                for k, v in lines.items()]
        source = source[:end] + ",\n" + ",\n".join(rows) + source[end:]
    json.loads(source)
    for name in names[len(previous):]:
        if (m.audio.ASSETS / name).exists():
            raise ValueError("Cannot replace a recording")
        shutil.copyfile(out / name, m.audio.ASSETS / name)
    for name in ("index.html", "sw.js"):
        shutil.copyfile(out / name, m.audio.HERE.parent / name)
    shutil.copyfile(out / m.INDEX, m.audio.ASSETS / m.INDEX)
    registry.write_text(source)


def flag(key, heard, clip):
    if re.sub("[^a-z]", "", key.lower()) != re.sub("[^a-z]", "", heard.lower()):
        return True
    if "…" not in key:
        return False
    frames = np.abs(clip[:len(clip)//160*160].reshape(-1, 160)).mean(axis=1)
    voice = np.flatnonzero(frames > max(.003, .02 * frames.max()))
    if len(voice) < 2:
        return True
    pause = len(frames) - voice[-1] if key.endswith(" …!") else max(np.diff(voice)) - 1
    return pause < 38


def review(work, model):
    import sherpa_onnx as so
    rec = so.OfflineRecognizer.from_sense_voice(model=str(model / "model.int8.onnx"),
        tokens=str(model / "tokens.txt"), num_threads=2, language="en", use_itn=False)
    names, cues = m.read_index(m.audio.ASSETS / m.INDEX)
    plan = json.loads((work / "plan.json").read_text())
    icons = json.loads((work / "review.json").read_text())
    warnings, packs = [], {}
    b64 = lambda x: base64.b64encode(x).decode()
    proof = b64((work / "comparison.webp").read_bytes())
    doc = ['''<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; media-src data:; style-src 'unsafe-inline'">
<title>积木岛 · 英文词卡校样</title>
<style>body{max-width:560px;margin:20px auto;padding:0 14px;background:#f3f7ff;color:#18345b;font:17px/1.6 system-ui}
h1{font-size:24px}img{max-width:100%;border-radius:12px}section{background:white;padding:15px;border-radius:18px;margin:16px 0}
h2{margin:0}h2 img{width:75px;vertical-align:middle}audio{width:100%;height:40px}b{color:#ae3700}p{margin:9px 0}</style>
<h1>英文词卡校样 · 待家长审核</h1><p>蓝底为三张旧图，黄底为本次用图和小图。请对照形状、色彩、光线，再逐条听读音与停顿。</p>
<img alt="参考图与本批词卡" src="data:image/webp;base64,'''+proof+'">']
    for card, icon in zip(plan["cards"], icons, strict=True):
        word = card["word"]
        if icon["word"] != word:
            raise ValueError("Review rows out of order")
        label = "沿用" if icon["reused"] else "新图"
        doc.append('<section><h2><img alt="" src="data:image/png;base64,' + icon["icon"] + '"> ' +
                   html.escape(word + " · " + card["zh"]) + f'</h2><small>{label}</small>')
        for key in [word, *[s.replace("____", "…") for s in card["stories"]]]:
            index, start, duration, *_ = cues[key]
            if index not in packs:
                packs[index] = m.audio.decode(m.audio.ASSETS / names[index])
            x = packs[index][m.audio.samples(start):m.audio.samples(start)+m.audio.samples(duration)]
            clip = m.audio.signal.resample_poly(x, 2, 3).astype("float32")
            stream = rec.create_stream()
            stream.accept_waveform(16000, np.pad(clip, (3200, 4160)))
            rec.decode_stream(stream)
            heard = stream.result.text.strip()
            doc.append('<p>'+html.escape(key.replace("…", "____"))+'</p>')
            if flag(key, heard, clip):
                warnings.append(key)
                doc.append('<b>请重点试听 · 机器听写为 '+html.escape(heard or "空白")+'</b>')
            mp3 = m.audio.ffmpeg("-f", "f32le", "-ar", "24000", "-ac", "1", "-i", "pipe:0",
                                  "-b:a", "64k", "-f", "mp3", "-", data=x.astype("<f4").tobytes())
            doc.append('<audio controls preload="none" src="data:audio/mpeg;base64,'+b64(mp3)+'"></audio>')
        doc.append('</section>')
    (work / "review.html").write_text("\n".join(doc) + '</html>\n')
    (work / "warnings.txt").write_text(str(len(warnings)))
    print(f"{len(warnings)} recordings flagged for manual review")


if __name__ == "__main__":
    command, folder, arg = sys.argv[1:]
    work, other = Path(folder), Path(arg)
    if command == "check":
        order(work)
        recipes(work)
    elif command == "record":
        m.render(order(work), other, "cn")
    elif command == "include":
        include(work, other)
    elif command == "review":
        review(work, other)
    else:
        raise ValueError("Unknown operation")
