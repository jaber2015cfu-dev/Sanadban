from html.parser import HTMLParser
from pathlib import Path
import json
import re

ROOT = Path(__file__).resolve().parents[1]
html = (ROOT / "index.html").read_text(encoding="utf-8")
manifest = json.loads((ROOT / "manifest.webmanifest").read_text(encoding="utf-8"))

class DocumentCheck(HTMLParser):
    def __init__(self):
        super().__init__()
        self.ids = []
        self.scripts = []
        self.manifest_link = False
    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if attrs.get("id"):
            self.ids.append(attrs["id"])
        if tag == "script" and not attrs.get("src"):
            self.scripts.append(True)
        if tag == "link" and attrs.get("rel") == "manifest":
            self.manifest_link = True

parser = DocumentCheck()
parser.feed(html)
assert len(parser.ids) == len(set(parser.ids)), "Duplicate HTML id found"
assert parser.manifest_link, "Manifest link missing"
assert (ROOT / "sw.js").exists(), "Service worker missing"
assert (ROOT / "icon.svg").exists(), "App icon missing"
assert manifest.get("name") and manifest.get("start_url"), "Manifest metadata incomplete"
for feature in ("previewPdf", "imagesToPdf", "mergePdfs", "splitPdf", "rotatePdf", "deletePdfPages", "numberPdfPages"):
    assert re.search(r"function\\s+" + feature + r"\\s*\\(", html), f"Missing feature: {feature}"
print("Sanadban static checks passed.")
