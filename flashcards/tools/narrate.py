"""Render the reviewed Kokoro phonemes and prepare the offline MP3 cue sheet.

Run manually, with local model files. No synthesis is performed by Pages.
"""

import argparse
import base64
import tempfile
import hashlib
import json
from functools import lru_cache
from pathlib import Path
import subprocess

import numpy as np
from scipy import signal

HERE = Path(__file__).resolve().parent
ASSETS = HERE.parent / "assets/island"
RATE = 24000
VOICES = {"en": ("1.0", "af_heart"), "zh": ("1.1-zh", "zm_009")}


def samples(seconds):
    return round(seconds * RATE)


def silence(seconds):
    return np.zeros(samples(seconds), np.float32)


def pcm16(x):
    return (np.clip(x, -1, 1) * 32767).astype("<i2")


def fade(x):
    x = x.copy()
    n = min(len(x) // 4, int(.009 * RATE))
    x[:n] *= np.linspace(0, 1, n)
    x[-2*n:] *= np.linspace(1, 0, 2*n)
    return x


def energy(x):
    # One 5 ms window per frame.
    return np.mean(x[:len(x)//120*120].reshape(-1, 120)**2, axis=1)


def trim(x):
    filt = signal.butter(2, 58, "highpass", fs=RATE, output="sos")
    x = signal.sosfilt(filt, x).astype(np.float32)
    rms = np.sqrt(energy(x))
    active = np.flatnonzero(rms > max(.00028, rms.max()*.0035))
    if len(active) < 7:
        raise ValueError("Empty recording")
    # Retain quiet consonants at both ends and normalize active speech only.
    x = fade(x[max(0, active[0]*120 - samples(.07)):(active[-1]+1)*120 + samples(.115)])
    gain = .097 / np.mean(rms[rms > rms.max()*.047]**2)**.5
    x *= min(gain, .95 / np.max(np.abs(x)))
    return x


@lru_cache
def engine(directory, language):
    import onnxruntime as ort

    version, name = VOICES[language]
    root = directory / version
    vocab = json.loads((root / "tokenizer.json").read_text())["model"]["vocab"]
    styles = np.fromfile(root / "voices" / (name + ".bin"), "<f4").reshape(-1, 256)
    options = ort.SessionOptions()
    options.intra_op_num_threads = 1
    options.inter_op_num_threads = 1
    model = ort.InferenceSession(str(root / "onnx/model.onnx"), options,
                                 providers=["CPUExecutionProvider"])
    return model, vocab, styles


def render(directory, language, mode, phonemes):
    model, vocab, styles = engine(directory, language)

    def synthesize(text, speed):
        ids = [vocab[ch] for ch in text]
        out = model.run(None, {"input_ids": np.array([[0, *ids, 0]], np.int64),
                               "style": styles[len(ids)-1][None, :],
                               "speed": np.array([speed], np.float32)})
        return out[0].ravel(), out[1] if len(out) > 1 else None

    # Carrier prompts keep very short words clear. Only the target survives the edit.
    if mode == "word" and language == "zh":
        lead = "ㄑ应3/ㄊ应1/ㄊ应1/ㄎㄢ4. … "
        x, durations = synthesize(lead + phonemes, .865)
        start = round(len(x)*sum(durations[:len(lead)+1])/sum(durations)) / RATE
        level = np.convolve(np.sqrt(energy(x)), np.ones(10)/10, mode="same")
        a, b = round((start-.234)*200), round((start+.004)*200)
    elif mode in ("word", "lead") and language == "en":
        if mode == "word":
            x, _ = synthesize("sˈA. " + phonemes, .86)
            a, b, width = 134, 193, 12
        else:
            x, _ = synthesize("hˈɛɹ. … " + phonemes, .83)
            a, b, width = 157, 216, 13
        level = np.convolve(energy(x), np.ones(width)/width, mode="same")
    elif mode in ("sentence", "blank"):
        speed = .94 if language == "zh" else (.88 if mode == "blank" else .84)
        parts = []
        for i, phrase in enumerate(phonemes.split("…")):
            if i:
                parts.append(silence(.415))
            phrase = phrase.strip()
            if phrase:
                if phrase[-1] not in ",!?;.":
                    phrase += ","
                parts.append(trim(synthesize(phrase, speed)[0]))
        return np.concatenate(parts)
    else:
        raise ValueError(mode)
    cut = (a + np.argmin(level[a:b])) * 120
    return trim(x[cut:])


def ffmpeg(*args, data=None):
    return subprocess.run(["ffmpeg", "-threads", "1", "-nostdin", "-v", "error", *args],
                          input=data, stdout=subprocess.PIPE, check=True).stdout


def decode(path):
    return np.frombuffer(ffmpeg("-i", str(path), "-ar", str(RATE), "-ac", "1",
                                "-f", "f32le", "-"), "<f4")


def sounds():
    # Reuse only the six non-verbal detective clues from the original soundtrack.
    source = decode(ASSETS / "island.mp3")
    code = (ASSETS / "cues.js").read_text()
    for key, (start, duration) in json.loads(code.split(" = ")[1].strip().rstrip(";")).items():
        if key.startswith("fx-"):
            effect = fade(source[samples(start):samples(start+duration)])
            yield key, (effect, effect)


def recordings(models, cache, language, lines):
    for key, recipe in lines.items():
        print(key, flush=True)
        digest = hashlib.sha256(json.dumps([VOICES[language], recipe]).encode()).hexdigest()
        path = cache / (digest + ".pcm")
        if not path.exists():
            x = render(models, language, *recipe)
            path.write_bytes(pcm16(x).tobytes())
        x = np.fromfile(path, "<i2").astype(np.float32) / 32768
        yield key, speed_pair(x)


def speed_pair(x):
    # Change tempo without lowering pitch. Both versions are fully baked into the pack.
    slow = ffmpeg("-f", "f32le", "-ar", str(RATE), "-ac", "1", "-i", "pipe:0",
                  "-af", "atempo=0.865", "-f", "f32le", "-",
                  data=np.concatenate((x, silence(.09))).astype("<f4").tobytes())
    y = fade(np.frombuffer(slow, "<f4")[:round(len(x)/.865 + .03*RATE)])
    return x, pcm16(y).astype(np.float32)/32768


def encode(out, group, frames, cues):
    raw = np.concatenate(frames)
    ffmpeg("-f", "s16le", "-ar", str(RATE), "-ac", "1", "-i", "pipe:0",
           "-map_metadata", "-1", "-b:a", "56k", "-y", str(out / "take.mp3"),
           data=pcm16(raw).tobytes())
    take = out / "take.mp3"
    decoded = decode(take)
    if abs(len(decoded) - len(raw)) > samples(.03) or not np.isfinite(decoded).all():
        raise ValueError("Invalid MP3 duration or samples")
    for key, bounds in cues.items():
        for offset, duration in (bounds[1:3], bounds[3:5]):
            l = samples(offset)
            r = l + samples(duration)
            if not (0 <= l < r <= len(decoded) and np.max(np.abs(decoded[l:r])) > .035
                    and np.max(np.abs(decoded[l-500:l-200])) < .004
                    and np.max(np.abs(decoded[r+200:r+500])) < .004):
                raise ValueError(f"Check clip boundaries for {key}")
    tag = hashlib.sha256(take.read_bytes()).hexdigest()[:10]
    name = f"voice-{group}-{tag}.mp3"
    take.replace(out / name)
    return name


def preview(packs, manifest):
    # The two auditions travel with the cue sheet, even before the offline install.
    frames, cues = [silence(.13)], {}
    size = len(frames[0])
    for text in ("毛裤，今天你来带路！", "I feel so happy!"):
        index, *bounds = manifest[text]
        audio = decode(packs[index])
        entry = cues[text] = [0]
        for start, duration in (bounds[:2], bounds[2:]):
            clip = audio[samples(start):samples(start) + samples(duration)]
            entry.extend([round(size / RATE, 5), duration])
            frames.extend([clip, silence(.135)])
            size += len(clip) + len(frames[-1])
    with tempfile.TemporaryDirectory() as tmp:
        name = encode(Path(tmp), "preview", frames, cues)
        encoded = base64.b64encode((Path(tmp) / name).read_bytes()).decode()
    return json.dumps({"cues": cues, "mp3": encoded}, ensure_ascii=False, separators=(",", ":"))


def pack(groups, out, *, reuse=None):
    packs, manifest = reuse if reuse is not None else ([], {})
    for group, entries in groups.items():
        parts, cues = [silence(.13)], {}
        size = len(parts[0])
        for key, pair in entries:
            if key in manifest:
                raise ValueError(f"Duplicate cue {key}")
            if size + sum(map(len, pair)) > samples(64):
                packs.append(encode(out, group, parts, cues))
                parts, cues = [silence(.13)], {}
                size = len(parts[0])
            bounds = manifest[key] = cues[key] = [len(packs)]
            for clip in pair:
                if not samples(.12) < len(clip) < samples(8.7):
                    raise ValueError(f"Unexpected length for {key}")
                bounds.extend([round(size/RATE, 5), round(len(clip)/RATE, 5)])
                parts.extend([clip, silence(.135)])
                size += len(clip) + len(parts[-1])
        if cues:
            packs.append(encode(out, group, parts, cues))

    files = ",\n  ".join(json.dumps(name) for name in packs)
    rows = ",\n".join("  " + json.dumps(key, ensure_ascii=False) + ":" +
                       json.dumps(cue, separators=(",", ":")) for key, cue in manifest.items())
    paths = [out / name if (out / name).exists() else ASSETS / name for name in packs]
    sizes = [path.stat().st_size for path in paths]
    (out / "narration.js").write_text(
        f"const NARRATION_BYTES = {json.dumps(sizes)};\n"
        f"const NARRATION_PREVIEW = {preview(paths, manifest)};\n"
        "// Each cue is [pack, start, seconds, slowStart, slowSeconds].\n"
        f"const NARRATION_FILES = [{files}];\nconst NARRATION = {{\n{rows}\n}};\n"
    )
    print(f"{len(manifest)} cues in {len(packs)} MP3 packs")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("models", type=Path)
    parser.add_argument("cache", type=Path, help="Reusable directory for individual PCM takes")
    parser.add_argument("out", type=Path, help="New staging directory for review before release")
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=False)
    args.cache.mkdir(parents=True, exist_ok=True)
    book = json.loads((HERE / "pronunciations.json").read_text())
    groups = {name: recordings(args.models, args.cache, "en" if name in ("en", "stories") else "zh", lines)
              for name, lines in book.items()}
    groups["fx"] = sounds()
    pack(groups, args.out)
