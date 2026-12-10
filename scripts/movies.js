(() => {
    const films = window.moviesCatalog;
    const byId = id => document.getElementById(id);
    const unique = values => [...new Set(values)];
    const groups = unique(films.flatMap(f => f.groups)).sort();
    const genres = unique(films.flatMap(f => f.genres)).sort();
    const selected = new Set();
    const pageSize = 18;
    let matches = [], shown = 0;
    function node(tag, text) {
        const el = document.createElement(tag);
        if (text != null) el.textContent = text;
        return el;
    }
    const rated = films.filter(f => f.rating != null);
    for (const [label, value] of [
        ['Total movies', films.length], ['Horror subgenres', genres.length],
        ['Hidden Gems', films.filter(f => f.hidden).length],
        ['Average personal rating', rated.length ? (rated.reduce((sum,f) => sum + f.rating, 0)/rated.length).toFixed(1) : '—']
    ]) {
        const stat = node('div');
        stat.append(node('dt', label), node('dd', value));
        byId('stats').append(stat);
    }
    function optionGroup(select, title, values) {
        const group = node('optgroup');
        group.label = title;
        for (const value of values) group.append(new Option(value, value));
        byId(select).append(group);
    }
    const main = node('optgroup');
    main.label = 'Main subgenres';
    const labels = new Map();
    for (const term of window.moviesTaxonomy) {
        const value = 'main:' + term.id;
        labels.set(value, term.label);
        main.append(new Option(term.label, value));
    }
    byId('genre').append(main);
    optionGroup('genre', 'All film tags', genres);
    optionGroup('genre', 'Original collections', groups);
    const authored = unique(films.flatMap(f => f.sourceGenres)).sort();
    optionGroup('genre', 'Original film labels', authored.filter(label => !genres.includes(label) && !groups.includes(label)));
    const years = unique(films.map(f => f.year)).sort((a,b) => b-a);
    const decade = year => Math.floor(year/10)*10 + 's';
    optionGroup('period', 'Decades', unique(years.map(decade)));
    optionGroup('period', 'Release years', years);
    for (const value of [9.5,9,8.5,8,7]) byId('rating').add(new Option(value.toFixed(1)+'+', value));
    function numeric(key, direction) {
        return (a,b) => (a[key] == null) - (b[key] == null) || direction*(a[key]-b[key]);
    }
    const sorts = new Map([
        ['Default order', null], ['Highest rated', numeric('rating',-1)], ['Lowest rated', numeric('rating',1)],
        ['Newest release', numeric('year',-1)], ['Oldest release', numeric('year',1)],
        ['Alphabetical A–Z', (a,b) => a.title.localeCompare(b.title)],
        ['Alphabetical Z–A', (a,b) => b.title.localeCompare(a.title)],
        ['Shortest runtime', numeric('minutes',1)], ['Longest runtime', numeric('minutes',-1)]
    ]);
    if (films.length && films.every(f => Number.isFinite(f.popularity))) {
        sorts.set('Most popular', numeric('popularity',-1));
        sorts.set('Least popular', numeric('popularity',1));
    }
    if (films.length && films.every(f => Number.isFinite(Date.parse(f.addedAt))))
        sorts.set('Recently added', (a,b) => Date.parse(b.addedAt)-Date.parse(a.addedAt));
    for (const label of sorts.keys()) byId('order').add(new Option(label,label));
    function card(f) {
        const item = node('article');
        item.className = 'film';
        const art = node('a'), image = node('img');
        art.className = 'art';
        art.href = '../'+f.url;
        image.src = '../'+f.poster;
        image.alt = f.title;
        image.loading = 'lazy';
        image.decoding = 'async';
        art.append(image,node('em','View movie →'));
        if (f.hidden) art.append(node('span','Hidden Gem'));
        const title = node('h2'), link = node('a',f.title);
        link.href = art.href;
        title.append(link);
        const details = node('details');
        details.append(node('summary',f.genres[0]+(f.genres.length>1 ? ' +'+(f.genres.length-1) : '')),node('div',f.genres.join(' · ')));
        if (f.groups.length) details.append(node('p',f.groups.join(' · ')));
        const save = node('button');
        save.dataset.film = f.watch;
        function sync() {
            const saved = window.thrillsWatchlist.has(f.watch);
            save.textContent = saved ? '✓ In My List' : '+ My List';
            save.setAttribute('aria-label',save.textContent+' — '+f.title);
        }
        sync();
        save.onclick = () => { window.thrillsWatchlist.add(f.watch); sync(); };
        const score = f.rating != null ? '★ '+f.rating.toFixed(1) : 'IMDb '+f.imdb;
        item.append(art,node('small',[f.year,score,f.minutes+' min'].join(' · ')),title,details,save);
        return item;
    }
    function load() {
        const batch = matches.slice(shown,shown+pageSize);
        byId('grid').append(...batch.map(card));
        shown += batch.length;
        byId('more').hidden = shown >= matches.length;
    }
    function render() {
        const query = byId('query').value.trim().toLowerCase();
        const period = byId('period').value, runtime = byId('runtime').value;
        matches = films.filter(f => f.title.toLowerCase().includes(query) &&
            (!selected.size || [...f.genres,...f.groups,...f.sourceGenres,...f.genreIds.map(id => 'main:'+id)].some(g => selected.has(g))) &&
            (!period || String(f.year) === period || decade(f.year) === period) &&
            (!byId('rating').value || f.rating >= Number(byId('rating').value)) &&
            (!byId('top').checked || f.top) && (!byId('hiddenOnly').checked || f.hidden) &&
            (!runtime || (f.minutes != null && (runtime === 'short' ? f.minutes<90 : runtime === 'long' ? f.minutes>120 : f.minutes>=90 && f.minutes<=120))));
        const compare = sorts.get(byId('order').value);
        if (compare) matches.sort(compare);
        byId('count').textContent = matches.length+' of '+films.length+' movies';
        byId('empty').hidden = !!matches.length;
        byId('grid').replaceChildren();
        shown = 0;
        load();
        byId('chips').replaceChildren(...Array.from(selected,g => {
            const chip = node('button',(labels.get(g) || g)+' ×');
            chip.type = 'button';
            chip.setAttribute('aria-label','Remove '+g);
            chip.onclick = () => { selected.delete(g); render(); };
            return chip;
        }));
    }
    byId('controls').onsubmit = e => e.preventDefault();
    byId('controls').oninput = e => {
        if (e.target.id === 'genre' && e.target.value) { selected.add(e.target.value); e.target.value = ''; }
        render();
    };
    byId('controls').onreset = () => { selected.clear(); setTimeout(render, 0); };
    byId('toggle').onclick = () => {
        byId('filters').hidden = !byId('filters').hidden;
        byId('toggle').setAttribute('aria-expanded',String(!byId('filters').hidden));
    };
    byId('more').onclick = load;
    addEventListener('pageshow',render);
    addEventListener('storage',render);
    document.addEventListener('DOMContentLoaded',render,{once:true});
})();
