"""Erzeugt die Vorlese-Aufnahmen für Bookster.

Für jedes Buch entstehen zwei MP3-Dateien:
  audio/h/<id>.mp3  – der Hinweis
  audio/l/<id>.mp3  – die Auflösung (Titel und Jahr)

Die Stimme ist „Thorsten“ (Piper/VITS, Deutsch, frei lizenziert), Tempo, Tonlage,
Lebendigkeit und Raumklang richten sich nach der Stimmung des Buchs.

Voraussetzungen:
  pip install sherpa-onnx==1.12.40 soundfile numpy
  ffmpeg (mit libmp3lame und rubberband)
  Stimme: https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/vits-piper-de_DE-thorsten-high.tar.bz2
          entpacken und den Ordner per --stimme angeben

Aufruf aus dem Repo-Ordner:
  python3 tools/vorlesen/erzeugen.py --stimme ~/tts/vits-piper-de_DE-thorsten-high
Es werden nur Aufnahmen neu erzeugt, deren Text oder Stimmung sich geändert hat.
"""
import argparse, hashlib, json, os, subprocess, sys, tempfile, time
from pathlib import Path

import numpy as np
import soundfile as sf

sys.path.insert(0, str(Path(__file__).parent))
from aussprache import aufbereiten, loesung  # noqa: E402

REPO = Path(__file__).resolve().parents[2]
KAT_STIMMUNG = {"klassiker": "ruhig", "deutsch": "ruhig", "kinder": "heiter", "fantasy": "episch",
                "krimi": "spannend", "gegenwart": "ruhig", "sachbuch": "sachlich"}

# Tempo (length_scale > 1 = langsamer), Lebendigkeit (noise; niedriger = ruhiger und deutlicher),
# Tonhöhe in Halbtönen, Klangfilter
STIMMUNGEN = {
    "ruhig":    dict(laenge=1.12, noise=0.35, noise_w=0.50, ton=0.0,
                     filter="equalizer=f=180:t=q:w=1:g=1.5"),
    "heiter":   dict(laenge=1.00, noise=0.45, noise_w=0.60, ton=+0.7, filter=""),
    "episch":   dict(laenge=1.12, noise=0.38, noise_w=0.50, ton=-0.7,
                     filter="aecho=0.85:0.75:45|90:0.16|0.09"),
    "duester":  dict(laenge=1.18, noise=0.33, noise_w=0.45, ton=-1.5,
                     filter="lowpass=f=7000,aecho=0.85:0.7:60|120:0.20|0.12"),
    "spannend": dict(laenge=1.05, noise=0.38, noise_w=0.50, ton=-0.5, filter=""),
    "sachlich": dict(laenge=1.04, noise=0.35, noise_w=0.50, ton=0.0, filter=""),
}
PAUSE = {" – ": 0.30, "; ": 0.22, ": ": 0.18}


def buecher():
    js = ("global.window={};require('./data/books.js');"
          "process.stdout.write(JSON.stringify(window.BOOKS))")
    return json.loads(subprocess.check_output(["node", "-e", js], cwd=REPO))


def stimmung(b):
    return b.get("stimmung") or KAT_STIMMUNG[b["kat"]]


def segmente(text):
    """Teilt an Gedankenstrichen und Semikolons, damit dort natürliche Pausen entstehen."""
    teile = [(text, 0.0)]
    for zeichen, pause in PAUSE.items():
        neu = []
        for t, p in teile:
            stuecke = t.split(zeichen)
            for i, s in enumerate(stuecke):
                neu.append((s.strip(), pause if i < len(stuecke) - 1 else p))
        teile = neu
    return [(t, p) for t, p in teile if t]


def tts_laden(stimme, cfg):
    import sherpa_onnx
    d = Path(stimme)
    onnx = next(d.glob("*.onnx"))
    conf = sherpa_onnx.OfflineTtsConfig(
        model=sherpa_onnx.OfflineTtsModelConfig(
            vits=sherpa_onnx.OfflineTtsVitsModelConfig(
                model=str(onnx), tokens=str(d / "tokens.txt"), data_dir=str(d / "espeak-ng-data"),
                noise_scale=cfg["noise"], noise_scale_w=cfg["noise_w"], length_scale=1.0),
            num_threads=os.cpu_count() or 2, provider="cpu"),
        max_num_sentences=1)
    return sherpa_onnx.OfflineTts(conf)


