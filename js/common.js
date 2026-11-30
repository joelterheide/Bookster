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

  // ───── Versionen ─────
  const EDITIONEN = window.EDITIONEN || [];
  function edition(id) { return EDITIONEN.find((e) => e.id === id) || EDITIONEN[0]; }
  function editionPool(id) {
    const e = edition(id);
    if (e.ids) return e.ids.map((i) => BY_ID.get(i)).filter(Boolean);
    if (e.kat) return BOOKS.filter((b) => b.kat === e.kat);
    return BOOKS.slice();
  }
  function editionInfo(id) {
    const pool = editionPool(id);
    const jahre = pool.map((b) => b.jahr);
    return { anzahl: pool.length, von: Math.min(...jahre), bis: Math.max(...jahre) };
  }

  // ───── Einstellungen (gelten für alle Seiten) ─────
  const EINST_KEY = "bookster-einstellungen-v1";
  const einst = Object.assign({ autoVorlesen: true, textVerdecken: false },
    (() => { try { return JSON.parse(localStorage.getItem(EINST_KEY)) || {}; } catch (e) { return {}; } })());
  function setEinst(k, v) { einst[k] = v; try { localStorage.setItem(EINST_KEY, JSON.stringify(einst)); } catch (e) {} }

  // ───── Vorlesen ─────
  // 1. Wahl: aufgenommene Stimme (audio/h/<id>.mp3, audio/l/<id>.mp3), passend zur Stimmung des Buchs.
  // 2. Wahl: Sprachausgabe des Geräts, mit Tempo und Tonhöhe je nach Stimmung.
  const KAT_STIMMUNG = { klassiker: "ruhig", deutsch: "ruhig", kinder: "heiter", fantasy: "episch",
    krimi: "spannend", gegenwart: "ruhig", sachbuch: "sachlich" };
  const GERAET_STIMMUNG = {
    ruhig: { rate: 0.9, pitch: 1.0 }, heiter: { rate: 1.0, pitch: 1.08 }, episch: { rate: 0.88, pitch: 0.94 },
    duester: { rate: 0.84, pitch: 0.86 }, spannend: { rate: 0.95, pitch: 0.95 }, sachlich: { rate: 0.96, pitch: 1.0 },
  };
  function stimmungVon(book) { return (book && (book.stimmung || KAT_STIMMUNG[book.kat])) || "ruhig"; }
  const AUDIO = window.AUDIO || { h: {}, l: {} };
  function audioUrl(book, art) {
    const v = book && AUDIO[art] && AUDIO[art][book.id];
    return v ? `audio/${art}/${book.id}.mp3?v=${v}` : null;
  }

  const Vorlesen = (() => {
    const synth = "speechSynthesis" in window ? window.speechSynthesis : null;
    const player = typeof Audio !== "undefined" ? new Audio() : null;
    let stimme = null;
    let aktivId = null;           // was gerade läuft (für den passenden Knopf)
    let laufNr = 0;               // verhindert, dass alte Aufnahmen spät noch Ereignisse auslösen
    const hoerer = new Set();

    function waehleStimme() {
      if (!synth) return;
      const de = synth.getVoices().filter((v) => (v.lang || "").toLowerCase().replace("_", "-").startsWith("de"));
      const punkte = (v) =>
        (/natural|neural|online/i.test(v.name) ? 8 : 0) + (/premium|enhanced|erweitert|siri/i.test(v.name) ? 6 : 0) +
        (/google/i.test(v.name) ? 4 : 0) + (/de-de/i.test(v.lang) ? 2 : 0) + (v.localService === false ? 1 : 0);
      stimme = de.sort((a, b) => punkte(b) - punkte(a))[0] || null;
    }
    if (synth) { waehleStimme(); synth.addEventListener ? synth.addEventListener("voiceschanged", waehleStimme) : (synth.onvoiceschanged = waehleStimme); }

    function melde() { hoerer.forEach((f) => f(aktivId)); }
    function fertig(id) { if (aktivId === id) { aktivId = null; melde(); } }

    function geraet(text, id, st) {
      if (!synth || !text) { fertig(id); return false; }
      synth.cancel();
      const u = new SpeechSynthesisUtterance(text);
      const p = GERAET_STIMMUNG[st] || GERAET_STIMMUNG.ruhig;
      u.lang = "de-DE";
      if (stimme) u.voice = stimme;
      u.rate = p.rate; u.pitch = p.pitch;
      const nr = laufNr;
      u.onend = u.onerror = () => { if (nr === laufNr) fertig(id); };
      aktivId = id; melde();
      synth.speak(u);
      return true;
    }

    /** Spielt Hinweis ("h") oder Lösung ("l") eines Buchs. text dient als Ersatz für die Gerätestimme. */
    function spiele(id, book, art, text) {
      stopp(false);
      const st = stimmungVon(book);
      const url = audioUrl(book, art);
      if (!url || !player) return geraet(text, id, st);
      const nr = ++laufNr;
      aktivId = id; melde();
      player.onended = () => { if (nr === laufNr) fertig(id); };
      player.onerror = () => { if (nr === laufNr) geraet(text, id, st); };
      player.src = url;
      const p = player.play();
      if (p && p.catch) p.catch((e) => {
        if (nr !== laufNr || (e && e.name === "AbortError")) return;
        if (e && e.name === "NotAllowedError") fertig(id); else geraet(text, id, st);
      });
      return true;
    }
    function stopp(melden = true) {
      laufNr++;
      if (player) { player.onended = player.onerror = null; player.pause(); }
      if (synth) synth.cancel();
      aktivId = null;
      if (melden) melde();
    }
    function umschalten(id, book, art, text) { if (aktivId === id) { stopp(); return false; } return spiele(id, book, art, text); }
    /** Lädt eine Aufnahme schon einmal in den Browser-Cache. */
    function vorladen(book, art) {
      const url = audioUrl(book, art);
      if (url && typeof Audio !== "undefined") { const a = new Audio(); a.preload = "auto"; a.src = url; }
    }

    return {
      geht: !!synth || !!player, spiele, stopp, umschalten, vorladen,
      get aktiv() { return aktivId; },
      beobachte(f) { hoerer.add(f); },
    };
  })();

  /** Vorlese-Knopf. id unterscheidet z. B. Hinweis und Lösung. */
  function vorleseKnopfHTML(id, label = "Vorlesen", extra = "") {
    if (!Vorlesen.geht) return "";
    const an = Vorlesen.aktiv === id;
    return `<button class="vorlese-knopf${an ? " spricht" : ""}" data-a="vorlesen" data-v="${id}" aria-pressed="${an}" ${extra}>
      <span class="kreis" aria-hidden="true">
        <svg class="play" viewBox="0 0 16 16"><path d="M4 2.5v11l9.5-5.5z" fill="currentColor"/></svg>
        <span class="balken"><i></i><i></i><i></i></span>
      </span>
      <span class="label" data-label="${esc(label)}">${an ? "Stopp" : esc(label)}</span>
    </button>`;
  }
  // Knöpfe aktualisieren, ohne alles neu zu zeichnen
  Vorlesen.beobachte((aktiv) => {
    document.querySelectorAll(".vorlese-knopf").forEach((b) => {
      const an = aktiv === b.dataset.v;
      b.classList.toggle("spricht", an);
      b.setAttribute("aria-pressed", an);
      const l = b.querySelector(".label");
      if (l) l.textContent = an ? "Stopp" : l.dataset.label;
    });
  });

  function loesungText(book) { return `${book.titel}. Erschienen ${book.jahr}.`; }

  window.Bookster = {
    BOOKS, BY_ID, look, esc, shuffle, katName, rueckenHTML, coverHTML, ladeCover,
    EDITIONEN, edition, editionPool, editionInfo, einst, setEinst, Vorlesen, vorleseKnopfHTML, loesungText, stimmungVon,
  };
})();
