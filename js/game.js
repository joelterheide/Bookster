/* Bookster – Spiellogik und Oberfläche (ein Handy, wird reihum weitergegeben) */
(function () {
  const { BOOKS, BY_ID, esc, shuffle, katName, rueckenHTML, coverHTML, ladeCover } = window.Bookster;
  const KATS = Object.keys(window.KATEGORIEN);
  const SPIEL_KEY = "bookster-spiel-v1";
  const SETUP_KEY = "bookster-setup-v1";
  const START_TOKENS = 2;
  const MAX_TOKENS = 5;
  const app = document.getElementById("app");

  // ───────── Zustand ─────────
  let S = laden(SPIEL_KEY);
  let setup = Object.assign(
    { names: ["", ""], kats: KATS.slice(), ziel: 10, modus: "hinweis", cover: true },
    laden(SETUP_KEY) || {}
  );
  let ui = { ansicht: "start", blatt: null, fehler: "", beendenSicher: false };

  function laden(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
  function speichern() {
    try {
      localStorage.setItem(SETUP_KEY, JSON.stringify(setup));
      if (S) localStorage.setItem(SPIEL_KEY, JSON.stringify(S)); else localStorage.removeItem(SPIEL_KEY);
    } catch (e) {}
  }
  if (S && !S.spieler) S = null;

  // ───────── Reine Spiellogik ─────────
  const jahrVon = (id) => BY_ID.get(id).jahr;

  /** Passt ein Buch mit diesem Jahr in die Lücke vor Position `platz`? Gleiche Jahre zählen beidseitig. */
  function passt(regal, platz, jahr) {
    const links = platz > 0 ? jahrVon(regal[platz - 1]) : -Infinity;
    const rechts = platz < regal.length ? jahrVon(regal[platz]) : Infinity;
    return links <= jahr && jahr <= rechts;
  }
  function richtigerPlatz(regal, id) {
    const j = jahrVon(id);
    let i = 0;
    while (i < regal.length && jahrVon(regal[i]) <= j) i++;
    return i;
  }
  function einsortieren(regal, id) { const i = richtigerPlatz(regal, id); regal.splice(i, 0, id); return i; }

  function poolFuer(kats) { return BOOKS.filter((b) => kats.includes(b.kat)); }

  function neuesSpiel() {
    const names = setup.names.map((n) => n.trim()).filter(Boolean);
    const pool = poolFuer(setup.kats);
    if (!names.length) return fehler("Trag mindestens einen Namen ein.");
    if (!setup.kats.length) return fehler("Wähle mindestens eine Kategorie.");
    if (pool.length < names.length * 2 + setup.ziel + 5)
      return fehler(`In den gewählten Kategorien sind nur ${pool.length} Bücher. Wähle mehr Kategorien oder ein kleineres Ziel.`);
    if (new Set(names.map((n) => n.toLowerCase())).size < names.length)
      return fehler("Zwei Personen heißen gleich. Hängt zum Beispiel eine Initiale an.");

    const stapel = shuffle(pool.map((b) => b.id));
    S = {
      spieler: names.map((name) => ({ name, regal: [stapel.pop()], tokens: START_TOKENS })),
      stapel, ablage: [], dran: 0,
      ziel: setup.ziel, modus: setup.modus, cover: setup.cover,
      phase: "zug", aktuell: null, platz: null,
      einsprueche: [], wer: null, einspruchPlatz: null,
      ergebnis: null, bonus: false, sieger: null, animiert: false,
    };
    ui.fehler = "";
    ziehen();
    return true;
  }

  function ziehen() {
    if (!S.stapel.length) { S.stapel = shuffle(S.ablage); S.ablage = []; }
    if (!S.stapel.length) { S.phase = "ende"; S.sieger = fuehrende(); return; }
    Object.assign(S, {
      aktuell: S.stapel.pop(), phase: "zug", platz: null,
      einsprueche: [], wer: null, einspruchPlatz: null,
      ergebnis: null, bonus: false, animiert: false,
    });
  }

  function fuehrende() {
    let best = 0;
    S.spieler.forEach((p, i) => { if (p.regal.length > S.spieler[best].regal.length) best = i; });
    return best;
  }

  function aufloesen() {
    const aktiv = S.spieler[S.dran];
    const id = S.aktuell;
    const jahr = jahrVon(id);
    const vorher = aktiv.regal.slice();
    const richtig = passt(aktiv.regal, S.platz, jahr);
    let bekommt = null;

    if (richtig) {
      aktiv.regal.splice(S.platz, 0, id);
      bekommt = S.dran;
    } else {
      const e = S.einsprueche.find((e) => passt(vorher, e.platz, jahr));
      if (e) { einsortieren(S.spieler[e.p].regal, id); bekommt = e.p; }
      else S.ablage.push(id);
    }
    S.ergebnis = { typ: richtig ? "richtig" : "falsch", bekommt, vorher, platz: S.platz, richtigBei: richtigerPlatz(vorher, id) };
    siegPruefen(bekommt);
    S.phase = "aufloesung";
  }

  function kaufen() {
    const aktiv = S.spieler[S.dran];
    if (aktiv.tokens < 3) return;
    aktiv.tokens -= 3;
    einsortieren(aktiv.regal, S.aktuell);
    S.ergebnis = { typ: "gekauft", bekommt: S.dran };
    siegPruefen(S.dran);
    S.phase = "aufloesung";
  }

  function siegPruefen(zuerst) {
    if (zuerst != null && S.spieler[zuerst].regal.length >= S.ziel) { S.sieger = zuerst; return; }
    const i = S.spieler.findIndex((p) => p.regal.length >= S.ziel);
    if (i >= 0) S.sieger = i;
  }

  // ───────── Aktionen ─────────
  const aktionen = {
    // Start
    "name-dazu"() { if (setup.names.length < 8) setup.names.push(""); fokusLetzterName = true; },
    "name-weg"(i) { setup.names.splice(i, 1); if (!setup.names.length) setup.names.push(""); },
    kat(_, el) {
      const k = el.dataset.k;
      setup.kats = setup.kats.includes(k) ? setup.kats.filter((x) => x !== k) : setup.kats.concat(k);
    },
    "ziel-minus"() { setup.ziel = Math.max(5, setup.ziel - 1); },
    "ziel-plus"() { setup.ziel = Math.min(20, setup.ziel + 1); },
    starten() { if (neuesSpiel()) { ui.ansicht = "spiel"; nachOben(); } else nachUnten(); },
    fortsetzen() { ui.ansicht = "spiel"; },

    // Zug
    platz(i) {
      if (S.phase === "zug") S.platz = S.platz === i ? null : i;
      else if (S.phase === "einspruch-platz") S.einspruchPlatz = S.einspruchPlatz === i ? null : i;
    },
    einordnen() {
      if (S.platz == null) return;
      const kannEinspruch = S.spieler.some((p, i) => i !== S.dran && p.tokens >= 1);
      if (kannEinspruch) S.phase = "einspruch"; else { aufloesen(); nachOben(); }
    },
    ueberspringen() {
      const a = S.spieler[S.dran];
      if (a.tokens < 1) return;
      a.tokens -= 1; S.ablage.push(S.aktuell); ziehen();
    },
    kaufen() { kaufen(); nachOben(); },
    zurueck() { S.phase = "zug"; },

    // Einspruch
    einspruch(i) { S.phase = "einspruch-platz"; S.wer = i; S.einspruchPlatz = null; },
    "einspruch-festlegen"() {
      if (S.einspruchPlatz == null) return;
      S.einsprueche.push({ p: S.wer, platz: S.einspruchPlatz });
      S.spieler[S.wer].tokens -= 1;
      S.phase = "einspruch"; S.wer = null; S.einspruchPlatz = null;
    },
    "einspruch-abbrechen"() { S.phase = "einspruch"; S.wer = null; S.einspruchPlatz = null; },
    aufloesen() { aufloesen(); nachOben(); },

    // Auflösung
    bonus() {
      const a = S.spieler[S.dran];
      if (!S.bonus) { if (a.tokens < MAX_TOKENS) { a.tokens += 1; S.bonus = "plus"; } else S.bonus = "voll"; }
      else { if (S.bonus === "plus") a.tokens -= 1; S.bonus = false; }
    },
    weiter() {
      if (S.sieger != null) { S.phase = "ende"; nachOben(); return; }
      S.dran = (S.dran + 1) % S.spieler.length;
      ziehen(); nachOben();
    },

    // Ende / Menü
    nochmal() { if (neuesSpiel()) { ui.ansicht = "spiel"; } else { ui.ansicht = "start"; } nachOben(); },
    einrichten() { S = null; ui.ansicht = "start"; nachOben(); },
    regal(i) { ui.blatt = { typ: "regal", i }; },
    menue() { ui.blatt = { typ: "menue" }; ui.beendenSicher = false; },
    zu() { ui.blatt = null; },
    beenden() {
      if (!ui.beendenSicher) { ui.beendenSicher = true; return; }
      S = null; ui.blatt = null; ui.ansicht = "start"; ui.beendenSicher = false; nachOben();
    },
  };

  let fokusLetzterName = false;
  function fehler(t) { ui.fehler = t; return false; }
  function nachOben() { window.scrollTo(0, 0); }
  function nachUnten() { requestAnimationFrame(() => { const f = document.querySelector(".fehler"); if (f) f.scrollIntoView({ block: "center" }); }); }

  document.addEventListener("click", (ev) => {
    const el = ev.target.closest("[data-a]");
    if (!el || el.disabled) return;
    if (el.classList.contains("blatt-hintergrund") && ev.target !== el) return;
    const fn = aktionen[el.dataset.a];
    if (!fn) return;
    ev.preventDefault();
    fn(el.dataset.i != null ? Number(el.dataset.i) : undefined, el);
    speichern();
    render();
  });
  document.addEventListener("input", (ev) => {
    const el = ev.target;
    if (el.matches("[data-name]")) { setup.names[Number(el.dataset.name)] = el.value; speichern(); }
    if (el.matches("[name=modus]")) { setup.modus = el.value; speichern(); }
    if (el.matches("[name=cover]")) { setup.cover = el.checked; speichern(); }
  });
  document.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape" && ui.blatt) { ui.blatt = null; render(); }
    if (ev.key === "Enter" && ev.target.matches("[data-name]")) {
      ev.preventDefault();
      const i = Number(ev.target.dataset.name);
      if (i === setup.names.length - 1 && setup.names.length < 8) { setup.names.push(""); fokusLetzterName = true; render(); }
      else { const n = document.querySelector(`[data-name="${i + 1}"]`); if (n) n.focus(); }
    }
  });

  // ───────── Bausteine ─────────
  function tokensHTML(n) {
    let s = "";
    for (let i = 0; i < MAX_TOKENS; i++) s += `<span class="token${i < n ? "" : " leer"}"></span>`;
    return `<span class="tokens" aria-label="${n} Tokens">${s}</span>`;
  }

  /**
   * Regal rendern.
   * opts.waehlbar   – Lücken anklickbar
   * opts.gewaehlt   – Index der gewählten Lücke (+ opts.gewaehltName)
   * opts.belegt     – [{platz, name, fremd}] bereits vergebene Lücken
   * opts.neu        – id eines frisch eingeordneten Buchs
   * opts.geist      – {platz, id}: hier hätte das Buch hingehört
   * opts.falsch     – Index der falsch geratenen Lücke
   */
  function regalHTML(regal, opts = {}) {
    const n = regal.length;
    const teile = [];
    const lueckeLabel = (i) =>
      i === 0 ? `Ganz links einordnen, vor ${jahrVon(regal[0])}` :
      i === n ? `Ganz rechts einordnen, nach ${jahrVon(regal[n - 1])}` :
      `Zwischen ${jahrVon(regal[i - 1])} und ${jahrVon(regal[i])} einordnen`;

    for (let i = 0; i <= n; i++) {
      const belegt = (opts.belegt || []).find((b) => b.platz === i);
      if (belegt) {
        teile.push(`<div class="fach"><button class="luecke platz${belegt.fremd ? " fremd" : ""}" disabled aria-label="${esc(belegt.name)} hat diese Lücke gewählt">?<span class="wer">${esc(belegt.name)}</span></button></div>`);
      } else if (opts.gewaehlt === i) {
        teile.push(`<div class="fach"><button class="luecke platz" data-a="platz" data-i="${i}" aria-pressed="true" aria-label="Gewählt: ${lueckeLabel(i)}. Nochmal tippen zum Abwählen.">?<span class="wer">${esc(opts.gewaehltName || "")}</span></button></div>`);
      } else if (opts.falsch === i) {
        teile.push(`<div class="fach"><div class="luecke platz falsch-geraten" aria-label="Hier geraten">✗<span class="wer">Tipp</span></div></div>`);
      } else if (opts.waehlbar) {
        teile.push(`<div class="fach"><button class="luecke" data-a="platz" data-i="${i}" aria-label="${lueckeLabel(i)}"></button></div>`);
      }
      if (opts.geist && opts.geist.platz === i) {
        teile.push(`<div class="fach">${rueckenHTML(BY_ID.get(opts.geist.id), "gehoert-hier")}</div>`);
      }
      if (i < n) teile.push(`<div class="fach">${rueckenHTML(BY_ID.get(regal[i]), regal[i] === opts.neu ? "neu" : "")}</div>`);
    }
    return `<div class="regal">${teile.join("")}</div>`;
  }

  function aktionsleiste(inhalt) {
    return `<div class="aktionen"><div class="aktionen-innen">${inhalt}</div></div>`;
  }

  // ───────── Ansichten ─────────
  function renderStart() {
    const pool = poolFuer(setup.kats);
    const deko = [2, 40, 85, 54, 140, 157, 211].sort((a, b) => jahrVon(a) - jahrVon(b));
    const laufend = S && S.phase !== "ende";
    return `<main class="seite">
      <header class="start-kopf">
        <h1 class="logo">Bookster</h1>
        <p>Ordne Bücher nach ihrem Erscheinungsjahr in dein Regal. Wer zuerst ${setup.ziel} Bücher richtig einsortiert hat, gewinnt.</p>
      </header>
      <div class="deko-regal" aria-hidden="true">${regalHTML(deko)}</div>

      ${laufend ? `<div class="feld"><button class="knopf breit" data-a="fortsetzen">Laufendes Spiel fortsetzen</button>
        <p class="leise klein" style="margin-top:.5rem">${S.spieler.map((p) => esc(p.name)).join(", ")} – oder unten ein neues Spiel einrichten.</p></div>` : ""}

      <section class="feld">
        <h3>Wer spielt mit?</h3>
        <div class="spieler-liste">
          ${setup.names.map((n, i) => `<div class="spieler-zeile">
            <input class="eingabe" data-name="${i}" value="${esc(n)}" placeholder="Name ${i + 1}" aria-label="Name ${i + 1}" autocomplete="off" enterkeyhint="next" maxlength="20">
            <button class="weg" data-a="name-weg" data-i="${i}" aria-label="Person ${i + 1} entfernen">×</button>
          </div>`).join("")}
        </div>
        ${setup.names.length < 8 ? `<button class="textknopf" data-a="name-dazu">Person hinzufügen</button>` : ""}
      </section>

      <section class="feld">
        <h3>Welche Bücher?</h3>
        <div class="chips">
          ${KATS.map((k) => `<button class="chip" data-a="kat" data-k="${k}" aria-pressed="${setup.kats.includes(k)}">${esc(katName(k))}<span class="anz">${BOOKS.filter((b) => b.kat === k).length}</span></button>`).join("")}
        </div>
        <p class="leise klein" style="margin-top:.5rem">${pool.length} Bücher im Stapel, von ${pool.length ? Math.min(...pool.map((b) => b.jahr)) : "–"} bis ${pool.length ? Math.max(...pool.map((b) => b.jahr)) : "–"}.</p>
      </section>

      <section class="feld">
        <h3>Wie wird geraten?</h3>
        <div class="modus">
          <label><input type="radio" name="modus" value="hinweis" ${setup.modus === "hinweis" ? "checked" : ""}>
            <span>Hinweis vorlesen<small>Ihr seht nur eine kurze Inhaltsbeschreibung. Wer Titel und Autor errät, bekommt einen Token.</small></span></label>
          <label><input type="radio" name="modus" value="leicht" ${setup.modus === "leicht" ? "checked" : ""}>
            <span>Titel zeigen<small>Titel und Autor sind sichtbar, nur das Jahr ist geheim.</small></span></label>
        </div>
      </section>

      <section class="feld">
        <h3>Bücher zum Sieg</h3>
        <div class="stepper">
          <button data-a="ziel-minus" aria-label="Weniger">−</button>
          <output aria-live="polite">${setup.ziel}</output>
          <button data-a="ziel-plus" aria-label="Mehr">+</button>
        </div>
      </section>

      <section class="feld">
        <label class="schalter"><input type="checkbox" name="cover" ${setup.cover ? "checked" : ""}>
          <span>Echte Cover beim Auflösen laden <span class="leise klein">(von Open Library)</span></span></label>
      </section>

      ${ui.fehler ? `<p class="fehler" role="alert">${esc(ui.fehler)}</p>` : ""}

      <details class="regeln">
        <summary>So wird gespielt</summary>
        <ol>
          <li>Alle starten mit einem aufgedeckten Buch im Regal und ${START_TOKENS} Tokens.</li>
          <li>Wer dran ist, zieht eine Karte. Lest den Hinweis laut vor und ratet, welches Buch gemeint ist.</li>
          <li>Tippe auf die Lücke in deinem Regal, an die das Buch nach seinem Erscheinungsjahr gehört. Bei gleichem Jahr passt links und rechts.</li>
          <li>Einspruch: Die anderen können 1 Token setzen und eine andere Lücke wählen. Liegst du falsch und sie richtig, wandert das Buch in ihr Regal.</li>
          <li>Auflösen: Richtig eingeordnet, bleibt das Buch stehen. Falsch, fliegt es raus.</li>
          <li>Titel und Autor richtig genannt? Dafür gibt es 1 Token, höchstens ${MAX_TOKENS}.</li>
          <li>Tokens einsetzen: 1 Token, um eine Karte zu überspringen, 3 Tokens, um sie zu kaufen. Gekaufte Bücher werden automatisch richtig einsortiert.</li>
          <li>Wer zuerst die vereinbarte Zahl Bücher im Regal hat, gewinnt.</li>
        </ol>
        <p class="leise">Es zählt das Jahr der Erstveröffentlichung im Original, nicht das der deutschen Übersetzung.</p>
      </details>

      <p class="fuss">Lieber mit echten Karten spielen? <a href="drucken.html">QR-Karten ausdrucken</a></p>
    </main>
    ${aktionsleiste(`<button class="knopf" data-a="starten">${laufend ? "Neues Spiel starten" : "Spiel starten"}</button>`)}`;
  }

  function punkteHTML() {
    return `<nav class="punkte" aria-label="Spielstand">
      ${S.spieler.map((p, i) => `<button class="spieler-chip${i === S.dran ? " aktiv" : ""}" data-a="regal" data-i="${i}" aria-label="Regal von ${esc(p.name)} ansehen">
        <span class="name">${esc(p.name)}</span>
        <span class="stand"><span>${p.regal.length}/${S.ziel}</span>${tokensHTML(p.tokens)}</span>
      </button>`).join("")}
    </nav>`;
  }

  function karteHTML(book) {
    const kopf = `<div class="karte-kopf"><span class="kat">${esc(katName(book.kat))}</span><span>noch ${S.stapel.length} im Stapel</span></div>`;
    const inhalt = S.modus === "leicht"
      ? `<p class="hinweis-titel">${esc(book.titel)}</p><p class="hinweis-autor">${esc(book.autor)}</p>`
      : `<p class="hinweis">${esc(book.hinweis)}</p>`;
    return `<article class="karteikarte" aria-label="Aktuelle Karte">${kopf}${inhalt}</article>`;
  }

  function loesungHTML(book) {
    const anim = S.animiert ? "" : " umdrehen";
    return `<article class="karteikarte ohne-linien${anim}" aria-label="Auflösung">
      <div class="karte-kopf"><span class="kat">${esc(katName(book.kat))}</span><span>Auflösung</span></div>
      <div class="loesung">
        ${coverHTML(book)}
        <div>
          <div class="titel">${esc(book.titel)}</div>
          <div class="autor">${esc(book.autor)}</div>
          <div class="jahr-gross">${book.jahr}</div>
        </div>
      </div>
      ${book.notiz ? `<p class="notiz">${esc(book.notiz)}</p>` : ""}
    </article>`;
  }

  function renderSpiel() {
    if (S.phase === "ende") return renderEnde();
    const aktiv = S.spieler[S.dran];
    const book = BY_ID.get(S.aktuell);
    const kopf = `<header class="kopf"><span class="logo logo-klein">Bookster</span>
      <button class="knopf zweit" data-a="menue" style="min-height:2.5rem;padding:.3rem .9rem">Menü</button></header>`;

    if (S.phase === "aufloesung") return renderAufloesung(aktiv, book, kopf);

    const belegt = [];
    if (S.phase !== "zug") belegt.push({ platz: S.platz, name: aktiv.name, fremd: false });
    S.einsprueche.forEach((e) => belegt.push({ platz: e.platz, name: S.spieler[e.p].name, fremd: true }));

    let mitte = "", leiste = "", regalOpts, regalTitel;

    if (S.phase === "zug") {
      mitte = `<div style="display:flex;gap:1rem;flex-wrap:wrap;margin-top:.5rem">
        <button class="textknopf" data-a="ueberspringen" ${aktiv.tokens < 1 ? "disabled" : ""}>Karte überspringen (1 Token)</button>
        <button class="textknopf" data-a="kaufen" ${aktiv.tokens < 3 ? "disabled" : ""}>Karte kaufen (3 Tokens)</button>
      </div>`;
      regalTitel = `Wohin gehört das Buch?`;
      regalOpts = { waehlbar: true, gewaehlt: S.platz, gewaehltName: aktiv.name };
      leiste = `<button class="knopf" data-a="einordnen" ${S.platz == null ? "disabled" : ""}>${S.platz == null ? "Lücke im Regal wählen" : "Hier einordnen"}</button>`;
    } else if (S.phase === "einspruch") {
      const moeglich = S.spieler.map((p, i) => ({ p, i }))
        .filter(({ p, i }) => i !== S.dran && p.tokens >= 1 && !S.einsprueche.some((e) => e.p === i));
      const freieLuecken = aktiv.regal.length + 1 - belegt.length;
      mitte = `<section class="einspruch">
        <h3>Einspruch?</h3>
        <p class="leise" style="margin-top:.35rem">Wer glaubt, dass das Buch woandershin gehört, setzt 1 Token und wählt eine andere Lücke. Liegt ${esc(aktiv.name)} falsch und du richtig, bekommst du das Buch.</p>
        ${moeglich.length && freieLuecken > 0
          ? `<div class="wahl">${moeglich.map(({ p, i }) => `<button class="knopf zweit" data-a="einspruch" data-i="${i}">${esc(p.name)} erhebt Einspruch</button>`).join("")}</div>`
          : `<p class="klein leise" style="margin:.5rem 0 0">Niemand sonst kann gerade Einspruch erheben.</p>`}
      </section>`;
      regalTitel = `Regal von ${esc(aktiv.name)}`;
      regalOpts = { waehlbar: false, belegt };
      leiste = `<button class="knopf zweit" data-a="zurueck" ${S.einsprueche.length ? "disabled" : ""}>Lücke ändern</button>
        <button class="knopf" data-a="aufloesen">Auflösen</button>`;
    } else if (S.phase === "einspruch-platz") {
      const wer = S.spieler[S.wer];
      mitte = `<section class="einspruch"><h3>${esc(wer.name)} wählt eine Lücke</h3>
        <p class="leise" style="margin:.35rem 0 0">Tippe auf die Stelle in ${esc(aktiv.name)}s Regal, an die das Buch deiner Meinung nach gehört.</p></section>`;
      regalTitel = `Regal von ${esc(aktiv.name)}`;
      regalOpts = { waehlbar: true, belegt, gewaehlt: S.einspruchPlatz, gewaehltName: wer.name };
      leiste = `<button class="knopf zweit" data-a="einspruch-abbrechen">Abbrechen</button>
        <button class="knopf" data-a="einspruch-festlegen" ${S.einspruchPlatz == null ? "disabled" : ""}>Einspruch festlegen</button>`;
    }

    return `<main class="seite">
        ${kopf}
        ${punkteHTML()}
        <h2 class="am-zug"><span>${esc(aktiv.name)}</span> ist dran</h2>
        ${karteHTML(book)}
        ${mitte}
        <div class="regal-titel"><h3>${regalTitel}</h3><span class="leise klein">${aktiv.regal.length} von ${S.ziel}</span></div>
        ${regalHTML(aktiv.regal, regalOpts)}
      </main>
      ${aktionsleiste(leiste)}`;
  }

  function renderAufloesung(aktiv, book, kopf) {
    const e = S.ergebnis;
    let meldung, klasse = "", regal;
    if (e.typ === "gekauft") {
      meldung = `<strong>Gekauft</strong>${esc(aktiv.name)} hat 3 Tokens eingesetzt, das Buch steht jetzt im Regal.`;
      regal = regalHTML(aktiv.regal, { neu: book.id });
    } else if (e.typ === "richtig") {
      meldung = `<strong>Richtig eingeordnet</strong>Das Buch bleibt in ${esc(aktiv.name)}s Regal.`;
      regal = regalHTML(aktiv.regal, { neu: book.id });
    } else {
      klasse = " falsch";
      const dieb = e.bekommt != null ? S.spieler[e.bekommt].name : null;
      meldung = dieb
        ? `<strong>Daneben, aber der Einspruch sitzt</strong>${esc(dieb)} hatte recht und bekommt das Buch.`
        : `<strong>Daneben</strong>Das Buch fliegt raus. So hätte es gepasst:`;
      regal = regalHTML(e.vorher, { geist: { platz: e.richtigBei, id: book.id }, falsch: e.platz });
    }

    const bonusMoeglich = S.modus === "hinweis" && e.typ !== "gekauft";
    const sieg = S.sieger != null
      ? `<div class="ergebnis"><strong>${esc(S.spieler[S.sieger].name)} hat ${S.spieler[S.sieger].regal.length} Bücher im Regal</strong>Das Spiel ist vorbei.</div>` : "";
    const weiterText = S.sieger != null ? "Zum Ergebnis" : `Weiter: ${esc(S.spieler[(S.dran + 1) % S.spieler.length].name)} ist dran`;

    const html = `<main class="seite">
        ${kopf}
        ${punkteHTML()}
        ${loesungHTML(book)}
        <div class="ergebnis${klasse}" role="status">${meldung}</div>
        ${bonusMoeglich ? `<label class="bonus"><input type="checkbox" data-a="bonus" ${S.bonus ? "checked" : ""}>
          <span>${esc(aktiv.name)} hat Titel und Autor erraten <span class="leise">${S.bonus === "voll" ? "(Tokens schon voll)" : "(+1 Token)"}</span></span></label>` : ""}
        ${sieg}
        <div class="regal-titel"><h3>Regal von ${esc(aktiv.name)}</h3><span class="leise klein">${aktiv.regal.length} von ${S.ziel}</span></div>
        ${regal}
      </main>
      ${aktionsleiste(`<button class="knopf" data-a="weiter">${weiterText}</button>`)}`;
    S.animiert = true;
    return html;
  }

  function renderEnde() {
    const s = S.sieger != null ? S.sieger : fuehrende();
    const sieger = S.spieler[s];
    const rang = S.spieler.map((p, i) => ({ p, i })).sort((a, b) => b.p.regal.length - a.p.regal.length || b.p.tokens - a.p.tokens);
    return `<main class="seite sieg">
      <span class="logo logo-klein">Bookster</span>
      <p class="krone">${esc(sieger.name)} gewinnt.</p>
      <p class="leise">Mit ${sieger.regal.length} Büchern von ${jahrVon(sieger.regal[0])} bis ${jahrVon(sieger.regal[sieger.regal.length - 1])}.</p>
      ${regalHTML(sieger.regal)}
      <ol class="rangliste">
        ${rang.map(({ p }) => `<li><span>${esc(p.name)}</span><span>${p.regal.length} Bücher</span></li>`).join("")}
      </ol>
      <div style="display:grid;gap:.5rem">
        <button class="knopf" data-a="nochmal">Nochmal mit denselben Leuten</button>
        <button class="knopf zweit" data-a="einrichten">Neues Spiel einrichten</button>
      </div>
    </main>`;
  }

  function renderBlatt() {
    if (!ui.blatt) return "";
    let innen = "";
    if (ui.blatt.typ === "regal" && S) {
      const p = S.spieler[ui.blatt.i];
      innen = `<div class="blatt-kopf"><h2>Regal von ${esc(p.name)}</h2><button class="knopf zweit" data-a="zu" style="min-height:2.5rem">Schließen</button></div>
        <p class="leise">${p.regal.length} von ${S.ziel} Büchern, ${p.tokens} ${p.tokens === 1 ? "Token" : "Tokens"}.</p>
        ${regalHTML(p.regal)}`;
    } else if (ui.blatt.typ === "menue") {
      innen = `<div class="blatt-kopf"><h2>Menü</h2><button class="knopf zweit" data-a="zu" style="min-height:2.5rem">Schließen</button></div>
        <div class="menue">
          <a class="knopf zweit" href="drucken.html">QR-Karten ausdrucken</a>
          <button class="knopf zweit" data-a="beenden">${ui.beendenSicher ? "Wirklich beenden? Nochmal tippen" : "Spiel beenden"}</button>
        </div>
        <details class="regeln"><summary>So wird gespielt</summary>
          <p>Lies den Hinweis vor, ratet das Buch und ordne es nach Erscheinungsjahr in dein Regal. Andere können für 1 Token Einspruch erheben. Titel und Autor erraten bringt 1 Token, überspringen kostet 1, kaufen kostet 3. Wer zuerst ${S ? S.ziel : setup.ziel} Bücher hat, gewinnt.</p>
        </details>`;
    }
    return `<div class="blatt-hintergrund" data-a="zu"><div class="blatt" role="dialog" aria-modal="true">${innen}</div></div>`;
  }

  function render() {
    const fokusName = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.name : undefined;
    app.innerHTML = (ui.ansicht === "spiel" && S ? renderSpiel() : renderStart()) + renderBlatt();
    if (S && S.phase === "aufloesung") ladeCover(app, S.cover);
    if (fokusLetzterName) {
      const inputs = app.querySelectorAll("[data-name]");
      if (inputs.length) inputs[inputs.length - 1].focus();
      fokusLetzterName = false;
    } else if (fokusName != null) {
      const el = app.querySelector(`[data-name="${fokusName}"]`);
      if (el) el.focus();
    }
    const dialog = app.querySelector(".blatt");
    if (dialog) { const b = dialog.querySelector("button"); if (b) b.focus(); }
    speichern();
  }

  // Für Tests im Browser
  window.__bookster = { passt, richtigerPlatz, get S() { return S; } };

  render();
})();
