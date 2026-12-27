/** Bounded read-only consumer proof. It never opens or edits an inventory database. */
import { readFileSync } from 'node:fs';
import { validateSchema } from './contracts.mjs';
import { parseJSON, hash, canonical } from './lib/json.mjs';
import { quantity } from './lib/quantity.mjs';
import { requireThat } from './lib/errors.mjs';
const stockSchema = parseJSON(readFileSync(new URL('../schemas/stock.v1.json', import.meta.url), 'utf8'));
const activitySchema = parseJSON(readFileSync(new URL('../schemas/activity.v1.json', import.meta.url), 'utf8'));
export function validateProjection(input) { const p = typeof input === 'string' ? parseJSON(input) : parseJSON(canonical(input)); requireThat(['inventory.stock/v1', 'inventory.activity/v1'].includes(p.schema), 'PROJECTION_VERSION', 'Unsupported projection.'); validateSchema(p, p.schema === 'inventory.stock/v1' ? stockSchema : activitySchema); const material = { ...p }; delete material.digest; requireThat(hash(material) === p.digest, 'PROJECTION_DIGEST', 'Projection bytes do not match the expected digest.', 6); const ids = new Set(); for (const item of p.items || p.activities) {
    requireThat(!ids.has(item.id), 'DUPLICATE_ID', 'Projection contains duplicate record IDs.');
    ids.add(item.id);
    if (p.items) {
        const held = item.confirmed_quantity === null ? null : quantity(item.confirmed_quantity, item.unit), available = item.confirmed_available_quantity === null ? null : quantity(item.confirmed_available_quantity, item.unit);
        requireThat(available === null || available === 0 || (held !== null && available <= held && item.availability === 'available' && item.condition === 'working' && item.disposition === 'owned' && !item.relationships.installed_in), 'PROJECTION_AVAILABILITY', 'Projection claims incompatible availability.');
    }
} return p; }
export function evaluateRequirement(snapshot, { item_id, quantity: amount, unit }) { const p = validateProjection(snapshot); requireThat(p.schema === 'inventory.stock/v1', 'PROJECTION_KIND', 'A stock snapshot is required.'); const alias = p.identity_aliases.find(a => a.old_id === item_id); const item = p.items.find(i => i.id === (alias?.canonical_id || item_id)); if (!item)
    return { state: 'UNKNOWN', reason: 'Item is omitted from the supplied scope; absence is not zero.', source: p.source }; if (item.unit !== unit)
    return { state: 'INCOMPATIBLE', reason: 'This synthetic consumer deliberately does not convert units.', source: p.source }; if (item.confirmed_available_quantity === null)
    return { state: 'UNKNOWN', source: p.source }; return { state: quantity(item.confirmed_available_quantity, unit) >= quantity(amount, unit) ? 'SUFFICIENT' : 'MISSING', source: p.source, item_id: item.id, as_of: p.as_of }; }
