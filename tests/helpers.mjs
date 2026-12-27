import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Inventory } from '../app/core.mjs';
export const png = () => readFileSync(new URL('../examples/fixture-a.png', import.meta.url));
export const png2 = () => readFileSync(new URL('../examples/fixture-b.png', import.meta.url));
export function workspace(t) { const dir = mkdtempSync(join(tmpdir(), 'inventory-test-')); const app = new Inventory(dir); t.after(() => { try {
    app.close();
}
catch { } rmSync(dir, { recursive: true, force: true }); }); return { app, dir }; }
export function commit(app, ops, request = 'r_' + crypto.randomUUID()) { const plan = app.preview(ops); return app.commit({ plan_id: plan.id, digest: plan.digest, request_id: request, expected: plan.expected }); }
export function createItem(app, overrides = {}) { const item = { kind: 'individual', name: 'Board', ...overrides }; return commit(app, [{ type: 'item.create', item, reason: 'Explicit test record' }]).changes[0].item; }
export function capture(app, { image = png(), donor = null } = {}) { const session = app.capture({ title: 'Fixture capture', donor_id: donor }); const img = app.addImage(session.id, image, 'synthetic.png'); const request = app.analysisRequest(session.id); return { session, image: img.image, request }; }
export function resultFor(c, { name = 'Board', count = '1', kind = 'object', basis = 'exact', resultId = 'analysis-1', localId = 'object-1', candidate = {}, uncertainty = [] } = {}) { return { schema: 'inventory.observations/v1', request_id: c.request.request.request_id, result_id: resultId, observations: [{ local_id: localId, sources: [{ image_id: c.image.id, region: [.1, .1, .7, .7] }], kind, candidate: { name, ...candidate }, markings: [], suggested_tags: ['Electronics'], quantity: { basis, amount: count, unit: 'each' }, uncertainty }], coverage_notes: ['Synthetic fixture; not a live vision evaluation.'] }; }
export function ingest(app, c, options) { const x = app.importResult(resultFor(c, options)); return app.result(x.result_id); }
export function review(app, result, decision = {}) { const obs = result.observations[0]; const p = app.previewReconcile(result.id, [{ observation_id: obs.id, action: 'new_individual', ...decision }]); return app.commit({ plan_id: p.id, digest: p.digest, request_id: 'r_' + crypto.randomUUID(), expected: p.expected }); }
