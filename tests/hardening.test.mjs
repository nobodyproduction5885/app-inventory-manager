import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { writeFileSync } from 'node:fs';
import { Inventory } from '../app/core.mjs';
import { Store } from '../app/store.mjs';
import { canonical, hash, decodeUTF8 } from '../app/lib/json.mjs';
import { workspace, createItem, commit, capture, ingest, review } from './helpers.mjs';
test('tampered staged plan refuses even when caller supplies the original digest', t => { const { app } = workspace(t); const p = app.preview([{ type: 'location.create', name: 'Reviewed' }]); const changed = { operations: [{ type: 'location.create', id: 'location_changed', name: 'Changed after review' }] }; app.store.run('UPDATE plans SET payload=? WHERE id=?', canonical(changed), p.id); assert.throws(() => app.commit({ plan_id: p.id, digest: p.digest, expected: p.expected, request_id: 'tampered' }), e => e.code === 'PLAN_CHANGED'); assert.equal(app.locations().length, 0); assert.throws(() => app.integrity(), e => e.code === 'PLAN_INTEGRITY'); });
test('stock snapshots are byte-stable for unchanged data and scope', t => { const { app } = workspace(t); createItem(app); assert.equal(canonical(app.stock()), canonical(app.stock())); });
test('canonical history and exports retain merged identity references', t => { const { app } = workspace(t); const first = ingest(app, capture(app)); const a = review(app, first).changes[0].item_id, b = createItem(app).id; commit(app, [{ type: 'identity.merge', source_id: a, target_id: b, confirm_same: true, reason: 'Same physical object' }]); assert.equal(app.history(b).observations.length, 1); assert.deepEqual(app.stock().identity_aliases, [{ old_id: a, canonical_id: b }]); });
test('printed objects cannot bypass the review boundary via rematch', t => { const { app } = workspace(t); const item = createItem(app), r = ingest(app, capture(app), { kind: 'printed_image' }); assert.throws(() => commit(app, [{ type: 'identity.rematch', observation_id: r.observations[0].id, item_id: item.id, reason: 'Forbidden' }]), e => e.code === 'PRINTED_OBJECT'); });
test('invalid UTF-8 is refused rather than silently replacing characters', () => { assert.throws(() => decodeUTF8(Buffer.from([0xc3, 0x28])), e => e.code === 'UTF8'); assert.equal(decodeUTF8(Buffer.from('✓')), '✓'); });
test('two open instances cannot commit competing stale plans', t => { const { app, dir } = workspace(t); const other = new Inventory(dir); try {
    const a = app.preview([{ type: 'location.create', name: 'First' }]), b = other.preview([{ type: 'location.create', name: 'Second' }]);
    app.commit({ plan_id: a.id, digest: a.digest, expected: a.expected, request_id: 'first' });
    assert.throws(() => other.commit({ plan_id: b.id, digest: b.digest, expected: b.expected, request_id: 'second' }), e => e.code === 'STALE_REVISION');
    assert.equal(other.locations().length, 1);
}
finally {
    other.close();
} });
test('schema initialization failure rolls back while preserving preexisting data', t => { const { app, dir } = workspace(t); app.close(); const db = new DatabaseSync(join(dir, 'inventory.sqlite')); db.exec('PRAGMA user_version=0'); db.close(); assert.throws(() => new Store(dir)); const read = new DatabaseSync(join(dir, 'inventory.sqlite')); assert.equal(read.prepare('PRAGMA user_version').get().user_version, 0); assert.equal(read.prepare("SELECT count(*) AS n FROM meta").get().n, 6); read.close(); });
test('newer database schemas are not silently downgraded', t => { const { app, dir } = workspace(t); createItem(app); app.store.db.exec('PRAGMA user_version=99'); app.close(); assert.throws(() => new Store(dir), e => e.code === 'SCHEMA_UNSUPPORTED'); const db = new DatabaseSync(join(dir, 'inventory.sqlite')); assert.equal(db.prepare('PRAGMA user_version').get().user_version, 99); assert.equal(db.prepare('SELECT count(*) AS n FROM items').get().n, 1); db.close(); });
test('restore rejects a rehashed backup containing a changed staged plan', t => { const { app } = workspace(t); app.preview([{ type: 'location.create', name: 'Original' }]); const b = app.backup(); b.tables.plans[0].payload = canonical({ operations: [] }); const m = { ...b }; delete m.digest; b.digest = hash(m); assert.throws(() => app.restorePreview(b), e => e.code === 'PLAN_INTEGRITY'); assert.equal(app.integrity().status, 'PASS'); });
for (const phase of ['before-commit', 'after-commit'])
    test('real terminated subprocess recovery: ' + phase, t => {
        const { app, dir } = workspace(t);
        const p = app.preview([{ type: 'item.create', item: { kind: 'individual', name: 'Crash fixture' }, reason: 'Synthetic crash campaign' }]), req = { plan_id: p.id, digest: p.digest, expected: p.expected, request_id: 'crash-request' };
        const requestFile = join(dir, 'request.json');
        writeFileSync(requestFile, JSON.stringify(req));
        const moduleUrl = new URL('../app/core.mjs', import.meta.url).href;
        const code = `import {Inventory} from ${JSON.stringify(moduleUrl)};import{readFileSync}from'node:fs';const a=new Inventory(${JSON.stringify(dir)});${phase === 'before-commit' ? "a.failureHook=()=>process.kill(process.pid,'SIGKILL');" : ''}a.commit(JSON.parse(readFileSync(${JSON.stringify(requestFile)},'utf8')));process.kill(process.pid,'SIGKILL');`;
        const child = spawnSync(process.execPath, ['--input-type=module', '-e', code], { encoding: 'utf8', timeout: 10000 });
        assert.notEqual(child.status, 0);
        assert.equal(app.items().length, phase === 'before-commit' ? 0 : 1);
        const result = app.commit(req);
        assert.equal(app.items().length, 1);
        assert.equal(result.replayed, phase === 'after-commit');
        assert.equal(app.integrity().status, 'PASS');
    });
