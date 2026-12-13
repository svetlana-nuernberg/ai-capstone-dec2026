{
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const figs = JSON.parse($('#figs').textContent);
const main = $('main');

/* ---------- Stacked tables: label each cell with its column ---------- */
for (const t of $$('table.stack')) {
  const heads = [...t.rows[0].cells].map(c => c.textContent.trim());
  for (const r of [...t.rows].slice(1)) [...r.cells].forEach((c, i) => { c.dataset.l = heads[i] || ''; });
}

/* ---------- Illustration viewer ---------- */
const lb = $('#lb'), img = $('#lb-img');
let cur = -1, opener = null;
function showFig() {
  const f = figs[cur];
  img.src = f.src; img.alt = f.title;
  $('#lb-title').textContent = f.title;
  $('#lb-cap').textContent = f.caption;
  $('#lb-n').textContent = (cur + 1) + ' of ' + figs.length;
  $('#lb-sec').href = f.href;
  lb.classList.remove('zoom');
}
function openFig(id) {
  const i = figs.findIndex(f => f.id === id);
  if (i < 0) return;
  opener = document.activeElement; cur = i; showFig();
  lb.hidden = false; document.body.classList.add('lb-on');
  $('#lb-x').focus();
}
function closeFig() {
  lb.hidden = true; document.body.classList.remove('lb-on');
  if (opener && opener.focus) opener.focus();
}
function step(d) { cur = (cur + d + figs.length) % figs.length; showFig(); }
$('#lb-x').addEventListener('click', closeFig);
$('#lb-prev').addEventListener('click', () => step(-1));
$('#lb-next').addEventListener('click', () => step(1));
$('#lb-sec').addEventListener('click', closeFig);
img.addEventListener('click', () => lb.classList.toggle('zoom'));
lb.addEventListener('click', e => { if (e.target === lb) closeFig(); });
document.addEventListener('keydown', e => {
  if (lb.hidden) {
    if ((e.key === '/' || (e.key === 'f' && (e.metaKey || e.ctrlKey))) && document.activeElement !== q) { e.preventDefault(); openFind(); }
    if (e.key === 'Escape') closeToc();
    return;
  }
  if (e.key === 'Escape') closeFig();
  else if (e.key === 'ArrowRight') step(1);
  else if (e.key === 'ArrowLeft') step(-1);
  else if (e.key === 'Tab') {
    const f = $$('button, a[href]', lb).filter(x => x.offsetParent);
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
});
document.addEventListener('click', e => {
  const a = e.target.closest('[data-fig], a[href^="#fig-"]');
  if (!a || lb.contains(a)) return;
  e.preventDefault();
  openFig(a.dataset.fig || a.getAttribute('href').slice(5));
});

/* ---------- Anchors: fall back to a heading whose id starts with the hash ---------- */
function goHash() {
  const h = decodeURIComponent(location.hash.slice(1));
  if (!h) return;
  if (h.startsWith('fig-') && !document.getElementById(h)) { openFig(h.slice(4)); return; }
  if (document.getElementById(h)) return;
  const el = $$('main [id]').find(x => x.id.startsWith(h));
  if (el) el.scrollIntoView();
}
window.addEventListener('hashchange', goHash);
goHash();

/* ---------- Contents: active section ---------- */
const heads = $$('.doc h2[id], .doc h3[id]');
const tocLinks = $$('.toc a, .row a');
const row = $('.row');
let lastOn = '';
function spy() {
  let on = heads[0];
  for (const h of heads) { if (h.getBoundingClientRect().top < 140) on = h; else break; }
  if (!on || on.id === lastOn) return;
  lastOn = on.id;
  let h2 = on;
  if (on.tagName === 'H3') { const i = heads.indexOf(on); for (let j = i; j >= 0; j--) if (heads[j].tagName === 'H2') { h2 = heads[j]; break; } }
  for (const a of tocLinks) {
    const id = a.getAttribute('href').slice(1);
    a.classList.toggle('on', id === on.id || (a.closest('.row') && id === h2.id));
  }
  const ra = row && $('a.on', row);
  if (ra && row.offsetParent) row.scrollTo({ left: ra.offsetLeft - 24, behavior: 'smooth' });
}
let tick = false;
window.addEventListener('scroll', () => { if (!tick) { tick = true; requestAnimationFrame(() => { spy(); tick = false; }); } }, { passive: true });
spy();

const toc = $('.toc');
function closeToc() { toc.classList.remove('open'); }
$$('.toc-btn').forEach(b => b.addEventListener('click', () => { toc.classList.add('open'); const a = $('a.on', toc) || $('a', toc); a && a.focus(); }));
$('.toc-x').addEventListener('click', closeToc);
toc.addEventListener('click', e => { if (e.target.closest('a')) closeToc(); });

/* ---------- Find in page ---------- */
const findBox = $('.find'), q = $('#find'), qn = $('#find-n');
let hits = [], hi = -1, timer = 0;
function openFind() { findBox.classList.add('open'); q.focus(); q.select(); }
$('.find-btn').addEventListener('click', openFind);
function clearHits() {
  const parents = new Set();
  for (const m of $$('mark.hit', main)) { parents.add(m.parentNode); m.replaceWith(document.createTextNode(m.textContent)); }
  parents.forEach(p => p.normalize());
  hits = []; hi = -1;
}
function search() {
  clearHits();
  const term = q.value.trim().toLowerCase();
  if (term.length < 2) { qn.textContent = ''; return; }
  const walk = document.createTreeWalker(main, NodeFilter.SHOW_TEXT, {
    acceptNode: n => (!n.nodeValue.toLowerCase().includes(term) || n.parentElement.closest('script, style, .gal')) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT
  });
  const nodes = [];
  while (walk.nextNode()) nodes.push(walk.currentNode);
  for (const n of nodes) {
    let node = n, idx;
    while (node && (idx = node.nodeValue.toLowerCase().indexOf(term)) > -1 && hits.length < 400) {
      const m = document.createElement('mark'); m.className = 'hit';
      const rest = node.splitText(idx); node = rest.splitText(term.length);
      m.textContent = rest.nodeValue; rest.replaceWith(m); hits.push(m);
    }
  }
  qn.textContent = hits.length ? '' : 'No match';
  if (hits.length) go(0);
}
function go(d) {
  if (!hits.length) return;
  if (hi > -1) hits[hi].classList.remove('cur');
  hi = (hi + d + hits.length) % hits.length;
  hits[hi].classList.add('cur');
  const box = hits[hi].closest('details'); if (box && !box.open) box.open = true;
  hits[hi].scrollIntoView({ block: 'center' });
  qn.textContent = (hi + 1) + ' of ' + hits.length;
}
q.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(search, 220); });
q.addEventListener('keydown', e => {
  if (e.key === 'Enter') { e.preventDefault(); if (!hits.length) search(); else go(e.shiftKey ? -1 : 1); }
  if (e.key === 'Escape') { q.value = ''; clearHits(); qn.textContent = ''; findBox.classList.remove('open'); q.blur(); }
});

