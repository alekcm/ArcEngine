// banner-queue.mjs — a banner that has to wait for the noise die to leave the table.
//
// The engine turns the exploration token over BEFORE it asks for the noise roll of that entry
// (`OPS['explore']` runs, and only then does `move.afterExplore` roll the die). The token itself is
// announced only after the roll — but the roll and the announcement still arrive in one breath, and
// the die then tumbles for ROLL_MS and lies on the table for SHOW_MS. A banner shown on arrival
// therefore answers the roll while the table is still reading it: the player sees which token was
// drawn before the die is gone, which is exactly the order the printed game avoids (the die is rolled
// on the way in, the token is read after).
//
// This is the small queue that holds such a banner until the die is off the table. The 3D flip of the
// room tile has the same hold inside scene3d.js (`setTokenHold`), and the follow-up question is held
// by the dice gate in app.js (`onLanded`) — three gates, one rule: nothing answers the die until the
// die is gone.

/**
 * @param {(text: string) => void} show  how to put a banner on screen
 * @returns {{setGate(fn?: () => boolean): object, push(text: string): boolean,
 *            flush(): boolean, readonly size: number}}
 */
export function makeBannerQueue(show) {
    const waiting = [];
    let busy = () => false;      // "something is still on the table" — the die, by default nothing
    const api = {
        /** Teach the queue what «the die is still on the table» means. */
        setGate(fn) { busy = typeof fn === 'function' ? fn : () => false; return api; },
        /** Show it now, or keep it for `flush()`. Returns true when it was shown at once. */
        push(text) { if (busy()) { waiting.push(text); return false; } show(text); return true; },
        /** The gate opened: show what waited as one line. A no-op while the gate is still shut. */
        flush() { if (busy() || !waiting.length) return false; show(waiting.splice(0).join(' · ')); return true; },
        get size() { return waiting.length; },
    };
    return api;
}
