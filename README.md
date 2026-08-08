# AXDS — A11y-first, AI-ready Design System

Walking Skeleton der Architektur: **Das Produkt ist die Registry + der Expander. Plain semantisches HTML ist deren Runtime-Target.**

Grundgesetz: Jede Schicht spricht das Format ihres Konsumenten. LLMs schreiben Specs, nie Markup. Designer designen gegen das Markup, nie an der Struktur. Markup entsteht ausschließlich deterministisch. Und für alles, was entscheidet: **Harte Regeln laufen deterministisch. Interpretation läuft durchs Modell — und endet bei einem Menschen.** Nicht als Stilfrage, sondern aus Kostenrechnung: Regeln im Modell kosten Tokens, Determinismus und Testbarkeit; Interpretation in Regeln gepresst kostet die Nutzerintention.

Daraus folgt die Auflösung einer Spannung, die der Diskurs um KI-Frontends unaufgelöst lässt: **Adaptiv und konsistent ist kein Widerspruch.** Personalisierung, Interventionen und Journey-Pläne wählen das *Was* — Specs. Das *Wie* — Markup — bleibt deterministisch. Weil die Grenze vor dem Markup verläuft, kann sich die Oberfläche anpassen, ohne dass zwei Nutzer zwei verschiedene Wahrheiten sehen.

Und die Spec ist dabei **drei Artefakte in einem**: Prototyp (der Studio-Liveview rendert sie sofort), Spezifikation (validierbarer Vertrag gegen die Registry) und Produktionsquelle (Expander-Input). Der Handoff zwischen Design und Code — die Übersetzungsschicht, für die Dual-Track-Prozesse und Design-to-Code-Werkzeuge existieren — entfällt strukturell: Es gibt nichts zu übersetzen.

```
LLM ──► Spec (JSON) ──► Validierung ──► Expander ──► kanonisches Markup ──► plain HTML + Delegation
        stochastisch    ╰────────── deterministisch, aus der Registry gespeist ──────────╯
```

## Die fünf Schichten → Dateien

| Schicht            | Behauptung                                                                                                                                           | Implementierung                                                                                     |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| 1 · Spec als API   | LLM emittiert flache, validierbare Deklaration                                                                                                       | `specs/examples/*.json` (Beispiel-Katalog), Spec-Verträge in `registry/patterns/*.json`                            |
| 2 · Expander       | Spec → Markup, deterministisch, harter Fail vor Rendering                                                                                            | `src/expander/expand.mjs` — läuft identisch in Node (Build/Codemod) und Browser (Studio/Pen)        |
| 3 · Runtime        | Plain semantisches HTML mit `ds-*`-Attributen, Runtime als Event-Delegation (Progressive Enhancement), Custom Element NUR als Carve-out              | `src/runtime/runtime.js`, `src/styles/components.css`                                               |
| 4 · Registry       | Single Source of Truth für Maschinen: Tokens + Patterns + Schemata + Constraints, versioniert + gehasht, per Meta-Schema gegen sich selbst validiert | `registry/` → konsolidiert nach `dist/registry.json`, Meta-Schema in `scripts/validate-pattern.mjs` |
| 5 · A11y als Daten | Constraints maschinenlesbar, vom Expander erzwungen                                                                                                  | `a11y.constraints` und `maps` in den Pattern-JSONs                                                  |

## Das kanonische Markup: plain HTML statt Web Components

Das Expansions-Target ist **natives, semantisches HTML** — zugleich die Designerschnittstelle zum Lesen und Kopieren (CodePen & Co.), wie ein APG-Beispiel:

```html
<button ds-button="primary" type="submit">Absenden</button>

<div ds-text-field invalid>
  <label for="ds-text-field-1-input">IBAN</label>
  <input id="ds-text-field-1-input" name="iban" type="text" aria-invalid="true" aria-describedby="ds-text-field-1-err">
  <p ds-error id="ds-text-field-1-err">Ungültige IBAN.</p>
</div>
```

