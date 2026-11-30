# Bookster

Ein Partyspiel wie Hitster, nur mit Büchern. Ihr lest einen kurzen Hinweis zum Inhalt vor, ratet das Buch und ordnet es nach seinem Erscheinungsjahr in euer Regal ein. Wer zuerst zehn Bücher richtig einsortiert hat, gewinnt.

Die Website ist rein statisch (HTML, CSS, JavaScript) und braucht weder Server noch Datenbank. Der Spielstand wird im Browser gespeichert.

## Spielmodi

- **Ein Handy für alle** (`index.html`): Das Handy wird reihum weitergegeben. Mit Tokens, Einspruch, Überspringen und Kaufen wie im Original.
- **Gedruckte Karten** (`drucken.html`): Erzeugt A4-Bögen mit zwölf Karten. Vorne ist ein QR-Code, hinten stehen Jahr, Titel und Autor. Der QR-Code öffnet `karte.html?id=…` mit dem Hinweis.

Es gibt zwei Schwierigkeitsstufen: *Hinweis vorlesen* (nur die Beschreibung ist sichtbar) und *Titel zeigen* (nur das Jahr ist geheim).

## Regeln

1. Alle starten mit einem aufgedeckten Buch im Regal und 2 Tokens.
2. Wer dran ist, zieht eine Karte. Den Hinweis laut vorlesen und gemeinsam raten.
3. Das Buch nach Erscheinungsjahr in die richtige Lücke des eigenen Regals einordnen. Bei gleichem Jahr zählen beide Seiten.
4. Einspruch: Andere können 1 Token setzen und eine andere Lücke wählen. Liegt die aktive Person falsch und der Einspruch richtig, bekommt die Person mit dem Einspruch das Buch.
5. Titel und Autor richtig genannt: +1 Token (höchstens 5).
6. 1 Token: Karte überspringen. 3 Tokens: Karte kaufen (wird automatisch richtig einsortiert).
7. Es zählt immer das Jahr der Erstveröffentlichung im Original.

## Bücher hinzufügen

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
2. Für eine Subdomain wie `bookster.tehh.de`: dort als *Custom domain* eintragen und beim Domain-Anbieter einen CNAME-Eintrag `bookster` → `joelterheide.github.io` anlegen. Danach *Enforce HTTPS* aktivieren.
3. Die Druckvorlage erst über die veröffentlichte Adresse öffnen, damit die QR-Codes auf die richtige Seite zeigen.

Lokal testen: `python3 -m http.server` im Ordner starten und `http://localhost:8000` öffnen.

## Technik und Datenschutz

- Schriften (Alegreya, Alegreya Sans, SIL Open Font License) liegen lokal in `fonts/`. Es werden keine Google-Server angefragt.
- Cover werden beim Auflösen optional von [Open Library](https://openlibrary.org) geladen (abschaltbar auf der Startseite). Ohne Treffer erscheint ein gestaltetes Leinen-Cover.
- QR-Codes: [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) (MIT) in `vendor/`.
