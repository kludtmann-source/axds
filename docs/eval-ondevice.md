# Intent-Eval on-device: Gemini Nano als zweite Baseline

Die These (README, Einlösung 4): **AXDS skaliert nach unten auf kleine Modelle,
weil die Grenze vor dem Markup die Intent-Aufgabe klein macht.** Ein Modell, das
nur innerhalb eines geschlossenen Vokabulars mit Governance-`$ref`s wählen darf
(Constrained Decoding gegen das kompilierte Registry-Schema), löst Klassifikation
plus Slot-Filling — nicht Generierung. Ob das stimmt, wird gemessen, nicht
angenommen: Die Qualität kleiner On-Device-Modelle für deutschsprachige Intents
ist eine offene empirische Frage.

## 1 · Die drei Messreihen

| Reihe | Produzent | Lauf |
|---|---|---|
| Baseline offline | deterministischer Demo-Parser | `npm run eval:intent -- --provider=offline` |
| Server-Modell | Anthropic (AXDS_MODEL, Default claude-sonnet-4-5) | `npm run eval:intent` |
| **On-device** | **Gemini Nano, Chrome Prompt API** | `npm run build:eval-nano` → `dist/eval-nano.html` im Browser |

Alle drei fahren `specs/eval/intents.json` (18 Intents) mit denselben Metriken:
Konvergenzrate, Runden-Verteilung, Ø Annahmen. Der Harness exportiert
`intent-eval-nano.json` im selben Format wie `dist/intent-eval.json` — die
Reihen sind direkt vergleichbar.

**Der Repair-Loop ist die Versicherung:** Auch wo Constrained Decoding Lücken
hat, fängt validieren → Fehlerliste mit Umkehr-Index → Retry die
Qualitätsdifferenz ab. Genau diese Differenz — **Reparaturrunden on-device vs.
Server** — ist die interessante Zahl. Beide Ausgänge sind publizierbar: Erfolg
belegt die Skaliert-nach-unten-These, Misserfolg kalibriert die Leiter.

## 2 · Umgebung einrichten

Die Prompt API (`window.LanguageModel`) ist stable für **Chrome-Extensions**
(seit Chrome 138) und läuft im offenen Web über **Origin Trials**; Hardware-Gates
(Speicher, GPU) und ein separater Modell-Download pro Origin kommen dazu.
Deshalb ist das hier eine Demo-/Eval-Frage, keine Deployment-Frage.

Zwei Wege, den Harness auszuführen:

1. **Lokal mit Flags (einfachster Weg für die Messung):** In Chrome
   `chrome://flags/#prompt-api-for-gemini-nano` aktivieren (je nach Version auch
   `#optimization-guide-on-device-model` auf „Enabled BypassPerfRequirement“),
   Neustart, dann `dist/eval-nano.html` über einen lokalen Server öffnen
   (`python3 -m http.server` im `dist/`-Ordner — `file://` hat keinen Origin
   und bekommt kein Modell).
2. **Als Extension-Kontext:** Die Seite in eine minimale Extension einbetten
   (Manifest v3, die Datei als Extension-Page) — der stabile Pfad.

**Modellstatus prüfen:** `chrome://on-device-internals` zeigt Download-Zustand
und Modellversion. Der Harness zeigt `availability()` live an:
`available | downloadable | downloading | unavailable`. Bei `downloadable`
stößt ein erster `create()`-Aufruf den Download an — der Harness tut das
bewusst nicht heimlich; ein Klick auf „Messlauf starten“ ist erst bei
`available` möglich.

**Wichtig:** `availability()` immer mit denselben Optionen aufrufen wie
`prompt()`/`create()` — sonst misst man die Verfügbarkeit eines anderen
Modells. Der Harness benutzt den `onDeviceProvider` aus
`src/intent/providers.mjs`, derselbe Code wie überall.

## 3 · Messen

1. `npm run build` (Registry + Schema aktuell) und `npm run build:eval-nano`.
2. `dist/eval-nano.html` im vorbereiteten Chrome öffnen, Status `available` abwarten.
3. „Messlauf starten“ — 18 Intents laufen sequentiell durch
   `specFromIntent` mit `responseConstraint` = exportiertes Schema, max. 3
   Reparaturrunden.
4. `intent-eval-nano.json` herunterladen und neben `dist/intent-eval.json`
   (Server-Lauf) und den Offline-Lauf legen.

Ergebnis-Satz für den Artikel: „Intent→Spec konvergiert on-device in X % der
Fälle nach ≤N Reparaturrunden“ — plus die Runden-Differenz zur Server-Reihe.

## 4 · Grenzen (bewusst)

- Der Harness misst **Konvergenz und Annahmen**, nicht Latenz — Latenzzahlen
  wären maschinenabhängig und gehören nicht in den Artikel.
- Kein automatischer CI-Lauf: Die Prompt API existiert nur im Browser mit
  Modell-Download; der Harness ist ein Werkzeug, kein Gate.
- Provenance: on-device-Specs tragen `producer: "llm"` mit
  `model: "gemini-nano (prompt-api)"` — die Herkunft der Messreihe steht in
  jeder erzeugten Spec.
