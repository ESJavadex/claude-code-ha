#!/usr/bin/env node
// Bridge to the MCP servers of other add-ons (options mcp_bridge_addons and
// mcp_bridge_token).
//
// An add-on such as the ESPHome Device Builder serves its MCP server only
// through Home Assistant ingress, and accepts connections only from the
// Supervisor. The add-on's own SUPERVISOR_TOKEN can't open an ingress session,
// so the bridge uses a long-lived access token from an admin user: it opens an
// ingress session with it, keeps it alive, and forwards Claude's requests from
// http://127.0.0.1:7682/mcp/<slug> to <ingress entry><path> on Home Assistant.
// Streamed (SSE) replies are passed straight through.
//
//   node mcp-bridge.mjs discover   prints what was found as JSON (run.sh logs
//                                  it and registers the servers with Claude)
//   node mcp-bridge.mjs serve      runs the proxy
//
// Environment: SUPERVISOR_TOKEN, MCP_BRIDGE_TOKEN, MCP_BRIDGE_ADDONS (a JSON
// list of "slug" or "slug:/path"), and for tests SUPERVISOR_URL, HA_URL and
// MCP_BRIDGE_PORT.

import http from 'node:http';
import https from 'node:https';
import { pipeline } from 'node:stream';
import { pathToFileURL } from 'node:url';

export const DEFAULT_PORT = 7682;
// Tried in order when an entry gives no path; the first that isn't a 404 is kept.
export const DEFAULT_PATHS = ['/api/mcp', '/mcp'];
const SESSION_CHECK_MS = 60_000;
const MAX_BODY = 4 * 1024 * 1024;
const HOP_BY_HOP = new Set([
    'connection', 'keep-alive', 'proxy-authenticate', 'proxy-authorization',
    'te', 'trailer', 'transfer-encoding', 'upgrade', 'host', 'content-length',
]);

const SLUG_RE = /^[a-z0-9][a-z0-9_-]*$/;
const PATH_RE = /^\/[A-Za-z0-9._~/-]*$/;
// "." and ".." segments would be resolved by new URL(), out of the add-on's path.
const DOT_SEGMENT_RE = /\/\.\.?(\/|$)/;

// "slug" or "slug:/path" → { slug, path } (path null when not given).
export function parseEntry(entry) {
    const text = String(entry ?? '').trim();
    if (!text || text === 'null') return null;
    const colon = text.indexOf(':');
    const slug = colon === -1 ? text : text.slice(0, colon);
    const path = colon === -1 ? null : text.slice(colon + 1);
    if (!SLUG_RE.test(slug)) throw new Error(`not an add-on slug: ${text}`);
    if (path !== null && (!PATH_RE.test(path) || DOT_SEGMENT_RE.test(path))) throw new Error(`not a path: ${text}`);
    return { slug, path };
}

// A short MCP server name: the slug without its repository prefix
// (5c53de3b_esphome → addon-esphome, local_foo → addon-foo).
export function serverName(slug, taken = new Set()) {
    const short = slug.replace(/^([0-9a-f]{8}|local)_/, '');
    const name = `addon-${short}`;
    return taken.has(name) ? `addon-${slug}` : name;
}

function request(url, { method = 'GET', headers = {}, body, timeout = 10_000 } = {}) {
    return new Promise((resolve, reject) => {
        const u = new URL(url);
        const lib = u.protocol === 'https:' ? https : http;
        // Home Assistant's own certificate is issued for its public name, not
        // the internal "homeassistant" host, so it can't be verified here.
        const req = lib.request(u, { method, headers, timeout, rejectUnauthorized: false }, (res) => {
            const chunks = [];
            res.on('data', (c) => chunks.push(c));
            res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
            res.on('error', reject);
        });
        req.on('timeout', () => req.destroy(new Error(`timed out: ${u.pathname}`)));
        req.on('error', reject);
        req.end(body);
    });
}

