// The browser's own speech recognition, for when no HA engine is set. Some
// WebViews (the iPhone Companion app) can accept a start or a stop and then
// never report back, so nothing here waits for the browser without a limit.
const LIMITS = {
    waiting: 4000, // before saying that it hasn't started yet
    start: 20000, // for it to start, permission prompts included
    quiet: 8000, // listening without any text, before saying so
    stop: 4000 // for the last text after a stop
};

// iOS 27 can report a normal start and then hear nothing, after the first
// recording in a page (WebKit bug 326069). Trying again at once doesn't help.
const SILENT = 'Nothing was heard. If you were speaking, wait a minute or two and try again. Closing and reopening the app or browser can also help.';

// Resolves to { stop } once the browser says that it is listening. After that
// onDone is called once, with an error if it didn't end normally. Aborting the
// signal cancels it at any point.
export function recognise(Recognition, { lang, signal, onText, onWaiting, onQuiet, onDone }, limits = {}) {
    const limit = { ...LIMITS, ...limits };
    const recognition = new Recognition();
    return new Promise((resolve, reject) => {
        let started = false;
        let over = false;
        let heard = false;
        let stopping = false;
        let quiet;
        let timers = [];
        const clear = () => { clearTimeout(quiet); timers.forEach(clearTimeout); timers = []; };
        const after = (ms, action) => { timers.push(setTimeout(action, ms)); };
        const abort = () => { try { recognition.abort(); } catch { /* already gone */ } };
        const finish = (error) => {
            if (over) return;
            over = true;
            clear();
            signal.removeEventListener('abort', cancelled);
            if (started) onDone(error);
            else reject(error || new Error('Speech recognition ended before it started. Try again.'));
        };
        const cancelled = () => {
            // The dialog has moved on, so there is nobody to call back.
            if (!started) reject(new Error('Recording cancelled.'));
            over = true;
            clear();
            abort();
        };
        const stop = () => {
            if (over) return;
            stopping = true;
            clear();
            after(limit.stop, () => {
                finish(new Error(heard ? 'Speech recognition did not finish. Check the text, or try again.' : SILENT));
                abort();
            });
            try { recognition.stop(); } catch { abort(); }
        };
        const begin = () => {
            if (started || over) return;
            started = true;
            clear();
            quiet = setTimeout(onQuiet, limit.quiet);
            resolve({ stop });
        };

        recognition.lang = lang;
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.onstart = begin;
        recognition.onresult = (event) => {
            if (over) return;
            begin();
            heard = true;
            clearTimeout(quiet);
            // Read the entire result list: interim results can be revised.
            onText(Array.from(event.results).map((result) => result[0].transcript).join(' '));
        };
        recognition.onerror = (event) => {
            // iOS answers a stop with "aborted" when it heard nothing. Its end
            // event follows, or the stop limit does.
            if (event.error === 'no-speech' || (stopping && event.error === 'aborted')) return;
            const error = new Error(`Browser speech recognition failed (${event.error}). Try again, or configure voice_stt_provider to use Home Assistant.`);
            if (event.error === 'not-allowed') error.name = 'NotAllowedError';
            finish(error);
            abort();
        };
        recognition.onend = () => { finish(started && !heard ? new Error(SILENT) : undefined); };

        signal.addEventListener('abort', cancelled, { once: true });
        after(limit.waiting, onWaiting);
        after(limit.start, () => {
            finish(new Error('Speech recognition did not start. Try again, or close and reopen the app.'));
            abort();
        });
        try { recognition.start(); } catch (error) { finish(error); }
    });
}
