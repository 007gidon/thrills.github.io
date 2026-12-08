#!/usr/bin/env python3
"""Validate local HTML/CSS links from a GitHub Pages project subdirectory.

Run with python3 tests/check-links.py. The legacy duplicate tree is not an
entry point. External resources, fragments, form actions, and JS-generated
URLs are outside this static check.
"""
from html.parser import HTMLParser
from pathlib import Path
import re
import sys
from urllib.parse import unquote, urljoin, urlsplit

ROOT = Path(__file__).resolve().parents[1]
BASE = "https://project.example/thrills.github.io/"
ORIGIN = urlsplit(BASE).netloc
PROJECT = urlsplit(BASE).path
URL_ATTRIBUTES = {
    "a": ("href",), "link": ("href",), "img": ("src",),
    "script": ("src",), "iframe": ("src",), "video": ("src", "poster"),
    "audio": ("src",), "source": ("src",), "track": ("src",),
}
CSS_URL = re.compile(r"""\burl\(\s*(?:(["'])((?:\\.|(?!\1).)*)\1|((?:\\.|[^)"'])*?))\s*\)""", re.I)


class Links(HTMLParser):
    def __init__(self, text):
        super().__init__()
        self.urls = []
        self.feed(text)

    def handle_starttag(self, tag, attributes):
        for attr, value in attributes:
            if value and attr in URL_ATTRIBUTES.get(tag, ()):
                self.urls.append((self.getpos()[0], tag, value))


def css_links(text):
    # Remove comments without dropping line numbers.
    uncommented = re.sub(r"/\*.*?\*/", lambda m: "\n" * m[0].count("\n"),
                         text, flags=re.S)
    for match in CSS_URL.finditer(uncommented):
        value = re.sub(r"\\(.)", r"\1", match[2] if match[1] else match[3])
        yield (1 + uncommented.count("\n", 0, match.start()), "css", value)


def main():
    source = [ROOT / "index.html", *sorted((ROOT / "pages").rglob("*.html")),
              *sorted(p for p in (ROOT / "css").rglob("*.css") if p.is_file())]
    checked = issues = 0
    for file in source:
        page = file.relative_to(ROOT).as_posix()
        text = file.read_text(encoding="utf-8", errors="replace")
        links = css_links(text) if file.suffix == ".css" else Links(text).urls
        for line, tag, raw in links:
            value = raw.strip()
            if not value or value.startswith(("#", "//")):
                continue
            parsed = urlsplit(value)
            if parsed.scheme or parsed.netloc or not parsed.path:
                continue
            checked += 1
            target = urlsplit(urljoin(BASE + page, value))
            path = unquote(target.path)
            if target.netloc == ORIGIN and path.startswith(PROJECT):
                relative = path.removeprefix(PROJECT)
                # Keep the check case-sensitive even when using a local FS that isn't.
                candidate = ROOT
                exists = True
                for part in Path(relative).parts:
                    if not candidate.is_dir() or part not in {p.name for p in candidate.iterdir()}:
                        exists = False
                        break
                    candidate /= part
                if exists and (candidate.is_file() or (candidate / "index.html").is_file()):
                    continue
            issues += 1
            print(f"{page}:{line}: broken: {value}")
    print(f"{len(source)} source files; {checked} local references; "
          f"{issues} broken.")
    return int(bool(issues))


if __name__ == "__main__":
    sys.exit(main())
