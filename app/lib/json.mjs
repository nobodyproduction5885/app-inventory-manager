import { createHash, randomUUID } from 'node:crypto';
import { readFileSync, openSync, closeSync, fstatSync, lstatSync, constants, writeFileSync } from 'node:fs';
import { InventoryError, requireThat } from './errors.mjs';
export const MAX_JSON_BYTES = 4 * 1024 * 1024;
const badKeys = new Set(['__proto__', 'prototype', 'constructor']);
/** Strict JSON: bounded recursion; duplicate/dangerous keys and nonfinite numbers are rejected. */
export function parseJSON(text, maxBytes = MAX_JSON_BYTES) {
    requireThat(typeof text === 'string' && Buffer.byteLength(text) <= maxBytes, 'JSON_LIMIT', 'JSON is missing or exceeds the input byte limit.');
    let i = 0, nodes = 0;
    const fail = (message) => { throw new InventoryError('INVALID_JSON', `${message} at character ${i}.`); };
    const ws = () => { while (i < text.length && /[\t\r\n ]/.test(text[i]))
        i++; };
    function str() {
        const start = i++;
        let escaped = false;
        while (i < text.length) {
            const c = text[i++];
            if (c === '"' && !escaped) {
                try {
                    return JSON.parse(text.slice(start, i));
                }
                catch {
                    fail('Invalid string');
                }
            }
            if (c === '\\' && !escaped)
                escaped = true;
            else
                escaped = false;
        }
        fail('Unterminated string');
    }
    function value(depth) {
        if (depth > 32 || ++nodes > 100000)
            fail('JSON complexity limit exceeded');
        ws();
        const c = text[i];
        if (c === '"')
            return str();
        if (c === '{') {
            i++;
            ws();
            const obj = {};
            const seen = new Set();
            if (text[i] === '}') {
                i++;
                return obj;
            }
            while (true) {
                ws();
                if (text[i] !== '"')
                    fail('Expected property name');
                const key = str();
                if (seen.has(key) || badKeys.has(key))
                    fail('Duplicate or prohibited property');
                seen.add(key);
                ws();
                if (text[i++] !== ':')
                    fail('Expected colon');
                obj[key] = value(depth + 1);
                ws();
                if (text[i] === '}') {
                    i++;
                    return obj;
                }
                if (text[i++] !== ',')
                    fail('Expected comma');
            }
        }
        if (c === '[') {
            i++;
            ws();
            const a = [];
            if (text[i] === ']') {
                i++;
                return a;
            }
            while (true) {
                a.push(value(depth + 1));
                ws();
                if (text[i] === ']') {
                    i++;
                    return a;
                }
                if (text[i++] !== ',')
                    fail('Expected comma');
            }
        }
        for (const [literal, result] of [['true', true], ['false', false], ['null', null]])
            if (text.startsWith(literal, i)) {
                i += literal.length;
                return result;
            }
        const m = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/.exec(text.slice(i));
        if (m) {
            i += m[0].length;
            const n = Number(m[0]);
            if (!Number.isFinite(n))
                fail('Nonfinite number');
            if (Number.isInteger(n) && !Number.isSafeInteger(n))
                fail('Unsafe integer; use decimal strings');
            return n;
        }
        fail('Expected a JSON value');
    }
    const result = value(0);
    ws();
    if (i !== text.length)
        fail('Unexpected trailing input');
    return result;
}
export function canonical(value) {
    if (value === null || typeof value !== 'object')
        return JSON.stringify(value);
    if (Array.isArray(value))
        return '[' + value.map(canonical).join(',') + ']';
    return '{' + Object.keys(value).sort().map(k => JSON.stringify(k) + ':' + canonical(value[k])).join(',') + '}';
}
export const hash = (value) => createHash('sha256').update(typeof value === 'string' || Buffer.isBuffer(value) ? value : canonical(value)).digest('hex');
export const newId = (prefix) => `${prefix}_${randomUUID()}`;
export const now = () => new Date().toISOString();
export function keys(obj, allowed, required = []) {
    requireThat(obj !== null && typeof obj === 'object' && !Array.isArray(obj), 'SHAPE', 'Expected a JSON object.');
    for (const key of Object.keys(obj))
        requireThat(allowed.includes(key), 'UNKNOWN_FIELD', `Unsupported field: ${key.slice(0, 80)}`);
    for (const key of required)
        requireThat(Object.hasOwn(obj, key), 'REQUIRED', `Missing field: ${key}`);
}
export function text(value, field, max = 240, optional = false) {
    if (optional && (value === undefined || value === null || value === ''))
        return '';
    requireThat(typeof value === 'string' && value.trim().length > 0 && value.length <= max && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value), 'TEXT', `Invalid ${field}.`);
    return value.trim();
}
export function id(value, field = 'ID') { const v = text(value, field, 160); requireThat(/^[A-Za-z0-9][A-Za-z0-9._:-]*$/.test(v), 'ID', `Invalid ${field}.`); return v; }
export function enumValue(value, allowed, field) { requireThat(allowed.includes(value), 'ENUM', `Invalid ${field}.`); return value; }
export function readBounded(file, max = MAX_JSON_BYTES) {
    const stat = lstatSync(file);
    requireThat(stat.isFile() && !stat.isSymbolicLink() && stat.size <= max, 'FILE_LIMIT', 'Selected input must be a regular file within the byte limit.');
    const fd = openSync(file, constants.O_RDONLY | (constants.O_NOFOLLOW || 0));
    try {
        const before = fstatSync(fd);
        requireThat(before.isFile() && before.size <= max, 'FILE_LIMIT', 'Input exceeds the byte limit.');
        const bytes = readFileSync(fd);
        const after = fstatSync(fd);
        requireThat(bytes.length <= max && before.size === after.size && before.mtimeMs === after.mtimeMs, 'FILE_CHANGED', 'Selected file changed while reading.', 4);
        return bytes;
    }
    finally {
        closeSync(fd);
    }
}
export function decodeUTF8(bytes) { try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}
catch {
    throw new InventoryError('UTF8', 'Input must be valid UTF-8.');
} }
export const readJSON = (file, max = MAX_JSON_BYTES) => parseJSON(decodeUTF8(readBounded(file, max)), max);
export function writeNewJSON(file, value) { writeFileSync(file, JSON.stringify(value, null, 2) + '\n', { flag: 'wx', mode: 0o600 }); }
