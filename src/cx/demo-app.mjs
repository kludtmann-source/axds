/**
 * CX demo app: wiring of the demo page.
 *
 * The separation the contract (cx-labs.html) promises: the DETECTORS
 * (detectors.mjs) decide WHEN, pure functions over the stream.
 * The PRESENTATION (what appears) is expander output: the interventions
 * live as build-time expanded <template> fragments in the page, and this
 * file only clones them and otherwise works exclusively with attributes
 * and visibility - markup is NEVER built here.
 *
 * The IBAN validation is app logic (it belongs neither in the runtime nor
 * in the detectors - they only see field-error events). The error state of
 * the IBAN field is expanded at BUILD time (the complete a11y wiring from
 * the expander: invalid, aria-invalid, ds-error-id, aria-describedby); boot
 * neutralizes it, validation switches it back on exactly - pure attribute work.
 *
 * Import lines are stripped when inlining into the page (Studio idiom);
 * in Node they run normally so that tests can load the modules individually.
 */

import { createRecorder } from "./recorder.mjs";
import { DEFAULT_CONFIG, evaluate } from "./detectors.mjs";
import { renderMonitor, markFired, announce } from "./monitor.mjs";

/**
 * IBAN check: structure + length (DE: 22) + check digits (ISO 7064 Mod 97-10).
 * Spaces are allowed. One error code for everything - the error loop counts
 * identical (field, code) pairs, and the demo shows exactly the case
 * "the same message does not help any further".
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

  /* ---- IBAN field: neutralize / switch the build-time error state ---- */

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

  /* ---- Areas: hash navigation, hidden, aria-current ---- */

  const sections = [...doc.querySelectorAll("main [ds-page] > section[ds-section]")];
  sections.forEach((section, i) => { if (areas[i]) section.id = areas[i]; });

  function currentArea() {
    const target = (win.location.hash ?? "").slice(1);
    return areas.includes(target) ? target : areas[0];
  }
  function showArea(area) {
    for (const section of sections) section.hidden = section.id !== area;
    // Area links live in the portal nav (chrome) AND in the artifact.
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

  /* ---- Field events: names and lengths only, never values ---- */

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

  /* ---- Submit: app validation -> error presentation + event ---- */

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

  /* ---- Interventions: template clones, never markup building ---- */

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

  /* ---- Evaluation: after every event + once per second (dwell) ---- */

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

  /* ---- Drawer toggle (chrome) ---- */

  const toggle = doc.querySelector(".cx-toggle");
  toggle?.addEventListener("click", () => {
    const drawer = doc.querySelector(".cx-monitor");
    const open = drawer.getAttribute("data-open") !== "true";
    drawer.setAttribute("data-open", String(open));
    toggle.setAttribute("aria-expanded", String(open));
  });

  return { tick: nowMs => check(nowMs), recorder, stop: () => win.clearInterval(timer) };
}
