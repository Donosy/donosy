const app = document.getElementById("app");
let DATA = null;
let SEARCH_IDX = null;
let SEARCH_READY = false;
let SEARCH_LOADING = false;

const SOURCE_LABELS = {
  fuw: "fuw.edu.pl (web)",
  pipermail: "pipermail (2012–2017)",
  usenet: "usenet.nereid.pl",
  wayback: "Wayback Machine",
  "donosy-l-mail": "skrzynka donosy-l",
  pawlak: "J. M. Pawlak",
  "fuw-variant": "fuw.edu.pl (web)",
  "usenet-variant": "usenet.nereid.pl",
};

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));
}

function badge(source) {
  return `<span class="badge ${esc(source)}">${esc(SOURCE_LABELS[source] || source)}</span>`;
}

const mdRenderer = new marked.Renderer();
mdRenderer.link = (href, title, text) => {
  const target = /\.md(#.*)?$/.test(href)
    ? `#/doc/${href.replace(/\.md(#.*)?$/, "").toLowerCase()}`
    : href;
  return `<a href="${target}"${title ? ` title="${title}"` : ""}>${text}</a>`;
};
marked.setOptions({ renderer: mdRenderer });

/* ── Search index ── */
async function loadSearchIndex() {
  if (SEARCH_READY || SEARCH_LOADING) return;
  SEARCH_LOADING = true;
  try {
    const res = await fetch("search.json", { cache: "no-store" });
    SEARCH_IDX = await res.json();
    SEARCH_READY = true;
  } catch (e) {
    console.warn("Could not load search index:", e);
  }
  SEARCH_LOADING = false;
}

/* ── Diacritics-insensitive normalization for search ── */
const DIAC_MAP = {ą:"a",ć:"c",ę:"e",ł:"l",ń:"n",ó:"o",ś:"s",ź:"z",ż:"z",
  Ą:"A",Ć:"C",Ę:"E",Ł:"L",Ń:"N",Ó:"O",Ś:"S",Ź:"Z",Ż:"Z"};
function norm(s) {
  return s.toLowerCase().replace(/[ąćęłńóśźżĄĆĘŁŃÓŚŹŻ]/g, c => DIAC_MAP[c] || c)
    .replace(/[^a-z0-9]/g, "");
}

// index ids: "6929" or a variant such as "512A"; variants sort right after their base number
const idNum = (id) => parseInt(id, 10) + (/^\d+$/.test(id) ? 0 : 0.5);
const idLabel = (id) => (/^\d+$/.test(id) ? String(id).padStart(4, "0") : id);

function searchIndex(query) {
  if (!SEARCH_IDX || !query.trim()) return [];
  const terms = [...new Set(query.trim().split(/\s+/).map(norm).filter(t => t.length >= 2))];
  if (!terms.length) return [];

  // issueN -> { hits: distinct query terms found, score: total occurrences }
  const found = {};
  for (const term of terms) {
    const raw = SEARCH_IDX.idx[term];
    if (!raw) continue;
    for (const entry of raw.split(",")) {
      const [nStr, cStr] = entry.split(":");
      const n = nStr;
      const f = found[n] || (found[n] = { hits: 0, score: 0 });
      f.hits += 1;
      f.score += parseInt(cStr, 10) || 1;
    }
  }

  // Issues containing more of the query words first, then by occurrences
  return Object.entries(found)
    .sort((a, b) => b[1].hits - a[1].hits || b[1].score - a[1].score || idNum(a[0]) - idNum(b[0]) || (a[0] < b[0] ? -1 : 1))
    .map(([n, f]) => ({ n, hits: f.hits, score: f.score }));
}

const SNIP_CACHE = {};
async function contextSnippet(n, query) {
  if (SNIP_CACHE[n] !== undefined) return SNIP_CACHE[n];
  const file = `${idLabel(n)}.txt`;
  let text = "";
  try { text = await fetch(`issues/${file}`).then((r) => r.text()); } catch (e) { /* ignore */ }
  const flat = text.replace(/\s+/g, " ");
  const terms = query.trim().split(/\s+/).map(norm).filter(t => t.length >= 2);
  // locate first word whose normalized form is a query term
  let pos = -1;
  const re = /[A-Za-z0-9ĄąĆćĘęŁłŃńÓóŚśŹźŻż]+/g;
  let m;
  while ((m = re.exec(flat))) {
    if (terms.includes(norm(m[0]))) { pos = m.index; break; }
  }
  const start = Math.max(0, pos < 0 ? 0 : pos - 120);
  let snip = flat.slice(start, start + 320).trim();
  if (start > 0) snip = "… " + snip;
  SNIP_CACHE[n] = snip;
  return snip;
}

// Escapes text and wraps every word whose normalized form is a query term in <mark>
function highlightSnippet(text, query) {
  text = text || "";
  const terms = new Set((query || "").trim().split(/\s+/).map(norm).filter(t => t.length >= 2));
  if (!terms.size) return esc(text);
  const re = /[A-Za-z0-9ĄąĆćĘęŁłŃńÓóŚśŹźŻż]+/g;
  let out = "", last = 0, m;
  while ((m = re.exec(text))) {
    if (!terms.has(norm(m[0]))) continue;
    out += esc(text.slice(last, m.index)) + `<mark>${esc(m[0])}</mark>`;
    last = m.index + m[0].length;
  }
  return out + esc(text.slice(last));
}

/* ── Search page rendering ── */
function plTrafien(n) {
  if (n === 1) return "1 trafienie";
  const m10 = n % 10, m100 = n % 100;
  return `${n} ${m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? "trafienia" : "trafień"}`;
}

function pageList(cur, total) {
  const pages = new Set([1, total, cur - 1, cur, cur + 1]);
  const out = [];
  let prev = 0;
  for (const p of [...pages].filter((p) => p >= 1 && p <= total).sort((x, y) => x - y)) {
    if (p - prev > 1) out.push("…");
    out.push(p);
    prev = p;
  }
  return out;
}

async function renderSearch(d, query) {
  if (!SEARCH_READY) {
    app.innerHTML = `<div class="search-loading">Ładowanie indeksu wyszukiwania…</div>`;
    await loadSearchIndex();
  }
  if (!SEARCH_IDX) {
    app.innerHTML = `<p>Nie udało się załadować indeksu wyszukiwania.</p>`;
    return;
  }

  const t0 = performance.now();
  const all = searchIndex(query);
  const elapsed = Math.round(performance.now() - t0);
  const yearOf = (r) => (SEARCH_IDX.meta[String(r.n)] || {}).y;
  const years = [...new Set(all.map(yearOf).filter(Boolean))].sort();

  const PAGE = 20;
  const state = { year: "", sort: "rel", page: 1 };

  app.innerHTML = `<a class="back-link" href="#/archive">← Archiwum</a>
    <h1>Przeszukaj archiwum Donosów</h1>
    <p class="iv-sub">Wyszukiwanie w pełnej treści wszystkich numerów (1989–2025).</p>
    <form class="sp-form" id="sp-form" role="search">
      <div class="sp-field">${ICON('<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>')}
        <input type="search" id="sp-input" value="${esc(query)}" autocomplete="off" aria-label="Szukaj" />
        <button type="button" class="sp-clear" id="sp-clear" aria-label="Wyczyść">✕</button>
      </div>
      <button type="submit" class="sp-go">Szukaj</button>
    </form>
    <div class="sp-bar">
      <p class="search-status" id="sp-status"></p>
      <div class="sp-filters">
        <select id="sp-year" aria-label="Rok"><option value="">Wszystkie lata</option>${years.map((y) => `<option value="${y}">${y}</option>`).join("")}</select>
        <label>Sortuj: <select id="sp-sort"><option value="rel">Trafność</option><option value="old">Najstarsze</option><option value="new">Najnowsze</option></select></label>
      </div>
    </div>
    <div class="search-results" id="sr-list"></div>
    <nav class="sp-pages" id="sp-pages" aria-label="Strony wyników"></nav>`;

  const $ = (id) => document.getElementById(id);
  $("sp-form").onsubmit = (e) => {
    e.preventDefault();
    const q = $("sp-input").value.trim();
    if (q) location.hash = `#/search/${encodeURIComponent(q)}`;
  };
  $("sp-clear").onclick = () => { $("sp-input").value = ""; $("sp-input").focus(); };

  function draw() {
    let rows = state.year ? all.filter((r) => String(yearOf(r)) === state.year) : all.slice();
    if (state.sort === "old") rows.sort((x, y) => idNum(x.n) - idNum(y.n));
    else if (state.sort === "new") rows.sort((x, y) => idNum(y.n) - idNum(x.n));
    const pages = Math.max(1, Math.ceil(rows.length / PAGE));
    state.page = Math.min(state.page, pages);
    $("sp-status").innerHTML = rows.length
      ? `Znaleziono <b>${rows.length}</b> ${rows.length === 1 ? "wynik" : "wyników"} dla „${esc(query)}" (${elapsed} ms)`
      : `Brak wyników dla „${esc(query)}". Spróbuj innych słów kluczowych.`;

    const list = $("sr-list");
    list.innerHTML = "";
    for (const r of rows.slice((state.page - 1) * PAGE, state.page * PAGE)) {
      const meta = SEARCH_IDX.meta[String(r.n)];
      const label = idLabel(r.n);
      const href = `#/issue/${label}/find/${encodeURIComponent(query)}`;
      const a = document.createElement("a");
      a.className = "search-result";
      a.href = href;
      a.innerHTML = `<span class="sr-ico">${ICONS.doc}</span><div class="sr-main">
        <div class="sr-header"><span class="sr-num">#${esc(label)}</span>` +
        (meta && meta.d ? `<span class="sr-date">${ICONS.cal.replace('width="22" height="22"', 'width="16" height="16"')}${esc(meta.d)}</span>` : "") +
        (meta && meta.s ? badge(meta.s) : "") +
        `</div><div class="sr-snippet">…</div>
        <div class="sr-foot"><span>Donosy #${esc(label)} · ${plTrafien(r.score)}</span><span class="sr-open">Otwórz numer ↗</span></div></div>`;
      list.appendChild(a);
      contextSnippet(r.n, query).then((s) => {
        a.querySelector(".sr-snippet").innerHTML = highlightSnippet(s, query);
      });
    }

    const nav = $("sp-pages");
    nav.innerHTML = pages < 2 ? "" :
      `<button type="button" data-p="${state.page - 1}" ${state.page === 1 ? "disabled" : ""}>‹ Poprzednia</button>` +
      pageList(state.page, pages).map((p) => p === "…" ? `<span class="gap">…</span>` : `<button type="button" data-p="${p}" class="${p === state.page ? "on" : ""}">${p}</button>`).join("") +
      `<button type="button" data-p="${state.page + 1}" ${state.page === pages ? "disabled" : ""}>Następna ›</button>`;
    nav.querySelectorAll("button[data-p]").forEach((b) => {
      b.onclick = () => { state.page = Number(b.dataset.p); draw(); window.scrollTo({ top: 0 }); };
    });
  }
  $("sp-year").onchange = (e) => { state.year = e.target.value; state.page = 1; draw(); };
  $("sp-sort").onchange = (e) => { state.sort = e.target.value; state.page = 1; draw(); };
  draw();
  document.title = `Szukaj: ${query} — Donosy`;
}

async function renderDoc(file, title) {
  app.innerHTML = `<p>Ładowanie…</p>`;
  const text = await fetch(file, { cache: "no-store" }).then((r) => r.text()).catch(() => "*(błąd wczytywania pliku)*");
  let html = `<a class="back-link" href="#/">← Strona główna</a>`;
  html += `<div class="markdown-doc">${marked.parse(text)}</div>`;
  app.innerHTML = html;
  document.title = title;
}

const ICON = (p) => `<svg class="ico" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
const ICONS = {
  doc: ICON('<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h7M9 17h7"/>'),
  cal: ICON('<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>'),
  tag: ICON('<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1"/>'),
  people: ICON('<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.5 2.7-6 6-6s6 2.5 6 6"/><path d="M16 5a3 3 0 0 1 0 6M18 14c2 .7 3 2.6 3 5"/>'),
  info: ICON('<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>'),
  heart: ICON('<path d="M12 20s-8-5-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 9c0 6-8 11-8 11z"/>'),
};

async function renderDedication() {
  app.innerHTML = `<p>Ładowanie…</p>`;
  let text = await fetch("DEDICATION.md", { cache: "no-store" }).then((r) => r.text()).catch(() => "*(błąd wczytywania pliku)*");
  text = text.replace(/^# .*\n/, "");
  const [main, outro] = text.split(/\n---\n/);
  const [intro, words] = main.split(/\n(?=## W jej własnych słowach)/);
  app.innerHTML = `<div class="hist">
    <a class="back-link" href="#/">← Strona główna</a>
    <div class="hist-head">
      <div><h1>Dla Leny</h1><p class="iv-sub">Helena Białkowska, redaktor naczelna Donosów</p></div>
    </div>
    <div>
      <div class="markdown-doc">${prose(marked.parse(intro))}
        ${words ? prose(marked.parse(words)) : ""}
      </div>
    </div>
    ${outro ? `<div class="hist-thanks">${prose(marked.parse(outro.trim()))}</div>` : ""}
  </div>`;
  document.title = "Dedykacja — Donosy";
}

// mark source lines and quote signatures so they can be set as quiet notes
// straight quotes in text (not in tags) become Polish „…”
function polishQuotes(html) {
  let open = true;
  return html.split(/(<[^>]+>)/).map((part) => part.startsWith("<") ? part
    : part.replace(/&quot;|"/g, () => { const q = open ? "„" : "”"; open = !open; return q; })).join("");
}

function prose(html) {
  return polishQuotes(html)
    .replace(/<p>(Źródło:|Zobacz też:)/g, '<p class="source">$1')
    .replace(/<p>(— )/g, '<p class="attrib">$1')
    // links between the .md files point at the site's own pages
    .replace(/<a href="[^"]*"><code>HISTORY\.md<\/code><\/a>/g, '<a href="#/doc/history">historii Donosów</a>')
    .replace(/<a href="[^"]*"><code>DEDICATION\.md<\/code><\/a>/g, '<a href="#/doc/dedication">dedykacji</a>');
}

async function loadHistory() {
  let text = await fetch("HISTORY.md", { cache: "no-store" }).then((r) => r.text()).catch(() => "*(błąd wczytywania pliku)*");
  text = text.replace(/^# .*\n/, "");
  const [main, thanks] = text.split(/\n---\n/);
  const [intro, roster] = main.split(/\n(?=## Skład redakcji)/);
  return { intro, roster, thanks };
}

async function renderHistory() {
  app.innerHTML = `<p>Ładowanie…</p>`;
  const { intro, roster, thanks } = await loadHistory();
  app.innerHTML = `<div class="hist">
    <a class="back-link" href="#/">← Strona główna</a>
    <div class="hist-head">
      <div><h1>Historia Donosów</h1><p class="iv-sub">Pierwsza polska gazeta internetowa (1989–2025)</p></div>
    </div>
    <div class="markdown-doc">${prose(marked.parse(intro))}
      ${roster ? `<p class="hist-next">Kto tworzył Donosy: <a href="#/doc/team">Skład redakcji</a></p>` : ""}
    </div>
    ${thanks ? `<div class="hist-thanks">${marked.parse(thanks.trim())}</div>` : ""}
  </div>`;
  document.title = "Historia — Donosy";
}

async function renderTeam() {
  app.innerHTML = `<p>Ładowanie…</p>`;
  const { roster } = await loadHistory();
  const body = (roster || "").replace(/^## Skład redakcji\s*\n/, "");
  app.innerHTML = `<div class="hist hist-wide">
    <a class="back-link" href="#/doc/history">← Historia</a>
    <div class="hist-head">
      <div><h1>Skład redakcji</h1><p class="iv-sub">Redakcja i kolportaż Donosów, 1989–2025</p></div>
    </div>
    <div class="markdown-doc hist-roster">${prose(marked.parse(body)).replace(/(<blockquote>[\s\S]*?<\/blockquote>)\s*(<blockquote>[\s\S]*?<\/blockquote>)/, '<div class="hist-cards">$1$2</div>')}</div>
  </div>`;
  document.title = "Skład redakcji — Donosy";
}

async function loadData() {
  if (DATA) return DATA;
  const res = await fetch("data.json", { cache: "no-store" });
  DATA = await res.json();
  return DATA;
}

// floor, so an incomplete archive never reads as 100%
function fmtPct(d) {
  if (d.totalRecovered >= d.lastNumber) return "100";
  return (Math.floor((d.totalRecovered / d.lastNumber) * 1000) / 10).toFixed(1).replace(".", ",");
}

function renderLanding(d) {
  const pct = fmtPct(d);
  document.title = "Donosy — Dziennik Liberalny";
  app.innerHTML = `
    <section class="hero">
      <h1>Donosy <small>Dziennik Liberalny</small></h1>
      <p class="tagline">Pierwsza polska gazeta internetowa, 1989–2025.</p>
      <p class="hero-actions">
        <a class="btn primary" href="#/archive">Przeglądaj archiwum</a>
        <a class="btn" href="#/doc/history">Historia</a>
        <a class="btn" href="#/doc/dedication">Dedykacja</a>
      </p>
    </section>

    <section class="landing-intro">
      <div>
        <p><em>Donosy</em> to codzienny biuletyn z najważniejszymi wiadomościami z kraju, pisany
        hobbystycznie przez fizyków z Uniwersytetu Warszawskiego i rozsyłany e-mailem oraz przez Usenet.
        Pierwszy numer ukazał się 2 sierpnia 1989 roku, ostatni, #6949, 31 lipca 2025.</p>
        <p>Krótkie, tekstowe wiadomości, bez obrazków, z własnym numerem ISSN 0867-6860.
        Założył je Ksawery Stojda, a tworzyli m.in. Michał Jankowski, Michał Pawlak i Lena Białkowska,
        redaktor naczelna od 1994 roku.</p>
        <p class="summary">W archiwum jest ${d.totalRecovered} z ${d.lastNumber} numerów (${pct}%).
        <a href="#/archive">Przeglądaj</a></p>
      </div>
      <figure>
        <img src="donosyinfo.png" width="840" height="573" loading="lazy"
          alt="Strona donosy.info w przeglądarce: ASCII-owy napis DONOSY i opis „najstarsza polska gazeta internetowa”">
        <figcaption>Strona donosy.info w ostatnich latach: „najstarsza polska gazeta internetowa. Istniejemy od roku 1989, czyli dłużej, niż działa polski internet.”</figcaption>
      </figure>
    </section>

    <section class="timeline">
      <h2>Kiedy zaczęły się Donosy</h2>
      <figure>
        <img src="timeline.png" width="2172" height="724" loading="lazy"
          alt="Oś czasu: 4 czerwca 1989 częściowo wolne wybory; 2 sierpnia 1989 pierwszy numer Donosów; 9 listopada 1989 upadek muru berlińskiego; 29 grudnia 1989 przywrócenie nazwy Rzeczpospolita Polska; 17 sierpnia 1991 początek internetu w Polsce; 26 grudnia 1991 rozpad ZSRR; 20 maja 1996 TP S.A. udostępnia ogólnopolski dostęp do internetu">
        <figcaption>Donosy ruszyły między czerwcowymi wyborami a upadkiem muru berlińskim, dwa lata przed pierwszym polskim połączeniem z internetem.</figcaption>
      </figure>
    </section>`;
}

function renderArchive(d) {
  const years = Object.keys(d.years).sort();
  // floor, so an incomplete archive never reads as 100%
  const pct = fmtPct(d);
  document.title = "Archiwum — Donosy";
  let html = `<h1>Archiwum</h1>`;
  html += `<p class="summary">Odzyskano ${d.totalRecovered} z ${d.lastNumber} numerów (${pct}%). `;
  html += `Numery specjalne: ${d.specials.join(", ")}. `;
  html += `<a href="#/variants">Warianty i duplikaty numeracji →</a></p>`;
  html += `<div class="year-grid">`;
  const range = {};
  for (const i of d.issues) {
    if (i.variant || !i.date) continue;
    const r = (range[i.date.y] ||= { min: i.n, max: i.n });
    r.min = Math.min(r.min, i.n);
    r.max = Math.max(r.max, i.n);
  }
  for (const y of years) {
    const c = d.years[y];
    const r = range[y];
    const total = c.recovered + c.gaps;
    const pctY = total ? Math.round((c.recovered / total) * 100) : 0;
    html += `<a class="year-card" href="#/year/${y}">
      <div class="y">${y}</div>
      ${r ? `<div class="nums">#${r.min}–${r.max}</div>` : ""}
      <div class="counts">${c.recovered}/${total}${c.gaps ? `, ${c.gaps} brak` : ""}</div>
      <div class="bar"><span style="width:${pctY}%"></span></div>
    </a>`;
  }
  html += `</div>`;
  app.innerHTML = html;
}

const MONTHS_PL = ["Styczeń", "Luty", "Marzec", "Kwiecień", "Maj", "Czerwiec", "Lipiec", "Sierpień", "Wrzesień", "Październik", "Listopad", "Grudzień"];
const WEEKDAYS_PL = ["Pn", "Wt", "Śr", "Cz", "Pt", "So", "Nd"];

function renderYear(d, year, highlight) {
  document.title = `${year} — Donosy`;
  const y = Number(year);
  const years = Object.keys(d.years).map(Number).sort((a, b) => a - b);
  const issues = d.issues.filter((i) => i.date && i.date.y === y);
  const gaps = d.gaps.filter((g) => g.estYear === y);
  const plain = issues.filter((i) => !i.variant);
  const first = plain.reduce((m, i) => Math.min(m, i.n), Infinity);
  const last = plain.reduce((m, i) => Math.max(m, i.n), 0);

  const byDay = {};
  for (const i of issues) (byDay[`${i.date.m}-${i.date.d}`] ||= []).push(i);
  for (const list of Object.values(byDay)) list.sort((a, b) => a.n - b.n || a.label.localeCompare(b.label));
  const short = (i) => `#${i.label.replace(/^0+/, "")}`;

  const idx = years.indexOf(y);
  const prev = years[idx - 1], next = years[idx + 1];

  let html = `<div class="yp">
    <a class="crumbs" href="#/archive">‹ Archiwum</a> <span class="crumbs">/ Rok ${esc(year)}</span>
    <section class="yp-top">
      <div>
        <h1>${esc(year)}</h1>
        <p class="yp-desc">Wybierz dzień lub odszukaj wydanie po numerze.${gaps.length ? ` Brakuje: ${gaps.map((g) => `#${g.n}`).join(", ")}.` : ""}</p>
        <div class="yp-stats">
          <div><b>${issues.length}</b><span>wydań w roku</span></div>
          <div><b>12</b><span>miesięcy</span></div>
          <div><b>${plain.length ? `#${first}–#${last}` : "—"}</b><span>zakres numerów</span></div>
          ${gaps.length ? `<div><b>${gaps.length}</b><span>${gaps.length === 1 ? "brak" : "braków"}</span></div>` : ""}
        </div>
      </div>
      <form class="yp-search" id="issue-form">
        <label for="issue-input">Przejdź do numeru wydania</label>
        <div class="yp-form"><input id="issue-input" type="number" min="1" placeholder="np. 1234" autocomplete="off"><button class="go" type="submit">Znajdź ↗</button></div>
        <p>Wyszukaj konkretny numer bez znajomości daty. Wynik zostanie podświetlony w kalendarzu.</p>
        <div class="yp-notice" id="issue-notice" aria-live="polite"></div>
      </form>
    </section>
    <div class="yp-toolbar">
      <div><h2>Przeglądaj według daty</h2><p>Numer wydania widoczny pod dniem · kliknięcie otwiera wydanie</p></div>
      <div class="yp-years">
        ${prev ? `<a class="btn-y" href="#/year/${prev}" aria-label="Poprzedni rok">‹</a>` : `<span class="btn-y off">‹</span>`}
        <strong>${esc(year)}</strong>
        ${next ? `<a class="btn-y" href="#/year/${next}" aria-label="Następny rok">›</a>` : `<span class="btn-y off">›</span>`}
      </div>
    </div>
    <div class="yp-months">`;

  for (let m = 1; m <= 12; m++) {
    const inMonth = issues.filter((i) => i.date.m === m).length;
    const lead = (new Date(y, m - 1, 1).getDay() + 6) % 7; // Monday-first
    const days = new Date(y, m, 0).getDate();
    html += `<section class="yp-month"><div class="yp-month-head"><h3>${MONTHS_PL[m - 1]}</h3><span class="count">${inMonth} ${inMonth === 1 ? "wydanie" : "wydań"}</span></div><div class="yp-cal">`;
    html += WEEKDAYS_PL.map((w) => `<span class="dow">${w}</span>`).join("");
    html += `<span class="blank"></span>`.repeat(lead);
    for (let day = 1; day <= days; day++) {
      const list = byDay[`${m}-${day}`] || [];
      const stamp = `${day}.${String(m).padStart(2, "0")}.${year}`;
      if (!list.length) {
        html += `<span class="day empty" title="Brak wydania ${stamp}"><span class="date">${day}</span></span>`;
      } else if (list.length === 1) {
        const i = list[0];
        html += `<a id="issue-${esc(i.label)}" class="day" href="#/issue/${esc(i.label)}" title="${stamp} · Donosy ${short(i)} · ${esc(SOURCE_LABELS[i.source] || i.source)}"><span class="date">${day}</span><span class="issue">${short(i)}</span></a>`;
      } else {
        html += `<div class="day multi"><span class="date">${day}</span>${list.map((i) => `<a id="issue-${esc(i.label)}" class="issue" href="#/issue/${esc(i.label)}" title="${stamp} · Donosy ${short(i)}">${short(i)}</a>`).join("")}</div>`;
      }
    }
    html += `</div></section>`;
  }
  html += `</div>
    <div class="yp-legend"><span><i class="key"></i> Dostępne wydanie</span><span><i class="key missing"></i> Brak wydania</span></div>
  </div>`;
  app.innerHTML = html;

  const notice = document.getElementById("issue-notice");
  const mark = (label) => {
    document.querySelectorAll(".selected").forEach((e) => e.classList.remove("selected"));
    const el = document.getElementById(`issue-${label}`);
    if (!el) return false;
    (el.classList.contains("day") ? el : el.closest(".day")).classList.add("selected");
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    return true;
  };
  if (highlight) {
    const label = String(highlight).padStart(4, "0");
    if (mark(label)) notice.textContent = `Znaleziono: Donosy #${Number(highlight)}`;
  }
  document.getElementById("issue-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const n = parseInt(document.getElementById("issue-input").value, 10);
    if (!Number.isInteger(n) || n < 1) return;
    const label = String(n).padStart(4, "0");
    const hit = d.issues.find((i) => i.label === label);
    if (!hit) {
      notice.textContent = d.gaps.some((g) => g.n === n)
        ? `Numeru #${n} brakuje w archiwum.`
        : `Nie ma numeru #${n} w archiwum.`;
      return;
    }
    if (hit.date && hit.date.y !== y) {
      location.hash = `#/year/${hit.date.y}/${n}`;
      return;
    }
    if (mark(label)) notice.textContent = `Znaleziono: ${hit.date.d}.${String(hit.date.m).padStart(2, "0")}.${hit.date.y} · Donosy #${n}`;
  });
}

