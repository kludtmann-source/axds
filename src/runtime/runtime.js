/**
 * AXDS Runtime – Schicht 3, nach dem Plain-HTML-Pivot.
 *
 * Das kanonische Markup ist NATIVES, semantisches HTML mit ds-*-Attributen –
 * keine Wrapper-Elemente, keine Klassen. Die Runtime ist deshalb kein Satz
 * von Custom Elements mehr, sondern reine EVENT-DELEGATION als Progressive
 * Enhancement: alles funktioniert auch ohne dieses Skript (native Elemente),
 * mit Skript kommen App-Integration (ds-submit) und der eine Carve-out dazu.
 *
 * Einzige Ausnahme, bewusst als solche markiert (siehe combobox.json ->
 * a11y.carveOut): <ds-combobox> als Custom Element, weil das Composite-Widget
 * kein natives Aequivalent hat. Custom Elements sind hier die Ausnahme fuer
 * fehlende native Widgets – nicht das Muster.
 */

/* ---- Formulare: Submit-Delegation, kein Element-Wrapper ---- */
document.addEventListener("submit", e => {
  const form = e.target;
  if (!form.matches || !form.matches("form[ds-form]")) return;
  e.preventDefault();
  const data = Object.fromEntries(new FormData(form).entries());
  form.dispatchEvent(new CustomEvent("ds-submit", {
    bubbles: true,
    detail: { name: form.getAttribute("name"), data }
  }));
});

/* ---- Der Carve-out: ds-combobox (W3C APG Combobox, editierbar) ---- */
class DsCombobox extends HTMLElement {
  connectedCallback() {
    const input = this.querySelector('input[role="combobox"]');
    const list = this.querySelector('[role="listbox"]');
    if (!input || !list || this.dataset.dsBound) return;
    this.dataset.dsBound = "1";

    const options = [...list.querySelectorAll('[role="option"]')];
    const visible = () => options.filter(o => !o.hidden);
    let activeId = null;

    const open = () => { list.hidden = false; input.setAttribute("aria-expanded", "true"); };
    const close = () => { list.hidden = true; input.setAttribute("aria-expanded", "false"); setActive(null); };

    const setActive = opt => {
      activeId = opt ? opt.id : null;
      for (const o of options) {
        if (o === opt) o.setAttribute("aria-selected", "true");
        else o.removeAttribute("aria-selected");
      }
      if (opt) {
        input.setAttribute("aria-activedescendant", opt.id);
        if (opt.scrollIntoView) opt.scrollIntoView({ block: "nearest" });
      } else {
        input.removeAttribute("aria-activedescendant");
      }
    };

    const commit = opt => {
      input.value = opt.textContent;
      this.dataset.value = opt.dataset.value;
      close();
      input.dispatchEvent(new Event("change", { bubbles: true }));
    };

    const filter = () => {
      const q = input.value.trim().toLowerCase();
      for (const o of options) o.hidden = q !== "" && !o.textContent.toLowerCase().includes(q);
    };

    input.addEventListener("input", () => { delete this.dataset.value; filter(); open(); setActive(null); });

    input.addEventListener("keydown", e => {
      const vis = visible();
      const idx = vis.findIndex(o => o.id === activeId);
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        if (list.hidden) { filter(); open(); }
        const next = e.key === "ArrowDown"
          ? vis[Math.min(idx + 1, vis.length - 1)]
          : vis[Math.max(idx - 1, 0)];
        if (next) setActive(next);
      } else if (e.key === "Enter") {
        if (!list.hidden && idx >= 0) { e.preventDefault(); commit(vis[idx]); }
      } else if (e.key === "Escape") {
        if (!list.hidden) { e.preventDefault(); close(); }
      }
    });

    list.addEventListener("mousedown", e => {
      const opt = e.target.closest('[role="option"]');
      if (opt) { e.preventDefault(); commit(opt); }
    });

    input.addEventListener("blur", () => close());
  }
}

if (!customElements.get("ds-combobox")) customElements.define("ds-combobox", DsCombobox);