async function supervisorData(path) {
    const base = process.env.SUPERVISOR_URL || 'http://supervisor';
    const res = await request(base + path, {
        headers: { Authorization: `Bearer ${process.env.SUPERVISOR_TOKEN || ''}` },
    });
    if (res.status !== 200) throw new Error(`${path}: HTTP ${res.status}`);
    return JSON.parse(res.body.toString()).data;
}

// Every installed add-on that announces an MCP server and has ingress.
export async function findMcpAddons() {
    const { addons } = await supervisorData('/addons');
    const infos = await Promise.all(addons.map((a) =>
        supervisorData(`/addons/${encodeURIComponent(a.slug)}/info`).catch(() => null)));
    return infos
        .filter((info) => info && (info.discovery || []).includes('mcp') && info.ingress && info.ingress_entry)
        .map((info) => ({ slug: info.slug, name: info.name, state: info.state, ingressEntry: info.ingress_entry }));
}

function readEntries() {
    let list;
    try {
        list = JSON.parse(process.env.MCP_BRIDGE_ADDONS || '[]');
    } catch {
        list = [];
    }
    if (!Array.isArray(list)) list = [];
    const entries = [];
    const problems = [];
    for (const item of list) {
        try {
            const entry = parseEntry(item);
            if (entry) entries.push(entry);
        } catch (err) {
            problems.push(err.message);
        }
    }
    return { entries, problems };
}

// What to bridge: the listed add-ons that announce an MCP server.
export async function plan() {
    const found = await findMcpAddons();
    const { entries, problems } = readEntries();
    const bySlug = new Map(found.map((a) => [a.slug, a]));
    const bridged = [];
    const skipped = problems.map((p) => ({ entry: p, reason: 'ignored' }));
    const names = new Set();
    for (const { slug, path } of entries) {
        const addon = bySlug.get(slug);
        if (!addon) {
            skipped.push({ entry: slug, reason: 'not installed, or announces no MCP server' });
            continue;
        }
        if (bridged.some((b) => b.slug === slug)) continue;
        const name = serverName(slug, names);
        names.add(name);
        bridged.push({ ...addon, path, server: name });
    }
    return { found, bridged, skipped };
}

async function haBase() {
    if (process.env.HA_URL) return process.env.HA_URL.replace(/\/$/, '');
    const core = await supervisorData('/core/info');
    return `${core.ssl ? 'https' : 'http'}://homeassistant:${core.port || 8123}`;
}

// Ask Home Assistant's Supervisor API over HA's WebSocket API, as the HA
// frontend does: HA's REST API doesn't offer ingress sessions. One short
// connection per call; the bridge makes at most one a minute.
export function supervisorOverWebSocket(base, token, { timeout = 10_000 } = {}) {
    const url = `${base.replace(/^http/, 'ws')}/api/websocket`;
    // Same as rejectUnauthorized: false above: the certificate is for Home
    // Assistant's public name. Node's WebSocket takes no TLS options, so this
    // is set for the process, which only ever talks to HA and the Supervisor.
    if (base.startsWith('https:')) process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
    return (endpoint, data) => new Promise((resolve, reject) => {
        const ws = new WebSocket(url);
        const timer = setTimeout(() => finish(new Error('Home Assistant WebSocket timed out')), timeout);
        let done = false;
        function finish(err, value) {
            if (done) return;
            done = true;
            clearTimeout(timer);
            try { ws.close(); } catch { /* already closed */ }
            if (err) reject(err); else resolve(value);
        }
        ws.onerror = () => finish(new Error('could not reach the Home Assistant WebSocket API'));
        ws.onclose = () => finish(new Error('Home Assistant closed the WebSocket'));
        ws.onmessage = (event) => {
            let msg;
            try { msg = JSON.parse(event.data); } catch { return; }
            if (msg.type === 'auth_required') {
                ws.send(JSON.stringify({ type: 'auth', access_token: token }));
            } else if (msg.type === 'auth_invalid') {
                finish(new AuthError('Home Assistant rejected the Add-on MCP bridge token'));
            } else if (msg.type === 'auth_ok') {
                ws.send(JSON.stringify({ id: 1, type: 'supervisor/api', endpoint, method: 'post', ...(data ? { data } : {}) }));
            } else if (msg.type === 'result' && msg.id === 1) {
                if (msg.success) finish(null, msg.result);
                else finish(new AuthError(`Home Assistant refused ${endpoint}: ${msg.error?.message || msg.error?.code || 'unknown error'}`));
            }
        };
    });
}

