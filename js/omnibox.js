// Підказки для поля пошуку (S), як в адресному рядку: закладки, історія, пошукові підказки DuckDuckGo.
(() => {
  'use strict';
  const form = document.querySelector('form.row[data-key="s"]');
  const input = form && form.querySelector('input');
  if (!input) return;
  const hasApi = (n) => !!(globalThis.chrome && chrome[n]);

  const MAX_LOCAL = 4, MAX_SEARCH = 5, DELAY = 90;
  const list = document.createElement('ul');
  list.id = 'omni-list';
  list.className = 'omni';
  list.setAttribute('role', 'listbox');
  list.hidden = true;
  form.appendChild(list);
  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-expanded', 'false');
  input.setAttribute('aria-controls', 'omni-list');
  input.setAttribute('aria-autocomplete', 'list');

  let items = [], active = -1, typed = '', seq = 0, timer = 0, ctrl = null;

  const norm = (u) => u.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '');

  function render() {
    list.textContent = '';
    items.forEach((it, i) => {
      const li = document.createElement('li');
      li.id = 'omni-' + i;
      li.setAttribute('role', 'option');
      li.setAttribute('aria-selected', i === active ? 'true' : 'false');
      li.dataset.kind = it.kind;
      const k = document.createElement('span');
      k.className = 'k'; k.setAttribute('aria-hidden', 'true');
      k.textContent = it.kind === 'search' ? '⌕' : it.kind === 'bookmark' ? '★' : it.kind === 'top' ? '▲' : '↺';
      const t = document.createElement('span');
      t.className = 't'; t.textContent = it.kind === 'search' ? it.text : (it.title || norm(it.url));
      li.append(k, t);
      if (it.url) {
        const u = document.createElement('span');
        u.className = 'u'; u.textContent = norm(it.url);
        li.append(u);
      }
      li.addEventListener('mousedown', (e) => e.preventDefault());
      li.addEventListener('click', (e) => go(it, e.ctrlKey || e.metaKey || e.shiftKey));
      list.appendChild(li);
    });
    list.hidden = !items.length;
    input.setAttribute('aria-expanded', String(!!items.length));
    if (active >= 0) input.setAttribute('aria-activedescendant', 'omni-' + active);
    else input.removeAttribute('aria-activedescendant');
  }

  function close() { items = []; active = -1; seq++; clearTimeout(timer); if (ctrl) ctrl.abort(); render(); }

  function go(it, newTab) {
    const url = it.url || form.dataset.url.replace('%s', encodeURIComponent(it.text));
    if (newTab) window.open(url, '_blank', 'noopener'); else location.assign(url);
  }

  function setActive(i) {
    active = i;
    // як в омнібоксі: вибраний пункт підставляється в поле
    input.value = i >= 0 ? (items[i].url || items[i].text) : typed;
    render();
    if (i >= 0) list.children[i].scrollIntoView({ block: 'nearest' });
  }

  const chromeP = (fn) => new Promise((res) => {
    try { fn((r) => res(chrome.runtime && chrome.runtime.lastError ? [] : (r || []))); } catch { res([]); }
  });

  async function localItems(q) {
    const [bm, hist] = await Promise.all([
      hasApi('bookmarks') ? chromeP((cb) => chrome.bookmarks.search(q, cb)) : [],
      hasApi('history') ? chromeP((cb) => chrome.history.search({ text: q, maxResults: 20 }, cb)) : []
    ]);
    const out = [], seen = new Set();
    const add = (kind, title, url) => {
      if (!url || !/^https?:/i.test(url)) return;
      const key = norm(url);
      if (seen.has(key) || out.length >= MAX_LOCAL) return;
      seen.add(key); out.push({ kind, title, url });
    };
    bm.forEach((b) => add('bookmark', b.title, b.url));
    hist.sort((a, b) => (b.typedCount - a.typedCount) || (b.visitCount - a.visitCount))
      .forEach((h) => add('history', h.title, h.url));
    return out;
  }

  async function searchItems(q, signal) {
    try {
      const r = await fetch('https://duckduckgo.com/ac/?type=list&q=' + encodeURIComponent(q), { signal });
      const j = await r.json();
      // type=list -> [q, [suggestions]]; запасний формат -> [{phrase}]
      const arr = Array.isArray(j) && Array.isArray(j[1]) ? j[1] : (Array.isArray(j) ? j.map((x) => x.phrase) : []);
      return arr.filter((s) => typeof s === 'string' && s.toLowerCase() !== q.toLowerCase())
        .slice(0, MAX_SEARCH).map((text) => ({ kind: 'search', text }));
    } catch { return []; }
  }

  async function update() {
    const q = input.value.trim();
    typed = input.value;
    const my = ++seq;
    if (ctrl) ctrl.abort();
    if (!q) {
      if (!hasApi('topSites')) return close();
      const top = await chromeP((cb) => chrome.topSites.get(cb));
      if (my !== seq) return;
      items = top.slice(0, 6).map((t) => ({ kind: 'top', title: t.title, url: t.url }));
      active = -1; render(); return;
    }
    ctrl = new AbortController();
    const first = { kind: 'search', text: q };           // те, що набрано, завжди перший пункт
    const [local, remote] = await Promise.all([localItems(q), searchItems(q, ctrl.signal)]);
    if (my !== seq) return;
    items = [first, ...local, ...remote];
    active = -1; render();
  }
  const schedule = () => { clearTimeout(timer); timer = setTimeout(update, DELAY); };

  input.addEventListener('input', schedule);
  input.addEventListener('focus', update);
  input.addEventListener('blur', () => setTimeout(close, 120));
  input.addEventListener('keydown', (e) => {
    if (list.hidden && e.key === 'ArrowDown') { update(); return; }
    if (list.hidden) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(active + 1 >= items.length ? -1 : active + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(active - 1 < -1 ? items.length - 1 : active - 1); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (active >= 0) input.value = typed; close(); }
    else if (e.key === 'Enter' && active >= 0) {
      e.preventDefault(); e.stopImmediatePropagation();
      go(items[active], e.ctrlKey || e.metaKey || e.shiftKey);
    }
  }, true);
  form.addEventListener('submit', () => close());
})();
