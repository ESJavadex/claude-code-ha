/**
 * Text size buttons for the terminal, remembered per browser.
 *
 * ttyd's --client-option fontSize would send one size to every browser, so a
 * size that reads well on a large screen leaves a phone with few columns, and
 * the other way round. Browser zoom enlarges the rest of Home Assistant too.
 * Instead the panel's A− / A+ buttons set xterm's fontSize in this browser
 * only and keep it in localStorage, so a phone and a desktop each keep their
 * own size, with no add-on option or restart.
 *
 * ttyd 1.7.7 exposes the terminal as window.term and its fit addon as
 * window.term.fit() (xterm/index.ts), so the frame is refitted to the new
 * number of rows and columns at once. The saved size is applied again each
 * time the terminal frame loads (a reconnect reloads it).
 */
(function (root, factory) {
    'use strict';
    var api = factory();
    if (typeof module === 'object' && module.exports) {
        module.exports = api;
    }
    if (root) {
        root.ClaudeTerminalFontSize = api;
    }
})(typeof self !== 'undefined' ? self : null, function () {
    'use strict';

    var STORAGE_KEY = 'terminalFontSize';
    var DEFAULT_SIZE = 13; // ttyd's own size
    var MIN_SIZE = 8;
    var MAX_SIZE = 32;
    // How long to wait for ttyd to create window.term after the frame loads
    var WAIT_MS = 100;
    var WAIT_TRIES = 50;

    function clamp(size) {
        var n = Math.round(Number(size));
        if (!isFinite(n)) {
            return DEFAULT_SIZE;
        }
        return Math.min(MAX_SIZE, Math.max(MIN_SIZE, n));
    }

    function load(storage) {
        var saved = null;
        try {
            saved = storage && storage.getItem(STORAGE_KEY);
        } catch (e) { /* private mode */ }
        return saved === null || saved === '' ? DEFAULT_SIZE : clamp(saved);
    }

    function save(storage, size) {
        try {
            if (size === DEFAULT_SIZE) {
                storage.removeItem(STORAGE_KEY);
            } else {
                storage.setItem(STORAGE_KEY, String(size));
            }
        } catch (e) { /* private mode */ }
    }

    function install(iframe, options) {
        var opts = options || {};
        var win = opts.window || window;
        var storage = 'storage' in opts ? opts.storage : (function () {
            try { return win.localStorage; } catch (e) { return null; }
        })();
        var setTimer = opts.setTimeout || function (fn, ms) { return win.setTimeout(fn, ms); };
        var onChange = opts.onChange || function () {};
        var size = load(storage);
        var waiting = null;

        function term() {
            try {
                return iframe.contentWindow && iframe.contentWindow.term;
            } catch (e) {
                return null; // not same-origin
            }
        }

        function apply(tries) {
            var t = term();
            if (!t || !t.options) {
                // After the last try, the next load starts a new wait
                waiting = tries > 0
                    ? setTimer(function () { apply(tries - 1); }, WAIT_MS)
                    : null;
                return;
            }
            waiting = null;
            if (t.options.fontSize !== size) {
                t.options.fontSize = size;
                if (typeof t.fit === 'function') {
                    t.fit();
                }
            }
        }

        function update() {
            if (waiting === null) {
                apply(WAIT_TRIES);
            }
        }

        function set(next) {
            var n = clamp(next);
            if (n === size) {
                return size;
            }
            size = n;
            save(storage, size);
            update();
            onChange(size);
            return size;
        }

        iframe.addEventListener('load', update);
        update();
        onChange(size);

        return {
            size: function () { return size; },
            set: set,
            step: function (delta) { return set(size + delta); },
            reset: function () { return set(DEFAULT_SIZE); }
        };
    }

    return {
        install: install,
        load: load,
        clamp: clamp,
        STORAGE_KEY: STORAGE_KEY,
        DEFAULT_SIZE: DEFAULT_SIZE,
        MIN_SIZE: MIN_SIZE,
        MAX_SIZE: MAX_SIZE
    };
});
