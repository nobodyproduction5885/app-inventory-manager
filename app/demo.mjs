/** Explicit demo only. Synthetic records never seed a real/default profile. */
export function seedDemo(app) {
    if (app.stamp().revision > 0) {
        if (!app.stamp().demo)
            throw new Error('Refusing to seed a non-demo profile.');
        return;
    }
    app.store.run("UPDATE meta SET value='true' WHERE key='demo'");
    const plan = app.preview([
        { type: 'location.create', id: 'location_demo_drawer', name: 'Workbench · upper drawer' },
        { type: 'location.create', id: 'location_demo_shelf', name: 'Workshop · shelf 02' },
        { type: 'item.create', item: { id: 'item_demo_board_a', kind: 'individual', name: 'Development board A', tags: ['Electronics', 'Microcontroller'], location_id: 'location_demo_drawer', condition: 'untested' }, reason: 'Synthetic demonstration record; exact board unconfirmed' },
        { type: 'item.create', item: { id: 'item_demo_board_b', kind: 'individual', name: 'Development board B', tags: ['Electronics', 'Microcontroller'], location_id: 'location_demo_drawer', condition: 'untested' }, reason: 'A genuine second object in this synthetic example; never merged by appearance' },
        { type: 'item.create', item: { id: 'item_demo_leds', kind: 'lot', name: 'Red LEDs', usage_kind: 'consumable', quantity: '24', unit: 'each', tags: ['Electronics', 'Components'], condition: 'working', availability: 'available', location_id: 'location_demo_drawer' }, reason: 'Synthetic counted stock' },
        { type: 'item.create', item: { id: 'item_demo_wire', kind: 'lot', name: 'Hook-up wire', usage_kind: 'consumable', quantity: '3.5', unit: 'm', tags: ['Wires', 'Consumables'], condition: 'working', availability: 'available', location_id: 'location_demo_drawer' }, reason: 'Synthetic measured stock' },
        { type: 'item.create', item: { id: 'item_demo_driver', kind: 'individual', name: 'Precision screwdriver', usage_kind: 'reusable', tags: ['Tools', 'Reusable'], condition: 'working', availability: 'available', location_id: 'location_demo_drawer' }, reason: 'Synthetic reusable tool' },
        { type: 'item.create', item: { id: 'item_demo_donor', kind: 'individual', name: 'Old desktop computer', tags: ['Computers', 'Salvage'], condition: 'damaged', availability: 'unavailable', location_id: 'location_demo_shelf' }, reason: 'Synthetic donor device' },
        { type: 'salvage.candidate', id: 'candidate_demo_fan', donor_id: 'item_demo_donor', name: 'Cooling fan', basis: 'Illustrative candidate only; no verified internal inspection', hazards: ['Stored energy', 'Battery review'] }
    ]);
    app.commit({ plan_id: plan.id, digest: plan.digest, request_id: 'demo-initialization-v1', expected: plan.expected });
}
