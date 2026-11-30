/*
 * Bookster – Versionen (wie die verschiedenen Hitster-Editionen)
 *
 * kat  = alle Bücher dieser Kategorie
 * ids  = feste Auswahl von Buch-ids (kategorieübergreifend)
 * ohne kat/ids = alle Bücher
 */
window.EDITIONEN = [
  { id: "original", name: "Bookster Original", farbe: "#7a2632",
    text: "Alles gemischt, quer durch sieben Jahrhunderte." },
  { id: "klassiker", name: "Weltliteratur", farbe: "#233b5d", kat: "klassiker",
    text: "Von Don Quijote bis Toni Morrison." },
  { id: "deutsch", name: "Deutsch\u00ADsprachig", farbe: "#2f4a3a", kat: "deutsch",
    text: "Lessing, Kafka, Juli Zeh und viele dazwischen." },
  { id: "schule", name: "Schullektüre", farbe: "#55622b",
    text: "Was im Deutschunterricht drankommt. Gut fürs Abi.",
    ids: [6, 21, 23, 24, 25, 27, 28, 29, 32, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53,
          54, 55, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 76, 78, 79, 80, 110,
          116, 120, 122, 124, 127, 138, 140, 144, 235, 236, 269, 270, 271, 272, 273, 275, 276, 277, 279, 280,
          281, 282, 283, 284, 285, 286, 287, 288, 291, 292, 293, 295, 296, 297, 300, 301, 303, 306, 308, 310,
          311, 312, 313, 314, 318, 317, 321, 322, 327, 329, 354, 348, 352, 366, 365, 369, 370, 445, 467] },
  { id: "kinder", name: "Kinder & Jugend", farbe: "#9c6d22", kat: "kinder",
    text: "Von Max und Moritz bis Gregs Tagebuch." },
  { id: "fantasy", name: "Fantasy & Sci-Fi", farbe: "#3d3f6b", kat: "fantasy",
    text: "Zeitmaschinen, Drachen und ferne Planeten." },
  { id: "krimi", name: "Krimi & Thriller", farbe: "#4a5560", kat: "krimi",
    text: "Mord im Zug, Spuk im Hotel, ein Hund im Moor." },
  { id: "gegenwart", name: "Gegenwart & Bestseller", farbe: "#2e6b67", kat: "gegenwart",
    text: "Was in den letzten vierzig Jahren alle gelesen haben." },
  { id: "sachbuch", name: "Sachbuch & Ideen", farbe: "#93452b", kat: "sachbuch",
    text: "Bücher, die verändert haben, wie wir denken." },
];
