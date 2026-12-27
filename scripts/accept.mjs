/** Actual installed Edge/Chromium + real local server; zero test-library dependencies.
 * Uses an isolated temporary browser profile and synthetic data only. Never edits policies.
 */
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, existsSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, basename } from 'node:path';
import { parseArgs } from 'node:util';
import { once } from 'node:events';
import { startServer } from '../app/server.mjs';
import { ROOT, sourceIdentity } from './common.mjs';
const { values } = parseArgs({ options: { browser: { type: 'string' }, out: { type: 'string' }, 'container-no-sandbox': { type: 'boolean' }, headed: { type: 'boolean' } } });
const output = resolve(values.out || join(ROOT, '.artifacts', 'browser-' + Date.now()));
if (existsSync(output))
    throw Error('Use a new evidence directory.');
mkdirSync(output, { recursive: true });
const candidates = process.platform === 'win32' ? [join(process.env['PROGRAMFILES(X86)'] || 'C:\\Program Files (x86)', 'Microsoft', 'Edge', 'Application', 'msedge.exe'), join(process.env.PROGRAMFILES || 'C:\\Program Files', 'Microsoft', 'Edge', 'Application', 'msedge.exe')] : ['/usr/bin/microsoft-edge', '/usr/bin/microsoft-edge-stable'];
const executable = values.browser || process.env.INVENTORY_BROWSER || candidates.find(existsSync);
const report = { schema: 'inventory.browser-acceptance/v1', status: 'NOT_RUN', source: sourceIdentity().digest, node: process.version, platform: process.platform, browser: null, checks: [], cleanup: 'NOT_RUN', windows_edge: 'NOT_RUN', limitations: ['Synthetic model output; no recognition-accuracy claim.', 'Browser source execution is not native installer/camera acceptance.'] };
const delay = ms => new Promise(r => setTimeout(r, ms));
let browser, server, cdp, temp, stderr = '', exitObserved = false;
class CDP {
    constructor(ws) { this.ws = ws; this.seq = 0; this.pending = new Map(); this.errors = []; ws.addEventListener('message', event => { const m = JSON.parse(String(event.data)); if (m.id) {
        const p = this.pending.get(m.id);
        if (p) {
            clearTimeout(p.timer);
            this.pending.delete(m.id);
            m.error ? p.reject(Error(m.error.message)) : p.resolve(m.result);
        }
    }
    else if (m.method === 'Runtime.exceptionThrown')
        this.errors.push(m.params.exceptionDetails.text); }); }
    static async connect(url) { const ws = new WebSocket(url); await new Promise((resolve, reject) => { const timer = setTimeout(() => reject(Error('CDP connection timeout')), 10000); ws.addEventListener('open', () => { clearTimeout(timer); resolve(); }, { once: true }); ws.addEventListener('error', () => { clearTimeout(timer); reject(Error('CDP connection failed')); }, { once: true }); }); return new CDP(ws); }
    send(method, params = {}) { const id = ++this.seq; return new Promise((resolve, reject) => { const timer = setTimeout(() => { this.pending.delete(id); reject(Error('CDP timeout: ' + method)); }, 15000); this.pending.set(id, { resolve, reject, timer }); this.ws.send(JSON.stringify({ id, method, params })); }); }
    async eval(expression) { const r = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails)
        throw Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; }
    close() { for (const p of this.pending.values()) {
        clearTimeout(p.timer);
        p.reject(Error('CDP closed'));
    } this.pending.clear(); this.ws.close(); }
}
async function waitFor(fn, label, timeout = 10000) { const end = Date.now() + timeout; while (Date.now() < end) {
    if (await fn())
        return;
    await delay(75);
} throw Error('Timed out: ' + label); }
async function click(label, scope = 'document') { await cdp.eval(`(()=>{const parent=${scope};const b=[...parent.querySelectorAll('button')].find(b=>b.textContent.trim()===${JSON.stringify(label)}||b.getAttribute('aria-label')===${JSON.stringify(label)});if(!b||b.disabled)throw Error('Button unavailable: '+${JSON.stringify(label)});b.click();return true;})()`); await delay(100); }
async function fill(label, value) { await cdp.eval(`(()=>{const el=document.querySelector('[aria-label='+${JSON.stringify(JSON.stringify(label))}+']')||[...document.querySelectorAll('label')].find(l=>l.querySelector('.field-label')?.textContent===${JSON.stringify(label)})?.querySelector('input,textarea,select');if(!el)throw Error('Input unavailable: '+${JSON.stringify(label)});el.value=${JSON.stringify(value)};el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));return true;})()`); }
async function approval() { await waitFor(() => cdp.eval("!!document.querySelector('dialog .plan-line')"), 'review plan'); await cdp.eval("document.querySelector('dialog input[type=checkbox]').checked=true"); await click('Commit reviewed changes'); await waitFor(() => cdp.eval("!document.querySelector('dialog')"), 'commit receipt'); }
async function screenshot(name) { const shot = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true }); writeFileSync(join(output, name + '.png'), Buffer.from(shot.data, 'base64')); }
function check(name, truth) { if (!truth)
    throw Error('Acceptance assertion: ' + name); report.checks.push({ name, status: 'PASS' }); }
