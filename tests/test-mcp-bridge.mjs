// Tests for image-service/mcp-bridge.mjs against a stand-in Supervisor and
// Home Assistant.
import assert from 'node:assert/strict';
import http from 'node:http';
import https from 'node:https';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { execFile, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

const bridgePath = fileURLToPath(new URL('../claude-terminal/image-service/mcp-bridge.mjs', import.meta.url));
const { parseEntry, serverName, createBridge, supervisorOverWebSocket } = await import(bridgePath);

// parseEntry and serverName
assert.deepEqual(parseEntry('5c53de3b_esphome'), { slug: '5c53de3b_esphome', path: null });
assert.deepEqual(parseEntry(' local_foo:/x/mcp '), { slug: 'local_foo', path: '/x/mcp' });
assert.equal(parseEntry(''), null);
assert.equal(parseEntry('null'), null);
assert.throws(() => parseEntry('../etc'));
assert.throws(() => parseEntry('foo:mcp'));
assert.throws(() => parseEntry('foo:/a b'));
assert.throws(() => parseEntry('foo:/../other/mcp'));
assert.throws(() => parseEntry('foo:/mcp/..'));
assert.deepEqual(parseEntry('foo:/.hidden/mcp'), { slug: 'foo', path: '/.hidden/mcp' });
assert.equal(serverName('5c53de3b_esphome'), 'addon-esphome');
assert.equal(serverName('local_foo'), 'addon-foo');
assert.equal(serverName('a0d7b954_vscode'), 'addon-vscode');
assert.equal(serverName('5c53de3b_esphome', new Set(['addon-esphome'])), 'addon-5c53de3b_esphome');

async function listen(server) {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    return `http://127.0.0.1:${server.address().port}`;
}

// Stand-in Home Assistant: ingress sessions and an add-on behind ingress.
const LLAT = 'test-llat';
const ENTRY = '/api/hassio_ingress/abc123';
const state = { sessions: new Set(), created: 0, seen: [], mcpPath: '/api/mcp' };
const ha = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = Buffer.concat(chunks).toString();
    if (req.url.startsWith(ENTRY)) {
        const session = /ingress_session=([^;]+)/.exec(req.headers.cookie || '')?.[1];
        state.seen.push({ url: req.url, auth: req.headers.authorization, cookie: req.headers.cookie, body, method: req.method });
        if (state.refuse || !state.sessions.has(session)) return res.writeHead(401).end();
        const path = req.url.slice(ENTRY.length).split('?')[0];
        if (path !== state.mcpPath) return res.writeHead(404).end();
        if (req.method === 'GET') {
            if (state.stream === 'quiet') {
                state.quiet = res;
                return res.writeHead(200, { 'content-type': 'text/event-stream' }).flushHeaders();
            }
            if (state.stream === 'cut') {
                res.writeHead(200, { 'content-type': 'text/event-stream' });
                res.write('data: one\n\n');
                setTimeout(() => res.socket.destroy(), 50);
                return;
            }
            res.writeHead(200, { 'content-type': 'text/event-stream', 'set-cookie': 'x=y' });
            res.write('data: one\n\n');
            setTimeout(() => res.end('data: two\n\n'), 50);
            return;
        }
        return res.writeHead(200, { 'content-type': 'application/json', 'mcp-session-id': 'm1' })
            .end(JSON.stringify({ jsonrpc: '2.0', id: JSON.parse(body).id, result: { echoed: true } }));
    }
    res.writeHead(500).end();
});
const haUrl = await listen(ha);

// Stand-in for Home Assistant's WebSocket supervisor/api calls.
function fakeCall(token) {
    return async (endpoint, data) => {
        if (token !== LLAT) throw new Error('Home Assistant rejected the Add-on MCP bridge token');
        if (endpoint === '/ingress/session') {
            const s = `s${++state.created}`;
            state.sessions.add(s);
            return { session: s };
        }
        if (endpoint === '/ingress/validate_session') {
            if (!state.sessions.has(data.session)) throw new Error('invalid session');
            return null;
        }
        throw new Error(`unexpected ${endpoint}`);
    };
}

