import { observationSchema } from './contracts.mjs';
import { keys, parseJSON } from './lib/json.mjs';
import { InventoryError } from './lib/errors.mjs';
export const ACTIONS = Object.freeze({
    'schema.get': () => observationSchema,
    'plan.raw': (a, p) => a.preview(parseJSON(p.json), { kind: 'structured-operations', dryRun: p.dry_run === true }),
    'capture.create': (a, p) => a.capture(p),
    'session.get': (a, p) => a.session(p.session_id),
    'analysis.request': (a, p) => a.analysisRequest(p.session_id),
    'result.validate': (a, p) => { const r = a.validateResult(p.result); return { valid: true, observations: r.data.observations.length, request_id: r.data.request_id, stock_changed: false }; },
    'result.import': (a, p) => a.importResult(p.result),
    'result.get': (a, p) => a.result(p.result_id),
    'plan.reconcile': (a, p) => a.previewReconcile(p.result_id, p.decisions, { dryRun: p.dry_run === true, hazardsReviewed: p.hazards_reviewed === true }),
    'plan.operations': (a, p) => a.preview(p.operations, { kind: p.kind || 'adjustment', dryRun: p.dry_run === true }),
    'plan.get': (a, p) => a.plan(p.plan_id),
    'plan.commit': (a, p) => a.commit(p),
    'item.get': (a, p) => a.item(p.item_id),
    'item.history': (a, p) => a.history(p.item_id),
    'salvage.list': (a, p) => a.salvage(p.donor_id || null),
    'snapshot.export': (a, p) => a.stock(p),
    'activity.export': (a, p) => a.activity(p),
    'backup.create': (a) => a.backup(),
    'restore.preview': (a, p) => a.restorePreview(p.backup),
    'restore.commit': (a, p) => a.restore(p.backup, { expected: p.expected, request_id: p.request_id, confirmed: p.confirmed }),
    'integrity.check': (a) => a.integrity(),
    'source.forget': (a, p) => a.forgetImage(p.image_id, { confirm: p.confirm === true }),
});
export function dispatch(app, request) { keys(request, ['action', 'payload'], ['action']); if (!Object.hasOwn(ACTIONS, request.action))
    throw new InventoryError('ACTION_UNSUPPORTED', 'Unknown action.'); return ACTIONS[request.action](app, request.payload || {}); }
