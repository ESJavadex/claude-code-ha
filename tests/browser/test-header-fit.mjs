// The panel header on a phone: with the windows button, Copy link and one
// more header button all showing, no button overlaps another or runs off the
// screen, from 360px up. Copy link stays shown while remote control's link is
// on screen, and other header buttons may be added later.
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { chromium, webkit } from 'playwright';

const publicDir = new URL('../../claude-terminal/image-service/public/', import.meta.url);
const server = http.createServer(async (req, res) => {
    const file = req.url === '/' ? 'index.html' : req.url.slice(1).split('?')[0];
    try {
        // The test server only serves flat fixture names from publicDir.
        if (!/^[a-z0-9-]+\.(?:html|m?js)$/.test(file)) throw new Error('not served');
        res.setHeader('Content-Type', file.endsWith('.html') ? 'text/html' : 'text/javascript');
        res.end(await readFile(new URL(file, publicDir)));
    } catch {
        res.writeHead(404).end('{}');
    }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}/`;

try {
    for (const engine of [chromium, webkit]) {
        const browser = await engine.launch();
        try {
            for (const width of [360, 390, 412]) {
                const page = await browser.newPage({ viewport: { width, height: 400 } });
                await page.goto(base);
                const result = await page.evaluate(() => {
                    const header = document.getElementById('header');
                    header.classList.add('has-windows', 'windows-compact');
                    document.getElementById('window-menu-btn').textContent = '🪟 2/3 ▾';
                    document.getElementById('link-btn').style.display = '';
                    // One more icon button: #102's Aa once that is in,
                    // otherwise a stand-in for it
                    if (!document.getElementById('font-btn')) {
                        const extra = document.createElement('button');
                        extra.className = 'header-btn';
                        extra.innerHTML = '<span>Aa</span>';
                        document.getElementById('status').after(extra);
                    }
                    // #status too: while empty it must not take room (or sit under a button)
                    const boxes = [...header.querySelectorAll('button, #status')]
                        .filter(b => b.offsetParent && !b.closest('#font-popover'))
                        .map(b => b.getBoundingClientRect())
                        .sort((a, b) => a.left - b.left);
                    let overlap = 0;
                    for (let i = 1; i < boxes.length; i++) {
                        overlap = Math.max(overlap, boxes[i - 1].right - boxes[i].left);
                    }
                    const count = [...header.querySelectorAll('button')].filter(b => b.offsetParent && !b.closest('#font-popover')).length;
                    return { count, overlap, left: boxes[0].left, right: boxes.at(-1).right };
                });
                const name = `${engine.name()} ${width}px`;
                assert.equal(result.count, 8, `${name}: windows button and seven header buttons shown`);
                assert.ok(result.overlap <= 0, `${name}: buttons overlap by ${result.overlap}px`);
                assert.ok(result.left >= 0 && result.right <= width, `${name}: buttons run off the screen`);
                await page.close();
            }
            console.log(`PASS ${engine.name()}: phone header fits with the windows button, Copy link and one more button`);
        } finally {
            await browser.close();
        }
    }
} finally {
    server.close();
}
