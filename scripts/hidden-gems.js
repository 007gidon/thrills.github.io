(() => {
    const { films, featured, backdrop } = window.hiddenGems;
    const byId = id => document.getElementById(id);
    const featuredFilm = films.find(film => film.url === featured);
    const path = value => '../' + value;
    const metadata = film => [film.year, film.genres[0], film.rating && '★ ' + film.rating + '/10'].filter(Boolean).join('  ·  ');
    byId('feature-title').textContent = featuredFilm.title;
    byId('feature-meta').textContent = metadata(featuredFilm);
    byId('feature-premise').textContent = featuredFilm.premise;
    byId('feature-link').href = path(featured);
    byId('feature-save').dataset.watchTitle = featuredFilm.watch;
    byId('feature-art').src = path(featuredFilm.poster);
    document.querySelector('.gem-feature').style.setProperty('--still', 'url("' + path(backdrop) + '")');

    const decade = film => Math.floor(film.year / 10) * 10 + 's';
    function options(id, values) {
        for (const value of new Set(values)) byId(id).add(new Option(value, value));
    }
    options('genre', films.flatMap(f => f.genres).sort());
    options('decade', films.map(decade).sort());
    options('rating', films.map(f => f.rating).filter(Boolean).sort((a,b) => b-a));
    const sorts = {
        high: (a,b) => b.rating-a.rating, low: (a,b) => a.rating-b.rating,
        new: (a,b) => b.year-a.year, old: (a,b) => a.year-b.year,
        az: (a,b) => a.title.localeCompare(b.title)
    };
    function render() {
        const query = byId('query').value.trim().toLowerCase();
        const genre = byId('genre').value, period = byId('decade').value, rating = byId('rating').value;
        const matches = films.filter(f => f.title.toLowerCase().includes(query) &&
            (!genre || f.genres.includes(genre)) && (!period || decade(f) === period) &&
            (!rating || f.rating === Number(rating)));
        const sort = sorts[byId('order').value];
        if (sort) matches.sort(sort);
        byId('gem-count').textContent = matches.length ? matches.length + (matches.length === 1 ? ' film' : ' films') : 'No films match these filters.';
        byId('gem-grid').replaceChildren(...matches.map(film => {
            const link = document.createElement('a');
            link.href = path(film.url);
            const poster = new Image();
            poster.alt = '';
            poster.loading = 'lazy';
            poster.src = path(film.poster);
            const title = document.createElement('h3');
            title.textContent = film.title;
            const details = document.createElement('p');
            details.textContent = metadata(film);
            link.append(poster, title, details);
            if (film.note) {
                const note = document.createElement('p');
                note.textContent = film.note;
                link.append(note);
            }
            return link;
        }));
    }
    const filters = byId('gem-filters');
    filters.addEventListener('input', render);
    filters.addEventListener('reset', () => setTimeout(render, 0));
    filters.addEventListener('submit', event => event.preventDefault());
    render();
})();