const MONTHS_GEN = ["stycznia", "lutego", "marca", "kwietnia", "maja", "czerwca", "lipca", "sierpnia", "września", "października", "listopada", "grudnia"];
const WEEKDAYS_FULL = ["Niedziela", "Poniedziałek", "Wtorek", "Środa", "Czwartek", "Piątek", "Sobota"];

function store(key, val) {
  try {
    if (val === undefined) return localStorage.getItem(key);
    localStorage.setItem(key, val);
  } catch (e) { /* ignore */ }
  return null;
}

function applyTheme(t) {
  document.documentElement.dataset.theme = t;
}
applyTheme(store("donosy-theme") || (matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark"));

document.getElementById("theme-toggle").addEventListener("click", () => {
  const t = document.documentElement.dataset.theme === "light" ? "dark" : "light";
  store("donosy-theme", t);
  applyTheme(t);
});

const FONT_SIZES = [0.78, 0.86, 0.95, 1.05, 1.15, 1.3];
function applyFont(i) {
  document.documentElement.style.setProperty("--issue-font", FONT_SIZES[i] + "rem");
}
applyFont(Number(store("donosy-font")) >= 0 && store("donosy-font") !== null ? Number(store("donosy-font")) : 2);

async function renderIssue(d, label, query = "") {
  const idx = d.issues.findIndex((i) => i.label === label);
  if (idx < 0) {
    app.innerHTML = `<p>Nie znaleziono numeru ${esc(label)}.</p>`;
    return;
  }
  const entry = d.issues[idx];
  const group = d.variantGroups[String(entry.n)];

  app.innerHTML = `<p>Ładowanie numeru ${esc(label)}…</p>`;
  const text = await fetch(`issues/${entry.file}`, { cache: "no-store" }).then((r) => r.text()).catch(() => "(błąd wczytywania pliku)");

  const prev = d.issues[idx - 1], next = d.issues[idx + 1];
  const dt = entry.date;
  let dateStr = "";
  let crumbs = `<a href="#/archive">Archiwum</a>`;
  if (dt) {
    const wd = WEEKDAYS_FULL[new Date(Date.UTC(dt.y, dt.m - 1, dt.d)).getUTCDay()];
    dateStr = `${wd}, ${dt.d} ${MONTHS_GEN[dt.m - 1]} ${dt.y}`;
    crumbs += `<span class="sep">›</span><a href="#/year/${dt.y}">${dt.y}</a><span class="sep">›</span><span>${MONTHS_PL[dt.m - 1]}</span>`;
  } else {
    crumbs += `<span class="sep">›</span><a href="#/year/${entry.estYear}">${esc(entry.estYear)}</a>`;
  }
  crumbs += `<span class="sep">›</span><span class="cur">Numer ${esc(label)}</span>`;

  const nav = (cls) => `<nav class="iv-nav ${cls}">
    ${prev ? `<a class="btn-n" href="#/issue/${esc(prev.label)}">← #${esc(prev.label)}</a>` : `<span class="btn-n off">←</span>`}
    <span class="pos">Numer ${esc(label)} z ${d.lastNumber}</span>
    ${next ? `<a class="btn-n" href="#/issue/${esc(next.label)}">#${esc(next.label)} →</a>` : `<span class="btn-n off">→</span>`}
  </nav>`;

  let html = `<div class="iv">`;
  html += `<div class="iv-crumbs">${crumbs}</div>`;
  html += `<div class="iv-head"><div><h1>Donosy <span class="num">#${esc(label)}</span></h1>
    <p class="iv-sub">Dziennik Liberalny${dateStr ? ` · ${esc(dateStr)}` : ""}</p></div>${badge(entry.source)}</div>`;
  html += nav("top");

  html += `<div class="iv-tools">
    <button type="button" id="iv-dl">⤓ Pobierz TXT</button>
    <button type="button" id="iv-copy">🔗 Kopiuj link</button>
    <span class="grp"><button type="button" id="iv-fm" aria-label="Mniejsza czcionka">A−</button><button type="button" id="iv-f0" aria-label="Domyślna czcionka">A</button><button type="button" id="iv-fp" aria-label="Większa czcionka">A+</button></span>
  </div>`;

  if (group && group.length > 1) {
    html += `<div class="variant-tabs">`;
    for (const g of group) {
      html += `<a class="${g === label ? "active" : ""}" href="#/issue/${esc(g)}">${esc(g)}</a>`;
    }
    html += `</div><p class="summary">Ten numer ma więcej niż jedną wersję — redakcja użyła go dwukrotnie, albo to numer specjalny. Porównaj powyżej.</p>`;
  }

  if (query) {
    html += `<div class="iv-find"><span>Szukane: <b>${esc(query)}</b> — <span id="iv-find-pos"></span></span>
      <span><button type="button" id="iv-find-prev">↑</button><button type="button" id="iv-find-next">↓</button></span></div>`;
  }
  html += `<pre class="issue-text" id="iv-text">${highlightSnippet(text, query)}</pre>`;
  html += nav("bottom");
  html += `</div>`;
  app.innerHTML = html;

  const $ = (id) => document.getElementById(id);
  if (query) {
    const marks = [...document.querySelectorAll("#iv-text mark")];
    let cur = -1;
    const go = (i) => {
      if (!marks.length) { $("iv-find-pos").textContent = "brak trafień w tym numerze"; return; }
      if (cur >= 0) marks[cur].classList.remove("cur");
      cur = (i + marks.length) % marks.length;
      marks[cur].classList.add("cur");
      const box = $("iv-text");
      box.scrollTop = marks[cur].offsetTop - box.clientHeight / 3;
      $("iv-find-pos").textContent = `${cur + 1} z ${marks.length}`;
    };
    $("iv-find-prev").onclick = () => go(cur - 1);
    $("iv-find-next").onclick = () => go(cur + 1);
    go(0);
  }
  $("iv-dl").onclick = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
    a.download = entry.file;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  $("iv-copy").onclick = async (e) => {
    const b = e.currentTarget;
    try { await navigator.clipboard.writeText(location.href); b.textContent = "✓ Skopiowano"; }
    catch (err) { b.textContent = "Nie udało się"; }
    setTimeout(() => { b.textContent = "🔗 Kopiuj link"; }, 1500);
  };
  const fontStep = (dlt) => {
    const cur = Number(store("donosy-font") ?? 2);
    const i = dlt === 0 ? 2 : Math.min(FONT_SIZES.length - 1, Math.max(0, cur + dlt));
    store("donosy-font", String(i));
    applyFont(i);
  };
  $("iv-fm").onclick = () => fontStep(-1);
  $("iv-f0").onclick = () => fontStep(0);
  $("iv-fp").onclick = () => fontStep(1);
}

function renderVariants(d) {
  const groups = Object.entries(d.variantGroups).sort((a, b) => Number(a[0]) - Number(b[0]));
  let html = `<a class="back-link" href="#/archive">← Archiwum</a>`;
  html += `<h1>Warianty i duplikaty numeracji</h1>`;
  html += `<p class="summary">Numery specjalne (jubileusze, zaginione numery, oraz przypadki, gdzie redakcja naprawdę wydała ten sam numer dwa razy -- wszystkie oznaczone literą A).</p>`;
  html += `<div class="variant-groups">`;
  for (const [base, labels] of groups) {
    html += `<div class="variant-group"><strong>#${esc(base)}</strong>: `;
    html += labels.map((l) => `<a href="#/issue/${esc(l)}">${esc(l)}</a>`).join(" · ");
    html += `</div>`;
  }
  html += `</div>`;
  app.innerHTML = html;
}

/* ── Search form handling ── */
const searchForm = document.getElementById("search-form");
const searchInput = document.getElementById("search-input");

searchForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const q = searchInput.value.trim();
  if (q) {
    location.hash = `#/search/${encodeURIComponent(q)}`;
  }
});

