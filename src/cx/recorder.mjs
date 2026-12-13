/**
 * CX recorder: the event stream of the CX Labs demo.
 *
 * Append-only, in-memory, per page load (reload = reset, no storage).
 * Privacy is a FORMAT PROPERTY, not discipline: record() whitelists the
 * fields per event type and discards everything else - values in particular.
 * The stream only knows event types, field NAMES, lengths and timestamps;
 * there simply is no field where input content could land.
 * No imports: runs identically in Node (tests) and browser (demo).
 */

/** Allowed extra fields per event type - everything else is discarded. */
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
