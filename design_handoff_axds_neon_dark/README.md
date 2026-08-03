# Handoff: AXDS Neon-Dark-Skin

## Overview

Ein kompletter Dark-Skin „Neon auf Ink" für das AXDS-Design-System (Repo: `axds`), plus Redesign der Landingpage. **Die vier Referenz-Screens werden 1:1 übernommen** — als vier Build-Targets: `dist/index.html` (Landing), `dist/components.html` (NEU: Komponentenblatt), `dist/tokens.html` (NEU: DTCG-Seite) und `dist/studio.html` (Dark-Chrome + Fullwidth). Alle vier tragen die gemeinsame sticky Nav (Wortmarke + komponenten · tokens · dtcg · studio) und Dark als Default. **Kein neues System** — der Skin ist ein zweites Semantics-Mapping auf dieselben DTCG-Primitives, umgesetzt durch die bestehende AXDS-Pipeline (Registry → build:css → components.css). Neon ist rationiert: Nur die eine Primäraktion, der Fokus-Ring und der eine warme Akzent pro Seite glühen — alles andere bleibt ruhige Ink-Fläche.

## About the Design Files

Die vier `.dc.html`-Dateien in diesem Bundle sind **Design-Referenzen in HTML** — Prototypen für Look und Verhalten, kein Produktionscode. Die Aufgabe ist, sie im AXDS-Repo mit dessen etablierten Mustern umzusetzen: **Tokens in `registry/tokens.json`, CSS via `build:css` + `components.css` (nur `ds-*`-Attribut-Selektoren, nur Semantics), Landing-Inhalt in `specs/landing.json`.** Nichts aus den HTML-Dateien direkt kopieren — die Inline-Styles sind das Zielbild, die Umsetzung läuft über die Token-Pipeline. `lint:tokens`, die fünf Gates und die Golden-Files bleiben die Autorität.

## Fidelity

**High-fidelity.** Farben, Typografie, Abstände, Glows und Animations-Timing sind final gemeint. Pixel-genau nachbauen — aber über Tokens/Semantics, nie als Roh-Hex im Komponenten-CSS.

## Implementierungsplan (Reihenfolge = Commits)

### Commit 1 · Tokens: `registry/tokens.json`

Vier neue Primitives (jede mit `$description` — Registry-Pflicht, `build:registry` failt sonst):

```json
"primitive.color.teal.neon":   { "$type": "color", "$value": "#35F1C3",
  "$description": "Die Neon-Stufe der Marken-Teal für dunkle Flächen. Hell genug für 13.9:1 auf Ink — die eine Primäraktion darf glühen, weil die Beschriftung (fast-schwarz) dabei nie unter AAA fällt." },
"primitive.color.coral.neon":  { "$type": "color", "$value": "#FF7A5C",
  "$description": "Die Neon-Stufe der Marken-Coral für dunkle Flächen: 7.4:1 auf der Dark-Page. Wie coral.650 im Light-System ist sie DIE Zeichenfarbe der steigenden Linie — nur eben leuchtend statt tief." },
"primitive.color.neutral.25":  { "$type": "color", "$value": "#EAF4EE",
  "$description": "Fließtext auf dunklen Flächen. Kein Reinweiß: blendet weniger, trägt 16.9:1 auf der Dark-Page — derselbe Gedanke wie Ink statt #000 im Light-System, gespiegelt." },
"primitive.color.neutral.950": { "$type": "color", "$value": "#070E0B",
  "$description": "Die Dark-Page-Fläche: eine gerechnete Stufe unter Ink (900), damit raised-Flächen (Ink selbst) sich ohne Schlagschatten abheben — Hierarchie über Fläche, wie im Light-System." }
```

Dann der Dark-Zweig `semantic.color.dark.*` (Aliasse, volle Pfade erhalten):

