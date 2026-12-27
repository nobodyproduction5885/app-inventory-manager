import { readJSON } from '../app/lib/json.mjs';
import { validateProjection, evaluateRequirement } from '../app/projections.mjs';
try {
    const [file, item, amount = '1', unit = 'each'] = process.argv.slice(2);
    if (!file)
        throw Error('Usage: node examples/inspect-stock.mjs SNAPSHOT.json [ITEM_ID AMOUNT UNIT]');
    const data = validateProjection(readJSON(file));
    console.log(JSON.stringify({ synthetic_consumer: true, not_actual_electronic_recipes_integration: true, stock_unchanged: true, result: item ? evaluateRequirement(data, { item_id: item, quantity: amount, unit }) : { schema: data.schema, source: data.source, records: (data.items || data.activities).length } }, null, 2));
}
catch (e) {
    console.error(e.message);
    process.exitCode = 2;
}
