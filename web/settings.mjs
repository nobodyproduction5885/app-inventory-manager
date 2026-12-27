import { h, icon, button, badge, field, input, select, dialog, details, download, toast, pretty } from './dom.mjs';
import { pageHeading } from './inventory.mjs';
export function connectionsView(ctx, host) {
    host.append(pageHeading('Useful elsewhere. Owned here.', 'Export selected facts with stable references, source revisions and explicit coverage.'));
    const stockOptions = h('div', { class: 'section-stack' }), avail = select([['', 'All canonical records'], ['available', 'Ready-to-use records only'], ['unknown', 'Unknown availability only']], ''), locations = input('', { type: 'checkbox' }), serials = input('', { type: 'checkbox' });
    function stockExport() { const d = dialog('Export a stock snapshot', h('p', { class: 'subtle' }, 'A snapshot is an as-of projection, not a live connection. Partial omissions are unknown, never zero.'), field('Declared scope', avail), h('label', { class: 'checkline' }, locations, 'Include location IDs (private; omitted by default).'), h('label', { class: 'checkline' }, serials, 'Include serial numbers (private; omitted by default).'), button('Create JSON export', () => ctx.run(async () => { const data = await ctx.call('snapshot.export', { availability: avail.value || null, include_locations: locations.checked, include_serials: serials.checked }); download('inventory-stock-v1.json', data); d.close(); toast('Stock snapshot exported. No inventory was changed.'); }), { variant: 'primary', name: 'download' })); }
    function activityExport() { const subject = input('', { required: true, placeholder: 'A subject ID you intentionally choose' }), consent = input('', { type: 'checkbox' }), error = h('div', {}); const d = dialog('Export reviewed activity references', field('Subject / profile reference', subject), h('label', { class: 'checkline' }, consent, 'I consent to exporting these activity facts for this subject.'), h('p', { class: 'notice' }, 'Identification, testing and recovery references are facts—not competence assessments, XP or achievement awards. Raw photos and test notes are omitted.'), error, button('Export activity JSON', async () => { try {
        const data = await ctx.call('activity.export', { subject: subject.value, consent: consent.checked });
        download('inventory-activity-v1.json', data);
        d.close();
    }
    catch (e) {
        error.replaceChildren(h('p', { class: 'inline-error' }, e.message));
    } }, { variant: 'primary', name: 'download' })); }
    const panel = h('section', { class: 'panel' }, h('div', { class: 'connection' }, h('div', { class: 'connection-icon' }, icon('box', 24)), h('div', {}, h('h2', {}, 'Electronic Recipes'), h('p', {}, 'Evaluate recipes against confirmed stock. The consumer may retain an as-of snapshot but cannot edit this database or consume stock silently.'), h('br'), badge('File contract · no live integration', 'blue')), h('div', { class: 'actions' }, button('Export stock', stockExport, { variant: 'primary', name: 'export' }))), h('div', { class: 'connection' }, h('div', { class: 'connection-icon' }, icon('check', 24)), h('div', {}, h('h2', {}, 'Skill Progression'), h('p', {}, 'Share consent-scoped activity references. Personal progression and reward decisions remain with that application; owning equipment does not prove competence.'), h('br'), badge('Optional · no XP awarded here')), h('div', { class: 'actions' }, button('Export activities', activityExport, { name: 'export' }))), h('div', { class: 'connection' }, h('div', { class: 'connection-icon' }, icon('folder', 24)), h('div', {}, h('h2', {}, 'Other inventory-backed workflows'), h('p', {}, 'Workshop materials, maintenance spares and food ingredients can use the same physical-resource concepts. No sibling services or future applications are required.'), h('br'), badge('Read-only JSON · producer-owned truth')), h('div', { class: 'actions' }, button('Export stock', stockExport))));
    host.append(panel, h('div', { class: 'hint' }, icon('shield'), h('p', {}, h('strong', {}, 'Private by default. '), 'Normal exports omit raw photographs, machine paths, private notes, exact locations and serial numbers. Shared tags are classification labels—not specifications, permission or ownership proof.')));
}
export function settingsView(ctx, host) {
    host.append(pageHeading('A workspace you can inspect.', 'Keep your records portable, recoverable and independent of cloud services.'));
    const grid = h('div', { class: 'settings-grid' });
    host.append(grid);
    grid.append(card('Backup & recovery', 'Back up structured records, observation history, receipts and plans. Photos are optional evidence and are not included in the JSON backup.', button('Save a private backup', () => ctx.run(async () => { download('inventory-private-backup-' + new Date().toISOString().slice(0, 10) + '.json', await ctx.call('backup.create')); toast('Private structured backup saved; photo bytes are excluded.'); }), { variant: 'primary', name: 'download' }), button('Restore a backup', () => restore(ctx), { name: 'clock' })));
    grid.append(card('Integrity & identity', 'Check SQLite integrity, references, exact quantities, identity relationships and retained-image hashes.', button('Run integrity check', () => ctx.run(async () => { const r = await ctx.call('integrity.check'); dialog('Integrity check', badge(r.status, 'green'), pretty(r)); })), details('Dataset identity', ctx.state.source)));
    grid.append(card('Locations & containers', 'Locations help organize and reconcile observations. Moving an item never means acquiring a new possession.', button('Add location', () => addLocation(ctx), { name: 'plus' }), h('ul', { class: 'plain-list' }, ctx.state.locations.map(l => h('li', {}, l.name)))));
    grid.append(card('Product / type descriptions', 'A product type describes a class of thing; it never replaces the identity of a physical possession or stock lot.', button('Add product type', () => addType(ctx), { name: 'plus' }), h('ul', { class: 'plain-list' }, ctx.state.types.map(t => h('li', {}, t.name)))));
    grid.append(card('Schemas & interoperability', 'Use the documented noninteractive CLI or versioned JSON. No account, paid vision API, custom model or compulsory label printer is needed.', button('Save observation schema', () => ctx.run(async () => download('inventory-observations-v1.schema.json', await ctx.call('schema.get'))), { name: 'download' }), button('Structured operation preview', () => operationEditor(ctx)), h('p', { class: 'notice' }, 'CLI: node app/cli.mjs --help')));
    grid.append(card('Authority & data safety', 'Inventory Manager owns physical identity and stock. Hardware Keeper owns fleet telemetry; Org Standards owns shared meanings. Proposed shared catalogs are not silently adopted.', h('p', {}, 'Application data is outside the source folder in your local profile. Stop the server before moving a profile. Never put the live SQLite database in a network share or cloud-synchronized folder.'), h('p', {}, 'The default launcher creates an empty real workspace. The --demo launcher uses a separate, explicitly synthetic profile.')));
}
function card(title, description, ...children) { return h('section', { class: 'panel' }, h('div', { class: 'panel-body' }, h('h3', {}, title), h('p', { class: 'subtle' }, description), ...children)); }
function simpleForm(ctx, title, fields, make) { const error = h('div', {}); const d = dialog(title, h('form', { onSubmit: async (e) => { e.preventDefault(); try {
        const plan = await ctx.call('plan.operations', { operations: [make()] });
        d.close();
        ctx.showPlan(plan);
    }
    catch (err) {
        error.replaceChildren(h('p', { class: 'inline-error' }, err.message));
    } } }, h('div', { class: 'section-stack' }, fields), error, h('div', { class: 'form-actions' }, h('button', { type: 'submit', class: 'button primary' }, 'Preview changes')))); }