`ds-*`-Attribute sind die einzigen DS-Marker: CSS selektiert über Attribute und Struktur (`[ds-text-field] > label`), nie über Klassen. IDs existieren nur, wo A11y-Verdrahtung sie braucht (`label[for]`, `aria-describedby`). Die Runtime ist Event-Delegation als Progressive Enhancement (`ds-submit` auf `form[ds-form]`) — ohne JS bleibt alles bedienbar. **Custom Elements sind die Ausnahme für fehlende native Widgets, nicht das Muster:** `<ds-combobox>` ist das einzige, als Carve-out in der Registry markiert (s. u.), ein Test erzwingt, dass es das einzige bleibt.

## Die Landingpage ist kein Beispiel — sie ist Output

`npm run build:landing` → `dist/index.html`: **Die Produktseite selbst ist eine Spec** (`specs/landing.json`), expandiert durch denselben `validate()`/`expand()`-Pfad wie jedes Formular, gestylt von denselben semantischen Tokens, geprüft vom selben A11y-Gate. Das Build-Skript liefert nur die Dokument-Shell (`doctype`, `head`, `main`) — exakt wie `build-ssr` und `build-pen`. **Ausgeliefert werden 0 Byte Runtime-JS**, weil die Seite kein interaktives Pattern benutzt: der billigste denkbare Beleg dafür, dass das kanonische Markup allein trägt.

Damit die gezeigten Beispiele nicht abgetippt sind und deshalb auch nicht driften können, löst `build-landing` fünf Build-Time-Direktiven in Slot-Texten auf: `@spec:<datei>` (die Spec als formatiertes JSON), `@markup:<datei>` (was der Expander dafür liefert), `@errors:<datei>` (die echte Fehlerliste einer bewusst invaliden Spec — wird sie versehentlich gültig, failt der Build), `@carveout:<pattern>` (der A11y-Block aus der Registry) und `@count:patterns`/`@count:carveouts`. Die Seite zeigt Spec und erzeugtes Markup nebeneinander — beide zur Build-Zeit erzeugt, keins von Hand gepflegt. Ein Test vergleicht den gezeigten Codeblock byte-genau mit `expand()`.

Der Ausbau von 10 auf inzwischen 30 Patterns hat das zentrale Versprechen getestet: **kein Expander-Code**. Die 16 Inhalts-Patterns (`page`, `hero`, `section`, `prose`, `feature-grid`/`feature`, `step-flow`/`step`, `split`, `code-sample`, `actions`, `link`, `icon`, `illustration`, `stat-row`/`stat`) sind reine JSON-Dateien plus CSS-Blöcke. Das Full-Bleed-Layout entsteht per CSS-Grid über `ds-*`-Attribute, ohne ein einziges Wrapper-Element im Markup; die Icon-Pfade sind Registry-Daten (`maps.path`), kein Font und kein Sprite-Build.

## Was der Expander erzwingt (nicht empfiehlt)

