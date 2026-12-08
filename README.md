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
