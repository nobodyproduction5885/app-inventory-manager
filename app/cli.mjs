#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { writeFileSync, existsSync } from 'node:fs';
import { Inventory } from './core.mjs';
import { parseJSON, readJSON, readBounded, writeNewJSON, keys } from './lib/json.mjs';
import { InventoryError, requireThat, safeError } from './lib/errors.mjs';
import { profilePath } from './profile.mjs';
import { observationSchema } from './contracts.mjs';
const HELP = `Inventory Manager 0.1.0 — noninteractive JSON CLI
Usage: node app/cli.mjs [--data ABSOLUTE_PROFILE] COMMAND [options]

init | status | integrity | schema | capabilities
capture create --title TITLE [--location ID] [--donor ID]
capture add --session ID --file IMAGE [--no-retain]
capture list | capture show --session ID
analysis request --session ID [--out FILE] [--prompt-out FILE]
result validate --file JSON | result import --file JSON | result show --result ID
reconcile preview --result ID --file DECISIONS.json [--dry-run] [--hazards-reviewed]
plan preview --file OPERATIONS.json [--dry-run] | plan show --plan ID
plan commit --file PLAN.json --request ID
  OR plan commit --plan ID --digest SHA --epoch EPOCH --revision N --request ID
item search [--query TEXT] | item show --id ID | item history --id ID
adjust preview --id ID --mode delta|set --quantity DECIMAL --reason TEXT [--unit UNIT]
salvage list [--donor ID] | salvage preview --file OPERATIONS.json
snapshot export [--ids ID,ID] [--availability available] [--include-locations] [--include-serials]
activity export --subject ID --consent
backup create --out FILE
restore preview --file BACKUP.json
restore commit --file BACKUP.json --epoch EPOCH --revision N --request ID --confirm
media forget --image ID --confirm
call --file REQUEST.json  (documented application action/payload envelope)

--out FILE writes JSON exclusively; no overwrite. --json is accepted (JSON is the default).
Preview stages a plan but never changes confirmed stock. --dry-run stores no plan.
All mutation commits require a stable request ID and the reviewed expected revision.
Exit codes: 0 success; 2 invalid input; 3 review/precondition; 4 stale/conflict;
5 unavailable I/O; 6 integrity/internal failure. Diagnostics go to stderr.
`;
const OPTIONS = Object.fromEntries(['data', 'title', 'location', 'donor', 'session', 'file', 'out', 'prompt-out', 'result', 'plan', 'digest', 'epoch', 'revision', 'request', 'id', 'query', 'mode', 'quantity', 'reason', 'unit', 'ids', 'availability', 'subject', 'image'].map(n => [n, { type: 'string' }]));
for (const n of ['help', 'json', 'dry-run', 'no-retain', 'confirm', 'consent', 'include-locations', 'include-serials', 'hazards-reviewed'])
    OPTIONS[n] = { type: 'boolean' };
