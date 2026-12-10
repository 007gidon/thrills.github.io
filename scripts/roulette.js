/* Horror Roulette: single derived catalogue, zero work before the visitor opens this page. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const form = $('rr-form');
  const catalog = window.thrillsRouletteCatalog || [];
  const previewBase = document.documentElement.dataset.previewBase;
  const base = previewBase ? new URL(previewBase) : new URL('../', document.baseURI);
  const controls = [$('rr-genre'), $('rr-decade'), $('rr-rating'), $('rr-gems')];
  const [genre, decade, rating, gems] = controls;
  const spin = $('rr-spin'), clear = $('rr-clear'), count = $('rr-count'), result = $('rr-result');
  const wheel = $('rr-disc'), poster = $('rr-poster'), score = $('rr-score'), note = $('rr-announcement');
  const again = $('rr-again'), add = $('rr-add'), share = $('rr-share'), view = $('rr-view');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const svgNS = 'http://www.w3.org/2000/svg';
  const labels = ['◇','✦','✧','◈','◇','✦','✧','◈','◇','✦','✧','◈'];
  const mode = matchMedia('(min-width: 760px)');
  let last = null, winner = null, rotation = 0, busy = false, request = 0;
  const dec = n => Math.floor(n / 10) * 10;
  const url = path => new URL(path, base).href;
  const quietScroll = reduce => reduce ? 'instant' : 'smooth';

  function point(radius, angle) {
    const rad = (angle - 90) * Math.PI / 180;
    return [200 + radius * Math.cos(rad), 200 + radius * Math.sin(rad)];
  }
  function svg(tag, attrs, container, label) {
    const node = document.createElementNS(svgNS, tag);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    if (label) node.textContent = label;
    container.append(node);
    return node;
  }
  function engraveWheel() {
    for (let i = 0; i < 72; i++) {
      const [x1,y1] = point(185,i*5), [x2,y2] = point(i%3===0?175:181,i*5);
      svg('line',{x1,y1,x2,y2,stroke:i%3===0?'#c4a374':'#a17264','stroke-opacity':i%3===0?.88:.33},$('rr-ticks'));
    }
    for (let i = 0; i < labels.length; i++) {
      const step = 360 / labels.length;
      const [a,b] = point(165,i*step), [c,d] = point(165,(i+1)*step);
      svg('path',{d:`M200 200 L${a} ${b} A 165 165 0 0 1 ${c} ${d} Z`,fill:`url(#${['rr-burgundy','rr-dark','rr-red','rr-dark'][i%4]})`,stroke:'#bb8a69','stroke-width':.85},$('rr-slices'));
      const angle = (i + .5) * step, [x,y] = point(137,angle);
      svg('text',{x,y,'text-anchor':'middle','dominant-baseline':'central',fill:'#f0cd99','font-size':23,transform:`rotate(${angle} ${x} ${y})`},$('rr-slices'),labels[i]);
    }
  }
  function values() {
    return [genre.value, decade.value, rating.value, gems.checked];
  }
  function eligible() {
    const [g,d,r,h] = values();
    return catalog.filter(f => (!g || f.genres.includes(g)) && (!d || dec(f.year) === Number(d)) &&
      (!r || (f.rating !== null && f.rating >= Number(r))) && (!h || f.hidden));
  }
  function sync() {
    const total = eligible().length;
    const filtered = values().some(Boolean);
    count.textContent = !catalog.length ? 'Catalogue unavailable. Try reloading.' : total
      ? `${total} ${filtered ? 'matching ' : ''}film${total === 1 ? '' : 's'}`
      : 'No matches. Try fewer filters.';
    spin.disabled = busy || !total;
    clear.disabled = busy || !filtered;
    again.disabled = busy || !total;
    controls.forEach(c => { c.disabled = busy; });
    form.setAttribute('aria-busy',String(busy));
  }
  function selectChoices() {
    const genres = [...new Set(catalog.flatMap(f => f.genres))].sort((a,b) => a.localeCompare(b));
    const decades = [...new Set(catalog.map(f => dec(f.year)))].sort((a,b) => b-a);
    genres.forEach(v => genre.add(new Option(v,v)));
    decades.forEach(v => decade.add(new Option(`${v}s`,v)));
    $('rr-switch').hidden = !catalog.some(f => f.hidden);
  }
  function renderSaved() {
    const saved = !!(winner && window.thrillsWatchlist?.has(winner.watch));
    add.textContent = saved ? '✓ In My List' : 'Add to My List';
    add.setAttribute('aria-pressed',String(saved));
  }
  function reveal(film,id) {
    if (id !== request) return;
    winner = film;
    last = film.url;
    $('rr-winner-title').textContent = film.title;
    $('rr-year').textContent = String(film.year);
    $('rr-category').textContent = film.genre;
    score.textContent = film.rating === null ? 'Not rated' : `★ ${film.rating.toFixed(1)} / 10`;
    $('rr-gem-badge').hidden = !film.hidden;
    $('rr-premise').textContent = film.premise;
    $('rr-copy').hidden = true;
    $('rr-action-status').textContent = '';
    poster.alt = `${film.title} (${film.year}) poster`;
    poster.src = url(film.poster);
    view.href = url(film.url);
    if (previewBase) view.target = '_blank', view.rel = 'noopener noreferrer';
    result.hidden = false;
    result.classList.remove('rr-reveal');
    requestAnimationFrame(() => { if (id === request) result.classList.add('rr-reveal'); });
    renderSaved();
    busy = false;
    sync();
    note.textContent = `Tonight’s nightmare: ${film.title}, ${film.year}.`;
    $('rr-winner-title').focus({preventScroll:true});
    if (result.getBoundingClientRect().bottom > innerHeight - 12 || result.getBoundingClientRect().top < 0) {
      result.scrollIntoView({block:'start',behavior:quietScroll(reduced.matches)});
    }
  }
  async function run() {
    if (busy) return;
    const available = eligible();
    if (!available.length) { sync(); return; }
    const pool = available.length > 1 ? available.filter(f => f.url !== last) : available;
    const film = pool[Math.floor(Math.random() * pool.length)];
    const sector = Math.floor(Math.random() * labels.length);
    const stop = (360 - (sector + .5) * 360 / labels.length) % 360;
    const id = ++request;
    busy = true;
    result.hidden = true;
    sync();
    note.textContent = 'Spinning the wheel.';
    spin.innerHTML = '<span aria-hidden="true">✦</span> FATE IS TURNING';
    if (!mode.matches && wheel.getBoundingClientRect().bottom < innerHeight * .33 && !reduced.matches) {
      document.querySelector('.rr-machine').scrollIntoView({block:'center',behavior:'smooth'});
    }
    const end = rotation + 360 * 5 + ((stop - (rotation % 360) + 360) % 360);
    if (!reduced.matches && typeof wheel.animate === 'function') {
      const animation = wheel.animate([{transform:`rotate(${rotation}deg)`},{transform:`rotate(${end}deg)`}],
         {duration:2600,easing:'cubic-bezier(.12,.64,.13,1)',fill:'forwards'});
      try { await animation.finished; } catch { /* A cancelled animation still reveals its already selected film. */ }
      wheel.style.transform = `rotate(${stop}deg)`;
      animation.cancel();
    } else wheel.style.transform = `rotate(${stop}deg)`;
    rotation = stop;
    spin.innerHTML = '<span aria-hidden="true">✦</span> SPIN YOUR FATE';
    reveal(film,id);
  }
  form.addEventListener('submit', event => { event.preventDefault(); run(); });
  form.addEventListener('change',sync);
  clear.addEventListener('click',() => { form.reset(); sync(); });
  again.addEventListener('click',run);
  poster.addEventListener('error',() => poster.removeAttribute('src'));
  add.addEventListener('click',() => {
    if (!winner || !window.thrillsWatchlist) return;
    const status = window.thrillsWatchlist.add(winner.watch);
    renderSaved();
    $('rr-action-status').textContent = !status.persistent ? 'Saved for this page only. Browser storage is unavailable.' : status.added ? 'Added to My List.' : 'Already in My List.';
  });
  window.addEventListener('storage',renderSaved);
  share.addEventListener('click',async () => {
    if (!winner) return;
    const data = {title:`${winner.title} (${winner.year}) | Thrills And Chills`,url:url(winner.url)};
    try {
      if (typeof navigator.share === 'function') {
        try { await navigator.share(data); return; }
        catch (error) { if (error.name === 'AbortError') return; }
      }
      if (navigator.clipboard?.writeText) {
        try { await navigator.clipboard.writeText(data.url); $('rr-action-status').textContent = 'Film link copied.'; return; }
        catch { /* Fall back to a selectable URL. */ }
      }
      const copy = $('rr-copy');
      const input = copy.querySelector('input');
      input.value = data.url;
      copy.hidden = false;
      input.focus();
      input.select();
      $('rr-action-status').textContent = 'Copy the selected link to share this film.';
    } catch { $('rr-action-status').textContent = 'Sharing is unavailable in this browser.'; }
  });
  engraveWheel();
  selectChoices();
  gems.checked = new URLSearchParams(location.search).get("collection") === "hidden-gems";
  sync();
  if (gems.checked) run();
})();
