"""Recount expressions in 10-K Item 7 only. Requires Python 3 + lxml.
Run python3 tools/english-frequency.py DIR with the SEC HTML files in DIR
named nvda.htm, msft.htm, etc. URLs and fiscal periods live in filings.js.
The public site ships counts, brief study excerpts and links, not full filings.
"""
import json
import re
import sys
import unicodedata
from pathlib import Path

from lxml import html

ROOT = Path(__file__).resolve().parents[1] / "business-english"


def data(name):
    return json.loads((ROOT / name).read_text(encoding="utf-8").split(" = ", 1)[1].rstrip(";\n"))


def normalize(text):
    text = unicodedata.normalize("NFKC", text).replace("\u200b", "").replace("\xad", "")
    return " ".join(text.translate(str.maketrans("–‑−‐—’", "-----'")).split())


def section(path):
    doc = html.parse(str(path), parser=html.HTMLParser(encoding="utf-8"))
    # The first pair of links is the table of contents. Internal mentions of
    # Item 7 or Item 7A inside the text are not valid section boundaries.
    links = [a.get("href") for a in doc.xpath('//a[starts-with(@href,"#")]')
             if re.search(r"management.{0,5}s discussion|quantitative and qualitative",
                          normalize(a.text_content()), re.I)]
    start, end = [doc.xpath('//*[@id=$k or @name=$k]', k=l[1:])[0] for l in links[:2]]
    sentences = []
    inside = False
    # Keep inline XBRL spans joined. Only use complete sentences from prose,
    # not neighbouring table cells, page headers, or adjacent list items.
    for block in doc.getroot().iter():
        if block == start:
            inside = True
        if block == end:
            break
        if not inside or block.tag not in ("p", "div") or block.find(".//div") is not None:
            continue
        if block.tag == "div" and (block.find(".//p") is not None or block.find(".//table") is not None):
            continue
        line = " ".join(block.text_content().replace("\u200b", "").split())
        line = re.sub(r"^(?:[•●▪]|\(\d+\))\s*", "", line)
        for sentence in re.split(r"(?<!\b[A-Z]\.)(?<!\bInc\.)(?<!\bCo\.)(?<!\bNo\.)(?<=\.)\s+(?=[A-Z])", line):
            if (48 <= len(sentence) <= 370 and sentence.endswith(".")
                    and re.match("[A-Z]", sentence)
                    and not re.search(r"(^the following|see (item|note|part )|table (below|above)|table of contents|form 10-k|item 7|^note |[•▪]|\.{3}|\$\s*\$)", sentence, re.I)
                    and len(sentence.split()) >= 8 and sentence.count("(") == sentence.count(")")):
                sentences.append(sentence)
    start.text = "__BEGIN_ITEM7__" + (start.text or "")
    end.text = "__END_ITEM7__" + (end.text or "")
    body = " ".join(doc.getroot().itertext())
    _, _, section = body.partition("__BEGIN_ITEM7__")
    text, boundary, _ = section.partition("__END_ITEM7__")
    text = normalize(text)
    if not boundary or len(text) < 10000 or "management" not in text[:400].lower():
        raise ValueError(f"Check Item 7 in {path}")
    # These two terms occur in a metric definition and a bulleted list.
    # Treat these as partial excerpts, without manufacturing sentence endings.
    for excerpt in ("including cloud and AI consumption-based services, GitHub cloud services",
                    "Continued innovation within our owned brands portfolio, including design partnerships and collaborations across multiple categories"):
        if excerpt in text:
            sentences.append("…" + excerpt + "…")
    return links[0], text, list(dict.fromkeys(sentences))


def recount(directory):
    reports = data("filings.js")["reports"]
    body, prose = {}, {}
    for ticker, report in reports.items():
        report["quotes"] = []
        report["anchor"], body[ticker], prose[ticker] = section(directory / f"{ticker.lower()}.htm")
    counts = {}
    normalized = {t: [normalize(s) for s in lines] for t, lines in prose.items()}
    # Inline XBRL can split a word, value, or punctuation across spans. Check
    # the full original against its own Item 7, disregarding whitespace only
    # after the same character normalization used for the frequency count.
    continuous = {t: "".join(text.split()) for t, text in body.items()}
    for entry in data("financial.js"):
        forms = sorted(entry["forms"], key=len, reverse=True)
        pattern = re.compile(r"(?<!\w)(?:" + "|".join(map(re.escape, forms)) + r")(?!\w)", re.I)
        hits = {}
        for ticker, text in body.items():
            matches = pattern.findall(text)
            if matches:
                hits[ticker] = [len(matches), matches[0]]
                candidates = [(text, raw) for text, raw in zip(normalized[ticker], prose[ticker])
                              if pattern.search(text)]
                def score(pair):
                    sentence = pair[0]
                    return (abs(len(sentence) - 126)
                            - 130 * sentence.startswith("Comparable sales in fiscal 2026 were driven by")
                            - 75 * sentence.startswith("Revenue growth in fiscal year 2026 was driven by")
                            + 60 * (entry["forms"][0].lower() not in sentence.lower())
                            + 75 * bool(re.search(r"table|part ii|note [0-9]|refer to|discussion of|page [0-9]", sentence, re.I))
                            - 20 * bool(re.search(r"grow|grew|increase|decreas|in fiscal", sentence, re.I)))

                # At least one example for each issuer with matching prose.
                # Add variety for sectors where only a few companies use a term.
                bank = reports[ticker]["quotes"]
                for _, sentence in sorted(candidates, key=score)[:2]:
                    if "".join(normalize(sentence.strip("…")).split()) not in continuous[ticker]:
                        raise ValueError(f"Excerpt missing from {ticker} Item 7: {sentence}")
                    if sentence not in bank:
                        bank.append(sentence)
                    hits[ticker].append(bank.index(sentence))
        counts[entry["term"]] = hits
    return {"reports": reports, "counts": counts}


if __name__ == "__main__":
    result = recount(Path(sys.argv[1]))
    lines = ['window.ENGLISH_FILINGS = {', '  "reports": {']
    for key in ("reports", "counts"):
        if key == "counts":
            lines.append('  },\n  "counts": {')
        lines.append(",\n".join("    " + json.dumps(k) + ": " + json.dumps(v, ensure_ascii=False)
                               for k, v in result[key].items()))
    (ROOT / "filings.js").write_text("\n".join(lines) + "\n  }\n};\n", encoding="utf-8")
