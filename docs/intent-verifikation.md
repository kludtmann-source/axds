# Intent-Erkennung mit Verifikation am Intentgeber

Konzept für den Intent-Flow im AXDS Studio. Grundlage: Jakob Nielsens
„intent-based outcome specification" (NN/g, *AI: First New UI Paradigm in 60
Years*, 2023) und NN/g-Arbeiten zu Generative UI / Outcome-Oriented Design.
Dieses Dokument bildet die Patterns auf konkrete UI-Entscheidungen ab; die
Umsetzung lebt in `scripts/build-studio.mjs`, die testbaren Kerne in
`src/intent/`.

## 1 · Das Problem, das NN/g benennt

Nielsen beschreibt KI als drittes UI-Paradigma: Der Nutzer sagt nicht mehr,
*was zu tun ist*, sondern *was herauskommen soll*. Zwei Defekte hängen daran:

**Blindflug.** Der Intentgeber sieht erst am fertigen Ergebnis, was das System
verstanden hat. Fehler sind schwer zu erkennen und schwerer zu korrigieren,
weil der Weg zum Ergebnis unsichtbar war („users don't know how something was
done"). Die Kontrolle wechselt die Seite.

**Artikulationsbarriere.** Prosa als einziges Steuerungsmittel überfordert
einen großen Teil der Nutzer („likely that half the population … is not
articulate enough to get good results"). Wer sein Anliegen nicht präzise
formulieren kann, bekommt kein präzises Ergebnis — und merkt es erst spät.

Nielsens Konsequenz ist keine Rückkehr zur Kommandozeile, sondern ein
**Hybrid-UI**: Intent-Eingabe *und* grafische Bedienelemente, die das
Verstandene sichtbar machen und punktuelles Nachsteuern ohne neue Prosa
erlauben.

## 2 · Warum AXDS strukturell im Vorteil ist

Bei den meisten KI-Produkten ist die Interpretation im Modell verborgen. Bei
AXDS ist sie ein **externes Artefakt: die Spec** — strukturiert, validierbar,
zwischen Intent und Markup gelagert. Verifikation muss deshalb nicht erfunden,
sondern nur *gerendert* werden. NN/g nennt Designer im Generative-UI-Zeitalter
„designers of parameters and constraints" — exakt das ist die Registry: Die
Guardrails existieren als Daten, bevor irgendein Modell läuft.

Daraus folgt die wichtigste Botschaft des UIs, ehrlich und prüfbar:

> Verifiziert werden muss nur die **Intent-Ebene** (Welche Felder? Was ist
> Pflicht? Wie heißen die Dinge?). Die **Korrektheits-Ebene** (Verdrahtung,
> Rollen, Escaping, Governance) *kann* nicht falsch sein — sie wird vom
> Expander erzwungen und ist durch Gates belegt.

## 3 · Pattern → Entscheidung

| NN/g-Pattern | UI-Entscheidung im Studio |
| --- | --- |
| Sichtbarkeit des Systemstatus | **Readback**: Das Verstandene wird als Zeilen in Alltagssprache gezeigt („Eingabefeld „E-Mail-Adresse" — Pflicht"), deterministisch aus Spec + Registry-Verträgen gerendert. Nie JSON als Verifikationsmittel. |
| Unsicherheit dort zeigen, wo sie sitzt | **Aussage ≠ Annahme, verankert am Inhalt**: Jede Angabe ohne Beleg im Intent wird als Annahme markiert — und zwar **im Prototyp selbst**: der geratene Titel an der h2, das geratene Submit-Label am Button, die vermutete Pflicht am Feld-Label. Jeder Anker trägt einen „stimmt so"-Knopf; bestätigt wird an der Stelle des Urteils, nicht in einer Liste daneben. Die Checkbox-Liste bleibt als Inventar — ein Zustand, zwei Sichten, keine Pauschal-Bestätigung. |
| Sofortiges Feedback | **Preview rendert live.** Die Vorschau ist selbst das stärkste Verifikationsmittel; sie wird nicht hinter eine Bestätigung gesperrt. |
| Verbindlichkeit vor Übergabe | **Export-Gate**: Spec ↓, Markup ↓ und Pen ↓ bleiben gesperrt, solange unquittierte Annahmen existieren. Sichtbarkeit sofort, Unterschrift vor der Übergabe. |
| Hybrid-UI (Nielsen) | **Korrektur ohne neue Prosa**: Wer eine Annahme ändern will, editiert die Spec (oder künftig direkte Steller im Readback). Nur *neue Absicht* geht wieder durchs Modell — Nachsteuern ist deterministisch. |
| Nutzerkontrolle & Fehlerkultur | **Sichtbarer Repair-Loop**: Wenn der Produzent Ungültiges vorschlug, zeigt das Protokoll die Runden mit `[code] path` — „das System hat sich korrigiert" wird beobachtbar statt behauptet. |
| Erwartungsmanagement | **Ehrliches Produzenten-Label**: Ohne API-Key läuft ein deterministischer Demo-Parser und sagt das („Demo-Parser · deterministisch, kein Modell"). Mit Key läuft das echte Modell. Der Verifikations-Flow ist identisch — er hängt am Artefakt, nicht am Produzenten. |

## 4 · Das Annahmen-Modell

Die Provenienz wird **aus Intent-Text und Spec berechnet**, nicht vom
Produzenten behauptet (`src/intent/provenance.mjs`). Regeln, deterministisch:

- Ein Feld gilt als **genannt**, wenn sein Label (normalisiert) im Intent
  vorkommt; sonst ist das Feld eine Annahme.
- `required: true` gilt nur als genannt, wenn der Intent Pflicht-Vokabular
  enthält („pflicht", „erforderlich", „muss", „required").
- Formulartitel und Submit-Beschriftung sind praktisch immer Annahmen — sie
  stehen selten im Intent.
- Options-Listen gelten als genannt, soweit ihre Beschriftungen im Intent
  vorkommen.

Damit ist die Verifikation **produzenten-agnostisch**: Derselbe Annotator
läuft über Demo-Parser-Ausgaben und Modell-Ausgaben. Ein Modell kann seine
eigenen Annahmen nicht verschweigen.

**Quittungs-Semantik:** Eine Annahme gilt als verifiziert, wenn (a) der
Intentgeber sie explizit abhakt oder (b) er den betreffenden Spec-Pfad
manuell editiert — wer etwas ändert, hat es gesehen (*touch = verify*).
„Neu" und das Laden eines Beispiels beenden die Intent-Sitzung und heben das
Gate auf; das Gate gilt nur für Specs, die aus einem Intent entstanden sind.

## 5 · Grenzen (bewusst)

- Die Genannt-Heuristik ist wortbasiert; Synonyme („Handynummer" → Telefon)
  erkennt sie nur über die Lexikon-Einträge des Demo-Parsers. Falsch-negativ
  heißt: eine Zeile zu viel wird als Annahme markiert — der sichere Fehler.
- Der Demo-Parser deckt gängige Formular-Intents ab (Kontakt, Anmeldung,
  Registrierung, Feedback, Newsletter + Feld-Lexikon) und sagt ehrlich, wenn
  er nicht versteht — mit Beispiel-Intents statt Halluzination.
- Der API-Key lebt ausschließlich im Speicher der Seite (kein Storage, kein
  Cookie); der Browser-Direktzugriff nutzt den offiziellen CORS-Header der
  Anthropic-API.

## Quellen

- Jakob Nielsen, *AI: First New UI Paradigm in 60 Years*, NN/g 2023 —
  https://www.nngroup.com/articles/ai-paradigm/
- NN/g, *Generative UI and Outcome-Oriented Design* —
  https://www.nngroup.com/articles/generative-ui/
