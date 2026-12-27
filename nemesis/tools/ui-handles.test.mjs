// ui-handles.test.mjs — where the window handles live.
// The «Свернуть» button belongs to the action window: a player collapses the window they are looking
// at, not a button stranded in the corner of the screen. These checks read the shipped client files
// (there is no browser in the suite), so they pin the wiring rather than the pixels.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const clientFile = rel => fileURLToPath(new URL('../client/' + rel, import.meta.url));
const app = fs.readFileSync(clientFile('app.js'), 'utf8');
const css = fs.readFileSync(clientFile('style.css'), 'utf8');
const rule = sel => {
    const i = css.indexOf(sel + ' {');
    assert.ok(i >= 0, `style.css is missing «${sel} {»`);
    return css.slice(i, css.indexOf('}', i));
};

test('UI-01: the collapse handle is measured from the action window it belongs to', () => {
    assert.match(app, /function placeMenuToggle\(\)/, 'the handle needs its own placement routine');
    const body = app.slice(app.indexOf('function placeMenuToggle()'));
    const fn = body.slice(0, body.indexOf('\nwindow.addEventListener'));
    assert.match(fn, /getBoundingClientRect\(\)/, 'the handle is placed from the window rect, not a fixed corner');
    assert.match(fn, /style\.left = Math\.round\(r\.right/, 'the handle sits on the right edge of the window');
    assert.match(fn, /classList\.toggle\('attached'/, 'an open window marks the handle as attached');
    // A collapsed window has nothing to be attached to: the handle drops back to the window's berth.
    assert.match(fn, /if \(!open\) \{ tg\.style\.left = ''; tg\.style\.top = ''; return; \}/);
    // Every prompt render re-places the handle (the window grows and shrinks with its content).
    assert.match(app, /function renderPrompt\(\) \{ renderPromptBox\(\); placeMenuToggle\(\); \}/);
    assert.match(app, /window\.addEventListener\('resize', placeMenuToggle\)/);
});

test('UI-02: an attached handle is a compact tab, a collapsed window is still the full button', () => {
    const base = rule('#menuToggle');
    assert.match(base, /position: fixed/, 'the handle stays out of the window flow');
    assert.match(base, /left: 10px; bottom: 10px/, 'a collapsed window keeps its berth in the corner');
    const attached = rule('#menuToggle.attached');
    assert.match(attached, /left: auto; bottom: auto/, 'the measured position wins over the corner');
    assert.match(attached, /width: 22px; height: 44px/, 'the attached form is a narrow tab on the frame');
    // The old rule pushed the button on top of the left pane; the handle must not live there any more.
    assert.ok(!css.includes('#prompt:not(.hidden) ~ #menuToggle'), 'no screen-corner rule may override the measurement');
    assert.ok(!css.includes('body.pl-collapsed #prompt:not(.hidden) ~ #menuToggle'));
});

test('UI-03: the collapsed button still names the window it opens', () => {
    assert.match(app, /tg\.textContent = app\.promptCollapsed \? '☰ ' \+ \(pr\.kind === 'turn' \? 'Действия' : 'Открыть окно'\) : '✕';/);
    // The ✕ alone would be mute without a tooltip once the words are gone.
    assert.match(app, /tg\.title = app\.promptCollapsed \? 'Открыть окно действий' : 'Свернуть окно действий';/);
    assert.match(app, /\$\('menuToggle'\)\.onclick = \(\) => \{/, 'the handle still toggles the window');
});
