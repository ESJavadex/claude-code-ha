#!/usr/bin/env node
// Terminal text size (image-service/public/terminal-font-size.js): the saved
// size per browser, waiting for ttyd's window.term, the A− / A+ steps and
// applying the size again to a reloaded frame.
'use strict';

const assert = require('assert');
const path = require('path');

const publicDir = path.join(__dirname, '../claude-terminal/image-service/public');
const fontSize = require(path.join(publicDir, 'terminal-font-size.js'));

const tests = [];
function test(name, fn) { tests.push([name, fn]); }

function makeStorage(initial) {
    const data = Object.assign({}, initial);
    return {
        data,
        getItem: k => (k in data ? data[k] : null),
        setItem: (k, v) => { data[k] = String(v); },
        removeItem: k => { delete data[k]; }
    };
}

// A frame whose window gets ttyd's term on demand and a manual timer queue
function makeSetup(saved) {
    const frameListeners = {};
    const frameWin = {};
    const iframe = {
        contentWindow: frameWin,
        addEventListener(type, fn) { (frameListeners[type] = frameListeners[type] || []).push(fn); }
    };
    const timers = [];
    const storage = makeStorage(saved === undefined ? {} : { terminalFontSize: saved });
    const changes = [];
    let fits = 0;
    return {
        iframe, timers, storage, changes,
        get fits() { return fits; },
        addTerm(size) {
            frameWin.term = { options: { fontSize: size }, fit() { fits++; } };
            return frameWin.term;
        },
        load() { (frameListeners.load || []).forEach(fn => fn()); },
        runTimer() { const t = timers.shift(); t.fn(); },
        options: {
            window: {},
            storage,
            setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
            onChange: size => changes.push(size)
        }
    };
}

test('load reads the saved size, clamped, else ttyd default', () => {
    assert.strictEqual(fontSize.load(makeStorage({ terminalFontSize: '16' })), 16);
    assert.strictEqual(fontSize.load(makeStorage({ terminalFontSize: '99' })), 32);
    assert.strictEqual(fontSize.load(makeStorage({ terminalFontSize: '2' })), 8);
    assert.strictEqual(fontSize.load(makeStorage({ terminalFontSize: 'abc' })), 13);
    assert.strictEqual(fontSize.load(makeStorage({})), 13);
    assert.strictEqual(fontSize.load(null), 13);
    assert.strictEqual(fontSize.load({ getItem() { throw new Error('SecurityError'); } }), 13);
});

test('leaves the terminal alone when nothing is saved', () => {
    const s = makeSetup();
    const term = s.addTerm(13);
    fontSize.install(s.iframe, s.options);
    assert.strictEqual(term.options.fontSize, 13);
    assert.strictEqual(s.fits, 0);
    assert.deepStrictEqual(s.changes, [13]);
});

test('applies the saved size and fits', () => {
    const s = makeSetup('16');
    const term = s.addTerm(13);
    fontSize.install(s.iframe, s.options);
    assert.strictEqual(term.options.fontSize, 16);
    assert.strictEqual(s.fits, 1);
});

test('waits for ttyd to create term', () => {
    const s = makeSetup('11');
    fontSize.install(s.iframe, s.options);
    assert.strictEqual(s.timers.length, 1);
    s.runTimer();
    const term = s.addTerm(13);
    s.runTimer();
    assert.strictEqual(term.options.fontSize, 11);
    assert.strictEqual(s.timers.length, 0);
});

test('a load while waiting does not start a second wait', () => {
    const s = makeSetup('16');
    fontSize.install(s.iframe, s.options);
    s.load();
    assert.strictEqual(s.timers.length, 1);
});

test('gives up after a bounded wait, and a later load tries again', () => {
    const s = makeSetup('16');
    fontSize.install(s.iframe, s.options);
    let n = 0;
    while (s.timers.length) { s.runTimer(); n++; }
    assert.ok(n > 0 && n <= 50, `waited ${n} times`);
    const term = s.addTerm(13);
    s.load();
    assert.strictEqual(term.options.fontSize, 16);
});

test('steps change, save and report the size', () => {
    const s = makeSetup();
    const term = s.addTerm(13);
    const c = fontSize.install(s.iframe, s.options);
    assert.strictEqual(c.step(1), 14);
    assert.strictEqual(c.step(1), 15);
    assert.strictEqual(term.options.fontSize, 15);
    assert.strictEqual(s.storage.data.terminalFontSize, '15');
    assert.deepStrictEqual(s.changes, [13, 14, 15]);
    assert.strictEqual(s.fits, 2);
});

test('steps stop at the limits', () => {
    const s = makeSetup('31');
    s.addTerm(13);
    const c = fontSize.install(s.iframe, s.options);
    c.step(1);
    assert.strictEqual(c.step(1), 32);
    assert.deepStrictEqual(s.changes, [31, 32]);
    c.set(9);
    c.step(-1);
    assert.strictEqual(c.step(-1), 8);
});

test('the default size clears the saved value', () => {
    const s = makeSetup('15');
    s.addTerm(13);
    const c = fontSize.install(s.iframe, s.options);
    c.reset();
    assert.strictEqual(c.size(), 13);
    assert.ok(!('terminalFontSize' in s.storage.data));
});

test('a step before ttyd is ready is applied once it is', () => {
    const s = makeSetup();
    const c = fontSize.install(s.iframe, s.options);
    c.step(2);
    const term = s.addTerm(13);
    s.runTimer();
    assert.strictEqual(term.options.fontSize, 15);
});

test('applies again to a reloaded frame', () => {
    const s = makeSetup('18');
    s.addTerm(13);
    fontSize.install(s.iframe, s.options);
    const fresh = s.addTerm(13); // the reconnect reload creates a new term
    s.load();
    assert.strictEqual(fresh.options.fontSize, 18);
});

test('works without storage (private mode)', () => {
    const s = makeSetup();
    s.options.storage = { getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); }, removeItem() { throw new Error('x'); } };
    const term = s.addTerm(13);
    const c = fontSize.install(s.iframe, s.options);
    c.step(1);
    assert.strictEqual(term.options.fontSize, 14);
});

test('a cross-origin frame is left alone', () => {
    const s = makeSetup('16');
    Object.defineProperty(s.iframe, 'contentWindow', { get() { throw new Error('SecurityError'); } });
    fontSize.install(s.iframe, s.options);
    assert.strictEqual(s.timers.length, 1);
});

(async () => {
    let failed = 0;
    for (const [name, fn] of tests) {
        try {
            await fn();
            console.log(`  ok  ${name}`);
        } catch (err) {
            failed++;
            console.log(`  FAIL ${name}\n       ${err.message}`);
        }
    }
    if (failed) {
        console.log(`Terminal font size tests: ${failed} failed`);
        process.exit(1);
    }
    console.log('Terminal font size tests passed');
})();
