/** Executable first-acceptance fixture; no live vision or real app integration claim. */
import { mkdtempSync, readFileSync, writeFileSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import assert from 'node:assert/strict';
import { Inventory } from '../app/core.mjs';
import { validateProjection } from '../app/projections.mjs';
const { values } = parseArgs({ options: { out: { type: 'string' } } });
if (!values.out)
    throw Error('Supply --out NEW_EVIDENCE_DIRECTORY');
const out = resolve(values.out);
if (existsSync(out))
    throw Error('Evidence directory must be new');
mkdirSync(out, { recursive: true });
const dir = mkdtempSync(join(tmpdir(), 'inventory-first-acceptance-'));
const app = new Inventory(dir), checks = [];
function commit(ops) { const p = app.preview(ops); return app.commit({ plan_id: p.id, digest: p.digest, expected: p.expected, request_id: 'fixture_' + crypto.randomUUID() }); }
function capture(file, resultId) { const s = app.capture({ title: 'Synthetic acceptance' }), image = app.addImage(s.id, readFileSync(new URL(file, import.meta.url)), file).image, q = app.analysisRequest(s.id); const data = { schema: 'inventory.observations/v1', request_id: q.request.request_id, result_id: resultId, observations: [{ local_id: 'object-1', sources: [{ image_id: image.id, region: [.1, .1, .7, .7] }], kind: 'object', candidate: { name: 'Synthetic board' }, markings: [], suggested_tags: ['Electronics'], quantity: { basis: 'exact', amount: '1', unit: 'each' }, uncertainty: ['Fixture only; no model identification'] }], coverage_notes: ['Synthetic fixture'] }; const result = app.result(app.importResult(data).result_id); return { s, image, data, result }; }
function review(r, decision) { const p = app.previewReconcile(r.id, [{ observation_id: r.observations[0].id, ...decision }]); return app.commit({ plan_id: p.id, digest: p.digest, expected: p.expected, request_id: 'fixture_' + crypto.randomUUID() }); }
let report;
try {
    app.store.run("UPDATE meta SET value='true' WHERE key='demo'");
    const a = capture('fixture-a.png', 'first');
    const first = review(a.result, { action: 'new_individual' }).changes[0].item_id;
    assert.equal(app.items().length, 1);
    checks.push('one photo plus JSON');
    app.addImage(a.s.id, readFileSync(new URL('fixture-a.png', import.meta.url)), 'again');
    app.importResult(a.data);
    assert.equal(app.items().length, 1);
    checks.push('photo/result replay adds no stock');
    const b = capture('fixture-b.png', 'second-view');
    review(b.result, { action: 'match', item_id: first });
    assert.equal(app.history(first).observations.length, 2);
    assert.equal(app.items().length, 1);
    checks.push('second view enriches first possession');
    const c = capture('fixture-b.png', 'second-object');
    c.data.observations[0].sources[0].region = [.8, .1, .1, .7];
    c.data.result_id = 'distinct';
    const r = app.result(app.importResult(c.data).result_id);
    review(r, { action: 'new_individual', confirm_different: true });
    assert.equal(app.items().length, 2);
    checks.push('identical-looking second object is preserved');
    const donor = commit([{ type: 'item.create', item: { kind: 'individual', name: 'Synthetic donor' }, reason: 'Fixture' }]).changes[0].item.id;
    const candidate = commit([{ type: 'salvage.candidate', donor_id: donor, name: 'Fan', basis: 'Inferred, not stock' }]).changes[0].candidate_id;
    assert.equal(app.items().length, 3);
    checks.push('salvage candidate creates no stock');
    const p = app.preview([{ type: 'salvage.recover', donor_id: donor, outputs: [{ candidate_id: candidate, item: { kind: 'individual', name: 'Recovered fan' } }], hazards_reviewed: true, reason: 'Synthetic physical recovery' }]);
    const req = { plan_id: p.id, digest: p.digest, expected: p.expected, request_id: 'recovery-once' };
    const recovery = app.commit(req);
    app.commit(req);
    assert.equal(app.items().length, 4);
    const part = recovery.changes[0].recovered[0];
    assert.equal(part.availability, 'unavailable');
    checks.push('recovery commits once and remains unavailable');
    commit([{ type: 'item.test', item_id: part.id, condition: 'working', make_available: true, claim: 'Synthetic inspected fan' }]);
    commit([{ type: 'item.create', item: { kind: 'lot', name: 'Synthetic LEDs', quantity: '10', unit: 'each', usage_kind: 'consumable', condition: 'working', availability: 'available' }, reason: 'Reviewed fixture stock' }]);
    const stock = validateProjection(app.stock()), activity = validateProjection(app.activity({ subject: 'synthetic-person', consent: true }));
    writeFileSync(join(out, 'stock.json'), JSON.stringify(stock, null, 2));
    writeFileSync(join(out, 'activity.json'), JSON.stringify(activity, null, 2));
    assert.ok(stock.items.some(i => i.usage_kind === 'consumable'));
    assert.ok(activity.activities.length > 0);
    checks.push('consumable stock and activity references export');
    const backup = app.backup();
    assert.equal(app.restorePreview(backup).backup_digest, backup.digest);
    assert.equal(app.integrity().status, 'PASS');
    checks.push('backup preview and integrity');
    report = { status: 'PASS', scope: 'Synthetic first acceptance through the real core/SQLite; not browser or live vision', node: process.version, checks };
}
catch (error) {
    report = { status: 'FAIL', error: error.message, checks };
    process.exitCode = 1;
}
finally {
    app.close();
    rmSync(dir, { recursive: true });
    writeFileSync(join(out, 'first-acceptance.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report, null, 2));
}
