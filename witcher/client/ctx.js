// Shared client context: connection, latest server message, small UI helpers.
import { Store } from './store.js';
import { sfx } from './sound.js';

// Pictures are served with an hour of caching, so every asset URL carries the build stamp the server
// injects into the page (buildStamp() in server.mjs hashes the files of the client): a replaced or
// re-cut file gets a new address and reaches the table at once instead of an hour later.
export const BUILD = (typeof window === 'undefined' ? '' : window.__BUILD) || 'dev';
export const stamped = (url) => `${url}?v=${BUILD}`;

export const $ = (id) => document.getElementById(id);
export const S = {
    ws: null, token: Store.get('token', null), name: Store.get('name', ''),
    you: -1, host: false, lobby: null, view: null, options: null, undo: null, chat: [],
    build: null, board: null, planCmd: null, ui: { rowOpen: false, sel: [], pay: null, combo: [], fightSnap: null, fightResult: null, pokerSnap: null, tab: 'log' },
    rerender: () => {},
};

export function send(msg) {
    if (S.ws && S.ws.readyState === 1) S.ws.send(JSON.stringify(msg));
}
export function cmd(c, label) {
    sfx('click');
    // Идёт репетиция фазы I: шаг записывается в заготовку и уходит в приватную копию партии.
    if (S.planCmd && S.planCmd(c, label)) return;
    send({ t: 'cmd', cmd: c, label });
}
export const me = () => (S.view && S.you >= 0 ? S.view.players[S.you] : null);
export const myTurn = () => !!(S.options && S.options.acting);
/**
 * Чей-то бой занимает экран: мой собственный — всегда, чужой — только если я сам его открыл
 * (кнопка «Смотреть бой»). Пока это false, стол живёт своей жизнью: рука, ходы, подсказки.
 */
export const fightOnScreen = (v = S.view) => {
    const f = v && v.fight;
    return !!f && (f.seat === S.you || f.att === S.you || f.def === S.you || !!S.ui.watchFight);
};

export function toast(text, kind = 'err') {
    const box = $('toast');
    const d = document.createElement('div');
    d.className = kind; d.textContent = text;
    box.appendChild(d);
    setTimeout(() => d.remove(), kind === 'err' ? 3800 : 2600);
    if (kind === 'err') sfx('error');
}
let bannerTimer = null;
export function banner(title, sub = '', ms = 1600) {
    const b = $('banner');
    b.querySelector('b').textContent = title;
    b.querySelector('span').textContent = sub;
    b.classList.add('show');
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => b.classList.remove('show'), ms);
}
/** Text for an HTML attribute (title, data-why): escapes the markup characters. */
function attr(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Button markup; a disabled button carries its reason in a hover tooltip (on a wrapper,
 *  because disabled buttons do not receive pointer events everywhere). title — the tooltip;
 *  for an icon-only button (no label) it is also the aria-label. */
export function btn({ id, label, why = null, primary = false, small = false, icon = '', key = '', data = '', title = '' }) {
    const t = title ? ` data-tip="${attr(title)}"` : '';
    const aria = title && !label ? ` aria-label="${attr(title)}"` : '';
    const b = `<button class="btn ${primary ? 'primary' : ''} ${small ? 'small' : ''}" ${id ? `id="${id}"` : ''} ${data}${t}${aria} ${why ? 'disabled' : ''}>${icon}${label}${key ? ` <kbd>${key}</kbd>` : ''}</button>`;
    return why ? `<span class="whywrap" data-why="${attr(why)}">${b}</span>` : b;
}

// ─── Styled dialogs instead of the native prompt()/confirm(): the #ask overlay, Enter/Esc, a Promise result. ───
let askDone = null;

export const askVisible = () => askDone != null;

function askClose(result) {
    const done = askDone;
    askDone = null;
    const box = $('ask');
    if (box) { box.classList.add('hidden'); box.innerHTML = ''; }
    const hud = $('hud');
    if (hud) hud.inert = false;   // the table behind the dialog takes the keyboard back
    if (done) done(result);
}

/** Cancel the open dialog (Esc anywhere, incl. focus outside the box). */
export function askDismiss() { if (askDone) askClose(null); }

function askBox(title, text) {
    const box = $('ask');
    box.innerHTML = '';
    const d = document.createElement('div');
    d.className = 'askbox';
    const h = document.createElement('h3');
    h.textContent = title;
    d.append(h);
    if (text) {
        const p = document.createElement('p');
        p.textContent = text;
        d.append(p);
    }
    box.append(d);
    box.classList.remove('hidden');
    box.onclick = (e) => { if (e.target === box) askDismiss(); };   // a click on the dim backdrop — cancel
    const hud = $('hud');
    if (hud) hud.inert = true;    // focus and keys stay in the dialog, not in the table behind it
    return d;
}

/** Promise<string|null> — a one-line text dialog (the game's style of prompt()). */
export function askText(title, value = '', ok = 'OK') {
    if (askDone) askClose(null);
    return new Promise((resolve) => {
        askDone = resolve;
        const d = askBox(title, null);
        const input = document.createElement('input');
        input.value = String(value);
        input.maxLength = 80;
        const row = document.createElement('div');
        row.className = 'row';
        const okB = document.createElement('button');
        okB.className = 'btn primary';
        okB.textContent = ok;
        const cancelB = document.createElement('button');
        cancelB.className = 'btn';
        cancelB.textContent = 'Отмена';
        row.append(cancelB, okB);
        d.append(input, row);
        input.focus();
        input.select();
        const submit = () => askClose(input.value);
        okB.onclick = submit;
        cancelB.onclick = () => askClose(null);
        input.onkeydown = (e) => {
            if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); submit(); }
        };
        d.onkeydown = (e) => {
            if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); askClose(null); }
        };
    });
}

/** Promise<boolean> — a yes/cancel dialog (the game's style of confirm()). */
export function askConfirm(title, text, ok = 'Да', cancel = 'Нет') {
    if (askDone) askClose(null);
    return new Promise((resolve) => {
        askDone = resolve;
        const d = askBox(title, text);
        const row = document.createElement('div');
        row.className = 'row';
        const okB = document.createElement('button');
        okB.className = 'btn primary';
        okB.textContent = ok;
        const cancelB = document.createElement('button');
        cancelB.className = 'btn';
        cancelB.textContent = cancel;
        row.append(cancelB, okB);
        d.append(row);
        okB.focus();
        okB.onclick = () => askClose(true);
        cancelB.onclick = () => askClose(false);
        d.onkeydown = (e) => {
            if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); askClose(false); }
        };
    });
}
