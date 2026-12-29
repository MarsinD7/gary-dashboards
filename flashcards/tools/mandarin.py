"""Build the bilingual voice packs. No API calls unless --generate is supplied."""
import argparse
import hashlib
import http.client
import json
import os
from pathlib import Path
import re
import time

import numpy as np

import narrate as audio

HOSTS = {"cn": "api.minimax.cn", "global": "api.minimax.io"}
MODEL = "speech-2.8-hd"
# A and 2 from the voice auditions. Each language has its own delivery.
VOICE = "Chinese (Mandarin)_Gentle_Youth"
EN_VOICE = "Sweet_Girl"
EN_GROUPS = ("en", "stories")
EN_GAP = .62
GROUPS = ("quest", "intro", "math", "zh", "practice", "album", *EN_GROUPS)
INDEX = "narration.js"
# Keep lesson text and keys identical. The pause replaces only the printed blank.
TONES = {
    "毛裤": "mao2 ku4", "星空": "xing1 kong1", "行星": "xing2 xing1",
    "盛夏": "sheng4 xia4", "风车": "feng1 che1", "长着": "zhang3 zhe5",
    "长出": "zhang3 chu1", "长在": "zhang3 zai4", "长几格": "chang2 ji3 ge2",
    "量一量": "liang2 yi5 liang2", "数一数": "shu3 yi5 shu3",
    "数数": "shu3 shu3", "背面": "bei4 mian4", "翅膀": "chi4 bang3",
    "倒数": "dao4 shu3", "弹跳": "tan2 tiao4", "炸弹": "zha4 dan4",
    "藏宝图": "cang2 bao3 tu2", "转动": "zhuan4 dong4", "空格": "kong4 ge2",
    "数学": "shu4 xue2", "重的": "zhong4 de5", "更重": "geng4 zhong4",
}
SINGLE = dict(zip("石水门火车春夏秋冬山风云星桥手雨花鸟木",
                  "shi2 shui3 men2 huo3 che1 chun1 xia4 qiu1 dong1 shan1 feng1 yun2 xing1 qiao2 shou3 yu3 hua1 niao3 mu4".split()))


# Only slow down the lines that need more separation. Keep previous takes for
# the same word elsewhere, especially in the short answer and in the clue.
RETAKES = {
    "火": ("火", "huo3"),
    "爬高山": ("爬高山", "pa2 gao1 shan1"),
    "带雨伞": ("带雨伞", "dai4 yu3 san3"),
    "山洞里住着一只，小……龙。中间少了哪个字呢？": ("小", "xiao3"),
    "手里拿着会转的，小……车。中间少了哪个字呢？": ("小", "xiao3"),
    "妈妈收到一束鲜什么呢？": ("收到", "shou1 dao4"),
    "出屋前记得轻轻关什么呢？": ("出屋前", "chu1 wu1 qian2"),
    "像素版，极地企鹅": ("极地企鹅", "ji2 di4 qi3 e2"),
    "切第一块蛋糕，你会分给谁？": ("切第一块", "qie1 di4 yi1 kuai4"),
    "倒数三声，火箭要飞往哪颗星球？": ("三声", "san1 sheng1"),
    "雨": ("雨", "yu3"),
    "春雨": ("春雨", "chun1 yu3"),
    "冬天到": ("冬天到", "dong1 tian1 dao4"),
    "找一找，哪三个是“山”？": ("山", "shan1"),
    "找一找，哪三个是“星”？": ("星", "xing1"),
    "去树林里，抬头，看小……最后少了哪个字呢？": ("看小", "kan4 xiao3"),
    "老师提问，快快，举小……最后少了哪个字呢？": ("小", "xiao3"),
    "开心鼓掌，拍小……最后少了哪个字呢？": ("拍小", "pai1 xiao3"),
    "河边硬硬圆圆的小什么头呢？": ("硬硬", "ying4 ying4"),
    "去海边玩沙子的，是什么日呢？": ("日呢", "ri4 ne5"),
    "风一吹就会转，是风什么呢？": ("会转", "hui4 zhuan4"),
    "春天从天上落下的，是什么雨呢？": ("雨呢", "yu3 ne5"),
    "过年时我们一起迎接新什么呢？": ("迎接新", "ying2 jie1 xin1"),
    "夏天最热的时候，叫盛什么呢？": ("盛", "sheng4"),
    "稻田黄了，走进美丽的，是金什么呢？": ("是金", "shi4 jin1"),
    "海上刮起的大风暴，叫台什么呢？": ("叫台", "jiao4 tai2"),
    "绕着太阳转的地球是一颗行什么呢？": ("转的", "zhuan4 de5"),
    "看刻度，这支铅笔长几格？": ("铅笔", "qian1 bi3"),
    "拼装版，蒸汽火车": ("蒸汽", "zheng1 qi4"),
    "像素版，河豚小炸弹": ("炸弹", "zha4 dan4"),
    "琥珀恐龙蛋": ("恐龙蛋", "kong3 long2 dan4"),
    "金角青龙": ("金角", "jin1 jiao3"),
    "它一跳，能跳过几个积木？": ("积木", "ji1 mu4"),
    "青龙的金角像两道闪电，准备出发！": ("青龙", "qing1 long2"),
    "紫水晶一根根长在一起，像什么？": ("紫水晶", "zi3 shui3 jing1"),
    "转动金色星环，下一站是哪颗星星？": ("星环", "xing1 huan2"),
    "举起紫晶星杖，你会念什么咒语？": ("紫晶星杖", "zi3 jing1 xing1 zhang4"),
}


