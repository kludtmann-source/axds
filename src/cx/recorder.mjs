/**
 * CX-Recorder: der Ereignis-Strom der CX-Labs-Demo.
 *
 * Append-only, in-memory, pro Seitenladung (Reload = Reset, kein Storage).
 * Privacy ist FORMATEIGENSCHAFT, nicht Disziplin: record() whitelistet die
 * Felder pro Ereignistyp und verwirft alles andere - insbesondere Werte.
 * Der Strom kennt nur Ereignistypen, Feld-NAMEN, Laengen und Zeitpunkte;
 * es gibt schlicht kein Feld, in dem Eingabe-Inhalte landen koennten.
 * Keine Imports: laeuft identisch in Node (Tests) und Browser (Demo).
 */

/** Erlaubte Zusatzfelder pro Ereignistyp - alles andere wird verworfen. */
const EVENT_FIELDS = {
  "session-start": [],
  "area-switch": ["area"],
  "field-focus": ["field"],
  "input": ["field", "len"],
  "submit": ["form"],
  "field-error": ["field", "code"],
  "field-valid": ["field"],
  "intervention": ["kind", "detector"],
  "dismiss": ["kind"],
};

export function createRecorder(now = () => Date.now()) {
  const events = [];
  const listeners = [];

  function record(type, data = {}) {
    const allowed = EVENT_FIELDS[type];
    if (!allowed) throw new Error(`Unbekannter Ereignistyp "${type}"`);
    const event = { t: now(), type };
    for (const key of allowed) {
      if (data[key] !== undefined) event[key] = data[key];
    }
    events.push(event);
    for (const fn of listeners) fn(event);
    return event;
  }

  return { record, events, onEvent: fn => listeners.push(fn) };
}
