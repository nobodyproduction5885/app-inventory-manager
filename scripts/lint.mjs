/** Dependency-free source policy and JavaScript syntax gate, not an ESLint claim. */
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
    if (rel.startsWith('.github/workflows/') || rel === '.github/dependabot.yml')
        problems.push({ file: rel, issue: 'Automation requires separate authorization' });
}
console.log(JSON.stringify({ status: problems.length ? 'FAIL' : 'PASS', scope: 'Node syntax and source safety policy; not ESLint', checked, problems }, null, 2));
process.exitCode = problems.length ? 1 : 0;
