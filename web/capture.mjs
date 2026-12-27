import { h, icon, button, badge, field, input, select, dialog, details, empty, date, download, toast, pretty } from './dom.mjs';
import { pageHeading, tagList } from './inventory.mjs';
export function newSession(ctx, donorId = null) {
    const title = input(donorId ? 'Recovered parts · ' + ctx.state.items.find(i => i.id === donorId)?.name : 'Capture · ' + new Date().toLocaleDateString(), { required: true, maxLength: 240 }), location = select([['', 'No location context'], ...ctx.state.locations.map(l => [l.id, l.name])], ''), error = h('div', {});
    const form = h('form', { onSubmit: async (e) => { e.preventDefault(); try {
            const s = await ctx.call('capture.create', { title: title.value, location_id: location.value || null, donor_id: donorId });
            ctx.sessionId = s.id;
            d.close();
            ctx.view = 'capture';
            await ctx.refresh();
        }
        catch (err) {
            error.replaceChildren(h('p', { class: 'inline-error' }, err.message));
        } } }, h('div', { class: 'section-stack' }, field('Session name', title), field('Location / container', location, 'Optional context helps find existing records, but never proves identity.')), error, h('div', { class: 'form-actions' }, button('Cancel', () => d.close()), h('button', { type: 'submit', class: 'button primary' }, 'Create session')));
    const d = dialog(donorId ? 'Capture recovered parts' : 'Start a capture session', form);
}
function step(n, title, actions = null) { return h('div', { class: 'panel-heading' }, h('div', { class: 'step-title' }, h('span', { class: 'step-number' }, n), h('h3', {}, title)), actions); }
export async function captureView(ctx, host) {
    host.append(pageHeading('Capture once. Build on it.', 'Photograph what is visible. Let the model suggest; keep the decisions and records here.', button('New session', () => newSession(ctx), { variant: 'primary', name: 'plus' })));
    if (!ctx.state.sessions.length) {
        host.append(h('section', { class: 'panel' }, empty('Bring a drawer, shelf or workbench into focus.', 'Add several photos to one capture session. The app prepares the prompt and imports the returned JSON—no API subscription required.', button('Create your first session', () => newSession(ctx), { variant: 'primary', name: 'camera' }))));
        return;
    }
    if (!ctx.sessionId || !ctx.state.sessions.some(s => s.id === ctx.sessionId))
        ctx.sessionId = ctx.state.sessions[0].id;
    const session = await ctx.call('session.get', { session_id: ctx.sessionId });
    const rail = h('div', { class: 'list-rail', 'aria-label': 'Capture sessions' }, ctx.state.sessions.map(s => h('button', { class: s.id === session.id ? 'selected' : '', onClick: () => ctx.run(async () => { ctx.sessionId = s.id; await ctx.navigate('capture'); }) }, h('strong', {}, s.title), h('small', {}, `${s.image_count} photo(s) · ${date(s.created_at)}`), s.donor_id ? badge('Recovery session', 'amber') : null)));
    const stack = h('div', { class: 'section-stack' });
    host.append(h('div', { class: 'split' }, rail, stack));
    if (session.donor_id)
        stack.append(h('div', { class: 'hint warning' }, icon('salvage'), h('p', {}, h('strong', {}, 'Donor-linked recovery session. '), 'New recovered parts will be recorded atomically with donor lineage and remain unavailable until tested.')));
    const files = input('', { type: 'file', multiple: true, accept: 'image/png,image/jpeg,image/webp', class: 'hidden-input', 'aria-label': 'Select photographs' }), retain = input('', { type: 'checkbox', checked: true }), uploadStatus = h('p', { class: 'notice', 'aria-live': 'polite' }), drop = h('div', { class: 'dropzone' }, icon('camera', 32), h('h3', {}, 'Drop photos here, or choose files'), h('p', {}, 'JPEG, PNG or WebP · up to 16 images / 200 MiB per session'), button('Choose photographs', () => files.click(), { name: 'plus' }), files);
    async function upload(selected) { uploadStatus.textContent = 'Importing selected photographs…'; let added = 0, duplicates = 0; try {
        for (const f of selected) {
            const r = await ctx.upload(session.id, f, retain.checked);
            r.duplicate ? duplicates++ : added++;
        }
        toast(`${added} new photo(s), ${duplicates} duplicate(s). Stock unchanged.`);
        await ctx.refresh();
    }
    catch (e) {
        uploadStatus.textContent = e.message;
        toast(e.message, true);
    } }
    files.addEventListener('change', () => upload([...files.files]));
    drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('dragging'); });
    drop.addEventListener('dragleave', () => drop.classList.remove('dragging'));
    drop.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('dragging'); upload([...e.dataTransfer.files]); });
    stack.append(h('section', { class: 'panel' }, step(1, session.title), h('div', { class: 'panel-body' }, drop, h('label', { class: 'checkline' }, retain, 'Keep these photos privately as supporting evidence. You can remove bytes later without deleting item records.'), uploadStatus, h('div', { class: 'photo-strip' }, session.images.map((im, i) => h('div', { class: 'photo' }, h('figure', {}, im.retained ? h('img', { src: '/api/images/' + im.id, alt: `Photo ${i + 1}: ${im.name}`, loading: 'lazy' }) : h('div', { class: 'item-symbol' }, icon('camera')), h('figcaption', {}, `Photo ${i + 1} · ${im.name}`, h('br'), `${im.width} × ${im.height}`)), im.retained ? button('Remove stored image', () => ctx.run(async () => { const confirm = input('', { type: 'checkbox' }); const d = dialog('Remove private image bytes', h('p', {}, 'The image hash, observations and item history remain. Reanalysis will need you to select the photo again.'), h('label', { class: 'checkline' }, confirm, 'Remove the saved photo from this profile.'), button('Remove bytes', async () => { if (!confirm.checked)
        return; await ctx.call('source.forget', { image_id: im.id, confirm: true }); d.close(); await ctx.refresh(); }, { variant: 'danger' })); }), { variant: 'ghost' }) : null))))));
    const promptHost = h('div', {});
    const prepare = button('Prepare analysis request', () => ctx.run(async () => { prepare.disabled = true; try {
        const r = await ctx.call('analysis.request', { session_id: session.id });
        const ta = h('textarea', { class: 'prompt', readonly: true, rows: 8, 'aria-label': 'Prepared ChatGPT prompt' }, r.prompt);
        promptHost.replaceChildren(h('div', { class: 'hint warning' }, h('p', {}, 'Only send photos and context you intend to disclose. Selected originals may contain private markings or metadata. Nothing is uploaded automatically.')), ta, h('div', { class: 'actions' }, button('Copy prompt', async () => { try {
            await navigator.clipboard.writeText(r.prompt);
            toast('Analysis prompt copied.');
        }
        catch {
            ta.select();
            toast('Select the prompt and copy it with Ctrl+C.');
        } }, { variant: 'primary' }), button('Save request JSON', () => download('inventory-analysis-request.json', r.request), { name: 'download' }), button('Save example JSON', () => download('inventory-result-example.json', r.example))), details('Context being shared', r.request.context));
    }
    finally {
        prepare.disabled = false;
    } }), { variant: 'primary', name: 'export', disabled: session.images.length === 0 });
    stack.append(h('section', { class: 'panel' }, step(2, 'Ask ChatGPT with bounded context'), h('div', { class: 'panel-body' }, h('p', { class: 'subtle' }, 'Prepare the prompt, attach these selected photos in ChatGPT, then bring the returned JSON back here.'), h('br'), prepare, promptHost)));
    const resultText = h('textarea', { rows: 7, class: 'prompt', placeholder: 'Paste the returned JSON here…', 'aria-label': 'Analysis result JSON' }), jsonFile = input('', { type: 'file', accept: '.json,application/json', class: 'hidden-input', 'aria-label': 'Choose analysis result JSON' }), status = h('p', { class: 'notice', 'aria-live': 'polite' });
    jsonFile.addEventListener('change', async () => { const f = jsonFile.files[0]; if (!f)
        return; if (f.size > 4 * 1024 * 1024) {
        toast('Analysis JSON exceeds 4 MiB.', true);
        return;
    } resultText.value = await f.text(); });
    const stage = button('Validate & stage for review', () => ctx.run(async () => { stage.disabled = true; try {
        const r = await ctx.call('result.import', { result: resultText.value });
        ctx.resultId = r.result_id;
        ctx.view = 'review';
        toast(r.replayed ? 'Existing analysis reopened. No duplicate effects.' : 'Analysis staged. Confirmed stock is unchanged.');
        await ctx.refresh();
    }
    finally {
        stage.disabled = false;
    } }), { variant: 'primary', name: 'review' });
    stack.append(h('section', { class: 'panel' }, step(3, 'Import the observations', button('Choose JSON file', () => jsonFile.click(), { name: 'folder' })), h('div', { class: 'panel-body' }, resultText, jsonFile, h('div', { class: 'actions' }, button('Validate only', () => ctx.run(async () => { const r = await ctx.call('result.validate', { result: resultText.value }); status.textContent = `Valid structure and source binding · ${r.observations} observations. Recognition accuracy is not verified.`; })), stage), status, h('p', { class: 'notice' }, 'Malformed, mismatched or replayed results cannot silently increase stock. A fenced JSON block is also accepted.'))));
}
export async function reviewView(ctx, host) {
    host.append(pageHeading('Keep the object. Add the observation.', 'Review clear matches together. Leave uncertain identities and counts unresolved.', button('Back to capture', () => ctx.navigate('capture'), { name: 'camera' })));
    if (!ctx.state.results.length) {
        host.append(h('section', { class: 'panel' }, empty('No analysis to review yet.', 'Import the JSON returned from your photo analysis. Proposed observations stay separate from confirmed inventory.', button('Go to Capture', () => ctx.navigate('capture'), { variant: 'primary' }))));
        return;
    }
    if (!ctx.resultId || !ctx.state.results.some(r => r.id === ctx.resultId))
        ctx.resultId = ctx.state.results[0].id;
    const result = await ctx.call('result.get', { result_id: ctx.resultId }), rmeta = ctx.state.results.find(r => r.id === result.id), session = ctx.state.sessions.find(s => s.id === rmeta.session_id), isSalvage = !!session?.donor_id;
    const rail = h('div', { class: 'list-rail' }, ctx.state.results.map(r => h('button', { class: r.id === result.id ? 'selected' : '', onClick: () => ctx.run(async () => { ctx.resultId = r.id; await ctx.navigate('review'); }) }, h('strong', {}, r.external_id), h('small', {}, `${r.pending} to review / ${r.total} total`), h('small', {}, date(r.created_at)))));
    const rows = h('div', {}), controls = [];
    for (const obs of result.observations) {
        const p = obs.payload, reviewed = !['pending', 'deferred'].includes(obs.status);
        const picked = input('', { type: 'checkbox', checked: !reviewed && obs.status === 'pending', disabled: reviewed, 'aria-label': 'Select ' + p.candidate.name });
        let recommended = 'defer';
        if (p.kind === 'printed_image')
            recommended = 'ignore';
        else if (obs.candidates.length === 1 && obs.candidates[0].strength === 'strong-context')
            recommended = 'match:' + obs.candidates[0].id;
        else if (!obs.candidates.length && p.kind !== 'unknown' && p.quantity.basis === 'exact')
            recommended = p.kind === 'object' && p.quantity.amount === '1' ? 'new_individual' : 'new_lot';
        const choices = [['defer', 'Leave unresolved'], ['ignore', 'Not a physical object'], ['new_individual', 'New individual possession'], ['new_lot', 'New stock lot'], ...ctx.state.items.map(i => ['match:' + i.id, 'Same item: ' + i.name])];
        const action = select(choices, recommended, { disabled: reviewed, 'aria-label': 'Decision for ' + p.candidate.name }), name = input(p.candidate.name, { maxLength: 240, disabled: reviewed }), qty = input(p.quantity.basis === 'exact' ? p.quantity.amount || '' : '', { placeholder: 'Unknown', disabled: reviewed }), distinct = input('', { type: 'checkbox', disabled: reviewed });
        const newInfo = h('label', { class: 'checkline' }, distinct, 'This is a separate physical object, not another view of a listed item.');
        newInfo.hidden = !obs.candidates.length;
        const thumb = h('div', { class: 'review-thumb' }, h('img', { src: '/api/images/' + p.sources[0].image_id, alt: 'Source region for ' + p.candidate.name, loading: 'lazy' }));
        thumb.querySelector('img').addEventListener('error', e => { e.target.hidden = true; thumb.append(h('small', {}, 'Image not retained')); }, { once: true });
        const sourceInfo = details('Source regions, markings & alternatives', { sources: p.sources, visible_markings: p.markings, candidate_claims: p.candidate, quantity_evidence: p.quantity, possible_existing: obs.candidates, confidence: p.confidence === undefined ? 'not supplied' : `${p.confidence} (advisory, not calibrated)` });
        const candidate = isSalvage ? select([['', 'No prior candidate'], ...ctx.state.salvage.filter(c => c.donor_id === session.donor_id && !['recovered', 'disposed', 'unusable'].includes(c.status)).map(c => [c.id, c.name])], '') : null;
        rows.append(h('article', { class: 'review-row' }, picked, thumb, h('div', {}, h('div', { class: 'review-title' }, h('h3', {}, p.candidate.name), badge(reviewed ? obs.status : p.kind === 'printed_image' ? 'Printed depiction' : p.quantity.basis === 'unknown' ? 'Unknown count' : p.quantity.basis, reviewed ? 'green' : p.quantity.basis === 'exact' ? 'neutral' : 'amber')), h('p', { class: 'review-notes' }, p.markings.length ? 'Visible: ' + p.markings.join(' · ') : 'No readable markings recorded'), p.uncertainty.length ? h('p', { class: 'review-issues' }, p.uncertainty.join(' · ')) : null, tagList(p.suggested_tags), reviewed ? h('p', { class: 'notice' }, 'Already reviewed. Correct identity links from the item history; reimport will not add stock.') : h('div', { class: 'review-controls' }, field('Decision', action), field('Reviewed name', name), field('Count / amount', qty)), !reviewed ? newInfo : null, candidate && !reviewed ? field('Recovered candidate (optional)', candidate) : null, sourceInfo, !reviewed ? button('Request a close-up', () => { action.value = 'defer'; const prompt = `Please take a close-up of ${p.candidate.name}. Focus on readable markings, distinguishing features and quantity. Add the selected photo to this session and prepare a new analysis request. Do not infer hidden markings.`; dialog('Resolve an uncertain object', h('p', {}, prompt), button('Copy request', () => ctx.run(async () => { await navigator.clipboard.writeText(prompt); toast('Close-up request copied.'); }))); }, { variant: 'ghost' }) : null)));
        controls.push({ obs, picked, action, name, qty, distinct, candidate });
    }
    const globalDistinct = input('', { type: 'checkbox' }), hazards = input('', { type: 'checkbox' }), usable = input('', { type: 'checkbox' });
    const preview = button('Preview selected changes', () => ctx.run(async () => { const decisions = controls.filter(c => c.picked.checked).map(c => { const action = c.action.value; const base = { observation_id: c.obs.id, action: action.startsWith('match:') ? 'match' : action, name: c.name.value, tags: c.obs.payload.suggested_tags, reason: 'Owner batch-reviewed observation' }; if (action.startsWith('match:'))
        base.item_id = action.slice(6); if (action === 'new_lot') {
        base.quantity = c.qty.value.trim() || null;
        base.unit = c.obs.payload.quantity.unit;
    } if (action.startsWith('new_')) {
        base.confirm_different = c.distinct.checked || globalDistinct.checked;
        base.location_id = session?.location_id || null;
        if (!isSalvage && usable.checked) {
            base.condition = 'working';
            base.availability = 'available';
        }
        if (c.candidate?.value)
            base.candidate_id = c.candidate.value;
    } return base; }); if (!decisions.length) {
        toast('Select at least one unresolved observation.', true);
        return;
    } const plan = await ctx.call('plan.reconcile', { result_id: result.id, decisions, hazards_reviewed: hazards.checked }); ctx.showPlan(plan); }), { variant: 'primary', name: 'review' });
    host.append(h('div', { class: 'split' }, rail, h('section', { class: 'panel' }, h('div', { class: 'panel-heading' }, h('h3', {}, session?.title || 'Analysis review'), badge(isSalvage ? 'Donor recovery' : 'No stock changed yet', 'blue')), h('div', { class: 'review-summary' }, 'Matching adds evidence, never units. Counts from overlapping views are not summed. ', result.payload.coverage_notes.join(' ')), rows, h('div', { class: 'panel-body' }, h('label', { class: 'checkline' }, globalDistinct, 'All rows I choose as “new” represent distinct physical objects or stock—not duplicate views.'), isSalvage ? h('label', { class: 'checkline' }, hazards, 'I reviewed electrical / stored-energy / battery hazards. These parts are physically recovered, not guesses about internal contents.') : h('label', { class: 'checkline' }, usable, 'For new records only: I confirm the stated quantity, ownership and usable condition.'), isSalvage ? h('p', { class: 'notice' }, 'Recovered parts stay untested and unavailable until you record their condition/test.') : null), h('div', { class: 'sticky-actions' }, h('small', {}, 'One reviewed batch. One transactional commit.'), preview))));
}
