/**
 * CX-Monitor: Rendering des Meta-Layers (Bottom-Drawer der Demo-Seite).
 *
 * NN/g-Pattern "Sichtbarkeit des Systemstatus", angewandt auf die Demo
 * selbst: Jede Detektor-Zeile zeigt live, was der Detektor gerade sieht -
 * Zustand als data-state-Attribut (Attributselektoren stylen, nie
 * Klassen-Toggles, Studio-Idiom), Evidenz als Fortschritt in Alltagssprache.
 * Nach der einen Intervention zeigt die gefeuerte Zeile "ausgeloest",
 * alle anderen "stumm" - die Session ist verbraucht.
 * Keine Imports: laeuft identisch in Node (Tests) und Browser (Demo).
 */

export const CX_STATE_LABELS = {
  beobachtet: "beobachtet",
  signal: "Signal erkannt",
  ausgeloest: "ausgelöst",
  stumm: "stumm",
};

/** Evidenz-Text pro Detektor - immer Fortschritt, nie Rohdaten. */
export const CX_EVIDENCE = {
  "error-loop": ev => ev
    ? `${ev.count}/${ev.needed} gleiche Fehler auf Feld „${ev.field}“`
    : "–",
  "pogo": ev => ev
    ? `${ev.switches}/${ev.needed} Bereichswechsel ohne Feldkontakt`
    : "–",
  "dwell": ev => ev
    ? `${Math.round(ev.elapsedMs / 1000)} s/${Math.round(ev.needed / 1000)} s ohne Feldfokus`
    : "–",
};

const ROW_KEYS = { "error-loop": "errorLoop", "pogo": "pogo", "dwell": "dwell" };

/**
 * Zeilen des Monitors aktualisieren. rows kommt aus evaluate();
 * firedDetector ist nach der Intervention gesetzt und friert die
 * Darstellung ein (gefeuert vs. stumm).
 */
export function renderMonitor(doc, rows, { firedDetector = null } = {}) {
  for (const [detector, key] of Object.entries(ROW_KEYS)) {
    const el = doc.querySelector(`.cx-row[data-detector="${detector}"]`);
    if (!el) continue;
    const row = rows[key];
    const state = firedDetector
      ? (detector === firedDetector ? "ausgeloest" : "stumm")
      : row.state;
    el.setAttribute("data-state", state);
    el.querySelector('[data-role="state"]').textContent = CX_STATE_LABELS[state];
    el.querySelector('[data-role="evidence"]').textContent = CX_EVIDENCE[detector](row.evidence);
  }
}

/**
 * Die gefeuerte Zeile plakativ machen: Begruendung eintragen und die
 * Detail-Sektion (Warum, Spec & Prinzip) einmalig aufklappen.
 */
export function markFired(doc, finding) {
  const el = doc.querySelector(`.cx-row[data-detector="${finding.detector}"]`);
  if (!el) return;
  el.querySelector('[data-role="reason"]').textContent =
    `Ausgelöst: ${finding.reason}. Ausprägung: ${finding.kind === "fall-a"
      ? "Hilfe inline im Formularflow (enger Anker)."
      : "Orientierung im Aside (diffuses Signal)."}`;
  el.querySelector("details.cx-detail")?.setAttribute("open", "");
  // Auch die eingeklappte Leiste macht auf sich aufmerksam.
  doc.querySelector(".cx-monitor")?.setAttribute("data-fired", "");
}

/**
 * Persistente Statuszeile des Drawers betexten. Sie existiert ab Load
 * (role="status") - dynamisch EINGEFUEGTE Live-Regions werden nicht von
 * jeder AT angekuendigt, eine dauerhafte, nur betextete schon.
 */
export function announce(doc, text) {
  const el = doc.querySelector(".cx-status");
  if (el) el.textContent = text;
}