- **Label-Pflicht:** `text-field` ohne Label ist kein Warning, sondern `ExpansionError` — es entsteht kein Markup.
- **Verdrahtung automatisch:** `label[for]`, `aria-describedby` (Hint + Error gejoint), `aria-invalid` — der Konsument _kann_ sie nicht vergessen, weil er sie nie schreibt.
- **Tone→Role-Binding als Registry-Daten:** `alert` mit `tone: danger` bekommt `role="alert"`, `info` bekommt `role="status"`. Das LLM trifft diese Entscheidung nie.
- **Governance über erlaubte Kinder:** `form` akzeptiert keine freien Buttons — der Submit kommt aus dem Pattern selbst. Und `section` akzeptiert `form`: Ein „Screen mit Formular“ ist als `page → section → form` ausdrückbar, das Formular sitzt damit immer in einer benannten Region.
- **Governance nach oben:** `spec.parent` sagt, wo ein Pattern überhaupt stehen darf. `feature` ist ein `<li>` und nur unter `feature-grid` gültig; der Registry-Build failt, wenn `parent` und `children.allowed` sich nicht decken. Ohne diese Richtung wäre ein Listenelement ohne Liste als Spec-Wurzel emittierbar — genau das hat das A11y-Gate beim Ausbau gefunden.
- **Beispiele im Vertrag:** Ein Attribut mit `pattern`-Constraint muss ein `sample` mitliefern, das die eigene Regel erfüllt. Damit muss kein Generator (A11y-Gate, Studio-Palette) je einen Wert raten — und ein geratener Wert kann kein Gate zum Absturz bringen.
- **Kein ausführbares href:** `link` lässt nur `https://`, In-Page-Anker und relative Pfade zu. `javascript:` und `data:` sind nicht emittierbar — auch nicht von einem Modell im Constrained Decoding, weil die Regel im exportierten Schema steht.
- **Harte Fails bei Unbekanntem:** unbekannte Patterns, Attribute, Slots, Enum-Werte → Fehlerliste mit Pfad und Code, kein stilles Ignorieren.
- **Escaping immer:** Slot-Text kann kein Markup injizieren.
- **Determinismus:** gleiche Spec + gleiche Registry ⇒ byte-identisches Markup (getestet, Golden-Files).

## Options als Daten + der markierte Carve-out

Wiederholte Daten (Auswahloptionen) sind **Daten, keine Kind-Patterns**: Der Slot-Typ `options` nimmt `{ value, label }`-Listen, die `forEach`-Template-Direktive rendert sie deterministisch — mit per-Option eindeutigen IDs, sodass `label[for]`/`input[id]`-Paare pro Option automatisch verdrahtet sind. `select`, `radio-group` und `combobox` konsumieren denselben Typ. Governance inklusive: Der gemeinsame Radio-`name` steht EINMAL in der Spec und wird auf jede Option verdrahtet (die Gruppe ist nicht auseinanderreissbar), und eine Radio-„Gruppe" mit einer Option failt (`min: 2`).

**Der Carve-out:** `combobox` ist das einzige Pattern ohne natives Äquivalent — als solches in der Registry *markiert* (`a11y.native: null` + `a11y.carveOut` mit Begründung, Liste der runtime-gemanagten ARIA-Zustände, No-JS-Fallback und dem Custom-Element-Vermerk). Das statische ARIA-Gerüst (role/aria-controls/aria-autocomplete) steht im kanonischen Markup, die Runtime führt nur den dynamischen Teil (expanded, activedescendant, Filterung, Tastatur nach W3C APG). Ohne JS degradiert es zum bedienbaren Textfeld. Ein Test erzwingt, dass alle anderen Patterns ihr natives Fundament deklarieren — Carve-outs bleiben Ausnahme, nicht Muster.

## AI-ready konkret: Schema-Export + Repair-Loop + Intent

Die Behauptung „LLMs schreiben Specs, nie Markup" hat vier technische Einlösungen:

**1 · Schema-Export (Validierung wandert vor die Generierung).** `build:schema` generiert aus der Registry ein JSON Schema (draft 2020-12) → `dist/spec.schema.json`. Als Structured-Output-/Constrained-Decoding-Schema eingesetzt, kann ein Modell keine ungültige Spec emittieren. Kompiliert wird alles: Spec-Verträge (required, enum, Typen), Governance (erlaubte Kinder als `$ref`-Listen — ein Button in `form` ist strukturell unemittierbar) und die A11y-Constraints (Dispatch `CONSTRAINT_COMPILERS` spiegelbildlich zu `CONSTRAINT_RULES`). Eine Constraint-Regel ohne Schema-Compiler failt den Build — das Schema kann nicht still schwächer werden als der Expander. Garantierte Richtung: **schema-valide ⇒ expandiert fehlerfrei** (Soundness-Gate, s. u.).