# Phonetic cues affect only synthesis. The keys, captions and answer choices
# keep the spelling used in the lesson.
EN_READINGS = {
    "sun": "(sʌn).",
    "I step on a … rung!": "I step on (ə). … Rung!",
    "We climb the … one step at a time!": "We climb (ðə). … One step at a time!",
    "Walk down the … to the basement!": "Walk down (ðə). … To the basement!",
    "Meow! My … wants milk!": "Meow! (maɪ). … Wants milk!",
    "The pilot flies an …!": "The pilot flies (æn) …!",
    "I open the … to let air in!": "I open (ðə). … To let air in!",
    "We build a red … wall!": "We build a red … (wɔːl)!",
    "The pit crew changes a worn …!": "The (pɪt) crew changes a worn …!",
    "dino": "(daɪnoʊ).",
    "Put one … on each foot!": "(pʊt) one … on each foot!",
    "I eat yogurt with my …!": "I (iːt) yogurt with my …!",
    "Knock and open!": "Knock (ænd) open!",
}


def english_request(text, kind):
    if (kind not in {"word", "lead", "sentence", "blank"}
            or not re.fullmatch(r"[A-Za-z0-9 ,.!?…'-]+", text)
            or text.count("…") != int(kind == "blank")):
        raise ValueError("Unexpected entry in English script")
    word = kind == "word"
    settings = {"voice_id": EN_VOICE, "vol": 1, "pitch": 0, "speed": .88 if word else .93}
    text = EN_READINGS.get(text, text)
    if word:
        if not text.endswith("."):
            text = text.capitalize() + "."
        settings["emotion"] = "neutral"
    elif kind == "blank":
        # A terminal blank has no following speech. Add that silence after trimming.
        text = text.replace(" …!", "!").replace(" … ", f" <#{EN_GAP}#> ")
        if "…" in text:
            raise ValueError("Unsupported blank position")
    elif not text.endswith("?") and "sad" not in text:
        settings["emotion"] = "happy"
    return {"model": MODEL, "text": text, "stream": False, "language_boost": "English",
            "voice_setting": settings,
            "audio_setting": {"format": "wav", "sample_rate": audio.RATE, "channel": 1}}


def request_for(group, text, kind):
    if group in EN_GROUPS:
        return english_request(text, kind)
    if group not in GROUPS or not re.fullmatch(r'[\u4e00-\u9fff“”。，…！？]+', text):
        raise ValueError("Unexpected entry in Mandarin script")
    word = kind == "word"
    line = text.replace("……", "<#0.48#>")
    if line[-1] not in "。！？":
        line += "。"
    settings = {"voice_id": VOICE, "vol": 1, "pitch": 1, "speed": .90 if word else .98}
    if word:
        settings["emotion"] = "neutral"
    elif group in ("quest", "intro") or text.startswith("六道数学题"):
        settings["speed"] = 1.03
        if not text.startswith(("哎呀", "休息", "当心", "小耳朵")) and text.endswith("！"):
            settings["emotion"] = "happy"
    body = {"model": MODEL, "text": line, "stream": False, "language_boost": "Chinese",
            "voice_setting": settings,
            "audio_setting": {"format": "wav", "sample_rate": audio.RATE, "channel": 1}}
    tones = dict(TONES)
    if text in SINGLE:
        tones[text] = SINGLE[text]
    for char, phoneme in SINGLE.items():
        if f"“{char}”" in text:
            tones[char] = phoneme
    if text in RETAKES:
        phrase, reading = RETAKES[text]
        tones[phrase] = reading
        settings["speed"] = .82 if word else .90
        # End the fragment cleanly instead of guessing the missing syllable.
        if "……" in text:
            body["text"] = line.replace("<#", "。<#")
    rules = [k + "/" + "".join("(" + s + ")" for s in py.split())
             for k, py in tones.items() if k in text]
    if rules:
        body["pronunciation_dict"] = {"tone": rules}
    return body