function addLocation(ctx) { const name = input('', { required: true }), parent = select([['', 'No parent location'], ...ctx.state.locations.map(l => [l.id, l.name])], ''); simpleForm(ctx, 'Add a location', [field('Location name', name), field('Parent container / location', parent)], () => ({ type: 'location.create', name: name.value, parent_id: parent.value || null })); }
function addType(ctx) { const name = input('', { required: true }), manufacturer = input(''), model = input(''); simpleForm(ctx, 'Add a product type', [field('Type name', name), field('Manufacturer (optional)', manufacturer), field('Model (optional)', model)], () => ({ type: 'type.create', name: name.value, manufacturer: manufacturer.value, model: model.value })); }
function operationEditor(ctx) { const raw = h('textarea', { class: 'prompt', rows: 10, 'aria-label': 'Structured operation JSON' }, '[\n  {"type":"location.create", "name":"Workshop"}\n]'), error = h('div', {}); const d = dialog('Structured operation preview', h('p', { class: 'subtle' }, 'Advanced local workflow. This accepts only documented application operations, not scripts, SQL or executable instructions. All changes still require plan review and commit.'), raw, error, button('Validate & preview', async () => { try {
    const plan = await ctx.call('plan.raw', { json: raw.value });
    d.close();
    ctx.showPlan(plan);
}
catch (e) {
    error.replaceChildren(h('p', { class: 'inline-error' }, e.message));
} }, { variant: 'primary' })); }
function restore(ctx) {
    const picker = input('', { type: 'file', accept: '.json,application/json', 'aria-label': 'Choose backup JSON' }), status = h('div', {}), confirm = input('', { type: 'checkbox' });
    let raw = null, preview = null;
    const request = 'restore_' + crypto.randomUUID();
    const commit = button('Restore reviewed backup', async () => { if (!confirm.checked || !preview) {
        status.append(h('p', { class: 'inline-error' }, 'Validate the backup and confirm replacement first.'));
        return;
    } commit.disabled = true; try {
        const receipt = await ctx.call('restore.commit', { backup: raw, expected: preview.current, request_id: request, confirmed: true });
        d.close();
        ctx.sessionId = null;
        ctx.resultId = null;
        toast('Restore committed. Predecessor backup retained; old plans are stale.');
        await ctx.refresh();
    }
    catch (e) {
        status.append(h('p', { class: 'inline-error' }, e.message));
        commit.disabled = false;
    } }, { variant: 'danger' });
    picker.addEventListener('change', async () => { try {
        const f = picker.files[0];
        if (!f)
            return;
        if (f.size > 64 * 1024 * 1024)
            throw new Error('Backup exceeds 64 MiB.');
        raw = await f.text();
        preview = await ctx.call('restore.preview', { backup: raw });
        status.replaceChildren(pretty(preview));
    }
    catch (e) {
        preview = null;
        status.replaceChildren(h('p', { class: 'inline-error' }, e.message));
    } });
    const d = dialog('Restore a private backup', h('p', {}, 'This replaces the current structured records. A predecessor backup is saved first. Optional photo bytes are not restored from JSON.'), picker, status, h('label', { class: 'checkline' }, confirm, 'I reviewed the backup identity and counts and approve replacing this profile.'), h('div', { class: 'form-actions' }, button('Cancel', () => d.close()), commit));
}