/* ---------- RICE tables: sortable, with score bars ---------- */
const num = s => { const v = parseFloat(s.replace(/[,%\s]/g, '')); return isNaN(v) ? null : v; };
const scoreCol = t => [...t.rows[0].cells].findIndex(c => /^Score/.test(c.textContent.trim()));
const riceTables = $$('table').filter(t => scoreCol(t) > -1 && [...t.rows[0].cells].some(c => /Reach/.test(c.textContent)));
// one scale for every RICE table on the page, so the folded Later rows compare fairly with the MVP rows
const max = Math.max(...riceTables.flatMap(t => [...t.tBodies[0].rows].map(r => num(r.cells[scoreCol(t)].textContent) || 0)));
for (const t of riceTables) {
  const hs = [...t.rows[0].cells];
  const si = scoreCol(t);
  const body = t.tBodies[0], rows = [...body.rows];
  rows.forEach((r, i) => {
    r.dataset.i = i;
    const c = r.cells[si];
    c.classList.add('num');
    c.insertAdjacentHTML('beforeend', `<span class="sbar" style="width:${Math.round((num(c.textContent) || 0) / max * 100)}%"></span>`);
    if (/\bL\d/.test(r.textContent.slice(0, 40))) r.classList.add('later');
    [...r.cells].forEach((cell, j) => { if (j && num(cell.textContent) !== null && /^[\d.,%\s]+$/.test(cell.textContent.trim())) cell.classList.add('num'); });
  });
  hs.forEach((h, j) => {
    const label = h.textContent.trim();
    h.innerHTML = `<button type="button">${label}<span class="ic" aria-hidden="true">unfold_more</span></button>`;
    const b = h.firstChild;
    b.addEventListener('click', () => {
      const dir = b.getAttribute('aria-sort') === 'descending' ? 1 : -1;
      hs.forEach(x => x.firstChild.removeAttribute('aria-sort'));
      b.setAttribute('aria-sort', dir === 1 ? 'ascending' : 'descending');
      b.lastChild.textContent = dir === 1 ? 'arrow_upward' : 'arrow_downward';
      const key = r => { const v = num(r.cells[j].textContent); return v === null ? r.cells[j].textContent.trim().toLowerCase() : v; };
      [...body.rows].sort((a, c) => { const x = key(a), y = key(c); return (x > y ? 1 : x < y ? -1 : a.dataset.i - c.dataset.i) * dir; }).forEach(r => body.appendChild(r));
    });
  });
}

// Curb-to-CRM loop: run the dot once, when the diagram scrolls into view
{
  const loop = document.querySelector('.loop');
  if (loop) {
    if (!('IntersectionObserver' in window)) loop.classList.add('seen');
    else {
      const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { loop.classList.add('seen'); io.disconnect(); } }), { threshold: 0.5 });
      io.observe(loop);
    }
  }
}
}
