"""Text für die Sprachausgabe aufbereiten: Zahlen ausschreiben, fremde Namen
so umschreiben, dass eine deutsche Stimme sie natürlich ausspricht."""
import re

EINER = ["null", "eins", "zwei", "drei", "vier", "fünf", "sechs", "sieben", "acht", "neun",
         "zehn", "elf", "zwölf", "dreizehn", "vierzehn", "fünfzehn", "sechzehn", "siebzehn",
         "achtzehn", "neunzehn"]
ZEHNER = {2: "zwanzig", 3: "dreißig", 4: "vierzig", 5: "fünfzig", 6: "sechzig", 7: "siebzig",
          8: "achtzig", 9: "neunzig"}


def zahl(n: int) -> str:
    if n < 20:
        return EINER[n]
    if n < 100:
        e, z = n % 10, n // 10
        if e == 0:
            return ZEHNER[z]
        return ("ein" if e == 1 else EINER[e]) + "und" + ZEHNER[z]
    if n < 1000:
        h, r = divmod(n, 100)
        return ("ein" if h == 1 else EINER[h]) + "hundert" + (zahl(r) if r else "")
    if n < 1_000_000:
        t, r = divmod(n, 1000)
        return ("ein" if t == 1 else zahl(t)) + "tausend" + (zahl(r) if r else "")
    return str(n)


def jahr(n: int) -> str:
    if 1100 <= n <= 1999:
        h, r = divmod(n, 100)
        return zahl(h) + "hundert" + (zahl(r) if r else "")
    return zahl(n)


def ordinal(n: int) -> str:
    """Ordinalzahl im Dativ/Genitiv (an seinem elften …, des achtzehnten …)."""
    besonders = {1: "ersten", 3: "dritten", 7: "siebten", 8: "achten"}
    if n in besonders:
        return besonders[n]
    w = zahl(n)
    return w + ("sten" if n >= 20 else "ten")


# Fremde Wörter in deutscher Lautschrift (nur für die Stimme, nicht für die Anzeige)
UMSCHRIFT = [
    ("Daisy Jones & The Six", "Deisi Dschouns änd se Six"),
    ("Bridget Jones", "Bridschet Dschouns"),
    ("Girl on the Train", "Görl on se Trein"),
    ("Gone Girl", "Gonn Görl"),
    ("Ready Player One", "Reddi Pleyer Wann"),
    ("Rich Dad Poor Dad", "Ritsch Däd Puhr Däd"),
    ("Eat Pray Love", "Iet Prey Law"),
    ("Fight Club", "Feit Klab"),
    ("Snow Crash", "Snou Kräsch"),
    ("Station Eleven", "Steischen Ilewen"),
    ("Demon Copperhead", "Diemen Kopperhed"),
    ("American Gods", "Ämerikän Gods"),
    ("Fourth Wing", "Fors Wing"),
    ("Little Women", "Little Wimmin"),
    ("Black Beauty", "Bläck Bjuti"),
    ("Green Gables", "Grien Geibels"),
    ("Huckleberry Finn", "Hackelberri Finn"),
    ("Tom Sawyer", "Tom Soier"),
    ("Jane Eyre", "Dschein Ähr"),
    ("Mrs Dalloway", "Missis Dalloway"),
    ("Dorian Gray", "Dorian Grey"),
    ("Robinson Crusoe", "Robinson Kruso"),
    ("Sherlock Holmes", "Schörlock Houms"),
    ("Mary Poppins", "Märi Poppins"),
    ("Harry Potter", "Härri Potter"),
    ("Harry Quebert", "Härri Kebähr"),
    ("Percy Jackson", "Pörsi Dschäkson"),
    ("Evelyn Hugo", "Evelin Hjugo"),
    ("Forrest Gump", "Forrest Gamp"),
    ("Casino Royale", "Kasino Roajal"),
    ("Jurassic Park", "Dschurässik Park"),
    ("Christopher Robin", "Kristofer Robin"),
    ("Prince Edward Island", "Prinz-Edward-Insel"),
    ("North Carolinas", "Nors Kärolainas"),
    ("Rocky Mountains", "Rocki Mauntens"),
    ("South Side", "Sauf Seid"),
    ("Long Island", "Long Ailend"),
    ("San Francisco", "Sän Fränsisko"),
    ("Los Angeles", "Loss Ändschelis"),
    ("New York", "Nju Jork"),
    ("Easter Egg", "Iester Egg"),
    ("Salinas Valley", "Salinas Wälli"),
    ("Notre-Dame", "Notre Dam"),
    ("Monsieur", "Mösjöh"),
    ("Mr. ", "Mister "),
    ("Dr. ", "Doktor "),
    ("Käpt'n", "Käptn"),
    ("Catch-22", "Kätsch zweiundzwanzig"),
    ("1Q84", "Eins Ku Vierundachtzig"),
    ("P.S.", "Pe Es,"),
    ("1%-Methode", "Ein-Prozent-Methode"),
    ("13½", "dreizehneinhalb"),
    ("Bis(s)", "Biss"),
    ("Die drei ???", "Die drei Fragezeichen"),
    ("NEINhorn", "Neinhorn"),
    ("jungen W.", "jungen We"),
    ("2001:", "Zweitausendeins:"),
    (" & ", " und "),
]
WOERTER = {
    "Alice": "Ällis", "Arthur": "Artur", "Dracula": "Drakula", "Crusoe": "Kruso", "Beat": "Biet", "Blackout": "Bläckaut", "Bourne": "Born", "Cambridge": "Kehmbridsch",
    "Candide": "Kandiid", "Carrie": "Kerri", "Charlie": "Tscharli", "Chicago": "Schikahgo", "College": "Kolledsch",
    "Comedian": "Komedien", "Copperfield": "Kopperfield", "Coraline": "Koralein", "Cornwall": "Kornwohl",
    "Crazy": "Kreysi", "Cyberspace": "Saiberspeys", "Devon": "Dewwen", "Dublin": "Dablin", "Dune": "Djuhn",
    "Football": "Futbohl", "Foundation": "Faundeischen", "Freakonomics": "Friekonomiks", "Gatsby": "Getsbi",
    "Gentleman": "Dschentelmen", "Georgia": "Dschordscha", "Highlandern": "Heiländern", "Hollywood": "Hollywud",
    "Hyde": "Heid", "Jekyll": "Dschekill", "James": "Dscheims", "Jane": "Dschein", "Jim": "Dschim", "Job": "Dschobb",
    "Jones": "Dschouns", "Jury": "Schüri", "Kansas": "Känsas", "Louvre": "Luhwr", "Maigret": "Mägrä", "Maine": "Mein",
    "Marquis": "Markie", "Marquise": "Markiese", "Misery": "Miseri", "Moreau": "Moro", "Neuromancer": "Njuromänser",
    "Ove": "Uwe", "Partys": "Partis", "Provence": "Prowangs", "Psycho": "Saikou", "QualityLand": "Kwalitiländ",
    "Ripley": "Rippli", "Shakespeare": "Schäkspier", "Teenager": "Tiehneidscher", "Verity": "Weriti",
    "Vicomte": "Wikongt", "Washington": "Woschington", "Woodwalkers": "Wudwokers", "Yorkshire": "Jorkschier",
    "Becoming": "Bikamming", "Factfulness": "Fäktfulness", "Idahos": "Aidahos", "Bovary": "Bowari",
    "Cafés": "Kafees", "Gaulle": "Gohl", "Computer": "Kompjuter",
}


