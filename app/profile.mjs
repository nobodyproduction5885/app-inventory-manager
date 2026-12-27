import { homedir, platform } from 'node:os';
import { join, isAbsolute } from 'node:path';
import { requireThat } from './lib/errors.mjs';
export function defaultProfile(demo = false) { const base = platform() === 'win32' ? (process.env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local')) : platform() === 'darwin' ? join(homedir(), 'Library', 'Application Support') : (process.env.XDG_DATA_HOME || join(homedir(), '.local', 'share')); return join(base, 'Nobodyworld', 'InventoryManager', demo ? 'demo' : 'default'); }
export function profilePath(value, demo = false) { const p = value || defaultProfile(demo); requireThat(isAbsolute(p), 'PROFILE_PATH', '--data must be an absolute path.'); return p; }
