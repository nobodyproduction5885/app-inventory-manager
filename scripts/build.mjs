/** Creates a runnable source artifact; no transpiler, registry or fake bundle. */
import { cpSync, mkdirSync, rmSync, existsSync, writeFileSync, lstatSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { ROOT, sourceIdentity } from './common.mjs';
const { values } = parseArgs({ options: { out: { type: 'string' } } });
const dest = values.out ? resolve(values.out) : join(ROOT, 'dist');
if (existsSync(dest)) {
    if (dest !== join(ROOT, 'dist') || lstatSync(dest).isSymbolicLink())
        throw Error('Refusing to replace an unowned output.');
    rmSync(dest, { recursive: true });
}
mkdirSync(dest, { recursive: true });
for (const name of ['app', 'web', 'schemas', 'types', 'examples', 'scripts', 'tests', 'docs', 'tsconfig.contracts.json', 'AGENTS.md', 'LICENSE', 'package.json', 'package-lock.json', 'README.md', 'START-HERE.md', 'Start-Inventory.ps1', 'Start-Inventory.cmd', 'REPO-CAPABILITIES.json'])
    if (existsSync(join(ROOT, name)))
        cpSync(join(ROOT, name), join(dest, name), { recursive: true, errorOnExist: true, force: false });
const id = sourceIdentity();
writeFileSync(join(dest, 'ARTIFACT.json'), JSON.stringify({ schema: 'inventory.artifact/v1', kind: 'runnable JavaScript source tree', source: id.digest, node: process.version, no_dependencies_installed: true }, null, 2) + '\n');
console.log(JSON.stringify({ status: 'PASS', artifact: dest, source: id.digest, kind: 'runnable-source' }));
