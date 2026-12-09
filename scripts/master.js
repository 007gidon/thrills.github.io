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
        link.textContent = isSaved ? '✓ In My List' : '+ My List';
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

    window.changeBG = (background, panel) => {
        const selected = [...document.querySelectorAll('.content')].find(item => item.classList.contains(panel));
        if (!selected) return;
        document.body.style.backgroundImage = 'url("' + encodeURI(background) + '")';
        for (const item of document.querySelectorAll('.content')) item.classList.toggle('active', item === selected);
        for (const item of document.querySelectorAll('.carousel-item[data-panel]')) {
            item.setAttribute('aria-pressed', String(item.dataset.panel === panel));
        }
    };

    function initPortraitPremises() {
        const anchors = [...document.querySelectorAll('[data-premise]')];
        if (!anchors.length) return;
        const portrait = matchMedia('(max-width: 600px) and (orientation: portrait)');
        const restore = [];

        function sync() {
            while (restore.length) restore.pop()();
            if (!portrait.matches) return;
            for (const anchor of anchors) {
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
                if (!detail) {
                    restore.push(() => summary.replaceWith(original));
                    continue;
                }

                const full = document.createElement('div');
                full.id = 'full-film-synopsis';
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
                restore.push(() => {
                    summary.remove();
                    toggle.remove();
                    full.replaceWith(...full.childNodes);
                });
            }
        }
        sync();
        portrait.addEventListener('change', sync);
    }

    function init() {
        initPortraitPremises();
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