def sprechen(tts, text, cfg):
    stuecke, sr = [], 22050
    for teil, pause in segmente(text):
        a = tts.generate(teil, sid=0, speed=1.0 / cfg["laenge"])
        sr = a.sample_rate
        stuecke.append(np.asarray(a.samples, dtype=np.float32))
        if pause:
            stuecke.append(np.zeros(int(sr * pause), dtype=np.float32))
    stille = lambda s: np.zeros(int(sr * s), dtype=np.float32)
    return np.concatenate([stille(0.12)] + stuecke + [stille(0.45)]), sr


def mp3(samples, sr, cfg, ziel):
    filter_ = ["highpass=f=70"]
    if cfg["ton"]:
        filter_.append(f"rubberband=pitch={2 ** (cfg['ton'] / 12):.4f}:formant=preserved:pitchq=quality")
    if cfg["filter"]:
        filter_.append(cfg["filter"])
    filter_ += ["loudnorm=I=-18:TP=-1.5:LRA=7", "afade=t=in:d=0.02"]
    with tempfile.NamedTemporaryFile(suffix=".wav") as tmp:
        sf.write(tmp.name, samples, sr)
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", tmp.name, "-af", ",".join(filter_),
                        "-ac", "1", "-ar", "22050", "-c:a", "libmp3lame", "-b:a", "48k", str(ziel)], check=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--stimme", required=True, help="Ordner mit dem Piper-Modell (sherpa-onnx-Format)")
    ap.add_argument("--nur", help="nur diese ids (Komma-getrennt)")
    ap.add_argument("--alle", action="store_true", help="alles neu erzeugen")
    args = ap.parse_args()

    manifest_pfad = REPO / "tools/vorlesen/stand.json"
    stand = json.loads(manifest_pfad.read_text()) if manifest_pfad.exists() else {}
    (REPO / "audio/h").mkdir(parents=True, exist_ok=True)
    (REPO / "audio/l").mkdir(parents=True, exist_ok=True)

    nur = {int(x) for x in args.nur.split(",")} if args.nur else None
    jobs = {}
    for b in buecher():
        if nur and b["id"] not in nur:
            continue
        st = stimmung(b)
        for art, text in (("h", aufbereiten(b["hinweis"])), ("l", loesung(b["titel"], b["jahr"]))):
            schluessel = hashlib.sha1(f"{st}|{json.dumps(STIMMUNGEN[st], sort_keys=True)}|{text}".encode()).hexdigest()[:10]
            datei = REPO / f"audio/{art}/{b['id']}.mp3"
            if not args.alle and stand.get(f"{art}{b['id']}") == schluessel and datei.exists():
                continue
            jobs.setdefault(st, []).append((b["id"], art, text, schluessel, datei))

    gesamt = sum(len(v) for v in jobs.values())
    print(f"{gesamt} Aufnahmen zu erzeugen", flush=True)
    fertig, t0 = 0, time.time()
    for st, liste in jobs.items():
        cfg = STIMMUNGEN[st]
        tts = tts_laden(args.stimme, cfg)
        for bid, art, text, schluessel, datei in liste:
            samples, sr = sprechen(tts, text, cfg)
            mp3(samples, sr, cfg, datei)
            stand[f"{art}{bid}"] = schluessel
            fertig += 1
            if fertig % 20 == 0:
                manifest_pfad.write_text(json.dumps(stand, indent=0, sort_keys=True))
                print(f"{fertig}/{gesamt}  {time.time() - t0:.0f}s", flush=True)
        del tts
    manifest_pfad.write_text(json.dumps(stand, indent=0, sort_keys=True))

    # Manifest für die Website: welche Aufnahmen gibt es, mit Kurz-Hash gegen veralteten Cache
    web = {"h": {}, "l": {}}
    for k, v in stand.items():
        art, bid = k[0], k[1:]
        if (REPO / f"audio/{art}/{bid}.mp3").exists():
            web[art][bid] = v[:6]
    (REPO / "data/audio.js").write_text(
        "/* Automatisch erzeugt von tools/vorlesen/erzeugen.py – nicht von Hand bearbeiten. */\n"
        f"window.AUDIO = {json.dumps(web, separators=(',', ':'), sort_keys=True)};\n")
    print(f"fertig: {fertig} Aufnahmen in {time.time() - t0:.0f}s", flush=True)


if __name__ == "__main__":
    main()