**2 · Repair-Loop (strukturierte Fehler als Maschinen-Feedback).** Für Produzenten ohne Schema-Zwang: `src/repair/repair.mjs` fährt validieren → Fehlerliste (`{code, path, message}` mit JSON-Path) + Pattern-Verträge als Feedback → korrigierte Spec → erneut validieren. `propose` ist austauschbar (LLM-API-Call, Mensch, deterministischer Fixer); der Expander bleibt einzige Autorität. `npm run demo:repair` zeigt eine Spec mit 4 Fehlerklassen, die in einer Runde konvergiert. Bei `children.notAllowed` enthält das Feedback zusätzlich einen **Umkehr-Index der Governance** — wo das abgelehnte Pattern überhaupt stehen darf. Ohne ihn pendelte ein echtes Modell beobachtbar zwischen zwei verbotenen Positionen (`form` in `section` → in `page` → zurück), weil jede Meldung lokal korrekt und global nutzlos war.

**3 · Intent → UI mit echtem LLM.** `npm run intent -- "Kontaktformular mit Name, E-Mail und Nachricht"` (braucht `ANTHROPIC_API_KEY`): Prosa-Intent → Modell emittiert eine Spec gegen das Schema (nie Markup; die Expansions-Templates stehen nicht mal im Prompt) → `validate()` → ggf. Repair-Runden → Expander → `dist/pen.html` + `dist/intent-spec.json`.

**4 · Klein genug für den Browser.** Weil das Vokabular geschlossen und das Schema erzwungen ist, ist die Intent-Aufgabe Klassifikation plus Slot-Filling, nicht Generierung — und damit klein genug für On-Device-Modelle (Chrome Prompt API, `responseConstraint` = das exportierte Schema). GenUI-Ansätze brauchen immer stärkere Modelle; AXDS macht immer schwächere ausreichend. Die Enhancement-Leiter ist Konfiguration, nicht Hoffnung: On-Device-Modell → Server-Modell → kein Modell — hinter einem gemeinsamen Provider-Interface (`src/intent/providers.mjs`); die unterste Stufe ist plain HTML, das ohnehin funktioniert. `npm run build:eval-nano` baut den Mess-Harness (`dist/eval-nano.html`, Anleitung in `docs/eval-ondevice.md`).

**Eval statt Anekdote:** `npm run eval:intent` fährt `specs/eval/intents.json` (18 realistische Intents, inkl. Governance-Fallen und Seiten-Fällen) gegen das echte Modell und misst Konvergenzrate, Reparaturrunden und Annahmen pro Intent → `dist/intent-eval.json`. `-- --provider=offline` (Alias `--demo`) läuft offline gegen den deterministischen Demo-Parser (Baseline: 14/18 verstanden, Ø 4,4 Annahmen); die dritte Messreihe ist Gemini Nano im Browser-Harness — dieselben Intents, dasselbe Schema, dieselben Metriken.

## Geprüfte Invarianten (statt Behauptungen)

Drei Gates in `npm run build`, alle failen hart:

- **Kontrast-Gate (`check:contrast`):** WCAG-Kontrastverhältnisse als reine Mathematik über Token-Werten — die Prüfpaare stehen als Daten in `registry/tokens.json`. Kein Rendering nötig: Die frühere Grenze „Kontrast braucht Playwright“ galt nur für axes DOM-Prüfung. Dieselbe Funktion warnt live im Studio-Token-Editor, das Gate failt den Build.
- **A11y-Gate (`check:a11y`):** axe-core über dem expandierten Markup — pro Pattern eine deterministisch aus dem Registry-Vertrag generierte Sample-Spec (alle Slots belegt, inkl. Error-Zweig) plus die realen Fixtures. Ein neues Pattern ist automatisch im Gate, ohne Testpflege. Grenze: jsdom rendert nicht — Kontrast ist deshalb ins eigene Gate gewandert (Token-Mathematik, s. u.), Fokus-Reihenfolge in den APG-Browsertest.
- **Soundness-Gate (`check:schema`):** beweist „schema-valide ⇒ expandiert fehlerfrei" gegen ajv strict — gültige/kaputte Spec-Paare plus Mutations-Sweep (keine Mutation darf vom Schema akzeptiert, vom Expander abgelehnt werden).
- **APG-Tastaturprotokoll (`test:apg`):** Der einzige Carve-out wird im echten Chromium geprüft (Playwright, guard-skip ohne Installation): tippen→filtern, Pfeiltasten→`aria-activedescendant`, Enter→Commit, Escape/Blur→zu, No-JS-Fallback. In CI verpflichtend.
- **Golden-Files (`test/golden/`):** byte-exakte Markup-Referenzen, eingecheckt — Determinismus über Prozess-, Maschinen- und Node-Versionsgrenzen. Gewollte Markup-Änderungen laufen über `golden:update`, der Diff im Review ist die Änderungskontrolle.