const logs = [];
const addons = [
    { slug: '5c53de3b_esphome', name: 'ESPHome', ingressEntry: ENTRY, path: null, server: 'addon-esphome' },
];
const { server } = createBridge({ base: haUrl, token: LLAT, addons, log: (m) => logs.push(m), call: fakeCall(LLAT) });
const bridgeUrl = await listen(server);

async function call(path, init = {}) {
    const res = await fetch(bridgeUrl + path, init);
    return { status: res.status, headers: res.headers, text: await res.text() };
}
const rpc = (id) => ({
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer leak', cookie: 'mine=1' },
    body: JSON.stringify({ jsonrpc: '2.0', id, method: 'tools/list' }),
});

// A POST is forwarded with the ingress session, and without the caller's auth or cookies.
let r = await call('/mcp/5c53de3b_esphome', rpc(1));
assert.equal(r.status, 200);
assert.deepEqual(JSON.parse(r.text), { jsonrpc: '2.0', id: 1, result: { echoed: true } });
assert.equal(r.headers.get('mcp-session-id'), 'm1');
let last = state.seen.at(-1);
assert.equal(last.url, `${ENTRY}/api/mcp`);
assert.equal(last.auth, undefined);
assert.equal(last.cookie, 'ingress_session=s1');
assert.ok(logs.some((l) => l.includes('found at /api/mcp')));

// A streamed reply comes through in full, and the add-on's cookies are dropped.
r = await call('/mcp/5c53de3b_esphome', { headers: { accept: 'text/event-stream' } });
assert.equal(r.status, 200);
assert.equal(r.text, 'data: one\n\ndata: two\n\n');
assert.equal(r.headers.get('set-cookie'), null);