export class AuthError extends Error {}

// One ingress session serves every add-on. It is checked at most once a
// minute, which also keeps it from expiring, and replaced when refused.
export class IngressSession {
    constructor(call) {
        this.call = call;
        this.session = null;
        this.checkedAt = 0;
        this.pending = null;
    }

    async create() {
        const result = await this.call('/ingress/session');
        if (!result?.session) throw new Error('Home Assistant returned no ingress session');
        this.session = result.session;
        this.checkedAt = Date.now();
        return this.session;
    }

    async get({ renew = false } = {}) {
        if (this.pending) return this.pending;
        this.pending = (async () => {
            if (!renew && this.session) {
                if (Date.now() - this.checkedAt < SESSION_CHECK_MS) return this.session;
                const ok = await this.call('/ingress/validate_session', { session: this.session }).then(() => true, () => false);
                if (ok) {
                    this.checkedAt = Date.now();
                    return this.session;
                }
            }
            return this.create();
        })().finally(() => { this.pending = null; });
        return this.pending;
    }
}

function readBody(req) {
    return new Promise((resolve, reject) => {
        const chunks = [];
        let size = 0;
        req.on('data', (c) => {
            size += c.length;
            if (size > MAX_BODY) {
                reject(new Error('request too large'));
                req.destroy();
            } else chunks.push(c);
        });
        req.on('end', () => resolve(Buffer.concat(chunks)));
        req.on('error', reject);
    });
}

// Send one request upstream; resolves with the response, unread.
function forward(url, req, body, session) {
    return new Promise((resolve, reject) => {
        const u = new URL(url);
        const lib = u.protocol === 'https:' ? https : http;
        const headers = {};
        for (const [k, v] of Object.entries(req.headers)) {
            if (!HOP_BY_HOP.has(k) && k !== 'cookie' && k !== 'authorization') headers[k] = v;
        }
        headers.cookie = `ingress_session=${session}`;
        if (body.length) headers['content-length'] = body.length;
        const up = lib.request(u, { method: req.method, headers, rejectUnauthorized: false }, resolve);
        up.on('error', reject);
        up.end(body);
    });
}