Die Gates brauchen die devDependencies (`axe-core`, `jsdom`, `ajv`): einmal `npm install`. Expander, Registry und Runtime selbst bleiben dependency-frei.

**Veröffentlichung ist an die Gates gekoppelt.** `.github/workflows/pages.yml` ruft nichts anderes als `npm run build` und deployt `dist/` nach GitHub Pages. Ein rotes Gate failt den Build, ein gefailter Build deployt nicht — es gibt keinen Weg an den Prüfungen vorbei, auch nicht „nur diesmal". Zusätzlich baut der Workflow ein zweites Mal und vergleicht die Hashes: weicht `dist/` ab, ist Zeit, Zufall oder Iterationsreihenfolge ins Markup gerutscht. `dist/` ist bewusst nicht eingecheckt; was hochgeht, wurde im Lauf erzeugt, und weil der Expander deterministisch ist, ist es byte-identisch zum lokalen Build derselben Commit-Version.

## Die Marke

Die Wortmarke ist das Wort selbst: **axds** in Geist Mono, und das natürliche x trägt die Marke — Coral steigt solide, Teal fällt als vier Quadratpunkte, die Ink-Achse liegt darunter. Die Lesart leiht sich eine visuelle Konvention, die jeder Diagrammleser kennt: Gestrichelt ist Prognose, solide ist Ist-Wert. **Eine fallende, gepunktete Linie ist ein Trend aus Vermutungen — axds durchkreuzt ihn.**

Die Marke ist Build-Asset, kein Bild: `src/brand/mark.mjs` erzeugt Wortmarke und Favicon deterministisch aus gemessener Geometrie (Strichstärke = Stammstärke von Geist Mono per Pixel-Scan, Punktkante = Strichstärke, Kreuzung fällt rechnerisch in eine Lücke). Sechs Tests halten die Invarianten fest — wer die Marke verändert, macht den Build rot. Das Favicon steckt als data-URI in Landing, SSR, Studio und Pen; Geist Mono SemiBold liegt gevendort unter `assets/fonts/` (OFL).

## Intent mit Verifikation am Intentgeber — die Kontroll- und Transparenzschicht

Das Studio trägt oben eine Intent-Leiste — die Umsetzung von Nielsens „intent-based outcome specification" mit den beiden NN/g-Kernproblemen (Blindflug, Artikulationsbarriere) als Designauftrag; das Konzept steht in `docs/intent-verifikation.md`. Der Flow: Intent in Prosa → Spec → **Readback in Alltagssprache** („Eingabefeld „E-Mail-Adresse" — Pflicht"), nie JSON als Verifikationsmittel. Der Annotator (`src/intent/provenance.mjs`) trennt **Aussagen von Annahmen**, berechnet aus Intent-Text und Spec statt vom Produzenten behauptet — ein Modell kann seine Annahmen nicht verschweigen. Die Vorschau rendert sofort (Sichtbarkeit), aber die Exporte bleiben gesperrt, bis jede Annahme quittiert ist — per Häkchen oder per Edit am betreffenden Spec-Pfad (*touch = verify*). Ohne API-Key läuft ein deterministischer, ehrlich gelabelter Demo-Parser (`src/intent/demo-parser.mjs`), der bei Nichtverstehen Beispiele zeigt statt zu halluzinieren; ein eingegebener Anthropic-Key (nur im Seitenspeicher) schaltet das echte Modell über die bestehende `specFromIntent`-Pipeline frei — inklusive sichtbarem Repair-Protokoll. Verifiziert werden muss nur die Intent-Ebene: Verdrahtung, Rollen und Escaping *können* nicht falsch sein, die erzwingt der Expander. Im Diskursvokabular ist das die Kontroll- und Transparenzschicht des Sidecar-/Copilot-Paradigmas — mit der stärkeren Einlösung: Annahmen werden **berechnet** (aus Intent-Text und Spec), nicht als Vertrauens-Log vom Produzenten behauptet.