// An expired session is replaced and the request retried.
state.sessions.clear();
r = await call('/mcp/5c53de3b_esphome', rpc(2));
assert.equal(r.status, 200);
assert.equal(state.seen.at(-1).cookie, 'ingress_session=s2');
assert.equal(state.seen.at(-1).body, JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list' }));

// A refusal that survives a new session reaches Claude as a bridge error, never a 401.
state.refuse = true;
r = await call('/mcp/5c53de3b_esphome', rpc(7));
assert.equal(r.status, 502);
assert.match(r.text, /refused the ingress session \(HTTP 401\)/);
assert.ok(logs.some((l) => l.includes('POST /api/mcp returned HTTP 401')));
state.refuse = false;

// Query strings are kept; unknown add-ons are refused without contacting HA.
await call('/mcp/5c53de3b_esphome?x=1', rpc(3));
assert.equal(state.seen.at(-1).url, `${ENTRY}/api/mcp?x=1`);
const before = state.seen.length;
r = await call('/mcp/other_addon', rpc(4));
assert.equal(r.status, 404);
assert.equal(state.seen.length, before);

// A path can't climb out into the ingress of an add-on that isn't listed. Sent
// with http.request, because fetch resolves ".." itself.
for (const path of ['/mcp/5c53de3b_esphome/../../../def456/x', '/mcp/5c53de3b_esphome/%2e%2e/%2e%2e/%2e%2e/def456/x']) {
    const req = http.request(bridgeUrl, { path }).end();
    const [reply] = await once(req, 'response');
    reply.resume();
    assert.equal(reply.statusCode, 404);
}
assert.equal(state.seen.length, before);

// A stream that has sent nothing yet still delivers its headers.
state.stream = 'quiet';
const quiet = await fetch(`${bridgeUrl}/mcp/5c53de3b_esphome`, { signal: AbortSignal.timeout(5000) });
assert.equal(quiet.status, 200);
state.quiet.end();
await quiet.text();

// A stream cut by the add-on ends for the caller too, instead of hanging.
state.stream = 'cut';
const cut = await fetch(`${bridgeUrl}/mcp/5c53de3b_esphome`, { signal: AbortSignal.timeout(5000) });
await assert.rejects(cut.text(), (err) => err.name !== 'TimeoutError');
state.stream = null;

// Sign-in requests get an explanation.
for (const path of ['/register', '/.well-known/oauth-authorization-server', '/authorize?x=1']) {
    r = await call(path, { method: path === '/register' ? 'POST' : 'GET' });
    assert.equal(r.status, 404);
    assert.match(r.text, /No sign-in needed/);
}

// With no path given, /mcp is tried after /api/mcp returns 404.
state.mcpPath = '/mcp';
const second = createBridge({
    base: haUrl, token: LLAT, log: (m) => logs.push(m), call: fakeCall(LLAT),
    addons: [{ slug: 'local_other', name: 'Other', ingressEntry: ENTRY, path: null, server: 'addon-other' }],
});
const secondUrl = await listen(second.server);
let res = await fetch(`${secondUrl}/mcp/local_other`, rpc(5));
assert.equal(res.status, 200);
await res.text();
assert.equal(state.seen.at(-1).url, `${ENTRY}/mcp`);
assert.ok(logs.some((l) => l.includes('local_other: MCP server found at /mcp')));

// A bad token is reported as a bridge error.
const bad = createBridge({ base: haUrl, token: 'wrong', log: () => {}, addons, call: fakeCall('wrong') });
const badUrl = await listen(bad.server);
res = await fetch(`${badUrl}/mcp/5c53de3b_esphome`, rpc(6));
assert.equal(res.status, 502);
assert.match(await res.text(), /rejected the Add-on MCP bridge token/);

// discover: a stand-in Supervisor with one MCP add-on, one without, one unreadable.
const supervisor = http.createServer((req, res) => {
    const send = (data) => res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ result: 'ok', data }));
    if (req.headers.authorization !== 'Bearer sup') return res.writeHead(401).end();
    if (req.url === '/addons') return send({ addons: [{ slug: '5c53de3b_esphome' }, { slug: 'core_ssh' }, { slug: 'broken' }] });
    if (req.url === '/addons/5c53de3b_esphome/info') return send({ slug: '5c53de3b_esphome', name: 'ESPHome Device Builder', state: 'started', discovery: ['esphome', 'mcp'], ingress: true, ingress_entry: ENTRY });
    if (req.url === '/addons/core_ssh/info') return send({ slug: 'core_ssh', name: 'SSH', discovery: [], ingress: true, ingress_entry: '/x' });
    res.writeHead(500).end();
});
const supUrl = await listen(supervisor);
const run = promisify(execFile);
const { stdout } = await run(process.execPath, [bridgePath, 'discover'], {
    env: { ...process.env, SUPERVISOR_URL: supUrl, SUPERVISOR_TOKEN: 'sup', MCP_BRIDGE_ADDONS: JSON.stringify(['5c53de3b_esphome', 'core_ssh', 'bad slug']) },
});
const plan = JSON.parse(stdout);
assert.deepEqual(plan.found.map((a) => a.slug), ['5c53de3b_esphome']);
assert.deepEqual(plan.bridged.map((b) => [b.slug, b.server, b.path]), [['5c53de3b_esphome', 'addon-esphome', null]]);
assert.deepEqual(plan.skipped.map((s) => s.entry), ['not an add-on slug: bad slug', 'core_ssh']);

// With SSL on in Home Assistant, its certificate doesn't match the internal
// host name. The WebSocket call must get past that and reach the server.
const tlsDir = mkdtempSync(join(tmpdir(), 'mcp-bridge-'));
const hasOpenssl = spawnSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2', '-subj', '/CN=ha.example.com',
    '-keyout', join(tlsDir, 'key.pem'), '-out', join(tlsDir, 'cert.pem')]).status === 0;
if (hasOpenssl) {
    const secure = https.createServer({ key: readFileSync(join(tlsDir, 'key.pem')), cert: readFileSync(join(tlsDir, 'cert.pem')) });
    let upgraded = false;
    secure.on('upgrade', (_req, socket) => { upgraded = true; socket.destroy(); });
    secure.listen(0, '127.0.0.1');
    await once(secure, 'listening');
    await assert.rejects(supervisorOverWebSocket(`https://127.0.0.1:${secure.address().port}`, LLAT)('/ingress/session'));
    assert.ok(upgraded, 'WebSocket rejected the Home Assistant certificate');
    secure.close();
} else {
    console.log('skip - no openssl for the HTTPS WebSocket check');
}
rmSync(tlsDir, { recursive: true, force: true });

for (const s of [ha, server, second.server, bad.server, supervisor]) s.close();
console.log('ok - mcp bridge');