// Preload search index after main data loads
loadData().then(() => {
  // Delay search index loading slightly so main page renders first
  setTimeout(loadSearchIndex, 500);
});

async function route() {
  const d = await loadData();
  const hash = location.hash.replace(/^#\/?/, "");
  const [page, arg, ...rest] = hash.split("/");
  app.classList.toggle("wide", page === "year");
  app.classList.remove("wide-doc");
  // doc pages narrow the footer to their reading column
  document.body.dataset.doc = page === "doc" ? ({ history: "narrow", dedication: "narrow", team: "wide" }[arg] || "") : "";

  if (!page) return renderLanding(d);
  if (page === "archive") return renderArchive(d);
  if (page === "year" && arg) return renderYear(d, arg, rest[0]);
  if (page === "issue" && arg) return renderIssue(d, arg, rest[0] === "find" ? decodeURIComponent(rest[1] || "") : "");
  if (page === "variants") return renderVariants(d);
  if (page === "search" && arg) {
    const query = decodeURIComponent(arg);
    searchInput.value = query;
    return renderSearch(d, query);
  }
  if (page === "doc" && arg === "readme") return renderDoc("README.md", "O archiwum — Donosy");
  if (page === "doc" && arg === "history") return renderHistory();
  if (page === "doc" && arg === "team") return renderTeam();
  if (page === "doc" && arg === "dedication") return renderDedication();
  app.innerHTML = `<p>Nieznana strona.</p>`;
}

window.addEventListener("hashchange", route);
route();

// count in-app navigation as page views (the analytics script only counts full loads)
window.addEventListener("hashchange", () => window.Shynet?.newPageLoad?.());