| Semantic (dark)               | Alias                          | Zweck |
|-------------------------------|--------------------------------|-------|
| `surface.page`                | `{primitive.color.neutral.950}` | Seitengrund #070E0B |
| `surface.raised`              | `{primitive.color.neutral.900}` | Karten/Panels = Ink #0E1A15 |
| `surface.code`                | *neu:* `neutral.975` `#050A08`  | Code noch eine Stufe tiefer (eigenes Primitive anlegen, gleiche Begründungslogik) |
| `text.default`                | `{primitive.color.neutral.25}`  | #EAF4EE |
| `text.muted`                  | *neu:* `neutral.400` `#9BB0A6`  | 7.2:1 auf raised (Primitive anlegen) |
| `text.accent`                 | `{primitive.color.teal.300}`    | #7FD6C2 — Eyebrows, quiet-Links |
| `text.warm`                   | `{primitive.color.coral.neon}`  | #FF7A5C, EIN warmer Akzent pro Seite |
| `action.primary.bg.idle`      | `{primitive.color.teal.neon}`   | #35F1C3, Beschriftung `#04110C` |
| `action.primary.bg.hover`     | *neu:* `teal.neon-hover` `#5CF6D2` | Hover wird HELLER (Glow-Logik, Kontrast zur dunklen Beschriftung steigt: 15.2:1) |
| `text.onaction`               | *neu:* `neutral.990` `#04110C`  | fast-schwarze Button-Beschriftung |
| `focus.ring`                  | `{primitive.color.teal.neon}`   | dieselbe Signatur wie die Aktion |
| `border.subtle`               | `rgba`-frei: `teal.300` bei 16 % → als eigenes Primitive `teal.border-dark` `#1C332C` lösen, falls das Token-Format kein Alpha kennt |

### Commit 1b · Kontrast-Paare (gleicher Commit)

Ins `contrast`-Array, `min` wie im Light-Pendant:

```json
{ "fg": "semantic.color.dark.text.default", "bg": "semantic.color.dark.surface.page",  "min": 4.5, "context": "Fliesstext auf Dark-Page" },
{ "fg": "semantic.color.dark.text.default", "bg": "semantic.color.dark.surface.raised","min": 4.5, "context": "Fliesstext auf dunklen Karten" },
{ "fg": "semantic.color.dark.text.muted",   "bg": "semantic.color.dark.surface.raised","min": 4.5, "context": "Sekundaertext auf dunklen Karten" },
{ "fg": "semantic.color.dark.text.onaction","bg": "semantic.color.dark.action.primary.bg.idle",  "min": 4.5, "context": "Neon-Button (Ruhe)" },
{ "fg": "semantic.color.dark.text.onaction","bg": "semantic.color.dark.action.primary.bg.hover", "min": 4.5, "context": "Neon-Button (Hover)" },
{ "fg": "semantic.color.dark.text.accent",  "bg": "semantic.color.dark.surface.page",  "min": 4.5, "context": "Akzenttext auf Dark-Page" },
{ "fg": "semantic.color.dark.text.warm",    "bg": "semantic.color.dark.surface.page",  "min": 4.5, "context": "Warmer Akzent auf Dark-Page" },
{ "fg": "semantic.color.dark.focus.ring",   "bg": "semantic.color.dark.surface.page",  "min": 3.0, "context": "Fokus-Ring auf Dark-Page (non-text)" }
```

Erwartete Werte (vorgerechnet): 16.9 · 15.6 · 7.2 · 13.9 · 15.2 · 10.8 · 7.4 · 13.9 — alle Paare bestehen mit Reserve.

### Commit 2 · `build:css` erweitern

Der Generator emittiert den `dark.`-Zweig als zweiten Block mit **denselben Variablennamen**:

```css
:root { /* Light wie bisher */ }
[data-theme="dark"] {
  --ax-color-surface-page: var(--ax-p-color-neutral-950);
  --ax-color-action-primary-bg-idle: var(--ax-p-color-teal-neon);
  /* … alle dark.-Semantics … */
}
```

`components.css` bleibt **byte-identisch unverändert** — es konsumiert nur Semantics. Dark als Default: `data-theme="dark"` auf `<html>` in der Dokument-Shell von `build-landing.mjs` (Light-Variante = Attribut weglassen; die Komponenten-Seite im Bundle zeigt beide).

### Commit 3 · Glow als Effekt-Tokens

Zwei neue Semantics (Typ shadow), damit `lint:tokens` grün bleibt:

```json
"semantic.effect.glow.action": { "$value": "0 0 24px rgba(53,241,195,.35)",
  "$description": "Der Glow der einen Primäraktion. Nur sie glüht — Neon ist rationiert wie der warme Akzent im Light-System: einmal pro Ansicht." },
"semantic.effect.glow.warm":   { "$value": "0 0 32px rgba(255,122,92,.5)",
  "$description": "Glow des einen warmen Akzents (Statement/CTA). Text-shadow, kein box-shadow." }
```

In `components.css`:

```css
[ds-button="primary"] { box-shadow: var(--ax-effect-glow-action); }
[ds-button="primary"]:hover:not(:disabled) { box-shadow: 0 0 44px rgba(53,241,195,.65); } /* eigenes hover-Token */
```

Fokus-Ring unverändert (3px, `focus.ring`) — er ist durch die Neon-Farbe automatisch die Glow-Signatur.

### Commit 4 · Marke & Hero-Animation

- **Wortmarke dark:** `wordmarkSvg({ coral: "#FF7A5C", teal: "#35F1C3", ink: "#EAF4EE" })` — `mark.mjs` ist schon parametrisiert. Die Neon-Werte als Konstanten `BRAND.coralNeon`/`BRAND.tealNeon` ergänzen und in `test/brand.test.mjs` byte-gleich gegen die neuen Primitives binden.
- **Favicon:** im `prefers-color-scheme: dark`-Block `.t → #35F1C3`, `.c → #FF7A5C`, `.a → #EAF4EE`.
- **Hero-Animation** (reines CSS, hält „0 Byte Runtime-JS"): das freigestellte x im Favicon-Raster (viewBox 64×64, Strich 12, butt), Choreografie:
  1. Vier Teal-Punktsegmente erscheinen einzeln (opacity 0→1, je ~0.01s hart, Delays 0.15 / 0.45 / 0.75 / 1.05s) — Segmente: (10,4)→(19.5,13.5), (21.7,15.7)→(31.2,25.2), (33.4,27.4)→(42.9,36.9), (45.1,39.1)→(54.6,48.6)
  2. Coral-Linie (10,48)→(54,4) zeichnet sich: `stroke-dasharray:62.3; stroke-dashoffset:62.3 → 0`, 1.1s `cubic-bezier(.6,0,.2,1)`, Delay 1.35s
  3. Achse (10,58)→(54,58): dasharray/offset 44 → 0, 0.5s ease-out, Delay 2.5s
  - Glow: `filter: drop-shadow(0 0 22px rgba(53,241,195,.3)) drop-shadow(0 0 30px rgba(255,122,92,.18))` auf dem SVG
  - Pflicht: `@media (prefers-reduced-motion: reduce)` → alle Animationen aus, Endzustand sofort
  - Einbau als statischer `<style>`-Block in der Dokument-Shell von `build-landing.mjs`, das SVG als `illustration`-Pattern oder Hero-Slot

### Commit 5 · Zwei neue Seiten: `dist/components.html` + `dist/tokens.html`

Beide entstehen wie die Landing: **Spec + Expander + Dokument-Shell**, kein handgeschriebenes Markup.

- **`specs/components.json` → `build:components`** (Kopie von `build-landing.mjs`, andere Spec): `page` mit einer `section` pro Pattern-Gruppe (Buttons, Felder idle+invalid, Select/Checkbox/Radio, Combobox-Carve-out mit `@carveout:combobox`-Direktive, Alerts alle vier Tones). Jede Sektion zeigt das echte expandierte Pattern — dieselbe Anti-Drift-Garantie wie die Landing-Codeblöcke. Das Light-Panel unten: ein Abschnitt mit `data-theme="light"`-Override auf dem Sektions-Wrapper (die Shell erlaubt pro `section` ein `theme`-Attribut) — Beleg „ein System, zwei Mappings".
- **`specs/tokens-page.json` → `build:tokens-page`**: Ramps, Semantics-Tabelle und Kontrast-Karten werden **aus `registry/tokens.json` generiert**, nicht abgetippt — Build-Time-Direktiven analog `@spec:`/`@count:`: `@ramps:primitive.color`, `@semantics:semantic.color.dark`, `@contrast:dark`. Neue Tokens (✦ NEU) markiert der Generator über einen Vergleich gegen die letzte Registry-Version oder ein `$extensions.axds.since`-Feld. Die Kontrast-Ratios rechnet dieselbe Funktion wie `check:contrast` — die Seite kann nie etwas anderes behaupten als das Gate. Der DTCG-Diff-Block unten ist der echte Diff-Export.
- Beide Seiten laufen automatisch durchs A11y-Gate (expandiertes Markup) und in `pages.yml` mit ins Deployment.

### Commit 6 · Studio: Dark-Chrome + Fullwidth (`build-studio.mjs`)

Das Studio übernimmt den Dark-Skin **auch im Chrome**, nicht nur im Liveview:

- `data-theme="dark"` auf `<html>` der Studio-Shell; alles Chrome (Nav, Intent-Leiste, Tabs, Statuszeile, Readback-Panel) konsumiert die `dark.`-Semantics — Werte siehe Screen 4.
- **Fullwidth:** Der Splitscreen füllt den Viewport — `body { margin:0 }`, Wrapper `min-height:100vh; display:flex; flex-direction:column`, das Grid `flex:1; grid-template-columns: 1fr 1.1fr` ohne `measure.page`-Begrenzung (die 64rem-Spur gilt für Inhaltsseiten, nicht fürs Werkzeug). Kein horizontales Max-Width, kein Zentrieren.
- Der **Liveview-Inhalt bleibt Light** (Paper-Karte auf dunklem `#0A140F`-Grund): Der Designer sieht das Artefakt, wie es ausgeliefert wird — das Dark-Chrome tritt zurück. Ein Theme-Toggle im Liveview-Header (light/dark) schaltet nur das Artefakt, per `data-theme` auf dem Preview-Wrapper.
- Monaco-Theme: eigenes Theme aus den `dark.`-Semantics (bg `#050A08`, Strings `#F2A08F`, Keys/ds-Werte `#35F1C3`, Zeilennummern `#66746E`, Annahme-Ranges als Decoration `rgba(241,199,53,.18)` + gestrichelte Unterkante).
- Intent-Leiste, Export-Sperre, ANNAHME-Badges, Readback: exakt wie Screen 4 beschrieben.

### Commit 7 · Landing-Copy: `specs/landing.json`

Struktur und Patterns bleiben; nur Slots kürzen (Zielbild in `AXDS Landing.dc.html`):

- Hero-Lede: „Ein Satz wird Spec. Die Spec wird deterministisch barrierefreies HTML. Und du bestätigst, was das System angenommen hat — nicht, was es behauptet."
- Neu: `stat-row` unter dem Hero — 26 Patterns · 96 Tokens · 1 Carve-out · 0 Byte Runtime-JS
- Abschnitt „Der ganze Gedanke" → 1 kurze Prose + Spec/Markup-Paar (IBAN-Beispiel aus `specs/landing-demo.json`, unverändert via `@spec:`/`@markup:`)
- Statement `ultra`: „Markup ist die lingua franca." — „lingua franca" in `text.warm`… nein: in Teal-Neon mit `glow.warm`-Pendant (siehe Landing-Referenz; der warme Akzent der Seite ist der CTA „Expander-Output")
- Gates als `feature-grid` mit 5 Karten (Titel/Texte siehe Landing-Referenz) + 1 gestrichelte Karte „Warum das zählt"
- CTA: „Diese Seite ist selbst Expander-Output." — „Expander-Output" in Coral-Neon + Glow

## Screens / Views (Design-Referenzen)

### 1 · `AXDS Landing.dc.html` — Landingpage

- **Layout:** Inhaltsspur `max-width: 1024px` zentriert, horizontales Inset 64px (`inset.band`), Bänder mit 96–140px vertikalem Padding (`stack.band`)
- **Nav:** sticky, `rgba(7,14,11,.88)` + `backdrop-filter: blur(8px)`, 1px Border `rgba(127,214,194,.14)`, Wortmarke 76×42, Links in Geist Mono 13px, Farbe `#9BB0A6` → hover `#35F1C3`
- **Hero:** Grid `1fr 340px`, gap 48px. Eyebrow Geist Mono 13px, letter-spacing .14em, uppercase, `#35F1C3` mit `text-shadow: 0 0 18px rgba(53,241,195,.45)`. H1 `clamp(56px, 8vw, 118px)`, line-height 1.02, letter-spacing −.02em, weight 750, dreizeilig „Gesagt. / Geprüft. / Gebaut.". Lede 22px/1.5 `#B8CCC2`, max 34rem, „angenommen" in `#F2A08F`. Rechts das animierte x (300×300)
- **Buttons:** Primary `#35F1C3` auf `#04110C`, weight 650, padding 14/26, radius 6px, Glow idle `0 0 24px rgba(53,241,195,.35)` → hover `0 0 44px …,.65` + bg `#5CF6D2`. Quiet-Link `#7FD6C2` mit gestrichelter Unterkante
- **Stat-Row:** Geist Mono, Zahlen 36px in `#35F1C3` (Glow) bzw. `#FF7A5C` (Carve-out) bzw. `#EAF4EE` (0 Byte), Labels 13px `#9BB0A6`
- **Spec/Markup-Paar:** links raised `#0E1A15`, Border `rgba(127,214,194,.18)`; rechts Code `#050A08`, Border `rgba(53,241,195,.35)` + `box-shadow: 0 0 32px rgba(53,241,195,.12)`; Captions Geist Mono 12px; Code 13.5px/1.65; Syntax: ds-Attribute `#35F1C3`, invalid/aria `#FF7A5C`, Strings `#F2A08F`
- **Statement:** `clamp(48px, 7vw, 96px)`, „lingua franca" `#35F1C3` + `text-shadow: 0 0 40px rgba(53,241,195,.5)`
- **Gates-Band:** bg `#0E1A15`, Karten bg `#070E0B`, radius 16px, padding 28px; hover: Border `rgba(53,241,195,.6)` + `box-shadow: 0 0 28px rgba(53,241,195,.15)` (APG-Karte in Coral); Karten-Kicker Geist Mono 12px `#35F1C3`, Titel 19px/650, Text 15px `#9BB0A6`
- **CTA:** zentriert, „Expander-Output" `#FF7A5C` + Glow `.5`

### 2 · `AXDS Components.dc.html` — Komponentenblatt

Alle Sektionen auf raised-Karten (`#0E1A15`, radius 16px, padding 32px). Kennwerte:
- Inputs: bg `#070E0B`, Border `rgba(127,214,194,.4)`, radius 6px, padding 10/14; Fokus: Border `#35F1C3` + `box-shadow: 0 0 0 3px rgba(53,241,195,.35)` (im Repo: der normale 3px-outline-Ring in `focus.ring`)
- Invalid: Border `#FF7A5C` + `0 0 16px rgba(255,122,92,.2)`, Fehlertext `#FF7A5C` 14px/600
- Checkbox/Radio: `accent-color: #35F1C3`
- Combobox (Carve-out): geöffnete Listbox bg `#0A140F`, aktive Option `rgba(53,241,195,.16)` + `#35F1C3`; Rahmung der Sektion in Coral, `ARIA-CARVE-OUT`-Badge gestrichelt
- Alerts (tone→role): info `rgba(53,178,241,.1)`/`#7CC7F2`, success `rgba(53,241,195,.1)`/`#5CF6D2`, warning `rgba(241,199,53,.1)`/`#F1D75C`, danger `rgba(255,122,92,.12)`/`#FF9B82` (+ leichter Glow, `role="alert"`); TONE-Label Geist Mono 12px
- Unten: Light-Panel (bestehende Light-Semantics unverändert) als Beleg „ein System, zwei Mappings"

### 3 · `AXDS Tokens.dc.html` — DTCG-Schaufenster

Ramps als Swatch-Reihen 72px hoch, neue Neon-Stufen abgesetzt (12px Lücke, gestrichelte Border, Glow, Label „✦ NEU"); Semantics-Tabelle Token → Alias → Entscheidung → Swatch; Kontrast-Karten mit Live-Sample oben und Ratio+Verdict-Zeile unten (Verdict-Chip `#35F1C3` auf `#04110C`); DTCG-Diff-Block als Copy-Paste-JSON.

### 4 · `AXDS Studio.dc.html` — Studio-Splitscreen

- Intent-Leiste: bg `#0A140F`, Input-Rahmen `rgba(53,241,195,.4)` mit `inset`-Glow, neonfarbener Cursor-Balken
- Links Code (bg `#050A08`): Tabs spec.json (aktiv, Teal-Border) / markup.html (read-only); Annahme-Stellen im JSON gelb hinterlegt `rgba(241,199,53,.18)` + gestrichelte Unterkante; Statuszeile „✓ spec valide · 2 Annahmen offen"
- Rechts Liveview: expandiertes Formular auf Paper (Light-Semantics!), ANNAHME-Badges amber/gestrichelt direkt am betroffenen Element, (+)-Drop-in als runder gestrichelter Knopf, Export-Button disabled mit Begründung
- Unten Readback-Panel: ● AUSSAGE (teal) vs ◐ ANNAHME (amber `#F1D75C`) in Alltagssprache, rechtsbündig das Label

## Interactions & Behavior

- Hover Primary-Button: Glow 24px→44px, bg `#35F1C3`→`#5CF6D2`, ~150ms ease
- Hover Karten: Border auf Neon-Alpha .6 + Glow .15
- Fokus überall: 3px `#35F1C3`-Ring, offset 1–2px — nie Browser-Default
- Hero-Animation: Choreografie s. Commit 4; läuft einmal beim Laden; `prefers-reduced-motion` → statischer Endzustand
- Export-Sperre im Studio: erst nach Quittierung aller Annahmen (touch = verify)

## State Management

Landing: keins (0 Byte Runtime-JS bleibt Programm). Studio: bestehende Studio-Logik; neu ist nur das Theming über `data-theme`.

## Design Tokens (Kurzreferenz)

| Rolle | Hex | Anmerkung |
|---|---|---|
| Dark page | `#070E0B` | neutral.950, neu |
| Dark raised | `#0E1A15` | = Ink (neutral.900) |
| Dark code | `#050A08` | neutral.975, neu |
| Text default | `#EAF4EE` | neutral.25, neu |
| Text muted | `#9BB0A6` | neutral.400, neu |
| Teal neon | `#35F1C3` | Aktion + Fokus, neu |
| Teal neon hover | `#5CF6D2` | neu |
| Teal ruhig | `#7FD6C2` | = teal.300 (BRAND.tealOnDark) |
| Coral neon | `#FF7A5C` | text.warm dark, neu |
| Coral ruhig | `#F2A08F` | = coral.300 (BRAND.coralOnDark) |
| On-action | `#04110C` | neutral.990, neu |
| Border subtle dark | `rgba(127,214,194,.14–.18)` | ggf. als opakes Primitive lösen |
| Glows | `0 0 24px rgba(53,241,195,.35)` / `0 0 32px rgba(255,122,92,.5)` | Effekt-Tokens |

Typo: Geist Variable (Body, weights 400–750), Geist Mono SemiBold (Eyebrows/Code/Labels, letter-spacing .04–.14em). Spacing/Radius: bestehende Tokens unverändert (radius 6px für Controls im Mockup ≈ `radius.control`+2px — Entscheidung: bei 4px bleiben oder Token anpassen, nicht hardcoden).

## Assets

- `assets/GeistMono-SemiBold.woff2`, `assets/Geist-Variable.woff2` — im Repo bereits unter `assets/fonts/` (OFL)
- Wortmarke/Favicon: generiert aus `src/brand/mark.mjs`, keine Bilddateien

## Files

Referenz → Build-Target, 1:1 zu übernehmen:

- `AXDS Landing.dc.html` → `dist/index.html` — Landingpage (Hero-Animation, Gates, CTA)
- `AXDS Components.dc.html` → `dist/components.html` (NEU) — Komponentenblatt dark + Light-Panel
- `AXDS Tokens.dc.html` → `dist/tokens.html` (NEU) — DTCG-Seite, aus der Registry generiert, inkl. Diff-JSON
- `AXDS Studio.dc.html` → `dist/studio.html` — Dark-Chrome, Fullwidth-Splitscreen, Intent/Readback
