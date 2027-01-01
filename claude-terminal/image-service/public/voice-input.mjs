import { recordAudio, terminalText } from './voice-audio.mjs';
import { recognise } from './voice-recognition.mjs';

const get = (id) => document.getElementById(`voice-${id}`);
const modal = get('modal');
const status = get('status');
const transcript = get('transcript');
const record = get('record-btn');
const copy = get('copy-btn');
const send = get('send-btn');
const language = get('language');
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
const LISTENING = 'Listening… Press Stop Recording when finished.';
let config = null;
let active = null;
let generation = 0;
let state = 'idle';

function message(text) { status.textContent = text; }
function failure(error) {
    return error.name === 'NotAllowedError' ? 'Microphone access denied. Allow it in your browser or Companion app settings.' : error.message;
}
function update() {
    record.disabled = !config || (config.configured && !config.enabled) || state === 'starting' || state === 'transcribing';
    record.textContent = state === 'recording' ? 'Stop Recording' : state === 'transcribing' ? 'Transcribing…' : 'Start Recording';
    language.disabled = state !== 'idle';
    const ready = state === 'idle' && Boolean(transcript.textContent.trim());
    copy.style.display = send.style.display = ready ? 'inline-block' : 'none';
    transcript.classList.toggle('listening', state === 'recording');
    get('btn').classList.toggle('recording', state === 'recording');
}

function cancel() {
    generation++;
    active?.controller.abort();
    active?.audio?.cancel();
    clearTimeout(active?.timer);
    active = null;
    state = 'idle';
    update();
}
function close() { cancel(); modal.classList.remove('active'); }

get('btn').addEventListener('click', async () => {
    cancel();
    modal.classList.add('active');
    transcript.textContent = '';
    update();
    if (!config) {
        const id = generation;
        try {
            const response = await fetch('api/voice/config', { cache: 'no-store' });
            if (!response.ok) throw new Error();
            const value = await response.json();
            if (id !== generation) return;
            config = value;
            language.value = config.language || navigator.language || 'en-US';
        } catch {
            if (id === generation) message('Could not load voice settings. Close and try again.');
            return;
        }
    }
    message(config.enabled
        ? 'Uses your configured Home Assistant speech-to-text engine. Up to 60 seconds per recording.'
        : config.configured
            ? 'Home Assistant STT is configured but unavailable. Check voice_stt_provider and Supervisor access.'
            : SpeechRecognition
            ? 'Uses your browser’s speech service. Set voice_stt_provider to use Home Assistant instead.'
            : 'Set voice_stt_provider in the add-on options to use Home Assistant speech-to-text in this browser.');
    update();
});

get('close-btn').addEventListener('click', close);
modal.addEventListener('click', (event) => { if (event.target === modal) close(); });
modal.addEventListener('keydown', (event) => { if (event.key === 'Escape') close(); });
window.addEventListener('pagehide', cancel);
transcript.addEventListener('input', update);

record.addEventListener('click', async () => {
    if (state === 'recording') { await stop(); return; }
    if (state !== 'idle' || !config) return;
    if (config.configured && !config.enabled) return;
    if (!/^[a-zA-Z]{2,3}(?:[-_][a-zA-Z0-9]{2,8}){0,2}$/.test(language.value.trim())) {
        message('Enter a language code such as en, en-US, es or de-DE.');
        return;
    }
    if (!window.isSecureContext) {
        message('Microphone access requires HTTPS (or localhost). Open Home Assistant over HTTPS.');
        return;
    }
    if (!config.enabled && !SpeechRecognition) {
        message('Set voice_stt_provider in the add-on options first.');
        return;
    }
    const session = { id: ++generation, controller: new AbortController() };
    active = session;
    state = 'starting';
    transcript.textContent = '';
    message('Requesting microphone access…');
    update();
    try {
        if (config.enabled) {
            if (!navigator.mediaDevices?.getUserMedia || !window.AudioWorkletNode) {
                throw new Error('Audio recording is unavailable. Check microphone permissions and use a current browser over HTTPS.');
            }
            session.audio = await recordAudio(() => { if (state === 'recording') void stop(); }, session.controller.signal);
            if (session.id !== generation) { session.audio.cancel(); return; }
        } else {
            session.recognition = await recognise(SpeechRecognition, {
                lang: language.value.trim(),
                signal: session.controller.signal,
                onText(text) {
                    transcript.textContent = text;
                    if (state === 'recording' && status.textContent !== LISTENING) message(LISTENING);
                },
                onWaiting() { message('Still waiting for speech recognition to start. Answer any permission prompt, or close and try again.'); },
                onQuiet() { message('Nothing heard yet. If you are speaking, press Stop Recording, wait a minute or two and try again. Closing and reopening the app or browser can also help.'); },
                onDone(error) {
                    if (session.id !== generation) return;
                    clearTimeout(session.timer);
                    state = 'idle';
                    active = null;
                    message(error ? failure(error) : 'Recording stopped. Review the text before copying or inserting it.');
                    update();
                }
            });
            // Closed, or already over, by the time this runs
            if (active !== session) return;
            session.timer = setTimeout(() => { if (state === 'recording') void stop(); }, 60000);
        }
        state = 'recording';
        message(LISTENING);
        update();
    } catch (error) {
        if (session.id !== generation) return;
        cancel();
        message(failure(error));
    }
});

async function stop() {
    const session = active;
    if (!session || state !== 'recording') return;
    state = 'transcribing';
    update();
    if (session.recognition) { session.recognition.stop(); return; }
    message('Transcribing with Home Assistant…');
    const timer = setTimeout(() => session.controller.abort(), 35000);
    try {
        const audio = await session.audio.stop();
        if (session.id !== generation) return;
        const response = await fetch('api/voice/transcribe', {
            method: 'POST', signal: session.controller.signal,
            headers: { 'Content-Type': 'application/octet-stream', 'X-Voice-Request': '1', 'X-Voice-Language': language.value.trim() },
            body: audio
        });
        const result = await response.json();
        if (session.id !== generation) return;
        if (!response.ok) throw new Error(result.error || 'Transcription failed.');
        transcript.textContent = result.text;
        message(result.text.trim() ? 'Transcript ready. Review and edit before copying or inserting it.' : 'No speech detected. Try again.');
    } catch (error) {
        if (session.id === generation) message(error.name === 'AbortError' ? 'Transcription timed out. Try a shorter recording.' : error.message);
    } finally {
        clearTimeout(timer);
        if (session.id === generation) { active = null; state = 'idle'; update(); }
    }
}

copy.addEventListener('click', async () => {
    const ok = await window.copyToClipboard(transcript.textContent.trim());
    message(ok ? 'Copied to clipboard.' : 'Copy was blocked. Select the text and copy it manually.');
});
send.addEventListener('click', () => {
    const text = terminalText(transcript.textContent);
    if (!text) return;
    try {
        const term = document.getElementById('terminal-frame').contentWindow.term;
        if (typeof term?.paste !== 'function') throw new Error();
        term.paste(text);
        close();
        term.focus();
    } catch { message('Terminal unavailable. Copy the text and paste it manually.'); }
});
update();
