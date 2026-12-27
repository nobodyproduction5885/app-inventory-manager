import { requireThat } from './errors.mjs';
export const UNITS = Object.freeze({ each: { dimension: 'count', power: 0, whole: true }, pair: { dimension: 'pair', power: 0, whole: true }, set: { dimension: 'set', power: 0, whole: true }, m: { dimension: 'length', power: 0 }, cm: { dimension: 'length', power: -2 }, mm: { dimension: 'length', power: -3 }, g: { dimension: 'mass', power: 0 }, kg: { dimension: 'mass', power: 3 }, mg: { dimension: 'mass', power: -3 }, ml: { dimension: 'volume', power: 0 }, l: { dimension: 'volume', power: 3 } });
const LIMIT = 9007199254740991n;
export function quantity(value, unit, { negative = false } = {}) {
    requireThat(Object.hasOwn(UNITS, unit), 'UNIT', 'Unsupported unit. Use a declared compatible unit.');
    requireThat(typeof value === 'string' && /^-?(0|[1-9]\d{0,12})(\.\d{1,6})?$/.test(value), 'QUANTITY', 'Quantity must be a decimal string with at most six fractional places.');
    const minus = value.startsWith('-');
    const [whole, frac = ''] = value.replace('-', '').split('.');
    requireThat(negative || !minus, 'NEGATIVE', 'Quantity cannot be negative.');
    requireThat(!UNITS[unit].whole || !/[1-9]/.test(frac), 'FRACTIONAL_COUNT', 'Indivisible units require a whole count.');
    let n = BigInt(whole) * 1000000n + BigInt(frac.padEnd(6, '0'));
    if (minus)
        n = -n;
    requireThat(n <= LIMIT && n >= -LIMIT, 'QUANTITY_OVERFLOW', 'Quantity exceeds the exact arithmetic limit.');
    return Number(n);
}
export function formatQuantity(atoms) {
    if (atoms === null || atoms === undefined)
        return null;
    requireThat(Number.isSafeInteger(atoms), 'QUANTITY_OVERFLOW', 'Stored quantity is not an exact integer.', 6);
    const sign = atoms < 0 ? '-' : '';
    const n = BigInt(Math.abs(atoms));
    const fraction = (n % 1000000n).toString().padStart(6, '0').replace(/0+$/, '');
    return sign + (n / 1000000n).toString() + (fraction ? '.' + fraction : '');
}
export function convert(atoms, from, to) {
    requireThat(UNITS[from] && UNITS[to] && UNITS[from].dimension === UNITS[to].dimension, 'UNIT_MISMATCH', 'Units have incompatible dimensions.');
    const p = UNITS[from].power - UNITS[to].power;
    let n = BigInt(atoms);
    if (p >= 0)
        n *= 10n ** BigInt(p);
    else {
        const d = 10n ** BigInt(-p);
        requireThat(n % d === 0n, 'PRECISION', 'Conversion loses supported precision.');
        n /= d;
    }
    requireThat(n <= LIMIT && n >= -LIMIT, 'QUANTITY_OVERFLOW', 'Conversion exceeds the exact arithmetic limit.');
    return Number(n);
}
export function add(a, b) { const n = BigInt(a) + BigInt(b); requireThat(n >= 0n && n <= LIMIT, 'INSUFFICIENT_STOCK', 'Adjustment would create negative stock or overflow.'); return Number(n); }
