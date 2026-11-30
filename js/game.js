/* Bookster – Startseite, Versionen, Analog-Modus und digitales Spiel */
(function () {
  const B = window.Bookster;
  const { BY_ID, esc, shuffle, katName, rueckenHTML, coverHTML, ladeCover,
    EDITIONEN, edition, editionPool, editionInfo, einst, setEinst, Vorlesen, vorleseKnopfHTML, loesungText } = B;
  const SPIEL_KEY = "bookster-spiel-v2";
  const ANALOG_KEY = "bookster-analog-v1";
  const SETUP_KEY = "bookster-setup-v1";
  const START_TOKENS = 2;
  const MAX_TOKENS = 5;
  const app = document.getElementById("app");

  // ───────── Zustand ─────────
  let S = laden(SPIEL_KEY);          // digitales Spiel
  let A = laden(ANALOG_KEY);         // analoger Kartenstapel
  let setup = Object.assign({ names: ["", ""], ziel: 10, modus: "hinweis", cover: true }, laden(SETUP_KEY) || {});
  delete setup.kats;
  let ui = { blatt: null, fehler: "", beendenSicher: false, textOffen: false, vorlesenDanach: false, analogAnimiert: false };
  if (S && !S.spieler) S = null;
  if (A && !A.stapel) A = null;

  function laden(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
  function speichern() {
    try {
      localStorage.setItem(SETUP_KEY, JSON.stringify(setup));
      S ? localStorage.setItem(SPIEL_KEY, JSON.stringify(S)) : localStorage.removeItem(SPIEL_KEY);
      A ? localStorage.setItem(ANALOG_KEY, JSON.stringify(A)) : localStorage.removeItem(ANALOG_KEY);
    } catch (e) {}
  }

  // ───────── Navigation (#/, #/analog, #/digital/fantasy, #/spiel …) ─────────
  function route() {
    const [a = "", b = ""] = location.hash.replace(/^#\/?/, "").split("/");
    return { a, b };
  }
  function geh(hash) { if (location.hash !== hash) history.pushState(null, "", hash); ui.fehler = ""; nachOben(); }
  window.addEventListener("popstate", () => { Vorlesen.stopp(); render(); });
  window.addEventListener("hashchange", () => { Vorlesen.stopp(); render(); });

  // ───────── Spiellogik (digital) ─────────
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

  function neuesSpiel(ed) {
    const names = setup.names.map((n) => n.trim()).filter(Boolean);
    const pool = editionPool(ed);
    if (!names.length) return fehler("Trag mindestens einen Namen ein.");
    if (new Set(names.map((n) => n.toLowerCase())).size < names.length)
      return fehler("Zwei Personen heißen gleich. Hängt zum Beispiel eine Initiale an.");
    if (pool.length < names.length + setup.ziel)
      return fehler(`Diese Version hat ${pool.length} Karten. Für ${names.length} Personen und ${setup.ziel} Bücher zum Sieg ist das zu wenig. Stellt ein kleineres Ziel ein.`);

    const stapel = shuffle(pool.map((b) => b.id));
    S = {
      ed, spieler: names.map((name) => ({ name, regal: [stapel.pop()], tokens: START_TOKENS })),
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
    ui.textOffen = false;
    ui.vorlesenDanach = true;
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
    Vorlesen.stopp();
  }

  function kaufen() {
    const aktiv = S.spieler[S.dran];
    if (aktiv.tokens < 3) return;
    aktiv.tokens -= 3;
    einsortieren(aktiv.regal, S.aktuell);
    S.ergebnis = { typ: "gekauft", bekommt: S.dran };
    siegPruefen(S.dran);
    S.phase = "aufloesung";
    Vorlesen.stopp();
  }

  function siegPruefen(zuerst) {
    if (zuerst != null && S.spieler[zuerst].regal.length >= S.ziel) { S.sieger = zuerst; return; }
    const i = S.spieler.findIndex((p) => p.regal.length >= S.ziel);
    if (i >= 0) S.sieger = i;
  }

  // ───────── Analog: Kartenstapel ─────────
  function analogNeu(ed) {
    A = { ed, stapel: shuffle(editionPool(ed).map((b) => b.id)), aktuell: null, offen: false, nr: 0 };
    analogZiehen();
  }
  function analogZiehen() {
    Vorlesen.stopp();
    ui.textOffen = false;
    ui.analogAnimiert = false;
    if (!A.stapel.length) { A.aktuell = null; A.offen = false; return; }
    A.aktuell = A.stapel.pop();
    A.offen = false;
    A.nr += 1;
    ui.vorlesenDanach = true;
  }

  // ───────── Was gerade vorgelesen werden kann ─────────
  function aktuellesBuch() {
    const r = route();
    if (r.a === "spiel" && S) return BY_ID.get(S.aktuell);
    if (r.a === "analog" && A && A.aktuell) return BY_ID.get(A.aktuell);
    return null;
  }
  function vorlesen(welcher, umschalten = false) {
    const book = aktuellesBuch();
    if (!book) return;
    const r = route();
    let art = "h", text = book.hinweis;
    if (welcher === "loesung") { art = "l"; text = loesungText(book); }
    else if (r.a === "spiel" && S.modus === "leicht") { art = "-"; text = `${book.titel}, von ${book.autor}.`; }
    const f = umschalten ? Vorlesen.umschalten : Vorlesen.spiele;
    f(welcher, book, art, text);
    if (welcher === "hinweis") Vorlesen.vorladen(book, "l");
  }

  // ───────── Aktionen ─────────
  const aktionen = {
    // Navigation
    los(_, el) { Vorlesen.stopp(); geh(el.dataset.ziel); },
    version(_, el) {
      const ed = el.dataset.ed, art = el.dataset.art;
      if (art === "analog") {
        if (!A || A.ed !== ed || !A.aktuell) analogNeu(ed);
        else if (!A.offen) ui.vorlesenDanach = true;
      }
      geh(`#/${art}/${ed}`);
    },
    fortsetzenDigital() { geh("#/spiel"); ui.vorlesenDanach = S && S.phase === "zug"; },
    fortsetzenAnalog() { geh(`#/analog/${A.ed}`); ui.vorlesenDanach = !A.offen; },

    // Einrichtung digital
    "name-dazu"() { if (setup.names.length < 8) setup.names.push(""); fokusLetzterName = true; },
    "name-weg"(i) { setup.names.splice(i, 1); if (!setup.names.length) setup.names.push(""); },
    "ziel-minus"() { setup.ziel = Math.max(3, setup.ziel - 1); },
    "ziel-plus"() { setup.ziel = Math.min(20, setup.ziel + 1); },
    starten(_, el) { if (neuesSpiel(el.dataset.ed)) geh("#/spiel"); else nachUnten(); },

    // Vorlesen
    vorlesen(_, el) { vorlesen(el.dataset.v, true); return "ohne-render"; },
    "text-zeigen"() { ui.textOffen = true; },

    // Analog
    aufdecken() { A.offen = true; Vorlesen.stopp(); ui.loesungDanach = true; },
    naechste() { analogZiehen(); nachOben(); },
    mischen() { analogNeu(A.ed); nachOben(); },

    // Digitaler Zug
    platz(i) {
      if (S.phase === "zug") S.platz = S.platz === i ? null : i;
      else if (S.phase === "einspruch-platz") S.einspruchPlatz = S.einspruchPlatz === i ? null : i;
    },
    einordnen() {
      if (S.platz == null) return;
      const kannEinspruch = S.spieler.some((p, i) => i !== S.dran && p.tokens >= 1);
      if (kannEinspruch) S.phase = "einspruch"; else { aufloesen(); nachOben(); ui.loesungDanach = true; }
    },
    ueberspringen() {
      const a = S.spieler[S.dran];
      if (a.tokens < 1) return;
      a.tokens -= 1; S.ablage.push(S.aktuell); ziehen();
    },
    kaufen() { kaufen(); nachOben(); ui.loesungDanach = true; },
    zurueck() { S.phase = "zug"; },
    einspruch(i) { S.phase = "einspruch-platz"; S.wer = i; S.einspruchPlatz = null; },
    "einspruch-festlegen"() {
      if (S.einspruchPlatz == null) return;
      S.einsprueche.push({ p: S.wer, platz: S.einspruchPlatz });
      S.spieler[S.wer].tokens -= 1;
      S.phase = "einspruch"; S.wer = null; S.einspruchPlatz = null;
    },
    "einspruch-abbrechen"() { S.phase = "einspruch"; S.wer = null; S.einspruchPlatz = null; },
    aufloesen() { aufloesen(); nachOben(); ui.loesungDanach = true; },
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
    nochmal() { if (neuesSpiel(S.ed)) nachOben(); else geh(`#/digital/${S.ed}`); },
    einrichten() { const ed = S ? S.ed : "original"; S = null; geh(`#/digital/${ed}`); },
    regal(i) { ui.blatt = { typ: "regal", i }; },
    menue() { ui.blatt = { typ: "menue" }; ui.beendenSicher = false; },
    zu() { ui.blatt = null; },
    beenden() {
      if (!ui.beendenSicher) { ui.beendenSicher = true; return; }
      S = null; ui.blatt = null; ui.beendenSicher = false; Vorlesen.stopp(); geh("#/");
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
    const ergebnis = fn(el.dataset.i != null ? Number(el.dataset.i) : undefined, el);
    speichern();
    if (ergebnis !== "ohne-render") render();
    // Im selben Klick vorlesen, sonst blockieren manche Browser die Wiedergabe
    if (ui.loesungDanach) {
      ui.loesungDanach = false;
      if (einst.autoVorlesen) vorlesen("loesung");
    }
    if (ui.vorlesenDanach) {
      ui.vorlesenDanach = false;
      const r = route();
      const bereit = (r.a === "analog" && A && A.aktuell && !A.offen) || (r.a === "spiel" && S && S.phase === "zug");
      if (bereit && einst.autoVorlesen) vorlesen("hinweis");
      else if (bereit) Vorlesen.vorladen(aktuellesBuch(), "l");
    }
  });
  document.addEventListener("input", (ev) => {
    const el = ev.target;
    if (el.matches("[data-name]")) { setup.names[Number(el.dataset.name)] = el.value; speichern(); }
    if (el.matches("[name=modus]")) { setup.modus = el.value; speichern(); }
    if (el.matches("[name=cover]")) { setup.cover = el.checked; if (S) S.cover = el.checked; speichern(); }
    if (el.matches("[name=autoVorlesen]")) setEinst("autoVorlesen", el.checked);
    if (el.matches("[name=textVerdecken]")) { setEinst("textVerdecken", el.checked); ui.textOffen = false; render(); }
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

  const aktionsleiste = (inhalt) => `<div class="aktionen"><div class="aktionen-innen">${inhalt}</div></div>`;
  const zurueckLink = (ziel, text) => `<button class="textknopf zurueck" data-a="los" data-ziel="${ziel}">← ${text}</button>`;

  function hinweisInhalt(book, leicht) {
    if (leicht) return `<p class="hinweis-titel">${esc(book.titel)}</p><p class="hinweis-autor">${esc(book.autor)}</p>`;
    if (einst.textVerdecken && !ui.textOffen) {
      return `<button class="verdeckt" data-a="text-zeigen" aria-label="Hinweis verdeckt. Tippen, um ihn zu lesen.">
        <span class="striche"></span><span class="striche"></span><span class="striche kurz"></span>
        Gut zuhören. Zum Lesen hier tippen.</button>`;
    }
    return `<p class="hinweis">${esc(book.hinweis)}</p>`;
  }

  function loesungKarteHTML(book, rechts, animieren) {
    return `<article class="karteikarte ohne-linien${animieren ? " umdrehen" : ""}" aria-label="Auflösung">
      <div class="karte-kopf"><span class="kat">${esc(katName(book.kat))}</span><span>${rechts}</span></div>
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

  function tonEinstellungen() {
    if (!Vorlesen.geht) return `<p class="leise klein">Dein Browser kann leider nicht vorlesen.</p>`;
    return `<label class="schalter"><input type="checkbox" name="autoVorlesen" ${einst.autoVorlesen ? "checked" : ""}>
        <span>Automatisch vorlesen <span class="leise klein">(Hinweis und Auflösung)</span></span></label>
      <label class="schalter"><input type="checkbox" name="textVerdecken" ${einst.textVerdecken ? "checked" : ""}>
        <span>Hinweis verdecken, nur anhören <span class="leise klein">(wie bei Hitster)</span></span></label>`;
  }

  // ───────── Ansicht: Start ─────────
  function renderStart() {
    const deko = [2, 40, 85, 54, 140, 157, 211];
    const laufendS = S && S.phase !== "ende";
    const laufendA = A && A.aktuell;
    return `<main class="seite">
      <header class="start-kopf">
        <h1 class="logo">Bookster</h1>
        <p>Hör dir an, worum es in einem Buch geht, rate es und ordne es nach seinem Erscheinungsjahr ein.</p>
      </header>
      <div class="deko-regal" aria-hidden="true">${regalHTML(deko)}</div>

      ${laufendS || laufendA ? `<div class="fortsetzen">
        ${laufendS ? `<button class="knopf" data-a="fortsetzenDigital"><span>Digitales Spiel fortsetzen</span><small>${esc(S.spieler.map((p) => p.name).join(", "))}</small></button>` : ""}
        ${laufendA ? `<button class="knopf zweit" data-a="fortsetzenAnalog"><span>Analog weiterspielen</span><small>${esc(edition(A.ed).name)}, Karte ${A.nr}</small></button>` : ""}
      </div>` : ""}

      <h2>Wie wollt ihr spielen?</h2>
      <div class="wahl">
        <button class="wahl-karte" data-a="los" data-ziel="#/analog">
          <span class="w-titel">Analog</span>
          <span class="w-text">Das Handy liest den Hinweis vor und deckt die Lösung auf. Eure Zeitleiste legt ihr selbst auf den Tisch, mit Zetteln oder gedruckten Karten.</span>
        </button>
        <button class="wahl-karte" data-a="los" data-ziel="#/digital">
          <span class="w-titel">Digital</span>
          <span class="w-text">Das Handy geht reihum und führt für alle ein Bücherregal, zählt Tokens und Einsprüche.</span>
        </button>
      </div>

      <details class="regeln">
        <summary>So wird gespielt</summary>
        <ol>
          <li>Alle starten mit einem aufgedeckten Buch und ${START_TOKENS} Tokens.</li>
          <li>Wer dran ist, zieht eine Karte. Das Handy liest den Hinweis vor, alle raten, welches Buch gemeint ist.</li>
          <li>Ordne das Buch nach seinem Erscheinungsjahr in deine Reihe ein. Bei gleichem Jahr passt links und rechts.</li>
          <li>Einspruch: Die anderen können 1 Token setzen und eine andere Stelle wählen. Liegst du falsch und sie richtig, bekommen sie das Buch.</li>
          <li>Aufdecken: Richtig eingeordnet, bleibt das Buch liegen. Falsch, fliegt es raus.</li>
          <li>Titel und Autor richtig genannt? Dafür gibt es 1 Token, höchstens ${MAX_TOKENS}.</li>
          <li>1 Token: Karte überspringen. 3 Tokens: Karte kaufen, sie wird ohne Raten richtig einsortiert.</li>
          <li>Wer zuerst zehn Bücher in seiner Reihe hat, gewinnt.</li>
        </ol>
        <p class="leise">Es zählt das Jahr der Erstveröffentlichung im Original, nicht das der deutschen Übersetzung.</p>
      </details>
      <p class="fuss">Lieber mit echten Karten? <a href="drucken.html">QR-Karten ausdrucken</a></p>
    </main>`;
  }

  // ───────── Ansicht: Version wählen ─────────
  function renderVersionen(art) {
    const titel = art === "analog" ? "Analog spielen" : "Digital spielen";
    const unter = art === "analog"
      ? "Wählt eine Version. Das Handy mischt den Stapel und liest Karte für Karte vor."
      : "Wählt eine Version. Danach tragt ihr eure Namen ein.";
    return `<main class="seite">
      ${zurueckLink("#/", "Start")}
      <h2 style="font-size:var(--s3)">${titel}</h2>
      <p class="leise" style="margin-top:.4rem">${unter}</p>
      <div class="versionen">
        ${EDITIONEN.map((e, i) => {
          const info = editionInfo(e.id);
          const weiter = art === "analog" && A && A.ed === e.id && A.aktuell;
          return `<button class="version${i === 0 ? " gross" : ""}" style="--c:${e.farbe}" data-a="version" data-art="${art}" data-ed="${e.id}">
            <span class="v-name">${esc(e.name).replace(/(\S+-\S+)/g, '<span class="nw">$1</span>')}</span>
            <span class="v-text">${esc(e.text)}</span>
            <span class="v-zahl">${info.anzahl} Karten, ${info.von} bis ${info.bis}</span>
            ${weiter ? `<span class="v-weiter">Angefangen, bei Karte ${A.nr}</span>` : ""}
          </button>`;
        }).join("")}
      </div>
    </main>`;
  }

  function versionKopf(ed) {
    const e = edition(ed), info = editionInfo(ed);
    return `<div class="version-kopf"><span class="version-mini" style="--c:${e.farbe}" aria-hidden="true"></span>
      <div><h2>${esc(e.name)}</h2><p class="leise klein">${info.anzahl} Karten, ${info.von} bis ${info.bis}</p></div></div>`;
  }

  // ───────── Ansicht: Analog ─────────
  function renderAnalog(ed) {
    if (!A || A.ed !== ed) { analogNeu(ed); ui.vorlesenDanach = false; }
    const kopf = `${zurueckLink("#/analog", "Versionen")}${versionKopf(ed)}`;
    const regeln = `<details class="regeln">
        <summary>So spielt ihr analog</summary>
        <ol>
          <li>Zu Beginn deckt ihr für jede Person eine Karte auf. Jahr und Titel kommen auf einen Zettel, das ist der Anfang der eigenen Zeitleiste.</li>
          <li>Wer dran ist, hört den Hinweis und zeigt, an welche Stelle der eigenen Zeitleiste das Buch gehört.</li>
          <li>Die anderen können für 1 Token (Münze, Chip) Einspruch erheben und eine andere Stelle nennen.</li>
          <li>Aufdecken. Wer richtig liegt, legt einen neuen Zettel mit Jahr und Titel an die Stelle.</li>
          <li>Wer zuerst zehn Bücher in der Reihe hat, gewinnt.</li>
        </ol>
      </details>
      <p class="fuss"><a href="drucken.html#${esc(ed)}">Karten dieser Version ausdrucken</a></p>`;

    if (!A.aktuell) {
      return `<main class="seite">${kopf}
        <div class="fertig"><h3>Alle Karten gespielt</h3>
        <p class="leise" style="margin-top:.4rem">Ihr habt den ganzen Stapel durch. Mischt neu oder wählt eine andere Version.</p></div>
        ${regeln}</main>
        ${aktionsleiste(`<button class="knopf" data-a="mischen">Neu mischen</button>`)}`;
    }

    const book = BY_ID.get(A.aktuell);
    const gesamt = editionPool(ed).length;
    const karte = A.offen
      ? loesungKarteHTML(book, `Karte ${A.nr}`, !ui.analogAnimiert)
      : `<article class="karteikarte" aria-label="Aktuelle Karte">
          <div class="karte-kopf"><span class="kat">${esc(katName(book.kat))}</span><span>Karte ${A.nr}</span></div>
          ${hinweisInhalt(book, false)}
        </article>`;
    ui.analogAnimiert = A.offen;

    return `<main class="seite">
      ${kopf}
      <div class="zaehler"><strong>Karte ${A.nr} von ${gesamt}</strong><button class="textknopf" data-a="mischen">Neu mischen</button></div>
      ${karte}
      <div class="unter-karte">
        ${A.offen ? vorleseKnopfHTML("loesung", "Lösung vorlesen") : vorleseKnopfHTML("hinweis", "Vorlesen", 'data-gross="1"')}
      </div>
      <div class="einstellungen">${tonEinstellungen()}</div>
      ${regeln}
    </main>
    ${aktionsleiste(A.offen
      ? `<button class="knopf" data-a="naechste">Nächste Karte</button>`
      : `<button class="knopf" data-a="aufdecken">Aufdecken</button>`)}`;
  }

  // ───────── Ansicht: Digital einrichten ─────────
  function renderEinrichten(ed) {
    const laufend = S && S.phase !== "ende";
    return `<main class="seite">
      ${zurueckLink("#/digital", "Versionen")}
      ${versionKopf(ed)}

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
        <h3>Wie wird geraten?</h3>
        <div class="modus">
          <label><input type="radio" name="modus" value="hinweis" ${setup.modus === "hinweis" ? "checked" : ""}>
            <span>Hinweis anhören<small>Ihr hört nur eine kurze Inhaltsbeschreibung. Wer Titel und Autor errät, bekommt einen Token.</small></span></label>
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

      <section class="feld" style="display:grid;gap:.75rem">
        <h3>Ton und Anzeige</h3>
        ${tonEinstellungen()}
        <label class="schalter"><input type="checkbox" name="cover" ${setup.cover ? "checked" : ""}>
          <span>Echte Cover beim Auflösen laden <span class="leise klein">(von Open Library)</span></span></label>
      </section>

      ${ui.fehler ? `<p class="fehler" role="alert">${esc(ui.fehler)}</p>` : ""}
      ${laufend ? `<p class="leise klein">Ein laufendes Spiel wird dabei überschrieben.</p>` : ""}
    </main>
    ${aktionsleiste(`<button class="knopf" data-a="starten" data-ed="${esc(ed)}">Spiel starten</button>`)}`;
  }

  // ───────── Ansicht: Digitales Spiel ─────────
  function punkteHTML() {
    return `<nav class="punkte" aria-label="Spielstand">
      ${S.spieler.map((p, i) => `<button class="spieler-chip${i === S.dran ? " aktiv" : ""}" data-a="regal" data-i="${i}" aria-label="Regal von ${esc(p.name)} ansehen">
        <span class="name">${esc(p.name)}</span>
        <span class="stand"><span>${p.regal.length}/${S.ziel}</span>${tokensHTML(p.tokens)}</span>
      </button>`).join("")}
    </nav>`;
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
    const vorleser = vorleseKnopfHTML("hinweis", "Vorlesen");

    if (S.phase === "zug") {
      mitte = `<div class="unter-karte">${vorleser}
        <button class="textknopf" data-a="ueberspringen" ${aktiv.tokens < 1 ? "disabled" : ""}>Überspringen (1 Token)</button>
        <button class="textknopf" data-a="kaufen" ${aktiv.tokens < 3 ? "disabled" : ""}>Kaufen (3 Tokens)</button>
      </div>`;
      regalTitel = `Wohin gehört das Buch?`;
      regalOpts = { waehlbar: true, gewaehlt: S.platz, gewaehltName: aktiv.name };
      leiste = `<button class="knopf" data-a="einordnen" ${S.platz == null ? "disabled" : ""}>${S.platz == null ? "Lücke im Regal wählen" : "Hier einordnen"}</button>`;
    } else if (S.phase === "einspruch") {
      const moeglich = S.spieler.map((p, i) => ({ p, i }))
        .filter(({ p, i }) => i !== S.dran && p.tokens >= 1 && !S.einsprueche.some((e) => e.p === i));
      const freieLuecken = aktiv.regal.length + 1 - belegt.length;
      mitte = `<div class="unter-karte">${vorleser}</div>
      <section class="einspruch">
        <h3>Einspruch?</h3>
        <p class="leise" style="margin-top:.35rem">Wer glaubt, dass das Buch woandershin gehört, setzt 1 Token und wählt eine andere Lücke. Liegt ${esc(aktiv.name)} falsch und du richtig, bekommst du das Buch.</p>
        ${moeglich.length && freieLuecken > 0
          ? `<div style="display:flex;flex-wrap:wrap;gap:.5rem;margin-top:.75rem">${moeglich.map(({ p, i }) => `<button class="knopf zweit" style="min-height:2.5rem;padding:.4rem .9rem" data-a="einspruch" data-i="${i}">${esc(p.name)} erhebt Einspruch</button>`).join("")}</div>`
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
        <article class="karteikarte" aria-label="Aktuelle Karte">
          <div class="karte-kopf"><span class="kat">${esc(katName(book.kat))}</span><span>noch ${S.stapel.length} im Stapel</span></div>
          ${hinweisInhalt(book, S.modus === "leicht")}
        </article>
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
        ${loesungKarteHTML(book, "Auflösung", !S.animiert)}
        <div class="unter-karte">${vorleseKnopfHTML("loesung", "Lösung vorlesen")}</div>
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
    const rang = S.spieler.slice().sort((a, b) => b.regal.length - a.regal.length || b.tokens - a.tokens);
    return `<main class="seite sieg">
      <span class="logo logo-klein">Bookster</span>
      <p class="krone">${esc(sieger.name)} gewinnt.</p>
      <p class="leise">Mit ${sieger.regal.length} Büchern von ${jahrVon(sieger.regal[0])} bis ${jahrVon(sieger.regal[sieger.regal.length - 1])}.</p>
      ${regalHTML(sieger.regal)}
      <ol class="rangliste">
        ${rang.map((p) => `<li><span>${esc(p.name)}</span><span>${p.regal.length} Bücher</span></li>`).join("")}
      </ol>
      <div style="display:grid;gap:.5rem">
        <button class="knopf" data-a="nochmal">Nochmal mit denselben Leuten</button>
        <button class="knopf zweit" data-a="einrichten">Neues Spiel einrichten</button>
        <button class="knopf zweit" data-a="los" data-ziel="#/">Zur Startseite</button>
      </div>
    </main>`;
  }

  function renderBlatt() {
    if (!ui.blatt || !S) return "";
    let innen = "";
    if (ui.blatt.typ === "regal") {
      const p = S.spieler[ui.blatt.i];
      innen = `<div class="blatt-kopf"><h2>Regal von ${esc(p.name)}</h2><button class="knopf zweit" data-a="zu" style="min-height:2.5rem">Schließen</button></div>
        <p class="leise">${p.regal.length} von ${S.ziel} Büchern, ${p.tokens} ${p.tokens === 1 ? "Token" : "Tokens"}.</p>
        ${regalHTML(p.regal)}`;
    } else if (ui.blatt.typ === "menue") {
      innen = `<div class="blatt-kopf"><h2>Menü</h2><button class="knopf zweit" data-a="zu" style="min-height:2.5rem">Schließen</button></div>
        <div style="display:grid;gap:.75rem;margin-bottom:1.25rem">${tonEinstellungen()}</div>
        <div class="menue">
          <button class="knopf zweit" data-a="beenden">${ui.beendenSicher ? "Wirklich beenden? Nochmal tippen" : "Spiel beenden"}</button>
        </div>
        <details class="regeln"><summary>Kurzregeln</summary>
          <p>Hinweis anhören, Buch raten und nach Erscheinungsjahr ins Regal einordnen. Andere können für 1 Token Einspruch erheben. Titel und Autor erraten bringt 1 Token, Überspringen kostet 1, Kaufen 3. Wer zuerst ${S.ziel} Bücher hat, gewinnt.</p>
        </details>`;
    }
    return `<div class="blatt-hintergrund" data-a="zu"><div class="blatt" role="dialog" aria-modal="true">${innen}</div></div>`;
  }

  // ───────── Rendern ─────────
  function render() {
    const r = route();
    const ed = EDITIONEN.some((e) => e.id === r.b) ? r.b : null;
    let html;
    if (r.a === "analog" && ed) html = renderAnalog(ed);
    else if (r.a === "analog") html = renderVersionen("analog");
    else if (r.a === "digital" && ed) html = renderEinrichten(ed);
    else if (r.a === "digital") html = renderVersionen("digital");
    else if (r.a === "spiel" && S) html = renderSpiel() + renderBlatt();
    else html = renderStart();

    const fokusName = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.name : undefined;
    app.innerHTML = html;
    app.querySelectorAll(".vorlese-knopf[data-gross]").forEach((b) => b.classList.add("gross"));

    if ((r.a === "spiel" && S && S.phase === "aufloesung") || (r.a === "analog" && A && A.offen)) {
      ladeCover(app, r.a === "spiel" ? S.cover : setup.cover);
    }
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
  window.__bookster = { passt, richtigerPlatz, get S() { return S; }, get A() { return A; } };

  render();
})();
