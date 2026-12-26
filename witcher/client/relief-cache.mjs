// The relief shipped with the game is the only relief: a sculpt kept on the player's machine (an old
// browser store, a cached height field, a file loaded into the editor) must never outvote an update.
// Every lobby entry wipes those local copies first and then reads the shipped sculpt again.

const RELIEF_KEY = /relief|sculpt|terrain/i;

/** Storage keys and cache names that belong to the relief, i.e. the ones a wipe has to drop. */
export function legacyReliefKeys(keys) {
    return keys.filter((key) => RELIEF_KEY.test(key));
}

/**
 * Drop the local copies of the relief: browser storage, then any cache storage holding its assets.
 * Resolves with the names that were removed; storage blocked by the browser is skipped silently.
 */
export async function wipeLocalRelief(win = globalThis) {
    const keys = [], caches = [];
    try {
        const ls = win.localStorage;
        for (const key of legacyReliefKeys(Object.keys(ls || {}))) { ls.removeItem(key); keys.push(key); }
    } catch { /* no storage (sandboxed iframe, privacy mode): nothing to wipe */ }
    try {
        const store = win.caches;
        if (store && typeof store.keys === 'function') {
            for (const name of legacyReliefKeys(await store.keys())) { await store.delete(name); caches.push(name); }
        }
    } catch { /* no cache storage */ }
    return { keys, caches };
}
