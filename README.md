# Bookster

Ein Partyspiel wie Hitster, nur mit Büchern. Ihr lest einen kurzen Hinweis zum Inhalt vor, ratet das Buch und ordnet es nach seinem Erscheinungsjahr in euer Regal ein. Wer zuerst zehn Bücher richtig einsortiert hat, gewinnt.

Die Website ist rein statisch (HTML, CSS, JavaScript) und braucht weder Server noch Datenbank. Der Spielstand wird im Browser gespeichert.

## So ist die Seite aufgebaut

Auf der Startseite wählt ihr zuerst, **wie** ihr spielt, dann die **Version**.

- **Analog** (`#/analog/<version>`): Das Handy mischt den Stapel, liest den Hinweis vor und deckt auf Knopfdruck Titel, Autor und Jahr auf. Die Zeitleiste legt ihr selbst auf den Tisch, mit Zetteln oder gedruckten Karten.
- **Digital** (`#/digital/<version>`, dann `#/spiel`): Das Handy geht reihum und führt für alle ein Bücherregal, mit Tokens, Einspruch, Überspringen und Kaufen wie im Original.
- **Gedruckte Karten** (`drucken.html#<version>`): A4-Bögen mit zwölf Karten. Vorne ein QR-Code, hinten Jahr, Titel und Autor. Der QR-Code öffnet `karte.html?id=…`, dort lässt sich der Hinweis anhören.

**Versionen** (wie die Hitster-Editionen, festgelegt in `data/editionen.js`): Bookster Original (alle Bücher), Weltliteratur, Deutschsprachig, Schullektüre, Kinder & Jugend, Fantasy & Sci-Fi, Krimi & Thriller, Gegenwart & Bestseller, Sachbuch & Ideen.

**Vorlesen:** Die Hinweise werden mit der Sprachausgabe des Geräts vorgelesen (Web Speech API, deutsche Stimme). Neue Karten können automatisch vorgelesen werden, und der Text lässt sich verdecken, sodass man wie bei Hitster nur zuhört. Wie die Stimme klingt, hängt vom Gerät ab; auf iPhone und Android klingen die eingebauten deutschen Stimmen am besten.

## Regeln

1. Alle starten mit einem aufgedeckten Buch im Regal und 2 Tokens.
2. Wer dran ist, zieht eine Karte. Den Hinweis laut vorlesen und gemeinsam raten.
3. Das Buch nach Erscheinungsjahr in die richtige Lücke des eigenen Regals einordnen. Bei gleichem Jahr zählen beide Seiten.
4. Einspruch: Andere können 1 Token setzen und eine andere Lücke wählen. Liegt die aktive Person falsch und der Einspruch richtig, bekommt die Person mit dem Einspruch das Buch.
5. Titel und Autor richtig genannt: +1 Token (höchstens 5).
6. 1 Token: Karte überspringen. 3 Tokens: Karte kaufen (wird automatisch richtig einsortiert).
7. Es zählt immer das Jahr der Erstveröffentlichung im Original.

## Bücher und Versionen anpassen

Eine neue Version legt ihr in `data/editionen.js` an, entweder mit `kat` (alle Bücher einer Kategorie) oder mit `ids` (eigene Auswahl).

### Bücher hinzufügen

Alle Karten stehen in `data/books.js`. Ein neues Buch einfach unten anhängen:

```js
{ id: 235, titel: "Titel", autor: "Vorname Nachname", jahr: 1999, kat: "gegenwart",
  hinweis: "Eigene, kurze Inhaltsbeschreibung, die den Titel nicht verrät.",
  notiz: "Optional: wird beim Auflösen angezeigt, z. B. bei unklarem Jahr." },
```

- `id` muss eindeutig bleiben und sollte sich nie ändern, weil gedruckte QR-Karten darauf verweisen.
- `jahr` ist das Jahr der Erstveröffentlichung im Original, nicht das der Übersetzung oder Neuauflage.
- `hinweis` ist eine eigene Beschreibung, kein Zitat aus dem Buch.
- Kategorien: `klassiker`, `deutsch`, `kinder`, `fantasy`, `krimi`, `gegenwart`, `sachbuch`.

## Veröffentlichen (GitHub Pages + eigene Subdomain)

1. Im Repo unter **Settings → Pages** als Quelle den Branch `main` und den Ordner `/ (root)` wählen.
2. Die Datei `CNAME` enthält `bookster.tehh.de`. Beim Domain-Anbieter dafür einen CNAME-Eintrag `bookster` → `joelterheide.github.io` anlegen und danach *Enforce HTTPS* aktivieren.
3. Die Druckvorlage erst über die veröffentlichte Adresse öffnen, damit die QR-Codes auf die richtige Seite zeigen.

Lokal testen: `python3 -m http.server` im Ordner starten und `http://localhost:8000` öffnen.

## Technik und Datenschutz

- Schriften (Alegreya, Alegreya Sans, SIL Open Font License) liegen lokal in `fonts/`. Es werden keine Google-Server angefragt.
- Cover werden beim Auflösen optional von [Open Library](https://openlibrary.org) geladen (abschaltbar auf der Startseite). Ohne Treffer erscheint ein gestaltetes Leinen-Cover.
- QR-Codes: [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) (MIT) in `vendor/`.
