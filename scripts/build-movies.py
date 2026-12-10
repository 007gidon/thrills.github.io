"""Generate the Movies view using the same identities as Roulette and Hidden Gems."""
import json
import re
import runpy
from pathlib import Path
from urllib.parse import unquote

shared = runpy.run_path(str(Path(__file__).with_name("build-roulette-catalog.py")))
root = shared["ROOT"]
films, _ = shared["extract"](all_pages=True)
legacy = (root / "pages/subgenres.html").read_text()
sections = re.split(r"<h2>(.*?)</h2>", legacy, flags=re.S)[1:]
groups = {name: shared["film_links"](body, "pages/subgenres.html")
          for name, body in zip(sections[::2], sections[1::2])}
top = shared["film_links"]((root / "pages/Top_List.html").read_text(), "pages/Top_List.html")
taxonomy = json.loads((root / "scripts/movies-taxonomy.json").read_text())
for film in films:
    path = unquote(film["url"])
    page = (root / path).read_text()
    banner = page.split('class="banner"', 1)[1].split("</h4>", 1)[0]
    spans = [shared["plain"](v) for v in shared["span_pattern"].findall(banner)]
    runtime = re.fullmatch(r"\s*(?:(\d+)\s*h)?\s*(?:(\d+)\s*m)?\s*", spans[2], re.I)
    film["minutes"] = (int(runtime[1] or 0)*60 + int(runtime[2] or 0)) if runtime else None
    labels = re.findall(r'<p id="pi">(.*?)</p>', page, re.S)
    # Preserve the authored text on each film page. Fold spelling variants for searching.
    aliases = {"Spernatural": "Supernatural", "Supernatuarl": "Supernatural",
               "Teen Horror": "Teen", "Comedy Horror": "Comedy"}
    tags = film["genres"] + [tag for label in labels
                             for tag in shared["facets"](shared["plain"](label).strip(": "))]
    film["genres"] = list(dict.fromkeys(aliases.get(tag, tag) for tag in tags))
    film["id"] = film["url"]
    film["genreIds"] = [term["id"] for term in taxonomy if set(term["aliases"]).intersection(film["genres"])]
    film["groups"] = [name for name, paths in groups.items() if path in paths]
    film["top"] = path in top
    film["imdb"] = film["rating"] if "imdb" in spans[4].lower() else None
    if film["imdb"] is not None:
        film["rating"] = None
    del film["premise"]
output = root / "scripts/movies.generated.js"
output.write_text("window.moviesTaxonomy = " + json.dumps(taxonomy) + ";\nwindow.moviesCatalog = " + json.dumps(films, ensure_ascii=False, separators=(",", ":")) + ";\n")
