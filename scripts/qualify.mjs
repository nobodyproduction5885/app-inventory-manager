/** Product-owned engineering runner. Source identity and failure logs are retained. */
import { parseArgs } from 'node:util';
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { ROOT, sourceIdentity } from './common.mjs';
const { values } = parseArgs({ options: { out: { type: 'string' }, tsc: { type: 'string' } } });
const out = resolve(values.out || join(ROOT, '.artifacts', 'engineering-' + Date.now()));
if (existsSync(out))
    throw Error('Choose a new evidence directory; prior attempts are preserved.');
mkdirSync(out, { recursive: true });
const before = sourceIdentity();
const checks = [];
for (const [id, script, extra] of [['syntax-policy', 'lint.mjs', []], ['contract-types', 'typecheck.mjs', values.tsc ? ['--tsc', values.tsc] : []], ['domain-persistence-cli-http', 'test.mjs', []], ['runnable-source-build', 'build.mjs', []]]) {
    const started = new Date().toISOString(), run = spawnSync(process.execPath, [join(ROOT, 'scripts', script), ...extra], { cwd: ROOT, encoding: 'utf8', timeout: 240000, maxBuffer: 16 * 1024 * 1024 });
    writeFileSync(join(out, id + '.stdout.txt'), run.stdout || '');
    writeFileSync(join(out, id + '.stderr.txt'), run.stderr || '');
    checks.push({ id, status: run.error || run.status === 2 ? 'BLOCKED' : run.status === 0 ? 'PASS' : 'FAIL', exit_code: run.status, started_at: started, error: run.error?.code || null });
}
const after = sourceIdentity();
const report = { schema: 'inventory.qualification/v1', status: checks.some(c => c.status === 'FAIL') ? 'FAIL' : checks.some(c => c.status === 'BLOCKED') ? 'BLOCKED' : before.digest !== after.digest ? 'FAIL' : 'PASS', source_before: before.digest, source_after: after.digest, source_unchanged: before.digest === after.digest, node: process.version, platform: process.platform, architecture: process.arch, checks, browser_acceptance: 'NOT_RUN by this engineering command', windows_edge: 'NOT_RUN' };
writeFileSync(join(out, 'source-files.json'), JSON.stringify(before, null, 2));
writeFileSync(join(out, 'qualification.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
process.exitCode = report.status === 'PASS' ? 0 : report.status === 'BLOCKED' ? 2 : 1;
