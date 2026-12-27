/** Optional existing compiler only. Never downloads or changes global tools. */
import { spawnSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import { ROOT } from './common.mjs';
const { values } = parseArgs({ options: { tsc: { type: 'string' } } });
const command = values.tsc || process.env.TSC_PATH || (process.platform === 'win32' ? 'tsc.cmd' : 'tsc');
const script = /\.(c?js|mjs)$/.test(command);
const executable = script ? process.execPath : command, args = [...(script ? [command] : []), '-p', 'tsconfig.contracts.json'];
// Windows .cmd invocation is delegated to the installed command shell, not untrusted app data.
const result = spawnSync(executable, args, { cwd: ROOT, encoding: 'utf8', timeout: 60000, shell: process.platform === 'win32' && !script && command.endsWith('.cmd') });
if (result.error) {
    console.log(JSON.stringify({ status: 'BLOCKED', scope: 'TypeScript contract declarations only', reason: 'An existing TypeScript compiler is required; none was installed. Supply --tsc PATH_TO_TYPESCRIPT_LIB_TSC_JS.' }));
    process.exitCode = 2;
}
else {
    if (result.stdout)
        process.stdout.write(result.stdout);
    if (result.stderr)
        process.stderr.write(result.stderr);
    console.log(JSON.stringify({ status: result.status === 0 ? 'PASS' : 'FAIL', scope: 'TypeScript contract declarations with positive/negative fixtures; implementation is JavaScript, not a full TS check' }));
    process.exitCode = result.status === 0 ? 0 : 1;
}
