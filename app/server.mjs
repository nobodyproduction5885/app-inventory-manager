import { createServer } from 'node:http';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { join, extname } from 'node:path';
import { parseArgs } from 'node:util';
import { Inventory } from './core.mjs';
import { dispatch } from './dispatch.mjs';
import { parseJSON, keys, id, decodeUTF8 } from './lib/json.mjs';
import { InventoryError, requireThat, safeError } from './lib/errors.mjs';
import { profilePath } from './profile.mjs';
import { seedDemo } from './demo.mjs';
const WEB = fileURLToPath(new URL('../web/', import.meta.url));
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json; charset=utf-8' };
function equal(a, b) { return typeof a === 'string' && Buffer.byteLength(a) === Buffer.byteLength(b) && timingSafeEqual(Buffer.from(a), Buffer.from(b)); }
async function body(req, max) { let count = 0; const chunks = []; for await (const chunk of req) {
    count += chunk.length;
    requireThat(count <= max, 'BODY_LIMIT', 'Request body exceeds the byte limit.');
    chunks.push(chunk);
} return Buffer.concat(chunks); }
export async function startServer({ data, port = 45721, demo = false, readyFile = null, quiet = false } = {}) {
    requireThat(Number.isSafeInteger(port) && port >= 0 && port <= 65535, 'PORT', 'Invalid port.');
    const app = new Inventory(profilePath(data, demo));
    if (demo)
        seedDemo(app);
    const token = randomBytes(32).toString('hex');
    let actualPort = port;
    const publicFiles = new Set(readdirSync(WEB, { recursive: true, withFileTypes: true }).filter(d => d.isFile()).map(d => join(d.parentPath || d.path, d.name).slice(WEB.length).replaceAll('\\', '/').replace(/^\//, '')));
    const server = createServer(async (req, res) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Referrer-Policy', 'no-referrer');
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('X-Frame-Options', 'DENY');
        res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' blob: data:; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; object-src 'none'; form-action 'self'");
        const send = (status, value) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(value)); };
        try {
            const origin = `http://127.0.0.1:${actualPort}`;
            requireThat(req.headers.host === `127.0.0.1:${actualPort}`, 'HOST', 'Unexpected Host header.', 3);
            if (req.headers.origin)
                requireThat(req.headers.origin === origin, 'ORIGIN', 'Cross-origin requests are denied.', 3);
            const url = new URL(req.url, origin), pathname = url.pathname;
            const cookieName = `nw_inventory_${actualPort}`;
            const cookies = String(req.headers.cookie || '').split(';').map(s => s.trim().split('='));
            const supplied = req.headers.authorization?.startsWith('Bearer ') ? req.headers.authorization.slice(7) : cookies.find(([k]) => k === cookieName)?.[1];
            if (pathname.startsWith('/api/')) {
                requireThat(equal(supplied, token), 'AUTH', 'Open the private start URL from the terminal to connect.', 3);
                if (req.method === 'POST')
                    requireThat(req.headers['x-inventory-request'] === '1', 'CSRF', 'Explicit application request header required.', 3);
                if (pathname === '/api/auth' && req.method === 'POST') {
                    res.setHeader('Set-Cookie', `${cookieName}=${token}; HttpOnly; SameSite=Strict; Path=/`);
                    return send(200, { ok: true, data: { connected: true } });
                }
                if (pathname === '/api/state' && req.method === 'GET')
                    return send(200, { schema: 'inventory.http/v1', ok: true, data: app.state(url.searchParams.get('q') || '') });
                if (pathname === '/api/call' && req.method === 'POST') {
                    requireThat(String(req.headers['content-type'] || '').startsWith('application/json'), 'CONTENT_TYPE', 'JSON content type required.');
                    const parsed = parseJSON(decodeUTF8(await body(req, 64 * 1024 * 1024)), 64 * 1024 * 1024);
                    const data = dispatch(app, parsed);
                    return send(200, { schema: 'inventory.http/v1', ok: true, data });
                }
                const upload = /^\/api\/sessions\/([a-zA-Z0-9_-]+)\/images$/.exec(pathname);
                if (upload && req.method === 'POST') {
                    const bytes = await body(req, 25 * 1024 * 1024);
                    const name = decodeURIComponent(String(req.headers['x-file-name'] || 'photo'));
                    return send(200, { ok: true, data: app.addImage(upload[1], bytes, name, req.headers['x-retain-image'] !== 'false') });
                }
                const image = /^\/api\/images\/(image_[a-f0-9]{64})$/.exec(pathname);
                if (image && req.method === 'GET') {
                    const result = app.imageBytes(image[1]);
                    res.writeHead(200, { 'Content-Type': result.mime, 'Content-Disposition': 'inline' });
                    return res.end(result.bytes);
                }
                throw new InventoryError('ROUTE', 'API route or method not found.', 3);
            }
            requireThat(req.method === 'GET' || req.method === 'HEAD', 'METHOD', 'Method not supported.');
            const name = pathname === '/' ? 'index.html' : decodeURIComponent(pathname.slice(1));
            requireThat(publicFiles.has(name), 'NOT_FOUND', 'Resource not found.', 3);
            const bytes = readFileSync(join(WEB, name));
            res.writeHead(200, { 'Content-Type': MIME[extname(name)] || 'application/octet-stream' });
            res.end(req.method === 'HEAD' ? undefined : bytes);
        }
        catch (error) {
            if (!res.headersSent) {
                const safe = safeError(error);
                send(safe.code === 'AUTH' ? 401 : safe.code === 'ROUTE' || safe.code === 'NOT_FOUND' ? 404 : safe.code === 'HOST' || safe.code === 'ORIGIN' || safe.code === 'CSRF' ? 403 : error.exitCode === 4 ? 409 : error.exitCode === 6 ? 500 : 400, { schema: 'inventory.http/v1', ok: false, error: safe });
            }
            else
                res.end();
        }
    });
    server.requestTimeout = 30000;
    server.headersTimeout = 10000;
    server.maxRequestsPerSocket = 100;
    await new Promise((resolve, reject) => { server.once('error', reject); server.listen(port, '127.0.0.1', resolve); }).catch(e => { app.close(); throw e; });
    actualPort = server.address().port;
    const origin = `http://127.0.0.1:${actualPort}`, url = origin + '/#token=' + token;
    if (readyFile)
        writeFileSync(readyFile, JSON.stringify({ origin, url, token, port: actualPort, pid: process.pid }), { flag: 'wx', mode: 0o600 });
    if (!quiet)
        process.stderr.write(`\nInventory Manager ${demo ? '— SYNTHETIC DEMO ' : ''}\nOpen in Edge: ${url}\nLocal only. Keep this private URL out of shared logs. Stop with Ctrl+C.\n\n`);
    let closed = false;
    const close = () => new Promise(resolve => { if (closed)
        return resolve(); closed = true; server.close(() => { app.close(); resolve(); }); server.closeIdleConnections(); });
    return { server, app, origin, url, token, close };
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
    try {
        const { values } = parseArgs({ options: { data: { type: 'string' }, port: { type: 'string' }, demo: { type: 'boolean' }, 'ready-file': { type: 'string' }, help: { type: 'boolean' } } });
        if (values.help) {
            process.stdout.write('node app/server.mjs [--data ABSOLUTE_PROFILE] [--port 45721] [--demo]\n');
        }
        else {
            const run = await startServer({ data: values.data, port: values.port === undefined ? 45721 : Number(values.port), demo: values.demo === true, readyFile: values['ready-file'] });
            for (const sig of ['SIGINT', 'SIGTERM'])
                process.once(sig, async () => { await run.close(); process.exit(0); });
        }
    }
    catch (error) {
        process.stderr.write(JSON.stringify({ ok: false, error: safeError(error) }) + '\n');
        process.exitCode = error.exitCode || 5;
    }
}
