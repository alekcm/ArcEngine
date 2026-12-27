// Native browser tooltips are banned: every hint must come from the game's
// own UI (the codex tooltip on hover-dwell, toasts, panels, the map confirm
// chip). The page still writes hint texts into `title` properties — logic
// and i18n refreshes read and re-write them — but the browser never turns
// them into a popup. Three paths could create a title attribute, and all are
// closed: the IDL setter stores the text off-DOM instead of the attribute,
// setAttribute('title') is intercepted the same way, and a MutationObserver
// strips titles that arrive through parsed markup (innerHTML templates build
// most of this UI, and the parser bypasses both setters above). The <title>
// element (the tab caption) is a different node type and stays untouched.
// Must load before any UI is built (index.html: before Constants.js).
(function () {
    if (typeof Element === 'undefined' || !Element || !Element.prototype) return;
    const store = new WeakMap();
    for (const proto of [typeof HTMLElement !== 'undefined' && HTMLElement && HTMLElement.prototype, Element.prototype]) {
        if (!proto) continue;
        Object.defineProperty(proto, 'title', {
            get() { return store.get(this) || ''; },
            set(v) { store.set(this, v == null ? '' : String(v)); },
            configurable: true, enumerable: true,
        });
    }
    const setAttr = Element.prototype.setAttribute;
    if (typeof setAttr === 'function') Element.prototype.setAttribute = function (name, value) {
        if (String(name).toLowerCase() === 'title') { store.set(this, value == null ? '' : String(value)); return undefined; }
        return setAttr.call(this, name, value);
    };
    if (typeof MutationObserver === 'undefined' || typeof document === 'undefined') return;
    const stripIn = root => {
        if (root && root.hasAttribute && root.hasAttribute('title')) root.removeAttribute('title');
        if (!root || !root.querySelectorAll) return;
        for (const el of root.querySelectorAll('[title]')) el.removeAttribute('title');
    };
    const mo = new MutationObserver(mutations => {
        for (const m of mutations) {
            if (m.type === 'attributes') {
                if (m.target && m.target.hasAttribute && m.target.hasAttribute('title')) m.target.removeAttribute('title');
            } else for (const n of m.addedNodes || []) if (n.nodeType === 1) stripIn(n);
        }
    });
    const start = () => {
        stripIn(document);
        mo.observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['title'] });
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
    else start();
})();