def aufbereiten(text: str) -> str:
    t = text
    for alt, neu in UMSCHRIFT:
        t = t.replace(alt, neu)
    for alt, neu in WOERTER.items():
        t = re.sub(rf"(?<![A-Za-zÄÖÜäöüß]){re.escape(alt)}", neu, t)
    t = t.replace("„", "").replace("“", "").replace("(", ", ").replace(")", "")
    # 802.701 → 802701
    t = re.sub(r"(\d{1,3})\.(\d{3})(?!\d)", r"\1\2", t)
    # 16-Jähriger → sechzehnjähriger
    t = re.sub(r"(\d+)-([Jj])ährig",
               lambda m: (zahl(int(m.group(1))) + "jährig").capitalize() if m.group(2) == "J"
               else zahl(int(m.group(1))) + "jährig", t)
    # 1930er / 80er
    t = re.sub(r"\b(\d{4})er", lambda m: jahr(int(m.group(1))) + "er", t)
    t = re.sub(r"\b(\d{2})er", lambda m: zahl(int(m.group(1))) + "er", t)
    # 11. Geburtstag / 18. Jahrhundert
    t = re.sub(r"\b(\d{1,2})\. (?=[A-ZÄÖÜ])", lambda m: ordinal(int(m.group(1))) + " ", t)
    # Jahreszahlen
    t = re.sub(r"\b(1[0-9]\d{2}|20\d{2})\b", lambda m: jahr(int(m.group(1))), t)
    # übrige Zahlen
    t = re.sub(r"\b\d+\b", lambda m: zahl(int(m.group(0))), t)
    t = re.sub(r"\s+,", ",", t)
    t = re.sub(r"\s{2,}", " ", t).strip()
    return t


def loesung(titel: str, jahrzahl: int) -> str:
    t = aufbereiten(titel).rstrip(".?!")
    return f"{t}. Erschienen {jahr(jahrzahl)}."


if __name__ == "__main__":
    for s in ["Ein 16-Jähriger fliegt an seinem 11. Geburtstag 1937 nach New York, 84 Tage.",
              "Ein viktorianischer Erfinder reist ins Jahr 802.701.", "Catch-22", "Die 13½ Leben des Käpt'n Blaubär",
              "im Los Angeles der 70er Jahre, 1920er Jahren", "Das Kapital im 21. Jahrhundert"]:
        print(aufbereiten(s))
    print(loesung("Der Herr der Ringe – Die Gefährten", 1954))
