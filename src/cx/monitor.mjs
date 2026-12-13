/**
 * CX monitor: rendering of the meta layer (bottom drawer of the demo page).
 *
 * NN/g pattern "visibility of system status", applied to the demo itself:
 * each detector row shows live what the detector currently sees - state as a
 * data-state attribute (attribute selectors style it, never class toggles,
 * Studio idiom), evidence as progress in everyday language.
 * After the one intervention, the fired row shows "triggered", all others
 * "muted" - the session is consumed.
 * No imports: runs identically in Node (tests) and browser (demo).
 */

export const CX_STATE_LABELS = {
  beobachtet: "beobachtet",
  signal: "Signal erkannt",
  ausgeloest: "ausgelöst",
  stumm: "stumm",
};

/** Evidence text per detector - always progress, never raw data. */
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
 * Update the monitor rows. rows comes from evaluate();
 * firedDetector is set after the intervention and freezes the
 * presentation (fired vs. muted).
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
 * Make the fired row prominent: fill in the reason and expand the
 * detail section (Why, Spec & principle) once.
 */
export function markFired(doc, finding) {
  const el = doc.querySelector(`.cx-row[data-detector="${finding.detector}"]`);
  if (!el) return;
  el.querySelector('[data-role="reason"]').textContent =
    `Ausgelöst: ${finding.reason}. Ausprägung: ${finding.kind === "fall-a"
      ? "Hilfe inline im Formularflow (enger Anker)."
      : "Orientierung im Aside (diffuses Signal)."}`;
  el.querySelector("details.cx-detail")?.setAttribute("open", "");
  // The collapsed bar draws attention to itself too.
  doc.querySelector(".cx-monitor")?.setAttribute("data-fired", "");
}

/**
 * Set the text of the drawer's persistent status line. It exists from load
 * (role="status") - dynamically INSERTED live regions are not announced by
 * every AT, but a permanent one that is only re-texted is.
 */
export function announce(doc, text) {
  const el = doc.querySelector(".cx-status");
  if (el) el.textContent = text;
}