## CX Labs — Reibung im Verhalten

Zwei Build-Targets: `dist/cx-labs.html` ist der **Vertrag** der Demo (selbst eine Spec, 0 Byte Runtime-JS), `dist/cx-portal.html` die **Sandbox** — ein fiktives Kundenportal, in dem drei Struggle-Detektoren (`src/cx/`) den Ereignis-Strom der Seite lesen. Form folgt Signal: Error-Loop (derselbe Validierungsfehler wiederholt sich) hat einen engen Anker → Hilfe inline unterm Feld; Pogo und Dwell sind diffus → Orientierung im Aside. Und wer nicht feststeckt, sieht nichts. Detektoren sind pure Functions (gleicher Strom + gleiche Konfiguration ⇒ gleiche Findings, Zeit injiziert), der Ereignis-Strom kennt nur Ereignistypen, Feldnamen, Längen und Zeitpunkte — Eingabewerte kann er strukturell nicht aufnehmen (Whitelist pro Ereignistyp). Die Interventionen sind keine handgebauten Sonderfälle, sondern Specs (`specs/cx-demo/`), die der Expander zur Build-Zeit expandiert.

Zusammen mit On-Device-Intent (Einlösung 4) ergibt das eine **vollständig gerätelokale Hilfe-Schleife**: Reibung erkennen, Intervention expandieren, anzeigen — ohne dass eine Nutzereingabe das Gerät verlässt. Für Failure-Demand-Szenarien verschiebt das die Rechtsgrundlagen-Frage substanziell, weil keine serverseitige Verarbeitung personenbezogener Freitexte stattfindet.

## AXDS Studio — Code + Liveview

`npm run build:studio` → `dist/studio.html`: **zwei Flächen, nichts weiter** — Code links (Monaco: Spec-JSON editierbar, kanonisches Markup read-only; ohne Netz Textarea-Fallback), Liveview rechts (echter Expander, echte Runtime). Die eigentliche Designerschnittstelle IST das kanonische Markup.

- **(+)-Drop-ins** im Liveview, omnipräsent an jeder Container-Position. Ihr Angebot IST die Governance: Die Palette wird aus `children.allowed` gespeist — in einem `form` erscheint kein Button, weil die Registry ihn dort nicht kennt.
- **IntelliSense-Palette:** Karten mit Vertrag, nativer Basis, erzwungenen A11y-Garantien und `ARIA-CARVE-OUT`-Warnung — komplett aus Registry-Daten.
- **Code↔Liveview verdrahtet:** Klick auf ein Element springt zur Spec-Zeile im Editor; Expander-Fehler werden Monaco-Marker an der richtigen JSON-Zeile (eigener Serializer mit Pfad→Zeile-Map). Editor-Eingaben wirken debounced live, ohne Cursor-Springen.
- **Harter Fail sichtbar:** Ungültige Specs rendern nicht halb — der Liveview friert auf dem letzten gültigen Stand ein, das Fehlerpanel zeigt die strukturierte Liste.
- **Tokens · DTCG-Tab:** Alle 96 Tokens sehen und editieren — Semantics als Design-Fläche voran, Primitives eingeklappt, Aliasse sichtbar (`focus.ring → primitive.color.teal.500`). Änderungen wirken sofort als `:root`-Override auf Liveview UND Studio-Chrome und überleben im localStorage des Browsers. Die Wahrheit bleibt `registry/tokens.json`: Der **DTCG-Diff-Export** liefert genau die geänderten Pfade als Copy-Paste-JSON zurück, und der Pen-Export nimmt die aktuellen Overrides mit. Jedes semantische Token trägt seine **Design-Entscheidung als DTCG-`$description`** — per Info-Knopf an der Zeile lesbar, „Beschreibungen“ öffnet den Lese-Modus für alle 53. Die Beschreibung ist Registry-Pflicht: `build:registry` failt bei fehlender oder zu dünner Begründung, und der Figma-Export schreibt sie als Variable-Description mit.
- **Exporte:** Spec, kanonisches Markup, komplettes Designer-Pen.

