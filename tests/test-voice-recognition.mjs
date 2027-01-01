import assert from 'node:assert/strict';
import { mock } from 'node:test';
import { recognise } from '../claude-terminal/image-service/public/voice-recognition.mjs';

// A simulated clock, so a busy machine can't change the result
mock.timers.enable({ apis: ['setTimeout'] });
const settle = () => new Promise((resolve) => setImmediate(resolve));
async function sleep(ms) {
    await settle();
    mock.timers.tick(ms);
    await settle();
}
const limits = { waiting: 20, start: 60, quiet: 30, stop: 40 };
let made = [];
class Fake {
    constructor() { this.calls = []; made.push(this); }
    start() { this.calls.push('start'); }
    stop() { this.calls.push('stop'); }
    abort() { this.calls.push('abort'); }
    say(...texts) { this.onresult({ results: texts.map((transcript) => [{ transcript }]) }); }
}
function listen() {
    const log = [];
    const controller = new AbortController();
    const pending = recognise(Fake, {
        lang: 'en-GB', signal: controller.signal,
        onText: (text) => log.push(text),
        onWaiting: () => log.push('waiting'),
        onQuiet: () => log.push('quiet'),
        onDone: (error) => log.push(error ? error.message : 'done')
    }, limits);
    pending.catch(() => {});
    return { log, controller, pending };
}

// Normal: started inside the click, listening only once the browser says so
let a = listen();
assert.deepEqual(made[0].calls, ['start']);
assert.equal(made[0].lang, 'en-GB');
let listening = false;
a.pending.then(() => { listening = true; });
await sleep(5);
assert.equal(listening, false);
made[0].onstart();
let session = await a.pending;
made[0].say('hello', 'world');
session.stop();
made[0].say('hello', 'world again');
made[0].onend();
await sleep(50);
assert.deepEqual(a.log, ['hello world', 'hello world again', 'done']);

// Never starts: says so, then gives up and lets go
a = listen();
await sleep(20);
assert.deepEqual(a.log, ['waiting']);
await sleep(40);
await assert.rejects(a.pending, /did not start/);
assert.deepEqual(a.log, ['waiting']);
assert.deepEqual(made[1].calls, ['start', 'abort']);

// Listening but hearing nothing, then a stop that is never answered
a = listen();
made[2].onstart();
session = await a.pending;
await sleep(35);
assert.deepEqual(a.log, ['quiet']);
session.stop();
await sleep(45);
assert.equal(a.log.length, 2);
assert.match(a.log[1], /Nothing was heard/);
assert.deepEqual(made[2].calls, ['start', 'stop', 'abort']);
made[2].say('too late');
made[2].onend();
assert.equal(a.log.length, 2);

// The same with some text: it is kept, and later text is ignored
a = listen();
made[3].onstart();
session = await a.pending;
made[3].say('kept');
session.stop();
await sleep(45);
assert.equal(a.log.length, 2);
assert.match(a.log[1], /did not finish/);

// iOS 27: a silent recording answers the stop with "aborted", then ends
a = listen();
made[4].onstart();
session = await a.pending;
session.stop();
made[4].onerror({ error: 'aborted' });
made[4].onend();
assert.equal(a.log.length, 1);
assert.match(a.log[0], /Nothing was heard/);

// Closed while listening, and while starting: no call back
a = listen();
made[5].onstart();
await a.pending;
a.controller.abort();
made[5].onend();
await sleep(100);
assert.deepEqual(made[5].calls, ['start', 'abort']);
assert.deepEqual(a.log, []);
a = listen();
a.controller.abort();
await assert.rejects(a.pending, /cancelled/);
assert.deepEqual(made[6].calls, ['start', 'abort']);

// Errors, before and after starting
a = listen();
made[7].onerror({ error: 'not-allowed' });
made[7].onend();
await assert.rejects(a.pending, { name: 'NotAllowedError' });
a = listen();
made[8].onstart();
await a.pending;
made[8].onerror({ error: 'network' });
made[8].onend();
assert.equal(a.log.length, 1);
assert.match(a.log[0], /\(network\)/);
console.log('Browser speech recognition start, stop, close and restart passed');
