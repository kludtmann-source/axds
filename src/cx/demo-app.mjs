/**
 * CX-Demo-App: Verdrahtung der Demo-Seite.
 *
 * Trennung, die der Vertrag (cx-labs.html) verspricht: Die DETEKTOREN
 * (detectors.mjs) entscheiden WANN, reine Funktionen ueber dem Strom.
 * Die PRAESENTATION (was erscheint) ist Expander-Output: Die Interventionen
 * liegen als build-time expandierte <template>-Fragmente in der Seite,
 * diese Datei klont sie nur und arbeitet sonst ausschliesslich mit
 * Attributen und Sichtbarkeit - hier wird NIE Markup gebaut.
 *
 * Die IBAN-Validierung ist App-Logik (gehoert weder in die Runtime noch
 * in die Detektoren - die sehen nur field-error-Ereignisse). Der Fehler-
 * Zustand des IBAN-Felds ist zur BUILD-Zeit expandiert (kompletter
 * A11y-Kabelbaum aus dem Expander: invalid, aria-invalid, ds-error-id,
 * aria-describedby); der Boot neutralisiert ihn, die Validierung schaltet
 * ihn exakt wieder an - reine Attribut-Arbeit.
 *
 * Import-Zeilen werden beim Inlining in die Seite gestrippt (Studio-Idiom);
 * in Node laufen sie normal, damit Tests die Module einzeln laden koennen.
 */

import { createRecorder } from "./recorder.mjs";
import { DEFAULT_CONFIG, evaluate } from "./detectors.mjs";
import { renderMonitor, markFired, announce } from "./monitor.mjs";

/**
 * IBAN-Pruefung: Struktur + Laenge (DE: 22) + Prueziffern (ISO 7064 Mod 97-10).
 * Leerzeichen sind erlaubt. Ein Fehlercode fuer alles - der Error-Loop
 * zaehlt identische (field, code)-Paare, und die Demo zeigt genau den Fall
 * "dieselbe Meldung hilft nicht weiter".
 */
export function validateIban(raw) {
  const iban = String(raw ?? "").replace(/\s+/g, "").toUpperCase();
  if (!/^[A-Z]{2}[0-9]{2}[A-Z0-9]{11,30}$/.test(iban)) return { ok: false, code: "iban.format" };
  if (iban.startsWith("DE") && iban.length !== 22) return { ok: false, code: "iban.format" };
  const rearranged = iban.slice(4) + iban.slice(0, 4);
  let remainder = 0;
  for (const ch of rearranged) {
    const value = ch >= "A" ? String(ch.charCodeAt(0) - 55) : ch;
    for (const digit of value) remainder = (remainder * 10 + Number(digit)) % 97;
  }
  return remainder === 1 ? { ok: true } : { ok: false, code: "iban.format" };
}

