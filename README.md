# [Thrills And Chills](https://007gidon.github.io/thrills.github.io/)

A static horror-film catalogue. No account is needed: My List saves films in the current browser.

## Run locally

Serve the repository root with any static HTTP server. For example:

```sh
python3 -m http.server 8000
```

Open `http://localhost:8000/`. The site uses relative asset paths, so it also works under a GitHub Pages project subdirectory.

## Check local links

```sh
python3 tests/check-links.py
```

The check covers the active HTML and CSS, not third-party trailers or the legacy duplicate directory.

## Horror Roulette data

The roulette reads a compact, generated view of the existing film pages. It is not
a second catalogue. The generator follows links from the public catalogue pages
so that unused drafts and duplicate copies aren't accidentally drawn. It uses the
ordered entries in `scripts/hidden-gems.json` (including its featured selection and optional per-film notes) and the existing site ratings. When you
update catalogue content, regenerate and commit the lookup alongside your edits:

```sh
python3 scripts/build-roulette-catalog.py
python3 scripts/build-roulette-catalog.py --check
```
