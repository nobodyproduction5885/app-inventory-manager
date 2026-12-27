import { readFileSync } from 'node:fs';
import { parseJSON, keys, text, id, enumValue, canonical } from './lib/json.mjs';
import { requireThat } from './lib/errors.mjs';
import { quantity, UNITS } from './lib/quantity.mjs';
export const observationSchema = parseJSON(readFileSync(new URL('../schemas/observations.v1.json', import.meta.url), 'utf8'));
/** Bounded interpreter for the keywords used in our bundled schemas only; no remote schemas or generated code. */
export function validateSchema(value, schema, path = '$') {
    const isType = (t) => t === 'null' ? value === null : t === 'array' ? Array.isArray(value) : t === 'object' ? value !== null && typeof value === 'object' && !Array.isArray(value) : t === 'integer' ? Number.isSafeInteger(value) : typeof value === t;
    if (schema.type)
        requireThat((Array.isArray(schema.type) ? schema.type : [schema.type]).some(isType), 'SCHEMA', `Wrong type at ${path}.`);
    if (Object.hasOwn(schema, 'const'))
        requireThat(value === schema.const, 'SCHEMA', `Unsupported value at ${path}.`);
    if (schema.enum)
        requireThat(schema.enum.includes(value), 'SCHEMA', `Unsupported value at ${path}.`);
    if (typeof value === 'string') {
        if (schema.minLength !== undefined)
            requireThat(value.trim().length >= schema.minLength, 'SCHEMA', `Empty value at ${path}.`);
        if (schema.maxLength !== undefined)
            requireThat(value.length <= schema.maxLength, 'SCHEMA', `Text too long at ${path}.`);
        if (schema.pattern)
            requireThat(new RegExp(schema.pattern).test(value), 'SCHEMA', `Invalid format at ${path}.`);
        requireThat(!value.includes('\0'), 'SCHEMA', `NUL is prohibited at ${path}.`);
    }
    if (typeof value === 'number') {
        requireThat(Number.isFinite(value), 'SCHEMA', `Invalid number at ${path}.`);
        if (schema.minimum !== undefined)
            requireThat(value >= schema.minimum, 'SCHEMA', `Below minimum at ${path}.`);
        if (schema.maximum !== undefined)
            requireThat(value <= schema.maximum, 'SCHEMA', `Above maximum at ${path}.`);
    }
    if (Array.isArray(value)) {
        if (schema.maxItems !== undefined)
            requireThat(value.length <= schema.maxItems, 'SCHEMA', `Too many entries at ${path}.`);
        if (schema.minItems !== undefined)
            requireThat(value.length >= schema.minItems, 'SCHEMA', `Missing entries at ${path}.`);
        if (schema.items)
            value.forEach((v, i) => validateSchema(v, schema.items, `${path}[${i}]`));
    }
    else if (value && typeof value === 'object' && schema.properties) {
        for (const k of schema.required || [])
            requireThat(Object.hasOwn(value, k), 'SCHEMA', `Missing ${path}.${k}.`);
        for (const [k, v] of Object.entries(value)) {
            requireThat(Object.hasOwn(schema.properties, k) || schema.additionalProperties !== false, 'SCHEMA', `Unknown field at ${path}.${k}.`);
            if (schema.properties[k])
                validateSchema(v, schema.properties[k], `${path}.${k}`);
        }
    }
    return value;
}
export function parseAnalysis(input) {
    let s = input;
    requireThat(Buffer.byteLength(typeof input === 'string' ? input : canonical(input)) <= 4 * 1024 * 1024, 'JSON_LIMIT', 'Analysis result exceeds 4 MiB.');
    if (typeof s === 'string') {
        s = s.trim();
        if (s.startsWith('```json\n') && s.endsWith('\n```'))
            s = s.slice(8, -4);
        s = parseJSON(s);
    }
    validateSchema(s, observationSchema);
    id(s.request_id);
    id(s.result_id);
    const ids = new Set();
    for (const o of s.observations) {
        id(o.local_id);
        requireThat(!ids.has(o.local_id), 'DUPLICATE_OBSERVATION', 'Duplicate observation local ID.');
        ids.add(o.local_id);
        for (const src of o.sources) {
            id(src.image_id);
            if (src.region) {
                const [x, y, w, h] = src.region;
                requireThat(w > 0 && h > 0 && x + w <= 1.000001 && y + h <= 1.000001, 'REGION', 'Region exceeds image bounds.');
            }
        }
        if (o.quantity.basis === 'unknown')
            requireThat(o.quantity.amount === null, 'QUANTITY_BASIS', 'Unknown count must have a null amount.');
        else {
            requireThat(o.quantity.amount !== null, 'QUANTITY_BASIS', 'Observed count needs a decimal amount.');
            quantity(o.quantity.amount, o.quantity.unit);
        }
    }
    return s;
}
export const CONDITIONS = ['unknown', 'untested', 'working', 'damaged', 'unusable'];
export const DISPOSITIONS = ['owned', 'loaned', 'lost', 'sold', 'disposed'];
export const AVAILABILITIES = ['unknown', 'available', 'installed', 'reserved', 'unavailable'];
export function tags(values) { requireThat(Array.isArray(values) && values.length <= 24, 'TAGS', 'Tags must be an array of at most 24 labels.'); return [...new Set(values.map(v => text(v, 'tag', 80)))]; }
export function specifications(values) { keys(values, Object.keys(values)); requireThat(Object.keys(values).length <= 48 && canonical(values).length <= 8192, 'SPEC_LIMIT', 'Specifications exceed the supported limit.'); for (const [k, v] of Object.entries(values)) {
    text(k, 'specification key', 80);
    requireThat(!/password|credential|token|secret|api.?key|private.?key|host.?path|machine.?path/i.test(k), 'PRIVATE_FIELD', 'Do not store credentials or machine paths as specifications.');
    requireThat(['string', 'number', 'boolean'].includes(typeof v), 'SPEC_VALUE', 'Specifications must be scalar claims.');
    if (typeof v === 'string')
        text(v, 'specification', 240);
    if (typeof v === 'number')
        requireThat(Number.isFinite(v), 'SPEC_VALUE', 'Specification must be finite.');
} return values; }
export function normalizeItem(input) {
    keys(input, ['id', 'kind', 'type_id', 'name', 'manufacturer', 'model', 'serial', 'unit', 'usage_kind', 'quantity', 'tags', 'specifications', 'location_id', 'condition', 'disposition', 'availability', 'parent_id', 'notes', 'purchase'], ['kind', 'name']);
    const kind = enumValue(input.kind, ['individual', 'lot'], 'tracking kind');
    const unit = input.unit || 'each';
    requireThat(Object.hasOwn(UNITS, unit), 'UNIT', 'Unsupported unit.');
    const amount = input.quantity === null || (input.quantity === undefined && kind === 'lot') ? null : quantity(input.quantity ?? '1', unit);
    if (kind === 'individual')
        requireThat(unit === 'each' && amount === 1000000, 'INDIVIDUAL_COUNT', 'An individually tracked possession is exactly one each.');
    const condition = enumValue(input.condition || 'unknown', CONDITIONS, 'condition'), disposition = enumValue(input.disposition || 'owned', DISPOSITIONS, 'disposition'), availability = enumValue(input.availability || 'unknown', AVAILABILITIES, 'availability');
    if (availability === 'available')
        requireThat(disposition === 'owned' && condition === 'working' && amount !== null && !input.parent_id, 'AVAILABILITY', 'Available stock requires confirmed quantity, owned/working state and no installed parent.');
    return { id: input.id, kind, type_id: input.type_id || null, name: text(input.name, 'name'), manufacturer: text(input.manufacturer, 'manufacturer', 240, true), model: text(input.model, 'model', 240, true), serial: text(input.serial, 'serial', 240, true), unit, usage_kind: enumValue(input.usage_kind || 'unspecified', ['unspecified', 'reusable', 'consumable'], 'resource usage kind'), amount, tags: tags(input.tags || []), specifications: specifications(input.specifications || {}), location_id: input.location_id || null, condition, disposition, availability, parent_id: input.parent_id || null, notes: text(input.notes, 'notes', 4000, true), purchase: specifications(input.purchase || {}) };
}
