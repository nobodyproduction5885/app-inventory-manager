import { readdirSync, lstatSync, readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve, join, relative, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export function files(root) { const list = []; for (const ent of readdirSync(root, { withFileTypes: true })) {
    if (['.git', 'node_modules', 'dist', '.artifacts', 'build', 'test-results', 'playwright-report'].includes(ent.name))
        continue;
    const path = join(root, ent.name);
    if (ent.isSymbolicLink())
        throw Error('Source symlinks are not accepted.');
    if (ent.isDirectory())
        list.push(...files(path));
    else if (ent.isFile())
        list.push(path);
} return list.sort(); }
export function sourceIdentity(root = ROOT) { const entries = files(root).filter(path => !['DELIVERY-REPORT.json', 'DELIVERY-INVENTORY.json', 'ACCEPTANCE-EVIDENCE.json'].includes(relative(root, path).replaceAll('\\', '/'))).map(path => { const bytes = readFileSync(path); return { path: relative(root, path).replaceAll('\\', '/'), bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') }; }); return { algorithm: 'inventory-source-files-v1 (separate from nwbuild sourceDigest)', digest: createHash('sha256').update(JSON.stringify(entries)).digest('hex'), files: entries }; }
export function reportDirectory(value) { const path = resolve(value || join(ROOT, '.artifacts', 'qualification-' + Date.now())); mkdirSync(path, { recursive: false }); return path; }
export function saveReport(path, value) { writeFileSync(path, JSON.stringify(value, null, 2) + '\n', { flag: 'wx' }); }
