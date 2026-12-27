import { DatabaseSync } from 'node:sqlite';
const db = new DatabaseSync(':memory:');
const sqlite = db.prepare('select sqlite_version() AS version').get().version;
db.close();
const [major, minor, patch] = process.versions.node.split('.').map(Number);
const recommended = major === 24 && (minor > 22 || minor === 22 && patch >= 1);
console.log(JSON.stringify({ schema: 'inventory.doctor/v1', node: process.version, sqlite, platform: process.platform, architecture: process.arch, recommended_runtime: 'Node 24.22.1 or newer patched 24.x (publisher reviewed 2026-10-22)', recommended_patch_line: recommended ? 'MATCH' : 'NOT_MATCHED', runtime_test: 'node:sqlite in-memory query PASS', installed_dependencies: [], windows_edge: 'NOT_RUN', network: 'not required for normal operation', note: 'A runtime feature check is not a security clearance or application acceptance.' }, null, 2));