export function initCxDemo(doc, { now = () => Date.now() } = {}) {
  const win = doc.defaultView;
  const configEl = doc.getElementById("cx-config");
  const { config = DEFAULT_CONFIG, areas = ["formular", "hilfe"] } =
    configEl ? JSON.parse(configEl.textContent) : {};

  const recorder = createRecorder(now);
  let fired = null;

  /* ---- IBAN-Feld: build-time Fehlerzustand neutralisieren / schalten ---- */

  const ibanInput = doc.querySelector('main input[name="iban"]');
  const ibanField = ibanInput.closest("[ds-text-field]");
  const ibanError = ibanField.querySelector("p[ds-error]");

  function describedByTokens() {
    return new Set((ibanInput.getAttribute("aria-describedby") ?? "").split(/\s+/).filter(Boolean));
  }
  function setIbanError(on) {
    const tokens = describedByTokens();
    ibanError.hidden = !on;
    if (on) {
      ibanField.setAttribute("invalid", "");
      ibanInput.setAttribute("aria-invalid", "true");
      tokens.add(ibanError.id);
    } else {
      ibanField.removeAttribute("invalid");
      ibanInput.removeAttribute("aria-invalid");
      tokens.delete(ibanError.id);
    }
    if (tokens.size) ibanInput.setAttribute("aria-describedby", [...tokens].join(" "));
    else ibanInput.removeAttribute("aria-describedby");
  }
  setIbanError(false);

  /* ---- Bereiche: Hash-Navigation, hidden, aria-current ---- */

  const sections = [...doc.querySelectorAll("main [ds-page] > section[ds-section]")];
  sections.forEach((section, i) => { if (areas[i]) section.id = areas[i]; });

  function currentArea() {
    const target = (win.location.hash ?? "").slice(1);
    return areas.includes(target) ? target : areas[0];
  }
  function showArea(area) {
    for (const section of sections) section.hidden = section.id !== area;
    // Bereichs-Links leben in der Portal-Nav (Chrome) UND im Artefakt.
    for (const link of doc.querySelectorAll('a[href^="#"]')) {
      if (link.getAttribute("href") === `#${area}`) link.setAttribute("aria-current", "true");
      else link.removeAttribute("aria-current");
    }
  }
  showArea(currentArea());
  win.addEventListener("hashchange", () => {
    const area = currentArea();
    showArea(area);
    recorder.record("area-switch", { area });
    check();
  });

  /* ---- Feld-Ereignisse: nur Namen und Laengen, nie Werte ---- */

  const FIELD_SELECTOR = "main form[ds-form] input, main form[ds-form] textarea";
  doc.addEventListener("focusin", e => {
    if (e.target.matches?.(FIELD_SELECTOR)) {
      recorder.record("field-focus", { field: e.target.name });
      check();
    }
  });
  doc.addEventListener("input", e => {
    if (e.target.matches?.(FIELD_SELECTOR)) {
      recorder.record("input", { field: e.target.name, len: (e.target.value ?? "").length });
      check();
    }
  });

  /* ---- Submit: App-Validierung -> Fehlerpraesentation + Ereignis ---- */

  doc.addEventListener("ds-submit", e => {
    recorder.record("submit", { form: e.detail.name });
    const result = validateIban(e.detail.data.iban);
    if (result.ok) {
      setIbanError(false);
      removeFallA();
      recorder.record("field-valid", { field: "iban" });
    } else {
      setIbanError(true);
      recorder.record("field-error", { field: "iban", code: result.code });
    }
    check();
  });

  /* ---- Interventionen: Template-Klone, nie Markup-Bau ---- */

  function removeFallA() {
    doc.querySelector('[data-cx-intervention="fall-a"]')?.remove();
  }

  function applyIntervention(finding) {
    fired = finding;
    if (finding.kind === "fall-a") {
      const hint = doc.getElementById("cx-tpl-fall-a").content.firstElementChild.cloneNode(true);
      hint.setAttribute("data-cx-intervention", "fall-a");
      const anchor = doc.querySelector(`main input[name="${finding.anchor}"]`).closest("[ds-text-field]");
      anchor.after(hint);
      announce(doc, `Intervention ausgelöst: Hilfe inline am Feld „${finding.anchor}“ — Detektor ${finding.detector}. Details im CX-Monitor.`);
    } else {
      const aside = doc.getElementById("cx-tpl-fall-b").content.firstElementChild.cloneNode(true);
      aside.setAttribute("data-cx-intervention", "fall-b");
      const dismiss = doc.getElementById("cx-tpl-fall-b-dismiss").content.firstElementChild.cloneNode(true);
      dismiss.setAttribute("data-cx-dismiss", "");
      const section = doc.getElementById(currentArea());
      section.append(aside, dismiss);
      dismiss.querySelector("button").addEventListener("click", () => {
        aside.remove();
        dismiss.remove();
        recorder.record("dismiss", { kind: "fall-b" });
        check();
      });
      announce(doc, `Intervention ausgelöst: Orientierung im Aside — Detektor ${finding.detector}. Details im CX-Monitor.`);
    }
    recorder.record("intervention", { kind: finding.kind, detector: finding.detector });
    markFired(doc, finding);
  }

  /* ---- Auswertung: nach jedem Ereignis + Sekundentakt (Dwell) ---- */

  function check(nowMs = now()) {
    const { rows, finding } = evaluate(recorder.events, config, nowMs);
    if (finding && !fired) {
      applyIntervention(finding);
      renderMonitor(doc, evaluate(recorder.events, config, nowMs).rows, { firedDetector: fired.detector });
      return;
    }
    renderMonitor(doc, rows, { firedDetector: fired ? fired.detector : null });
  }

  recorder.record("session-start");
  check();
  const timer = win.setInterval(() => check(), 1000);

  /* ---- Drawer-Toggle (Chrome) ---- */

  const toggle = doc.querySelector(".cx-toggle");
  toggle?.addEventListener("click", () => {
    const drawer = doc.querySelector(".cx-monitor");
    const open = drawer.getAttribute("data-open") !== "true";
    drawer.setAttribute("data-open", String(open));
    toggle.setAttribute("aria-expanded", String(open));
  });

  return { tick: nowMs => check(nowMs), recorder, stop: () => win.clearInterval(timer) };
}
