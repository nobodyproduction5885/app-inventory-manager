import { h, icon, button, badge, toast, dialog, pretty, details, input, empty } from './dom.mjs';
import { inventoryView, editItem } from './inventory.mjs';
import { captureView, reviewView } from './capture.mjs';
import { salvageView } from './salvage.mjs';
import { connectionsView, settingsView } from './settings.mjs';
const root = document.querySelector('#app');
const labels = { inventory: 'Inventory', capture: 'Capture', review: 'Review', salvage: 'Salvage', connections: 'Exports & connections', settings: 'Settings' };
let theme = 'light';
try {
    theme = localStorage.getItem('inventory.theme') || 'light';
}
catch { }
document.documentElement.dataset.theme = theme;
async function request(path, options = {}) { const r = await fetch(path, { ...options, headers: { 'X-Inventory-Request': '1', ...options.headers } }); const data = await r.json(); if (!r.ok || !data.ok) {
    const e = new Error(data.error?.message || 'Request failed.');
    e.code = data.error?.code;
    e.details = data.error?.details;
    throw e;
} return data.data; }
const ctx = { state: null, view: 'inventory', sessionId: null, resultId: null, query: '', filter: 'all', donorId: null,
    async call(action, payload = {}) { return request('/api/call', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, payload }) }); },
    async refresh() { ctx.state = await request('/api/state'); await render(); },
    async navigate(view) { ctx.view = view; await render(); },
    async run(fn) { try {
        return await fn();
    }
    catch (e) {
        toast((e.code ? e.code + ': ' : '') + e.message, true);
        return null;
    } },
    async previewOps(operations, kind = 'adjustment', after = null) { const plan = await ctx.call('plan.operations', { operations, kind }); showPlan(plan, after); },
    showPlan,
    async upload(sessionId, file, retain) { return request('/api/sessions/' + encodeURIComponent(sessionId) + '/images', { method: 'POST', headers: { 'Content-Type': 'application/octet-stream', 'X-File-Name': encodeURIComponent(file.name), 'X-Retain-Image': String(retain) }, body: await file.arrayBuffer() }); },
};
function describe(change) { if (change.item)
    return `${change.item.name} · ${change.item.quantity ?? 'unknown'} ${change.item.unit}`; if (change.recovered)
    return `${change.recovered.length} recovered record(s) from donor`; if (change.action)
    return `${change.action.replaceAll('_', ' ')} · observation ${change.observation_id.slice(-8)}`; return (change.id || change.candidate_id || change.item_id || change.source_id || change.type).toString(); }
function showPlan(plan, after = null) {
    const approval = input('', { type: 'checkbox' });
    const errors = h('div', {});
    const commit = button('Commit reviewed changes', async () => {
        if (!approval.checked) {
            errors.replaceChildren(h('p', { class: 'inline-error' }, 'Check the review confirmation before committing.'));
            return;
        }
        commit.disabled = true;
        try {
            const receipt = await ctx.call('plan.commit', { plan_id: plan.id, digest: plan.digest, request_id: plan.request_id, expected: plan.expected });
            d.close();
            toast(`Committed once · revision ${receipt.source.revision}${receipt.replayed ? ' (existing receipt)' : ''}`);
            await ctx.refresh();
            if (after)
                await after(receipt);
        }
        catch (e) {
            errors.replaceChildren(h('p', { class: 'inline-error' }, e.message));
            commit.disabled = false;
        }
    }, { variant: 'primary', name: 'check' });
    plan.request_id ??= 'ui_' + crypto.randomUUID();
    const d = dialog('Review changes', h('p', { class: 'subtle' }, 'Nothing has changed in confirmed inventory yet. This batch commits atomically against the revision you reviewed.'), h('div', { class: 'actions' }, badge(`${plan.operations.length} operation(s)`), badge('Revision ' + plan.expected.revision, 'blue')), h('div', {}, plan.preview.map(c => h('div', { class: 'plan-line' }, h('strong', {}, c.type), h('span', {}, describe(c))))), details('Inspect exact operations', plan.operations), h('label', { class: 'checkline' }, approval, 'I reviewed these identities, quantities and states. New physical records are not extra photographs of existing objects.'), errors, h('div', { class: 'form-actions' }, button('Cancel', () => d.close()), commit));
}
async function render() {
    if (!ctx.state)
        return;
    const nav = h('nav', { class: 'nav', 'aria-label': 'Primary navigation' });
    for (const [view, label] of Object.entries(labels))
        nav.append(button(label, () => ctx.run(() => ctx.navigate(view)), { variant: ctx.view === view ? 'active' : '', name: { inventory: 'box', capture: 'camera', review: 'review', salvage: 'salvage', connections: 'export', settings: 'settings' }[view], ...(ctx.view === view ? { 'aria-current': 'page' } : {}) }));
    if (ctx.state.stats.pending) {
        const reviewButton = nav.children[2];
        reviewButton.append(h('span', { class: 'count' }, ctx.state.stats.pending));
    }
    const main = h('main', { class: 'main', id: 'main' }), content = h('div', { class: 'content' });
    const shell = h('div', { class: 'shell' }, h('aside', { class: 'sidebar' }, h('div', { class: 'brand' }, h('div', { class: 'brand-icon' }, icon('box', 25)), h('div', {}, h('strong', {}, 'Inventory Manager'), h('small', {}, 'NOBODYWORLD'))), nav, h('div', { class: 'sidebar-bottom' }, h('span', {}, h('span', { class: 'local-dot' }), 'Local workspace'), h('small', {}, 'Private by default. Yours to keep.'), h('small', {}, 'Version 0.1.0'))), main);
    main.append(h('header', { class: 'topbar' }, h('span', {}, 'Workspace', h('span', { class: 'subtle' }, '  /  '), h('strong', {}, labels[ctx.view])), h('div', { class: 'topbar-right' }, h('span', {}, 'Saved locally · revision ' + ctx.state.source.revision), button('Appearance', () => { theme = theme === 'light' ? 'dark' : 'light'; document.documentElement.dataset.theme = theme; try {
        localStorage.setItem('inventory.theme', theme);
    }
    catch { } }, { variant: 'icon-only', name: 'sun', 'aria-label': 'Toggle light or dark appearance' }))));
    if (ctx.state.source.demo)
        main.append(h('div', { class: 'demo-banner' }, 'SYNTHETIC DEMO WORKSPACE · These example records are not your real possessions.'));
    main.append(content);
    root.replaceChildren(shell);
    const views = { inventory: inventoryView, capture: captureView, review: reviewView, salvage: salvageView, connections: connectionsView, settings: settingsView };
    try {
        await views[ctx.view](ctx, content);
    }
    catch (e) {
        content.replaceChildren(empty('Unable to load this view', e.message, button('Retry', () => ctx.run(() => ctx.refresh()), { variant: 'primary' })));
    }
}
async function start() {
    try {
        const fragment = new URLSearchParams(location.hash.slice(1)), token = fragment.get('token');
        if (token) {
            history.replaceState(null, '', location.pathname);
            await request('/api/auth', { method: 'POST', headers: { Authorization: 'Bearer ' + token } });
        }
        await ctx.refresh();
    }
    catch (e) {
        root.replaceChildren(h('main', { class: 'connecting' }, h('div', { class: 'brand-icon' }, icon('box', 27)), h('h1', {}, 'Your local inventory workspace'), h('p', {}, e.message), h('p', {}, 'Start Inventory Manager, then open the private URL printed in its terminal. The app does not need a cloud account or an API key.'), button('Retry connection', () => start(), { variant: 'primary' })));
    }
}
await start();
