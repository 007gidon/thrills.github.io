#!/usr/bin/env python3
"""Build the roulette and ordered collection views from the film catalogue."""
from html import unescape
from pathlib import Path
from urllib.parse import quote, unquote, urlsplit
import argparse, json, posixpath, re, subprocess, sys

ROOT = Path(__file__).resolve().parent.parent
MEDIA = ROOT / "pages/movies_pages"
OUT = ROOT / "scripts/roulette-catalog.generated.js"
catalog_pattern = re.compile(r'<h1\b[^>]*\bdata-premise="([^"]+)"[^>]*>(.*?)</h1>', re.S|re.I)
span_pattern = re.compile(r"<span\b[^>]*>(.*?)</span>", re.S|re.I)
anchor_pattern = re.compile(r'<a\b[^>]*\bhref="([^"]+)"', re.I)
get_poster = re.compile(r'<div\b[^>]*class="picture"[^>]*>\s*<img\b[^>]*\bsrc="([^"]+)"', re.I|re.S)
rating_pattern = re.compile(r'(?<!\d)(10(?:\.0)?|[0-9](?:\.[0-9]+)?)(?!\d)')
bad = re.compile(r'\b(?:at the end|in the end|the ending|the climax|final act|ultimately|revealed to be|turns out|only survivor|plot twist|true identity|was dead all along)\b', re.I)
scene = re.compile(r'\b(?:follows|takes place|set in|finds?|seeks?|begins?|moves?|discovers?|arrives?|returns?|visits?|ventures?|stumbles?|encounters?|inherits?|must|revolves|investigates?|struggles?|travels?|after|when|where)\b', re.I)
production = re.compile(r'\b(?:grossed|box office|remake rights|distribution|cinematography|production budget|was released|premiered|was shot|is the [0-9](?:st|nd|rd|th) installment|stars)\b', re.I)

# A small set of editorial openers where the source text has spoilers, template
# carryover, or production history rather than a clean opening setup.
OPENERS = {
    "planet terror.html": "After a mysterious gas is released over a small Texas town, a handful of survivors are thrown together as the infection spreads.",
    "the tunnel.html": "An Australian news crew follows a tip into the abandoned tunnels beneath Sydney, where the story they came to investigate gets much darker.",
    "the visit.html": "Two siblings spend a week with grandparents they’ve never met. The rules of the house seem ordinary until night falls.",
    "the cabin in the woods.html": "Five friends head to a remote cabin for a weekend away. From the moment they arrive, something about the place feels staged.",
    "psycho.html": "A woman on the run stops at a quiet roadside motel and meets its young, soft-spoken proprietor.",
    "pearl.html": "On an isolated Texas farm, a young woman with dreams of stardom looks for a way out of the life her family expects her to live.",
    "the witch.html": "Banished to the edge of a New England forest, a family begins to suspect that something is watching from the trees.",
    "the witch in the window.html": "A father and son renovate an old Vermont farmhouse, only to find traces of a former owner who may never have left.",
    "house of the devil.html": "A cash-strapped student takes a babysitting job at a remote house on the night of a lunar eclipse.",
    "black water abyss.html": "A group of friends exploring a remote Australian cave gets trapped underground by rising water. They aren’t alone.",
    "the borderlands.html": "A team sent to investigate unusual events at a rural church records a place that seems to have a life of its own.",
    "the shining.html": "A winter caretaker and his family settle into an isolated mountain hotel, where his young son starts to sense its dark past.",
    "invasion of the body.html": "In a small California town, a doctor hears the same disturbing claim from several patients: their loved ones look the same, but something feels wrong.",
}
SAFE_GENERIC = "A {year} selection from the {genre} side of horror. See the film page for the premise."

def plain(s):
    return " ".join(unescape(re.sub(r"<[^>]*>", " ", s)).split())

def path_for(value, source):
    p = urlsplit(unescape(value))
    if p.scheme or p.netloc or not p.path: return ""
    return posixpath.normpath(posixpath.join(posixpath.dirname(source), unquote(p.path)))

def film_links(markup, path):
    return {p for value in anchor_pattern.findall(markup) if (p := path_for(value,path)).startswith("pages/movies_pages/") and p.endswith(".html")}

def premise(existing, genre, year):
    # Read only the opening lines. Avoid plot endings and film-production prose.
    bits = re.split(r'(?<=[.!?])\s+(?=[A-Z“"0-9])', existing)
    for s in bits[:2]:
        if 6 <= len(s.split()) <= 43 and scene.search(s) and not bad.search(s) and not production.search(s):
            return s
    for s in bits[:2]:
        if 7 <= len(s.split()) <= 38 and not bad.search(s) and not production.search(s):
            return s
    return SAFE_GENERIC.format(year=year,genre=genre.lower().rstrip(" ."))

def facets(genre):
    values = []
    for token in re.split(r'\s*[/,&;|+]\s*|\s+and\s+',genre,flags=re.I):
        s = re.sub(r'\s+(?:films?|movie)$','',token.strip(" .-:"),flags=re.I)
        s = re.sub(r'\s+horror$', '',s,flags=re.I).strip()
        if not s or s.casefold() in {"film","horror","genre"}: continue
        aliases = {'sci-fi':'Science Fiction','scifi':'Science Fiction','sci fi':'Science Fiction','horror comedy':'Comedy','horror-comedy':'Comedy','comedy horror':'Comedy','found-footage':'Found Footage','slaher':'Slasher','slahser':'Slasher','possesion':'Possession','body':'Body Horror'}
        values.append(aliases.get(s.casefold(),s.title()))
    return list(dict.fromkeys(values)) or ["Horror"]