let app, completedData, completedCommand;
try {
    const { values: v, positionals: p } = parseArgs({ options: OPTIONS, allowPositionals: true });
    const command = p.join(' ');
    if (v['dry-run'])
        requireThat(['plan preview', 'salvage preview', 'adjust preview', 'reconcile preview'].includes(command), 'DRY_RUN_UNSUPPORTED', 'Use the documented preview command. This command does not accept --dry-run and was not executed.');
    for (const target of [v.out, v['prompt-out']].filter(Boolean))
        requireThat(!existsSync(target), 'OUTPUT_EXISTS', 'An output path already exists; nothing was executed.', 5);
    if (v.help || !p.length) {
        process.stdout.write(JSON.stringify({ schema: 'inventory.cli/v1', ok: true, command: 'help', data: { usage: HELP } }) + '\n');
    }
    else {
        const unwrap = (value) => value?.schema === 'inventory.cli/v1' && value.ok === true ? value.data : value;
        const file = (max) => { requireThat(v.file, 'FILE_REQUIRED', '--file is required.'); return unwrap(readJSON(v.file, max)); };
        const expected = () => { requireThat(v.epoch !== undefined && v.revision !== undefined, 'REVISION_REQUIRED', '--epoch and --revision are required.'); const revision = Number(v.revision); requireThat(Number.isSafeInteger(revision) && revision >= 0, 'REVISION', 'Invalid revision.'); return { epoch: v.epoch, revision }; };
        const need = (value, name) => { requireThat(value !== undefined, 'REQUIRED', `--${name} is required.`); return value; };
        let data;
        if (command === 'schema')
            data = observationSchema;
        else if (command === 'capabilities')
            data = readJSON(new URL('../REPO-CAPABILITIES.json', import.meta.url));
        else {
            app = new Inventory(profilePath(v.data), { create: command === 'init' });
            switch (command) {
                case 'init':
                    data = { initialized: true, source: app.stamp() };
                    break;
                case 'status':
                    data = app.state(v.query || '');
                    break;
                case 'integrity':
                    data = app.integrity();
                    break;
                case 'capture create':
                    data = app.capture({ title: need(v.title, 'title'), location_id: v.location || null, donor_id: v.donor || null });
                    break;
                case 'capture list':
                    data = app.sessions();
                    break;
                case 'capture show':
                    data = app.session(need(v.session, 'session'));
                    break;
                case 'capture add':
                    data = app.addImage(need(v.session, 'session'), readBounded(need(v.file, 'file'), 25 * 1024 * 1024), v.file.split(/[\\/]/).at(-1), !v['no-retain']);
                    break;
                case 'analysis request':
                    data = app.analysisRequest(need(v.session, 'session'));
                    if (v['prompt-out'])
                        writeFileSync(v['prompt-out'], data.prompt, { flag: 'wx', mode: 0o600 });
                    break;
                case 'result validate': {
                    const result = app.validateResult(file());
                    data = { valid: true, observations: result.data.observations.length, stock_changed: false };
                    break;
                }
                case 'result import':
                    data = app.importResult(file());
                    break;
                case 'result show':
                    data = app.result(need(v.result, 'result'));
                    break;
                case 'reconcile preview':
                    data = app.previewReconcile(need(v.result, 'result'), file(), { dryRun: v['dry-run'] === true, hazardsReviewed: v['hazards-reviewed'] === true });
                    break;
                case 'salvage preview':
                case 'plan preview':
                    data = app.preview(file(), { kind: command.startsWith('salvage') ? 'salvage' : 'adjustment', dryRun: v['dry-run'] === true });
                    break;
                case 'plan show':
                    data = app.plan(need(v.plan, 'plan'));
                    break;
                case 'plan commit': {
                    const plan = v.file ? file() : null;
                    data = app.commit({ plan_id: plan?.id || need(v.plan, 'plan'), digest: plan?.digest || need(v.digest, 'digest'), expected: plan?.expected || expected(), request_id: need(v.request, 'request') });
                    break;
                }
                case 'item search':
                    data = app.items(v.query || '');
                    break;
                case 'item show':
                    data = app.item(need(v.id, 'id'));
                    break;
                case 'item history':
                    data = app.history(need(v.id, 'id'));
                    break;
                case 'adjust preview':
                    data = app.preview([{ type: 'stock.adjust', item_id: need(v.id, 'id'), mode: need(v.mode, 'mode'), quantity: need(v.quantity, 'quantity') === 'unknown' ? null : v.quantity, ...(v.unit ? { unit: v.unit } : {}), reason: need(v.reason, 'reason') }], { dryRun: v['dry-run'] === true });
                    break;
                case 'salvage list':
                    data = app.salvage(v.donor || null);
                    break;
                case 'snapshot export':
                    data = app.stock({ item_ids: v.ids ? v.ids.split(',') : null, availability: v.availability || null, include_locations: v['include-locations'] === true, include_serials: v['include-serials'] === true });
                    break;
                case 'activity export':
                    data = app.activity({ subject: need(v.subject, 'subject'), consent: v.consent === true });
                    break;
                case 'backup create':
                    need(v.out, 'out');
                    data = app.backup();
                    break;
                case 'restore preview':
                    data = app.restorePreview(file(64 * 1024 * 1024));
                    break;
                case 'restore commit':
                    data = app.restore(file(64 * 1024 * 1024), { expected: expected(), request_id: need(v.request, 'request'), confirmed: v.confirm === true });
                    break;
                case 'media forget':
                    data = app.forgetImage(need(v.image, 'image'), { confirm: v.confirm === true });
                    break;
                case 'call': {
                    const { dispatch } = await import('./dispatch.mjs');
                    data = dispatch(app, file(8 * 1024 * 1024));
                    break;
                }
                default: throw new InventoryError('COMMAND', 'Unknown command. Use --help.');
            }
        }
        completedData = data;
        completedCommand = command;
        if (v.out)
            writeNewJSON(v.out, data);
        process.stdout.write(JSON.stringify({ schema: 'inventory.cli/v1', ok: true, command, data }) + '\n');
    }
}
catch (error) {
    const code = error instanceof InventoryError ? error.exitCode : ['ENOENT', 'EACCES', 'EEXIST', 'EPERM'].includes(error?.code) ? 5 : 2;
    const detail = error instanceof InventoryError ? safeError(error) : { code: error?.code || 'CLI_ERROR', message: 'Command or file operation failed; no success is claimed.' };
    process.stdout.write(JSON.stringify({ schema: 'inventory.cli/v1', ok: false, error: detail, ...(completedData !== undefined ? { completed: { command: completedCommand, data: completedData }, warning: 'The application operation completed, but delivery of its output failed. Reuse the original request ID; do not invent a new stock operation.' } : {}) }) + '\n');
    process.stderr.write(`${detail.code}: ${detail.message}\n`);
    process.exitCode = code;
}
finally {
    if (app)
        app.close();
}