async function upload(file) { const doc = await cdp.send('DOM.getDocument'); const n = await cdp.send('DOM.querySelector', { nodeId: doc.root.nodeId, selector: 'input[aria-label="Select photographs"]' }); if (!n.nodeId)
    throw Error('Photo selector unavailable'); await cdp.send('DOM.setFileInputFiles', { nodeId: n.nodeId, files: [file] }); await delay(200); }
function fixture(request, image, resultId = 'fixture-1') { return { schema: 'inventory.observations/v1', request_id: request.id, result_id: resultId, observations: [{ local_id: 'object-1', sources: [{ image_id: image.id, region: [.1, .1, .7, .7] }], kind: 'object', candidate: { name: 'Acceptance board' }, markings: ['SYNTHETIC FIXTURE'], suggested_tags: ['Electronics'], quantity: { basis: 'exact', amount: '1', unit: 'each' }, uncertainty: ['Exact model unconfirmed'] }], coverage_notes: ['Synthetic fixture; not a live model evaluation.'] }; }
try {
    if (!executable || !existsSync(executable)) {
        report.status = 'BLOCKED';
        throw Error('An existing Edge executable was not found. Supply --browser ABSOLUTE_PATH. Nothing was installed.');
    }
    temp = mkdtempSync(join(tmpdir(), 'inventory-browser-'));
    server = await startServer({ data: join(temp, 'data'), port: 0, quiet: true });
    const profile = join(temp, 'browser');
    mkdirSync(profile);
    mkdirSync(join(temp, 'downloads'));
    const args = [...(values.headed ? [] : ['--headless=new']), '--remote-debugging-port=0', '--user-data-dir=' + profile, '--no-first-run', '--no-default-browser-check', '--disable-background-networking', ...(values['container-no-sandbox'] ? ['--no-sandbox'] : []), 'about:blank'];
    if (values['container-no-sandbox'] && process.platform !== 'linux')
        throw Error('Container sandbox flag is Linux-only and never an owner-host default.');
    browser = spawn(executable, args, { stdio: ['ignore', 'ignore', 'pipe'] });
    browser.stderr.on('data', b => { stderr = (stderr + b.toString()).slice(-16384); });
    browser.once('exit', () => { exitObserved = true; });
    browser.once('error', e => { stderr += '\nBrowser launch failed: ' + e.code; exitObserved = true; });
    await waitFor(() => existsSync(join(profile, 'DevToolsActivePort')) || exitObserved, 'browser startup');
    if (exitObserved)
        throw Error('Browser exited during startup.');
    const port = readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0];
    const target = await fetch('http://127.0.0.1:' + port + '/json/new?about:blank', { method: 'PUT' }).then(r => r.json());
    cdp = await CDP.connect(target.webSocketDebuggerUrl);
    await cdp.send('Runtime.enable');
    await cdp.send('Page.enable');
    await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: join(temp, 'downloads'), eventsEnabled: true });
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
    const version = await cdp.send('Browser.getVersion');
    report.browser = { product: version.product, user_agent: version.userAgent, executable_name: basename(executable) };
    const nav = await cdp.send('Page.navigate', { url: server.url });
    if (nav.errorText) {
        report.status = nav.errorText.includes('BLOCKED_BY_ADMINISTRATOR') ? 'BLOCKED' : 'FAIL';
        throw Error('Browser navigation: ' + nav.errorText + '; policies are not changed.');
    }
    await waitFor(() => cdp.eval("!!document.querySelector('.nav')"), 'application startup');
    check('real browser connected to local application', true);
    await screenshot('empty');
    await click('Capture photos');
    await click('Create your first session');
    await fill('Session name', 'Automated representative capture');
    await click('Create session');
    await waitFor(() => server.app.sessions().length === 1, 'session persisted');
    await waitFor(() => cdp.eval("!!document.querySelector('input[type=file]')"), 'photo input');
    const session = server.app.sessions()[0];
    await upload(join(ROOT, 'examples', 'fixture-a.png'));
    await waitFor(() => server.app.session(session.id).images.length === 1, 'photo persistence');
    await click('Prepare analysis request');
    await waitFor(() => server.app.session(session.id).requests.length === 1, 'request persistence');
    const request = server.app.session(session.id).requests[0], image = server.app.session(session.id).images[0];
    const first = fixture(request, image);
    await fill('Analysis result JSON', JSON.stringify(first));
    await click('Validate & stage for review');
    await waitFor(() => cdp.eval("!!document.querySelector('.review-row')"), 'staged review');
    await screenshot('review');
    await click('Preview selected changes');
    await approval();
    check('first photo/JSON commits one individual through GUI', server.app.items().length === 1);
    const firstId = server.app.items()[0].id;
    await click('Back to capture');
    await upload(join(ROOT, 'examples', 'fixture-a.png'));
    await fill('Analysis result JSON', JSON.stringify(first));
    await click('Validate & stage for review');
    await delay(100);
    check('duplicate photo and JSON keep stock unchanged', server.app.items().length === 1 && server.app.session(session.id).images.length === 1);
    await click('Back to capture');
    await upload(join(ROOT, 'examples', 'fixture-b.png'));
    await click('Prepare analysis request');
    await waitFor(() => server.app.session(session.id).requests.length === 2, 'new request');
    const secondRequest = server.app.session(session.id).requests[0], secondImage = server.app.session(session.id).images.find(i => i.id !== image.id), second = fixture(secondRequest, secondImage, 'fixture-view-2');
    await fill('Analysis result JSON', JSON.stringify(second));
    await click('Validate & stage for review');
    await fill('Decision for Acceptance board', 'match:' + firstId);
    await click('Preview selected changes');
    await approval();
    check('another view enriches rather than increments', server.app.items().length === 1 && server.app.history(firstId).observations.length === 2);
    await click('Back to capture');
    const third = { ...second, result_id: 'fixture-distinct-3', observations: [{ ...second.observations[0], local_id: 'object-2', sources: [{ image_id: secondImage.id, region: [.8, .1, .15, .7] }], uncertainty: ['Owner confirms this is a genuinely different physical board'] }] };
    await fill('Analysis result JSON', JSON.stringify(third));
    await click('Validate & stage for review');
    await fill('Decision for Acceptance board', 'new_individual');
    await cdp.eval("document.querySelector('.review-row input[type=checkbox]:not([aria-label])').checked=true");
    await click('Preview selected changes');
    await approval();
    check('second identical object remains separate', server.app.items().length === 2);
    // Donor and candidate/recovery use normal UI operations, not direct database mutation.
    await click('Inventory', 'document.querySelector(\'nav\')');
    await click('Add an item');
    await fill('Name', 'Acceptance donor');
    await click('Preview changes');
    await approval();
    const donor = server.app.items().find(i => i.name === 'Acceptance donor');
    await click('Salvage', 'document.querySelector(\'nav\')');
    await fill('Select salvage donor', donor.id);
    await click('Add a possible part');
    await fill('Possible part', 'Recovered fan');
    await fill('Basis & uncertainty', 'Synthetic model-specific possibility; not available stock');
    await click('Preview candidate');
    await approval();
    check('candidate does not create stock', server.app.items().length === 3);
    await click('Record recovery');
    await fill('Recovery observations', 'Synthetic physically recovered fan; no teardown performed');
    await cdp.eval("document.querySelector('dialog input[type=checkbox]').checked=true");
    await click('Preview recovery');
    await approval();
    check('reviewed recovery creates exactly one unavailable part', server.app.items().length === 4 && server.app.items().find(i => i.name === 'Recovered fan').availability === 'unavailable');
    await screenshot('salvage');
    await click('Record test / condition');
    await fill('Your recorded test or inspection', 'Synthetic acceptance fixture test claim');
    await cdp.eval("document.querySelector('dialog input[type=checkbox]').checked=true");
    await click('Preview changes');
    await approval();
    check('test records availability separately', server.app.items().find(i => i.name === 'Recovered fan').availability === 'available');
    await click('Exports & connections', 'document.querySelector(\'nav\')');
    await click('Export stock');
    await click('Create JSON export');
    await waitFor(() => existsSync(join(temp, 'downloads', 'inventory-stock-v1.json')), 'stock export download');
    const downloaded = JSON.parse(readFileSync(join(temp, 'downloads', 'inventory-stock-v1.json'), 'utf8'));
    check('GUI stock download contains a versioned source snapshot', downloaded.schema === 'inventory.stock/v1' && downloaded.items.length === 4 && server.app.items().length === 4);
    await click('Export activities');
    await fill('Subject / profile reference', 'acceptance-subject');
    await cdp.eval("document.querySelector('dialog input[type=checkbox]').checked=true");
    await click('Export activity JSON');
    await waitFor(() => existsSync(join(temp, 'downloads', 'inventory-activity-v1.json')), 'activity export download');
    check('reviewed activity references available without XP', server.app.activity({ subject: 'acceptance-subject', consent: true }).activities.length > 0);
    await click('Settings', 'document.querySelector(\'nav\')');
    await click('Run integrity check');
    await waitFor(() => cdp.eval("!!document.querySelector('dialog pre')"), 'integrity dialog');
    check('GUI integrity result', server.app.integrity().status === 'PASS');
    await click('Close dialog');
    await screenshot('settings');
    await click('Inventory', 'document.querySelector(\'nav\')');
    await screenshot('inventory');
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
    check('mobile has no document overflow', await cdp.eval('document.documentElement.scrollWidth<=innerWidth'));
    await screenshot('mobile');
    check('no page exceptions', cdp.errors.length === 0);
    report.status = 'PASS';
    report.windows_edge = process.platform === 'win32' && basename(executable).toLowerCase() === 'msedge.exe' ? 'PASS' : 'NOT_RUN';
}
catch (error) {
    if (report.status === 'NOT_RUN')
        report.status = /browser.*(startup|exited|not found)/i.test(error.message) ? 'BLOCKED' : 'FAIL';
    report.error = String(error.message).replaceAll(server?.token || '__none__', '[private-token]');
}
finally {
    if (cdp) {
        try {
            await cdp.send('Browser.close');
        }
        catch { }
        cdp.close();
    }
    if (browser && !exitObserved) {
        await Promise.race([once(browser, 'exit'), delay(3000)]).catch(() => { });
        if (!exitObserved) {
            browser.kill();
            await Promise.race([once(browser, 'exit'), delay(3000)]).catch(() => { });
        }
    }
    if (server)
        await server.close();
    report.cleanup = (!browser || exitObserved) ? 'PASS' : 'UNKNOWN';
    if (temp && report.cleanup === 'PASS') {
        try {
            rmSync(temp, { recursive: true, maxRetries: 4, retryDelay: 200 });
        }
        catch {
            report.cleanup = 'UNKNOWN';
        }
    }
    if (report.cleanup !== 'PASS' && report.status === 'PASS')
        report.status = 'FAIL';
    report.source_unchanged = report.source === sourceIdentity().digest;
    if (!report.source_unchanged)
        report.status = 'FAIL';
    writeFileSync(join(output, 'acceptance.json'), JSON.stringify(report, null, 2) + '\n');
    writeFileSync(join(output, 'browser-stderr.txt'), stderr.replaceAll(server?.token || '__none__', '[private-token]'));
    console.log(JSON.stringify(report, null, 2));
    process.exitCode = report.status === 'PASS' ? 0 : report.status === 'BLOCKED' ? 2 : 1;
}
