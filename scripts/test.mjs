import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT } from './common.mjs';
const tests = readdirSync(join(ROOT, 'tests')).filter(x => x.endsWith('.test.mjs')).sort().map(x => join(ROOT, 'tests', x));
const result = spawnSync(process.execPath, ['--test', '--test-concurrency=1', ...tests], { cwd: ROOT, stdio: 'inherit', timeout: 180000 });
process.exitCode = result.status ?? 1;