## Designer-Handoff: das Pen

`npm run build:pen -- specs/examples/kontakt.json` → `dist/pen.html`: **ein** File, CodePen-tauglich (null Dependencies, null Netz), drei markierte Zonen. Zone 1: die Tokens als editierbarer `:root`-Block — die Design-Fläche, live im echten DOM mit echtem Fokus-Ring statt Figma-Simulation. Zone 2: Komponenten-CSS (nur Semantics). Zone 3: das kanonische Markup — read-only; wer hier umbauen will, wünscht sich ein Pattern und wendet sich an die Registry. Der eingebaute **Token-Export**-Knopf difft die Deklarationen in Zone 1 gegen den Build-Stand und gibt genau die geänderten Tokens als DTCG-JSON-Pfade aus — der Rückweg Designer → `registry/tokens.json` ist Copy-Paste, kein Screenshot.

Der Designer designt nicht die Struktur — er designt *gegen* sie: Tokens und Komponenten-CSS sind seine Flächen, Strukturwünsche sind Pattern-Wünsche an die Registry.

## Token-Pipeline

Zwei Schichten DTCG-JSON (`registry/tokens.json`): Primitives → Semantics, volle Pfade inkl. `idle` erhalten. `build:css` generiert Custom Properties, Semantics referenzieren Primitives via `var()` — Aliasse bleiben im Browser inspizierbar. `lint:tokens` erzwingt: Komponenten-CSS konsumiert nur Semantics, nie Primitives, nie Roh-Hex.

## Benutzen

```bash
npm install            # einmalig: devDependencies für die Prüf-Gates (axe-core, jsdom, ajv)
npm run build          # Registry (+ Meta-Schema) → Spec-Schema → CSS → Lint → Tests → Soundness-Gate → A11y-Gate → Demo → SSR → Pen → Studio → Landing
open dist/index.html   # Die Landingpage – selbst Expander-Output, ohne eine Zeile Runtime-JS
open dist/studio.html  # Splitscreen: Spec/Markup links, Liveview mit (+)-Drop-ins rechts
open dist/demo.html    # Standalone-Playground (Beispiel laden / Verstoß laden)
open dist/ssr.html     # Serverseitig expandiert, ohne Runtime-JS bedienbar
open dist/cx-portal.html # CX-Labs-Sandbox: fiktives Portal, Struggle-Detektoren, CX-Monitor
npm run demo:repair    # Repair-Loop: kaputte Spec konvergiert über Fehler-Feedback
```

