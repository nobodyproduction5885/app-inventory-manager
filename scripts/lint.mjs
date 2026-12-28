/** Dependency-free source policy and JavaScript syntax gate, not an ESLint claim. */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { relative } from 'node:path';
import { ROOT, files } from './common.mjs';
const problems = [];
let checked = 0;
for (const file of files(ROOT)) {
    const rel = relative(ROOT, file).replaceAll('\\', '/');
    if (file.endsWith('.mjs')) {
        checked++;
        const run = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8', timeout: 10000 });
        if (run.status !== 0)
            problems.push({ file: rel, issue: 'JavaScript syntax', detail: run.stderr });
    }
    if (rel.startsWith('web/') && file.endsWith('.mjs')) {
        const text = readFileSync(file, 'utf8');
        for (const pattern of [/\beval\s*\(/, /new\s+Function\s*\(/, /\.innerHTML\s*=/, /\.outerHTML\s*=/, /document\.write\s*\(/])
            if (pattern.test(text))
                problems.push({ file: rel, issue: 'Unsafe dynamic content pattern' });
    }
    if (rel === '.github/workflows/public-source.yml') {
        const bytes = readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
        if (createHash('sha256').update(bytes).digest('hex') !== '1e608e55807098c4744007404c1748073f05385555cc7fd5ba154681f7d0dc2d')
            problems.push({ file: rel, issue: 'Review workflow changes before updating the approved SHA-256 digest' });
    } else if (rel.startsWith('.github/workflows/') || /^\.github\/dependabot\.ya?ml$/.test(rel))
        problems.push({ file: rel, issue: 'Automation requires separate authorization' });
}
console.log(JSON.stringify({ status: problems.length ? 'FAIL' : 'PASS', scope: 'Node syntax and source safety policy; not ESLint', checked, problems }, null, 2));
process.exitCode = problems.length ? 1 : 0;