def fingerprint(body):
    return hashlib.sha256(json.dumps(body, sort_keys=True).encode()).hexdigest()


def plan():
    book = json.loads((audio.HERE / "pronunciations.json").read_text())
    if set(book) != set(GROUPS):
        raise ValueError("Unexpected lesson group")
    script = {group: {key: request_for(group, key, recipe[0]) for key, recipe in book[group].items()}
              for group in GROUPS}
    _, cues = read_index(audio.ASSETS / INDEX)
    existing = {k for k in cues if not k.startswith("fx-")}
    if not existing <= {k for group in script.values() for k in group}:
        raise ValueError("Missing lines from published game")
    return script


def recording_plan():
    # Add new lessons without charging for or re-encoding the published audio.
    pending = audio.HERE / "english-next.json"
    if not pending.exists():
        return plan(), False
    book = json.loads(pending.read_text())
    if set(book) != set(EN_GROUPS):
        raise ValueError("Expected only English additions")
    _, cues = read_index(audio.ASSETS / INDEX)
    seen = set(cues)
    additions = {group: {} for group in EN_GROUPS}
    for group, lines in book.items():
        for text, (kind, _) in lines.items():
            if text in seen or kind != ("word" if group == "en" else "blank"):
                raise ValueError("Duplicate or invalid English addition")
            seen.add(text)
            additions[group][text] = english_request(text, kind)
    return additions, True


def synthesize(host, key, body):
    # No redirects, no arbitrary endpoints and no response bodies in logs.
    for attempt in range(4):
        conn = http.client.HTTPSConnection(HOSTS[host], timeout=80)
        try:
            conn.request("POST", "/v1/t2a_v2", json.dumps(body, ensure_ascii=False).encode(),
                         {"Authorization": "Bearer " + key, "Content-Type": "application/json"})
            res = conn.getresponse()
            payload = res.read(4_000_000)
        finally:
            conn.close()
        if res.status not in (200, 429):
            raise RuntimeError(f"MiniMax HTTP {res.status}")
        data = json.loads(payload) if res.status == 200 else {}
        status = data.get("base_resp", {}).get("status_code")
        if res.status == 429 or status in (1002, 1039):
            if attempt < 3:
                time.sleep(65)
                continue
        if status != 0:
            raise RuntimeError(f"MiniMax HTTP {res.status}, code {int(status or -1)}")
        clip = bytes.fromhex(data["data"]["audio"])
        if clip[:4] != b"RIFF" or clip[8:12] != b"WAVE":
            raise ValueError("Expected uncompressed WAV")
        return clip


def check_order(missing, chars):
    if chars > 16000:
        raise RuntimeError("Review the increased size of the lesson script before ordering")
    if os.environ.get("GITHUB_EVENT_NAME") == "push":
        order = json.loads((audio.HERE / "mandarin-order.json").read_text())
        if missing > order["max_new"]:
            raise RuntimeError("Too many uncached lines for this order. Check the audio cache first.")


def render(script, cache, region):
    cache.mkdir(exist_ok=True, parents=True)
    key = os.environ.pop("MINIMAX_API_KEY", "").strip()
    next_request = 0
    for group, lines in script.items():
        for i, body in enumerate(lines.values()):
            path = cache / (fingerprint(body) + ".wav")
            if path.exists():
                continue
            if not key or not key.isascii() or any(c.isspace() for c in key):
                raise RuntimeError("Set a valid MINIMAX_API_KEY repository secret before generating")
            # A paid account allows 20 requests per minute. Retry only explicit rate limits.
            time.sleep(max(0, next_request - time.monotonic()))
            next_request = time.monotonic() + 3.2
            clip = synthesize(region, key, body)
            tmp = path.with_suffix(".tmp")
            tmp.write_bytes(clip)
            tmp.replace(path)
            if i % 10 == 0 or i + 1 == len(lines):
                print(f"{group} {i+1}/{len(lines)}", flush=True)


