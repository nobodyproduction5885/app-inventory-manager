import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, existsSync, lstatSync, realpathSync } from 'node:fs';
import { resolve, dirname, join, parse as parsePath } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { InventoryError, requireThat } from './lib/errors.mjs';
export const SCHEMA_VERSION = 1;
export const TABLES = ['meta', 'types', 'locations', 'items', 'images', 'sessions', 'session_images', 'analysis_requests', 'analysis_results', 'observations', 'plans', 'operations', 'audit', 'movements', 'identity_decisions', 'salvage_candidates', 'lineage', 'activities', 'external_refs'];
export const SCHEMA = `
CREATE TABLE meta(key TEXT PRIMARY KEY,value TEXT NOT NULL);
CREATE TABLE types(id TEXT PRIMARY KEY,name TEXT NOT NULL,manufacturer TEXT NOT NULL DEFAULT '',model TEXT NOT NULL DEFAULT '',specifications TEXT NOT NULL DEFAULT '{}');
CREATE TABLE locations(id TEXT PRIMARY KEY,name TEXT NOT NULL,parent_id TEXT REFERENCES locations(id));
CREATE TABLE items(id TEXT PRIMARY KEY,kind TEXT NOT NULL CHECK(kind IN ('individual','lot')),type_id TEXT REFERENCES types(id),name TEXT NOT NULL,manufacturer TEXT NOT NULL DEFAULT '',model TEXT NOT NULL DEFAULT '',serial TEXT NOT NULL DEFAULT '',unit TEXT NOT NULL,usage_kind TEXT NOT NULL DEFAULT 'unspecified',amount INTEGER CHECK(amount IS NULL OR amount>=0),tags TEXT NOT NULL DEFAULT '[]',specifications TEXT NOT NULL DEFAULT '{}',location_id TEXT REFERENCES locations(id),condition TEXT NOT NULL,disposition TEXT NOT NULL,availability TEXT NOT NULL,parent_id TEXT REFERENCES items(id),replaced_by TEXT REFERENCES items(id),disassembly TEXT NOT NULL DEFAULT 'intact',notes TEXT NOT NULL DEFAULT '',purchase TEXT NOT NULL DEFAULT '{}',created_at TEXT NOT NULL,last_observed TEXT,revision INTEGER NOT NULL DEFAULT 1);
CREATE TABLE images(id TEXT PRIMARY KEY,sha256 TEXT NOT NULL UNIQUE,extension TEXT NOT NULL,width INTEGER NOT NULL,height INTEGER NOT NULL,bytes INTEGER NOT NULL,name TEXT NOT NULL,retained INTEGER NOT NULL,created_at TEXT NOT NULL);
CREATE TABLE sessions(id TEXT PRIMARY KEY,title TEXT NOT NULL,location_id TEXT REFERENCES locations(id),donor_id TEXT REFERENCES items(id),created_at TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'open');
CREATE TABLE session_images(session_id TEXT REFERENCES sessions(id),image_id TEXT REFERENCES images(id),PRIMARY KEY(session_id,image_id));
CREATE TABLE analysis_requests(id TEXT PRIMARY KEY,session_id TEXT REFERENCES sessions(id),digest TEXT NOT NULL UNIQUE,payload TEXT NOT NULL,created_at TEXT NOT NULL);
CREATE TABLE analysis_results(id TEXT PRIMARY KEY,request_id TEXT REFERENCES analysis_requests(id),external_id TEXT NOT NULL,digest TEXT NOT NULL,payload TEXT NOT NULL,created_at TEXT NOT NULL,UNIQUE(request_id,external_id),UNIQUE(request_id,digest));
CREATE TABLE observations(id TEXT PRIMARY KEY,result_id TEXT REFERENCES analysis_results(id),external_id TEXT NOT NULL,image_id TEXT REFERENCES images(id),payload TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'pending',item_id TEXT REFERENCES items(id),created_at TEXT NOT NULL,UNIQUE(result_id,external_id));
CREATE TABLE plans(id TEXT PRIMARY KEY,kind TEXT NOT NULL,epoch TEXT NOT NULL,base_revision INTEGER NOT NULL,digest TEXT NOT NULL,expected TEXT NOT NULL,payload TEXT NOT NULL,created_at TEXT NOT NULL);
CREATE TABLE operations(id TEXT PRIMARY KEY,request_id TEXT NOT NULL UNIQUE,plan_id TEXT,hash TEXT NOT NULL,epoch TEXT NOT NULL,revision INTEGER NOT NULL,receipt TEXT NOT NULL,created_at TEXT NOT NULL);
CREATE TABLE audit(id INTEGER PRIMARY KEY AUTOINCREMENT,operation_id TEXT NOT NULL REFERENCES operations(id) DEFERRABLE INITIALLY DEFERRED,entity_type TEXT NOT NULL,entity_id TEXT NOT NULL,before_json TEXT,after_json TEXT,reason TEXT NOT NULL);
CREATE TABLE movements(id TEXT PRIMARY KEY,operation_id TEXT NOT NULL REFERENCES operations(id) DEFERRABLE INITIALLY DEFERRED,item_id TEXT REFERENCES items(id),before_amount INTEGER,after_amount INTEGER,unit TEXT NOT NULL,reason TEXT NOT NULL);
CREATE TABLE identity_decisions(id TEXT PRIMARY KEY,operation_id TEXT NOT NULL REFERENCES operations(id) DEFERRABLE INITIALLY DEFERRED,kind TEXT NOT NULL,payload TEXT NOT NULL);
CREATE TABLE salvage_candidates(id TEXT PRIMARY KEY,donor_id TEXT NOT NULL REFERENCES items(id),name TEXT NOT NULL,basis TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'potential',hazards TEXT NOT NULL DEFAULT '[]',item_id TEXT REFERENCES items(id),created_at TEXT NOT NULL,revision INTEGER NOT NULL DEFAULT 1);
CREATE TABLE lineage(id TEXT PRIMARY KEY,operation_id TEXT NOT NULL REFERENCES operations(id) DEFERRABLE INITIALLY DEFERRED,parent_id TEXT NOT NULL REFERENCES items(id),child_id TEXT NOT NULL REFERENCES items(id),candidate_id TEXT REFERENCES salvage_candidates(id),kind TEXT NOT NULL,quantity TEXT,unit TEXT,occurred_at TEXT NOT NULL);
CREATE TABLE activities(id TEXT PRIMARY KEY,operation_id TEXT NOT NULL REFERENCES operations(id) DEFERRABLE INITIALLY DEFERRED,kind TEXT NOT NULL,item_id TEXT NOT NULL REFERENCES items(id),claim TEXT NOT NULL,created_at TEXT NOT NULL,UNIQUE(operation_id,kind,item_id));
CREATE TABLE external_refs(id TEXT PRIMARY KEY,item_id TEXT REFERENCES items(id),producer TEXT NOT NULL,record_id TEXT NOT NULL,source_revision TEXT NOT NULL,UNIQUE(item_id,producer,record_id));
CREATE INDEX items_name ON items(name COLLATE NOCASE); CREATE INDEX observations_item ON observations(item_id); CREATE INDEX audit_entity ON audit(entity_type,entity_id); CREATE INDEX lineage_parent ON lineage(parent_id);
PRAGMA user_version=1;
`;
export function validateProfile(profile) {
    const root = resolve(profile), source = resolve(dirname(fileURLToPath(import.meta.url)), '..');
    requireThat(!root.startsWith('\\\\') && !root.startsWith('//'), 'PROFILE_NETWORK', 'Use a local disk profile, not a network share.');
    const compareRoot = process.platform === 'win32' ? root.toLowerCase() : root, compareSource = process.platform === 'win32' ? source.toLowerCase() : source;
    requireThat(root !== parsePath(root).root && compareRoot !== compareSource && !compareRoot.startsWith(compareSource + '/') && !compareRoot.startsWith(compareSource + '\\'), 'PROFILE_PATH', 'Data must be outside application source and not at a filesystem root.');
    let cursor = root;
    while (true) {
        if (existsSync(cursor))
            requireThat(!lstatSync(cursor).isSymbolicLink(), 'UNSAFE_PATH', 'Profile path cannot traverse symbolic links.');
        const parent = dirname(cursor);
        if (parent === cursor)
            break;
        cursor = parent;
    }
    return root;
}
export class Store {
    constructor(profile, { create = true, memory = false } = {}) {
        this.profile = memory ? null : validateProfile(profile);
        this.dbPath = memory ? ':memory:' : join(this.profile, 'inventory.sqlite');
        if (!memory) {
            requireThat(create || existsSync(this.dbPath), 'PROFILE_MISSING', 'Profile not found. Run init or start the app explicitly.', 3);
            if (create)
                mkdirSync(this.profile, { recursive: true, mode: 0o700 });
            for (const suffix of ['', '-wal', '-shm']) {
                if (existsSync(this.dbPath + suffix))
                    requireThat(lstatSync(this.dbPath + suffix).isFile() && !lstatSync(this.dbPath + suffix).isSymbolicLink(), 'UNSAFE_DATABASE', 'Database must be a regular file.');
            }
        }
        this.db = new DatabaseSync(this.dbPath);
        this.db.exec('PRAGMA foreign_keys=ON; PRAGMA trusted_schema=OFF; PRAGMA busy_timeout=5000;');
        const v = this.db.prepare('PRAGMA user_version').get().user_version;
        if (v === 0) {
            requireThat(create, 'SCHEMA_MISSING', 'Profile has no schema.', 6);
            this.db.exec('BEGIN IMMEDIATE');
            try {
                this.db.exec(SCHEMA);
                for (const [k, val] of Object.entries({ dataset_id: randomUUID(), epoch: randomUUID(), revision: '0', schema_version: '1', demo: 'false', created_at: new Date().toISOString() }))
                    this.db.prepare('INSERT INTO meta VALUES(?,?)').run(k, val);
                this.db.exec('COMMIT');
            }
            catch (e) {
                this.db.exec('ROLLBACK');
                this.db.close();
                throw e;
            }
        }
        else if (v !== SCHEMA_VERSION) {
            this.db.close();
            throw new InventoryError('SCHEMA_UNSUPPORTED', 'This database schema is not supported. Do not downgrade or overwrite it.', 6);
        }
        this.db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;');
    }
    all(sql, ...args) { return this.db.prepare(sql).all(...args); }
    get(sql, ...args) { return this.db.prepare(sql).get(...args); }
    run(sql, ...args) { return this.db.prepare(sql).run(...args); }
    stamp() { const m = Object.fromEntries(this.all('SELECT * FROM meta').map(r => [r.key, r.value])); return { dataset_id: m.dataset_id, epoch: m.epoch, revision: Number(m.revision), schema_version: Number(m.schema_version), demo: m.demo === 'true' }; }
    transaction(fn, { rollback = false } = {}) { this.db.exec('BEGIN IMMEDIATE'); try {
        const value = fn();
        this.db.exec(rollback ? 'ROLLBACK' : 'COMMIT');
        return value;
    }
    catch (e) {
        try {
            this.db.exec('ROLLBACK');
        }
        catch { }
        throw e;
    } }
    close() { this.db.close(); }
}