export function createBridge({ base, token, addons, log = console.log, call }) {
    const ingress = new IngressSession(call || supervisorOverWebSocket(base, token));
    const bySlug = new Map(addons.map((a) => [a.slug, { ...a }]));

    const server = http.createServer(async (req, res) => {
        // Claude offers "Authenticate" for every http MCP server. There is
        // nothing to sign in to: say so instead of "unknown add-on".
        if (/^\/(\.well-known\/|register|authorize|token)/.test(req.url || '')) {
            res.writeHead(404, { 'content-type': 'text/plain' })
                .end('No sign-in needed: the add-on bridge signs in to Home Assistant for Claude\n');
            return;
        }
        // Only the MCP endpoint itself. A longer path could climb out with ".."
        // into the ingress of an add-on that isn't listed.
        const match = /^\/mcp\/([^/?]+)\/?(\?.*)?$/.exec(req.url || '');
        const addon = match && bySlug.get(match[1]);
        if (!addon) {
            res.writeHead(404, { 'content-type': 'text/plain' }).end('unknown add-on\n');
            return;
        }
        const rest = match[2] || '';
        try {
            const body = await readBody(req);
            const paths = addon.path ? [addon.path] : DEFAULT_PATHS;
            let upstream;
            for (const [i, path] of paths.entries()) {
                const url = `${base}${addon.ingressEntry}${path}${rest}`;
                upstream = await forward(url, req, body, await ingress.get());
                if (upstream.statusCode === 401 || upstream.statusCode === 403) {
                    upstream.resume();
                    upstream = await forward(url, req, body, await ingress.get({ renew: true }));
                }
                if (upstream.statusCode !== 404 || i === paths.length - 1) {
                    if (!addon.path && upstream.statusCode !== 404) {
                        addon.path = path;
                        log(`${addon.slug}: MCP server found at ${path}`);
                    }
                    break;
                }
                upstream.resume();
            }
            if (upstream.statusCode >= 400) {
                // Error replies are short: read them so the log says why.
                const chunks = [];
                for await (const c of upstream) chunks.push(c);
                const errBody = Buffer.concat(chunks);
                // Only the JSON-RPC method: tool arguments can hold secrets
                // such as Wi-Fi passwords in device YAML.
                let sent = '';
                try {
                    const msg = JSON.parse(body.toString());
                    sent = [].concat(msg).map((m) => m?.method || 'reply').join(', ');
                } catch { /* not JSON */ }
                log(`${addon.slug}: ${req.method} ${addon.path || ''}${rest} returned HTTP ${upstream.statusCode}: `
                    + `${errBody.toString().slice(0, 300).replace(/\s+/g, ' ')}${sent ? ` (${sent})` : ''}`);
                if (upstream.statusCode !== 401 && upstream.statusCode !== 403) {
                    const headers = {};
                    for (const [k, v] of Object.entries(upstream.headers)) {
                        if (!HOP_BY_HOP.has(k) && k !== 'set-cookie') headers[k] = v;
                    }
                    res.writeHead(upstream.statusCode, headers).end(errBody);
                    return;
                }
            }
            // The bridge looks after authorisation. Passing a 401 on would make
            // Claude start its own OAuth sign-in against the bridge.
            if (upstream.statusCode === 401 || upstream.statusCode === 403) {
                res.writeHead(502, { 'content-type': 'text/plain' });
                res.end(`bridge error: the add-on refused the ingress session (HTTP ${upstream.statusCode})\n`);
                return;
            }
            const headers = {};
            for (const [k, v] of Object.entries(upstream.headers)) {
                if (!HOP_BY_HOP.has(k) && k !== 'set-cookie') headers[k] = v;
            }
            res.writeHead(upstream.statusCode, headers);
            // A quiet event stream may send nothing for a long time.
            res.flushHeaders();
            // Closes either side when the other goes away, so a stream cut by
            // an add-on restart ends for Claude too instead of hanging.
            pipeline(upstream, res, () => {});
        } catch (err) {
            log(`${addon.slug}: ${err.message}`);
            if (!res.headersSent) res.writeHead(502, { 'content-type': 'text/plain' });
            res.end(`bridge error: ${err.message}\n`);
        }
    });
    server.requestTimeout = 0;
    server.headersTimeout = 30_000;
    return { server, ingress };
}

async function main(mode) {
    if (mode === 'discover') {
        process.stdout.write(`${JSON.stringify(await plan())}\n`);
        return;
    }
    if (mode !== 'serve') throw new Error('usage: mcp-bridge.mjs discover|serve');
    const token = process.env.MCP_BRIDGE_TOKEN || '';
    if (!token) throw new Error('MCP_BRIDGE_TOKEN is not set');
    const { bridged } = await plan();
    if (!bridged.length) {
        console.log('No add-ons to bridge');
        return;
    }
    const base = await haBase();
    const { server, ingress } = createBridge({ base, token, addons: bridged });
    try {
        await ingress.get();
    } catch (err) {
        console.log(`${err.message}; requests will retry`);
    }
    const port = Number(process.env.MCP_BRIDGE_PORT || DEFAULT_PORT);
    server.listen(port, '127.0.0.1', () => {
        console.log(`Bridging ${bridged.map((b) => `${b.slug} as ${b.server}`).join(', ')} on 127.0.0.1:${port}`);
    });
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
    main(process.argv[2]).catch((err) => {
        console.error(err.message);
        process.exit(1);
    });
}
