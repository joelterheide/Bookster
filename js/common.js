/* Gemeinsame Helfer für Spiel, Kartenseite und Druckvorlage */
(function () {
  const BOOKS = window.BOOKS;
  const BY_ID = new Map(BOOKS.map((b) => [b.id, b]));

  // Farben von Buchleinen
  const LEINEN = [
    "#7a2632", "#233b5d", "#9c6d22", "#2e6b67", "#5b3557", "#55622b",
    "#4a5560", "#93452b", "#2f4a3a", "#7d4f3c", "#3d3f6b", "#6e2f45",
  ];

  function hash(n) {
    let x = (n * 2654435761) >>> 0;
    x ^= x >>> 15; x = Math.imul(x, 2246822519) >>> 0; x ^= x >>> 13;
    return x >>> 0;
  }

  function look(book) {
    const h = hash(book.id);
    return {
      farbe: LEINEN[h % LEINEN.length],
      hoehe: 116 + (h >>> 4) % 32,            // 116–147 px
      breite: 36 + ((h >>> 9) % 4) * 3,       // 36–45 px
    };
  }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function katName(kat) { return (window.KATEGORIEN && window.KATEGORIEN[kat]) || kat; }

  /** Buchrücken im Regal */
  function rueckenHTML(book, extraClass = "") {
    const l = look(book);
    return `<div class="ruecken ${extraClass}" style="--c:${l.farbe};--h:${l.hoehe}px;--b:${l.breite}px"
      title="${esc(book.titel)} (${book.jahr})" role="img" aria-label="${esc(book.titel)}, ${book.jahr}">
      <span class="r-titel" aria-hidden="true">${esc(book.titel)}</span>
      <span class="signatur" aria-hidden="true">${book.jahr}</span>
    </div>`;
  }

  /** Cover: erst ein gestaltetes Leinen-Cover, echtes Bild wird nachgeladen */
  function coverHTML(book) {
    return `<div class="cover" data-cover="${book.id}" style="--c:${look(book).farbe}">${esc(book.titel)}</div>`;
  }

  // ───── Cover über Open Library (läuft im Browser der Spielenden) ─────
  const COVER_KEY = "bookster-cover-v1";
  let coverCache = {};
  try { coverCache = JSON.parse(localStorage.getItem(COVER_KEY) || "{}"); } catch (e) { coverCache = {}; }
  function saveCoverCache() { try { localStorage.setItem(COVER_KEY, JSON.stringify(coverCache)); } catch (e) {} }

  function nachname(autor) {
    const erster = autor.split(/ und |,/)[0].trim();
    const teile = erster.split(/\s+/);
    return teile[teile.length - 1];
  }

  async function sucheCover(book) {
    if (book.id in coverCache) return coverCache[book.id];
    const versuche = [
      `title=${encodeURIComponent(book.titel)}&author=${encodeURIComponent(nachname(book.autor))}`,
      `q=${encodeURIComponent(book.titel + " " + nachname(book.autor))}`,
    ];
    let url = "";
    for (const v of versuche) {
      try {
        const r = await fetch(`https://openlibrary.org/search.json?${v}&limit=1&fields=cover_i`);
        if (!r.ok) continue;
        const d = await r.json();
        const id = d.docs && d.docs[0] && d.docs[0].cover_i;
        if (id) { url = `https://covers.openlibrary.org/b/id/${id}-M.jpg`; break; }
      } catch (e) { return ""; } // offline: nichts cachen
    }
    coverCache[book.id] = url;
    saveCoverCache();
    return url;
  }

  /** Lädt echte Cover für alle .cover[data-cover] im Element */
  function ladeCover(root, erlaubt = true) {
    if (!erlaubt) return;
    root.querySelectorAll(".cover[data-cover]").forEach(async (el) => {
      const book = BY_ID.get(Number(el.dataset.cover));
      if (!book) return;
      const url = await sucheCover(book);
      if (!url || !el.isConnected) return;
      const img = new Image();
      img.alt = "";
      img.onload = () => { if (img.naturalWidth > 2) el.appendChild(img); };
      img.src = url;
    });
  }

  window.Bookster = { BOOKS, BY_ID, look, esc, shuffle, katName, rueckenHTML, coverHTML, ladeCover };
})();