def extract(all_pages=False):
    collection = json.loads((ROOT / "scripts/hidden-gems.json").read_text())
    entries = collection["entries"]
    film_names = [entry["film"] for entry in entries]
    hidden = {"pages/movies_pages/" + name for name in film_names}
    if len(hidden) != len(entries) or collection["featured"] not in film_names:
        raise ValueError("Invalid Hidden Gems membership or featured selection")
    if not (ROOT / collection["backdrop"]).is_file():
        raise ValueError("Missing featured backdrop")
    # This previously listed film has no other public index link.
    public = hidden | {"pages/movies_pages/drag me to hell.html"}
    for p in [ROOT/"index.html",*(ROOT/"pages").glob("*.html")]:
        public |= film_links(p.read_text(),p.relative_to(ROOT).as_posix())
    candidates=[]
    skips=[]
    tracked_assets=set(subprocess.check_output(["git","ls-files","-z","pictures"],cwd=ROOT).decode().split("\0"))
    for p in sorted(MEDIA.glob("*.html")):
        source=p.relative_to(ROOT).as_posix()
        if not all_pages and source not in public: continue
        s=p.read_text()
        heading=catalog_pattern.search(s)
        poster=get_poster.search(s)
        meta=re.search(r'<div\b[^>]*class="banner"[^>]*>\s*<h4\b[^>]*>(.*?)</h4>',s,re.S|re.I)
        watch=re.search(r'\bdata-watch-title="([^"]+)"', s,re.I)
        spans=[plain(v) for v in span_pattern.findall(meta[1])] if meta else []
        year=re.search(r'\b(18\d{2}|19\d{2}|20\d{2})\b',spans[0]) if spans else None
        if not (heading and poster and year and len(spans)>=5):
            skips.append((source,spans,bool(heading),bool(poster))); continue
        asset=path_for(poster[1],source)
        if asset not in tracked_assets and not (ROOT/asset).is_file():
            skips.append((source,"missing poster",asset));continue
        title=plain(heading[2])
        if not title: continue
        year=int(year[1])
        genre=spans[3]
        rating=rating_pattern.search(spans[4])
        rating=float(rating[1]) if rating and 0 < float(rating[1]) <= 10 else None
        candidates.append(dict(title=title,year=year,genre=genre,genres=facets(genre),rating=rating,
          premise=OPENERS.get(p.name) or premise(plain(heading[1]),genre,year),url=quote(source),poster=quote(asset),
          watch=plain(watch[1]) if watch else title,hidden=source in hidden))
    unique={}
    preference=lambda x:(unquote(x["url"]) not in public,not x["hidden"],bool(re.search(r'%28\d+%29\.html$',x["url"])),len(x["url"]),x["url"])
    for item in sorted(candidates,key=preference):
        key=(re.sub(r'[^\w]+','',re.sub(r'\s*\(\d{4}\)\s*$','',item['title'])).casefold(),item['year'])
        unique.setdefault(key,item)
    rows=sorted(unique.values(),key=lambda x:(x['title'].casefold(),x['year']))
    duplicates={}
    for row in rows: duplicates.setdefault(row["premise"], []).append(row)
    for repeated in duplicates.values():
        if len(repeated) > 1:
            for row in repeated:
                row["premise"] = SAFE_GENERIC.format(year=row["year"],genre=row["genre"].lower().rstrip(" ."))
    included={unquote(x['url']) for x in rows}
    if hidden-included:
        raise ValueError(f"Hidden Gems missing from valid rows: {sorted(hidden-included)}")
    print(f"{len(rows)} films; {sum(x['hidden'] for x in rows)} Hidden Gems; {len(public)} linked pages; {len(skips)} parse skips, {len(candidates)-len(rows)} duplicate records",file=sys.stderr)
    if skips: print(skips,file=sys.stderr)
    by_url = {unquote(row["url"]): row for row in rows}
    gems = []
    for item in entries:
        film = by_url["pages/movies_pages/" + item["film"]]
        gems.append(dict(film, note=item.get("note", "")))
    featured_url = by_url["pages/movies_pages/" + collection["featured"]]["url"]
    return rows, dict(films=gems, featured=featured_url, backdrop=quote(collection["backdrop"]))

def main():
    args=argparse.ArgumentParser()
    args.add_argument("--check",action="store_true")
    options=args.parse_args()
    rows,gems=extract()
    data="// Generated from the existing catalogue; do not edit.\nwindow.thrillsRouletteCatalog = "+json.dumps(rows,ensure_ascii=False,separators=(',',':'))+";\n"
    gems_out=ROOT/"scripts/hidden-gems.generated.js"
    gems_data="// Generated from the collection and film pages.\nwindow.hiddenGems = "+json.dumps(gems,ensure_ascii=False,separators=(',',':'))+";\n"
    if options.check and (not gems_out.exists() or gems_out.read_text()!=gems_data):
        sys.exit("Hidden Gems catalogue is stale")
    if not options.check: gems_out.write_text(gems_data)
    if options.check:
        if not OUT.exists() or OUT.read_text() != data:
            sys.exit("Roulette catalogue is stale; run python3 scripts/build-roulette-catalog.py")
    else: OUT.write_text(data)
if __name__=="__main__": main()
