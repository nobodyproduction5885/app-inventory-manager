import { h, icon, button, badge, field, input, select, dialog, details, empty, toast } from './dom.mjs';
import { pageHeading, testItem, itemDetails } from './inventory.mjs';
import { newSession } from './capture.mjs';
export function salvageView(ctx, host) {
    const donors = ctx.state.items.filter(i => i.kind === 'individual' && i.disposition === 'owned');
    host.append(pageHeading('Useful parts. Traceable origins.', 'Separate what might be inside from what you have actually recovered and tested.'));
    if (!donors.length) {
        host.append(h('section', { class: 'panel' }, empty('Start with an owned donor.', 'Add or capture the old device as an individually tracked possession. Salvage candidates do not become available stock.')));
        return;
    }
    if (!ctx.donorId || !donors.some(i => i.id === ctx.donorId))
        ctx.donorId = ctx.state.salvage[0]?.donor_id || donors[0].id;
    const donor = donors.find(i => i.id === ctx.donorId) || donors[0];
    ctx.donorId = donor.id;
    const picker = select(donors.map(d => [d.id, d.name]), donor.id, { onChange: e => { ctx.donorId = e.target.value; ctx.navigate('salvage'); }, 'aria-label': 'Select salvage donor' });
    host.append(h('section', { class: 'panel' }, h('div', { class: 'panel-body' }, h('div', { class: 'toolbar' }, field('Donor device', picker), h('div', { class: 'actions' }, button('Add a possible part', () => candidateForm(ctx, donor), { name: 'plus' }), button('Capture recovered parts', () => newSession(ctx, donor.id), { variant: 'primary', name: 'camera' }))), h('div', { class: 'actions' }, badge(donor.condition, 'amber'), badge('Disassembly: ' + donor.disassembly), button('Donor history', () => ctx.run(() => itemDetails(ctx, donor.id)), { variant: 'ghost' })))));
    host.append(h('div', { class: 'hint warning' }, icon('shield', 22), h('p', {}, h('strong', {}, 'Observe first. Recover deliberately. '), 'Batteries, electrical circuits and stored-energy components need appropriate safety review. The app does not infer safe teardown instructions from a photograph.')));
    const candidates = ctx.state.salvage.filter(c => c.donor_id === donor.id), list = h('section', { class: 'panel' });
    list.append(h('div', { class: 'panel-heading' }, h('h3', {}, 'Possible & recovered parts'), badge(`${candidates.length} candidate(s)`)));
    if (!candidates.length)
        list.append(empty('Nothing has been inferred or recovered.', 'Add a candidate with its evidence basis, or capture parts you have already physically recovered.'));
    for (const c of candidates) {
        const recovered = c.item_id ? ctx.state.items.find(i => i.id === c.item_id) : null;
        list.append(h('article', { class: 'candidate' }, h('div', { class: 'review-title' }, h('h3', {}, c.name), badge(c.status, c.status === 'recovered' ? 'green' : 'amber')), h('p', {}, c.basis), h('div', { class: 'tags' }, c.hazards.map(x => badge(x, 'amber'))), h('div', { class: 'actions' }, ['potential', 'identified_installed'].includes(c.status) ? button('Record recovery', () => recoveryForm(ctx, donor, c), { variant: 'primary' }) : null, c.status === 'potential' ? button('Mark identified, still installed', () => ctx.run(() => ctx.previewOps([{ type: 'salvage.state', candidate_id: c.id, status: 'identified_installed', basis: c.basis + ' · Owner confirmed presence; still installed.' }]))) : null, recovered ? button('Record test / condition', () => testItem(ctx, recovered), { name: 'check' }) : null, recovered ? button('View recovered item', () => ctx.run(() => itemDetails(ctx, recovered.id))) : null, details('Candidate identity', { id: c.id, donor_id: c.donor_id, linked_item_id: c.item_id, revision: c.revision }))));
    }
    host.append(h('br'), list, h('div', { class: 'hint' }, icon('clock'), h('p', {}, 'A recovery updates donor state and output stock once. Partial disassembly does not mark the donor disposed. Replays retain the original receipt.')));
}
function candidateForm(ctx, donor) {
    const name = input('', { required: true }), basis = h('textarea', { rows: 3, required: true, placeholder: 'Visible evidence, model-specific reference, or explicitly uncertain inference' }), hazards = input('Electrical / stored energy / battery review'), status = select([['potential', 'Potential only'], ['identified_installed', 'Identified but installed']], 'potential'), error = h('div', {});
    const form = h('form', { onSubmit: async (e) => { e.preventDefault(); try {
            const plan = await ctx.call('plan.operations', { operations: [{ type: 'salvage.candidate', donor_id: donor.id, name: name.value, basis: basis.value, status: status.value, hazards: hazards.value.split(',').map(x => x.trim()).filter(Boolean) }] });
            d.close();
            ctx.showPlan(plan);
        }
        catch (err) {
            error.replaceChildren(h('p', { class: 'inline-error' }, err.message));
        } } }, h('div', { class: 'section-stack' }, field('Possible part', name), field('Basis & uncertainty', basis), field('Presence', status), field('Hazards to review', hazards)), h('p', { class: 'notice' }, 'No quantity is added to available inventory at this stage.'), error, h('div', { class: 'form-actions' }, button('Cancel', () => d.close()), h('button', { type: 'submit', class: 'button primary' }, 'Preview candidate')));
    const d = dialog('Possible part in ' + donor.name, form);
}
function recoveryForm(ctx, donor, candidate) {
    const name = input(candidate.name, { required: true }), kind = select([['individual', 'One distinct part'], ['lot', 'A fungible batch']], 'individual'), q = input('1', { required: true }), unit = select(ctx.state.units, 'each'), reason = h('textarea', { rows: 3, required: true, placeholder: 'What was physically recovered? Note any damage or uncertainty.' }), hazards = input('', { type: 'checkbox', required: true }), tested = input('', { type: 'checkbox' }), testBasis = h('textarea', { rows: 2, placeholder: 'Describe the actual test, if already tested.' }), error = h('div', {});
    const form = h('form', { onSubmit: async (e) => { e.preventDefault(); try {
            const out = candidate.item_id ? { candidate_id: candidate.id, installed_item_id: candidate.item_id } : { candidate_id: candidate.id, item: { kind: kind.value, name: name.value, quantity: kind.value === 'individual' ? '1' : q.value, unit: kind.value === 'individual' ? 'each' : unit.value, condition: tested.checked ? 'working' : 'untested', availability: tested.checked ? 'available' : 'unavailable' } };
            if (tested.checked)
                out.test_basis = testBasis.value;
            const plan = await ctx.call('plan.operations', { operations: [{ type: 'salvage.recover', donor_id: donor.id, outputs: [out], hazards_reviewed: hazards.checked, reason: reason.value }] });
            d.close();
            ctx.showPlan(plan);
        }
        catch (err) {
            error.replaceChildren(h('p', { class: 'inline-error' }, err.message));
        } } }, h('div', { class: 'form-grid' }, field('Recovered part', name), field('Tracking', kind), field('Confirmed quantity', q), field('Unit', unit)), field('Recovery observations', reason), h('label', { class: 'checkline' }, hazards, 'I reviewed the relevant hazards and confirm physical recovery, not an inferred internal part.'), h('label', { class: 'checkline' }, tested, 'Already tested usable; make this part available.'), field('Test basis (required only when tested)', testBasis), error, h('div', { class: 'form-actions' }, button('Cancel', () => d.close()), h('button', { type: 'submit', class: 'button primary' }, 'Preview recovery')));
    const d = dialog('Record recovery from ' + donor.name, form);
}