def read_index(path):
    src = path.read_text()
    packs = json.loads(src.split("const NARRATION_FILES = ")[1].split(";")[0])
    cues = json.loads(src.split("const NARRATION = ")[1].rstrip().rstrip(";"))
    return packs, cues


def preserve():
    # Keep the original six detective sound effects and their cue bounds.
    files, cues = read_index(audio.ASSETS / INDEX)
    remap, retained = {}, []
    for index, name in enumerate(files):
        if name.startswith("voice-fx-"):
            remap[index] = len(retained)
            retained.append(name)
    return retained, {k: [remap[i], *bounds] for k, (i, *bounds) in cues.items() if i in remap}


def takes(cache, lines):
    for text, body in lines.items():
        path = cache / (fingerprint(body) + ".wav")
        raw = audio.decode(path)
        if not np.isfinite(raw).all() or len(raw) < audio.samples(.18) or np.max(np.abs(raw)) < .018:
            raise ValueError(f"Invalid clip for {text}")
        x = audio.trim(raw)
        if text.endswith(" …!"):
            x = np.concatenate((x, audio.silence(EN_GAP)))
        if not audio.samples(.18) < len(x) < audio.samples(9.5):
            raise ValueError(f"Review duration for {text}")
        if len(x) > audio.samples(7.25):
            encoded = audio.ffmpeg("-f", "f32le", "-ar", str(audio.RATE), "-ac", "1", "-i", "pipe:0",
                                   "-af", f"atempo={len(x)/audio.samples(7.2)}", "-f", "f32le", "-",
                                   data=x.astype("<f4").tobytes())
            x = np.frombuffer(encoded, "<f4")
        yield text, audio.speed_pair(x)


def build(script, cache, out, *, append=False):
    out.mkdir(exist_ok=False, parents=True)
    files, cues = read_index(audio.ASSETS / INDEX) if append else preserve()
    target = set(cues) | {key for lines in script.values() for key in lines}
    audio.pack({g: takes(cache, lines) for g, lines in script.items()}, out, reuse=(files, cues))
    packs, result = read_index(out / INDEX)
    if set(result) != target or len(packs) != len(set(packs)):
        raise ValueError("Incomplete index")
    for name in packs:
        path = (out / name) if (out / name).exists() else audio.ASSETS / name
        if not name.endswith("-" + hashlib.sha256(path.read_bytes()).hexdigest()[:10] + ".mp3"):
            raise ValueError("Pack hash mismatch")
    # A changed index gets its own cache key so failed upgrades cannot break the installed version.
    tag = hashlib.sha256((out / INDEX).read_bytes()).hexdigest()[:12]
    for filename in ("index.html", "sw.js"):
        src = (audio.HERE.parent / filename).read_text()
        src, count = re.subn(r'narration\.js\?v=[\w-]+', f'narration.js?v={tag}', src)
        if count != (2 if filename == "sw.js" else 1):
            raise ValueError("Unexpected index references")
        if filename == "sw.js":
            src, count = re.subn(r"const CACHE_NAME = CACHE_PREFIX \+ '[^']+';",
                                 f"const CACHE_NAME = CACHE_PREFIX + 'voice-{tag}';", src)
            if count != 1:
                raise ValueError("Unexpected shell version")
        (out / filename).write_text(src)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--region", choices=HOSTS, default="cn")
    parser.add_argument("--cache", type=Path, required=True)
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--generate", action="store_true")
    args = parser.parse_args()
    script, append = recording_plan()
    pending = [body for lines in script.values() for body in lines.values()
               if not (args.cache / (fingerprint(body) + ".wav")).exists()]
    chars = sum(len(s) + len(re.findall(r"[\u4e00-\u9fff]", s)) for s in (body["text"] for body in pending))
    print(f"{len(pending)} missing clips, {chars} estimated input units, {args.region} / {MODEL}", flush=True)
    if args.generate:
        check_order(len(pending), chars)
        render(script, args.cache, args.region)
        build(script, args.cache, args.out, append=append)
