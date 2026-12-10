/* Shared film interactions, independent of optional third-party scripts. */
(() => {
    'use strict';
    const storageKey = 'myList';
    const aliases = new Map([['witch', 'The Witch'], ['evil_dead', 'Evil Dead (2013)'], ['scream', 'Scream'], ['x', 'X']]);
    const clean = value => typeof value === 'string' ? (aliases.get(value.trim().toLowerCase()) || value.trim()) : '';
    const key = value => clean(value).toLowerCase();
    let transientList = [];
    let storageUnavailable = false;

    function readList() {
        if (storageUnavailable) return transientList;
        try {
            const data = JSON.parse(localStorage.getItem(storageKey) || '[]');
            return Array.isArray(data) ? [...new Map(data.map(clean).filter(Boolean).map(s => [key(s), s])).values()] : [];
        } catch {
            return [];
        }
    }

    function writeList(list) {
        transientList = list;
        if (!storageUnavailable) {
            try { localStorage.setItem(storageKey, JSON.stringify(list)); }
            catch { storageUnavailable = true; }
        }
    }

    function announce(text) {
        document.querySelector('#watchlist-status').textContent = text +
            (storageUnavailable ? ' Browser storage is unavailable; changes only last on this page.' : '');
    }

    function setButton(link, isSaved) {
        link.setAttribute('aria-pressed', String(isSaved));
        link.classList.toggle('is-saved', isSaved);
        link.textContent = isSaved ? '✓ In My List' : (link.dataset.addLabel || '+ My List');
    }

    function render() {
        const list = readList();
        const names = new Set(list.map(key));
        for (const link of document.querySelectorAll('[data-watch-title]')) setButton(link, names.has(key(link.dataset.watchTitle)));
        const table = document.querySelector('#movieListTableBody');
        if (!table) return;
        table.replaceChildren();
        const clear = document.querySelector('#clear-watchlist');
        clear.disabled = !list.length;
        if (!list.length) {
            const cell = table.insertRow().insertCell();
            cell.colSpan = 3;
            cell.textContent = 'My List is empty.';
            return;
        }
        list.forEach((title, index) => {
            const row = table.insertRow();
            row.insertCell().textContent = String(index + 1);
            row.insertCell().textContent = title;
            const remove = document.createElement('button');
            remove.type = 'button';
            remove.className = 'watchlist-remove';
            remove.textContent = 'Remove';
            remove.setAttribute('aria-label', 'Remove ' + title);
            remove.addEventListener('click', () => {
                writeList(readList().filter(item => key(item) !== key(title)));
                render();
                const buttons = document.querySelectorAll('.watchlist-remove');
                (buttons[Math.min(index, buttons.length - 1)] || document.querySelector('#watchlist-heading')).focus();
                announce('Removed ' + title + ' from My List.');
            });
            row.insertCell().append(remove);
        });
    }

    const setBackdrop = path => {
        document.body.style.backgroundImage = 'url("' + encodeURI(path) + '")';
    };
    let selectBackdrop = setBackdrop;

    function prepareDesktopBackdrops(carousel) {
        const desktop = matchMedia('(min-width: 861px) and (hover: hover) and (pointer: fine)');
        const posters = [...carousel.querySelectorAll('[data-background]')];
        const decoded = new Map();
        let speculative, requested, queued, selected = posters[0];
        let currentPath = selected.dataset.background;

        function source(poster) {
            const fits = innerWidth * devicePixelRatio <= 2304 && innerHeight * devicePixelRatio <= 1533;
            return fits && poster.dataset.desktopBackground || poster.dataset.background;
        }

        function load(path, priority) {
            const image = new Image();
            image.fetchPriority = priority;
            image.src = path;
            return { path, image };
        }

        function remember(job) {
            decoded.delete(job.path);
            decoded.set(job.path, job.image);
            if (decoded.size > 2) decoded.delete(decoded.keys().next().value);
        }

        function warm(poster) {
            if (!desktop.matches || document.hidden || navigator.connection?.saveData || requested) return;
            const path = source(poster);
            if (path === currentPath || decoded.has(path) || speculative?.path === path) return;
            if (speculative) {
                queued = poster;
                return;
            }
            const job = speculative = load(path, 'low');
            job.image.decode().then(() => {
                if (job === speculative) remember(job);
            }).catch(() => {}).finally(() => {
                if (job !== speculative) return;
                speculative = null;
                const next = queued;
                queued = null;
                if (next) warm(next);
            });
        }

        function warmNext() {
            const next = posters[(posters.indexOf(selected) + 1) % posters.length];
            warm(next);
        }

        selectBackdrop = (original, panel) => {
            const poster = posters.find(item => item.dataset.panel === panel);
            if (poster) selected = poster;
            const path = desktop.matches && poster ? source(poster) : original;
            if (requested?.path === path && desktop.matches) return;
            if (requested) requested.image.removeAttribute('src');
            requested = null;
            queued = null;
            if (!desktop.matches || !poster) {
                currentPath = path;
                setBackdrop(path);
                return;
            }
            if (path === currentPath || decoded.has(path)) {
                setBackdrop(path);
                currentPath = path;
                warmNext();
                return;
            }
            const job = requested = speculative?.path === path ? speculative : load(path, 'high');
            if (job === speculative) speculative = null;
            job.image.fetchPriority = 'high';
            job.image.decode().then(() => {
                if (job !== requested) return;
                remember(job);
                setBackdrop(path);
                currentPath = path;
            }).catch(() => {
                if (job === requested && path !== original) {
                    // Retry the original if the display-sized copy is unavailable.
                    const fallback = job.image;
                    fallback.src = original;
                    return fallback.decode().then(() => {
                        if (job === requested) {
                            setBackdrop(original);
                            currentPath = original;
                        }
                    }).catch(() => {});
                }
            }).finally(() => {
                if (job !== requested) return;
                requested = null;
                warmNext();
            });
        };
        for (const poster of posters) {
            poster.addEventListener('pointerenter', () => warm(poster));
            poster.addEventListener('focus', () => warm(poster));
        }
        addEventListener('resize', () => {
            if (selected.dataset.desktopBackground) selectBackdrop(selected.dataset.background, selected.dataset.panel);
        });
        const idle = () => {
            if ('requestIdleCallback' in window) requestIdleCallback(warmNext);
            else setTimeout(warmNext, 200);
        };
        if (document.readyState === 'complete') idle();
        else addEventListener('load', idle, { once: true });
    }

    window.changeBG = (background, panel) => {
        const selected = [...document.querySelectorAll('.content')].find(item => item.classList.contains(panel));
        if (!selected) return;
        selectBackdrop(background, panel);
        for (const item of document.querySelectorAll('.content')) item.classList.toggle('active', item === selected);
        for (const item of document.querySelectorAll('.carousel-item[data-panel]')) {
            item.setAttribute('aria-pressed', String(item.dataset.panel === panel));
        }
    };

    function initFilmPremises() {
        for (const [index, anchor] of document.querySelectorAll('[data-premise]').entries()) {
            const range = document.createRange();
            const detail = anchor.matches('h1');
            if (detail) {
                const metadata = anchor.parentElement.querySelector(':scope > .banner');
                if (!metadata) continue;
                range.setStartAfter(anchor);
                range.setEndBefore(metadata);
            } else {
                range.selectNodeContents(anchor);
            }
            const original = range.extractContents();
            const summary = document.createElement(detail ? 'p' : 'span');
            summary.textContent = anchor.dataset.premise;
            range.insertNode(summary);

            const full = document.createElement(detail ? 'div' : 'span');
            full.id = detail ? 'full-film-synopsis' : 'full-feature-' + index;
            full.hidden = true;
            full.append(original);
            const toggle = document.createElement('button');
            toggle.type = 'button';
            toggle.className = 'premise-toggle';
            toggle.textContent = 'Read more';
            toggle.setAttribute('aria-expanded', 'false');
            toggle.setAttribute('aria-controls', full.id);
            toggle.addEventListener('click', () => {
                full.hidden = !full.hidden;
                summary.hidden = !full.hidden;
                toggle.textContent = full.hidden ? 'Read more' : 'Read less';
                toggle.setAttribute('aria-expanded', String(!full.hidden));
            });
            summary.after(full, toggle);
        }
    }

    // Reuse the site's existing key, aliases and storage fallback in static features.
    window.thrillsWatchlist = Object.freeze({
        has(title) { return readList().some(item => key(item) === key(title)); },
        add(title) {
            const value = clean(title);
            if (!value || this.has(value)) return { added: false, persistent: !storageUnavailable };
            writeList([...readList(), value]);
            render();
            announce('Added ' + value + ' to My List.');
            return { added: true, persistent: !storageUnavailable };
        }
    });

    function initNavigation() {
        const nav = document.querySelector('nav.menu > ul');
        const home = nav?.querySelector('#hello[href]');
        if (!home) return;
        for (const [page, title] of [['hidden-gems.html', 'Hidden Gems'], ['horror-roulette.html', 'Horror Roulette']]) {
            if (nav.querySelector(`a[href$="${page}"]`)) continue;
            const link = document.createElement('a');
            link.href = new URL('pages/' + page, home.href);
            link.textContent = title;
            const item = document.createElement('li');
            item.append(link);
            if (page === 'hidden-gems.html') nav.querySelector('a[href$="Top_List.html"]')?.closest('li')?.after(item);
            else nav.append(item);
        }
    }

    function init() {
        initNavigation();
        initFilmPremises();
        const status = document.createElement('div');
        status.id = 'watchlist-status';
        status.setAttribute('role', 'status');
        status.setAttribute('aria-live', 'polite');
        document.body.append(status);
        for (const link of document.querySelectorAll('[data-watch-title]')) {
            link.setAttribute('role', 'button');
            link.addEventListener('click', event => {
                event.preventDefault();
                const title = clean(link.dataset.watchTitle);
                const list = readList();
                const exists = list.some(item => key(item) === key(title));
                writeList(exists ? list.filter(item => key(item) !== key(title)) : [...list, title]);
                render();
                announce(exists ? 'Removed ' + title + ' from My List.' : 'Added ' + title + ' to My List.');
            });
            link.addEventListener('keydown', event => {
                if (event.key === ' ') { event.preventDefault(); link.click(); }
            });
        }
        document.querySelector('#clear-watchlist')?.addEventListener('click', () => {
            if (!readList().length || !window.confirm('Clear all films from My List on this device?')) return;
            writeList([]);
            render();
            document.querySelector('#watchlist-heading').focus();
            announce('My List cleared.');
        });
        const carousel = document.querySelector('.carousel');
        const mq = window.matchMedia('(min-width: 861px)');
        let carouselInstance;
        function syncCarousel() {
            if (mq.matches && window.M?.Carousel) {
                carousel.classList.remove('static-carousel');
                carouselInstance ||= window.M.Carousel.init(carousel, { duration: 180 });
            } else {
                carouselInstance?.destroy();
                carouselInstance = null;
                carousel.classList.add('static-carousel');
            }
        }
        if (carousel) {
            prepareDesktopBackdrops(carousel);
            for (const item of carousel.querySelectorAll('[data-panel][data-background]')) {
                item.addEventListener('click', () => window.changeBG(item.dataset.background, item.dataset.panel));
                item.addEventListener('keydown', event => {
                    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); item.click(); }
                });
            }
            syncCarousel();
            mq.addEventListener('change', syncCarousel);
        }
        window.addEventListener('storage', event => { if (event.key === storageKey || event.key === null) render(); });
        render();
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
    else init();
})();