Nur `intent` braucht ein LLM: `cp .env.example .env`, Key aus der [Claude Console](https://platform.claude.com/settings/keys) eintragen (eigene Abrechnung, unabhängig vom Claude-Abo), dann `npm run intent -- "Kontaktformular mit Name und E-Mail"`. Die `.env` wird über Nodes `--env-file-if-exists` gelesen — keine Dependency, kein `dotenv`. Schema-Export und Repair-Loop laufen ohne Key.

Expander programmatisch:

```js
import { expand, validate } from "./src/expander/expand.mjs";
const registry = JSON.parse(readFileSync("dist/registry.json", "utf8"));
const html = expand(spec, registry); // wirft ExpansionError mit strukturierter Fehlerliste
```

## Pattern hinzufügen

1 JSON-Datei in `registry/patterns/` (Spec-Vertrag + A11y-Constraints + Expansions-Template) + CSS-Block in `components.css` (nur `ds-*`-Attribut-Selektoren, nur Semantics). Kein Expander-Code — die Templates sind Daten, der Expander ist ein Interpreter. Der Ausbau von 10 auf 30 Patterns hat das bestätigt: Er brauchte keine Zeile im Expander. (Er hat allerdings einen vorbestehenden Bug darin sichtbar gemacht — die Einrückung des Pretty-Printers veränderte den Inhalt von `<pre>`, wo Whitespace der Wert ist. Behoben und per Test festgenagelt.) Alles Weitere kommt gratis: Meta-Schema-Prüfung zur Build-Zeit, Eintrag im JSON-Schema-Export, Sample-Spec im A11y-Gate, Karte in der Studio-Palette. Runtime-Code nur, wenn das Pattern ein Carve-out ist — dann als Custom Element plus `a11y.carveOut`-Markierung.

## Bewusste Grenzen (Walking Skeleton)

- **30 Patterns**, keine 60: 10 Formular-/Feedback-Patterns und 20 Inhalts-Patterns für Seiten (inkl. Icons und Illustrationen als Registry-Vektordaten). Die Architektur ist vollständig, die Breite nicht.
- **Journeys (benannt, nicht gebaut):** Mehrschritt-Ziele als validierte Pläne — eine zweite Vertragssorte in der Registry (Orchestrierung statt Markup, `expand()` lehnt sie ab), ein kleiner State-Runner oberhalb des Expanders, Übergänge als klassifizierte Daten (`rule` | `confirm`, kein Modell im Runner). Das Modell plant oder wählt eine Journey, führt sie nie aus. Der Expander lernt dafür nichts — Sequenzierung ist nicht sein Problem.
- **Composite-Widgets:** Combobox ist als markierter Carve-out implementiert (s. o.); weitere (Tree, Grid, Tabs) folgen demselben Mechanismus: `a11y.carveOut` in der Registry, Runtime managt nur den dynamischen ARIA-Teil.
- **SSR/No-JS:** Das kanonische Markup ist auch ohne JS bedienbar (native Elemente). `build:ssr` führt den Expander serverseitig aus und schreibt `dist/ssr.html` – eine statische Seite **ohne Runtime-JS** als Beweis; die Runtime ist reines Enhancement obendrauf.
- **Constraint-DSL:** `nonEmptyText`, `minLength`, `maxLength`, `pattern`, required, enum, allowedChildren, min – erweiterbar über die Regel-Dispatch-Tabelle `CONSTRAINT_RULES` im Expander (mit Pflicht-Gegenstück in `CONSTRAINT_COMPILERS` für den Schema-Export). Kontrast-Checks, Fokus-Reihenfolge etc. wären weitere Regeln im selben Mechanismus.
- **Keine Registry-Migrationen:** Patterns sind versioniert, aber es gibt noch keinen Migrationspfad für Specs, wenn ein Vertrag sich bricht (2.0.0). Der Weg dahin: Codemods, die der Expander-Fehlerliste folgen.
- **Figma-Pipeline, erste Ausbaustufe:** `build:figma` generiert `dist/figma-plugin/` (manifest + code.js) — in Figma per *Plugins → Development → Import plugin from manifest* laden und ausführen. Erzeugt alle 96 Tokens als Variable Collection (Semantics als **echte Figma-Aliasse** auf Primitives) und 9 Kernkomponenten mit variablen-gebundenen Farben. Noch nicht: Komponenten vollständig aus den Expansions-Templates abgeleitet — das ist die nächste Stufe.
