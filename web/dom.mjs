export function h(tag, props = {}, ...children) { const el = document.createElement(tag); for (const [k, v] of Object.entries(props || {})) {
    if (v === null || v === undefined || v === false)
        continue;
    if (k === 'class')
        el.className = v;
    else if (k.startsWith('on') && typeof v === 'function')
        el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'dataset')
        Object.assign(el.dataset, v);
    else if (k === 'value')
        el.value = v;
    else if (k === 'checked')
        el.checked = !!v;
    else if (k === 'disabled')
        el.disabled = !!v;
    else
        el.setAttribute(k, v === true ? '' : String(v));
} for (const child of children.flat(Infinity)) {
    if (child === null || child === undefined || child === false)
        continue;
    el.append(child instanceof Node ? child : document.createTextNode(String(child)));
} return el; }
const paths = { box: 'M4 7l8-4 8 4v10l-8 4-8-4z M4 7l8 4 8-4 M12 11v10', camera: 'M4 6h4l2-2h4l2 2h4v14H4z M16 13a4 4 0 1 0-8 0 4 4 0 0 0 8 0', review: 'M9 4H5v17h14V4h-4 M9 3h6v4H9z M8 13l3 3 5-6', salvage: 'M14 5l-3 3 5 5 3-3 M4 20l8-8 M17 3l4 4-3 3-4-4z', export: 'M12 3v12 M7 10l5 5 5-5 M4 16v5h16v-5', settings: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8 M12 2v3 M12 19v3 M2 12h3 M19 12h3 M5 5l2 2 M17 17l2 2 M5 19l2-2 M17 7l2-2', plus: 'M12 5v14 M5 12h14', search: 'M16 16l5 5 M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0', arrow: 'M4 12h16 M14 6l6 6-6 6', close: 'M6 6l12 12 M18 6L6 18', check: 'M4 12l5 5L20 6', clock: 'M12 8v5l4 2 M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0', folder: 'M3 6h7l2 3h9v11H3z', shield: 'M12 3l9 4v6c0 4-5 7-9 9-4-2-9-5-9-9V7z M7 12l3 3 6-6', sun: 'M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10 M12 1v3 M12 20v3 M1 12h3 M20 12h3', download: 'M12 3v12 M7 10l5 5 5-5 M3 16v5h18v-5' };
export function icon(name, size = 20) { const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.7, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' }))
    svg.setAttribute(k, String(v)); const p = document.createElementNS(svg.namespaceURI, 'path'); p.setAttribute('d', paths[name] || paths.box); svg.append(p); return svg; }
export const button = (label, onClick, { variant = 'secondary', name, ...props } = {}) => h('button', { type: 'button', class: `button ${variant}`, onClick, ...props }, name ? icon(name, 18) : null, label);
export const badge = (label, tone = 'neutral') => h('span', { class: 'badge ' + tone }, label);
export function field(label, input, help = null) { return h('label', { class: 'field' }, h('span', { class: 'field-label' }, label), input, help ? h('small', {}, help) : null); }
export function input(value = '', props = {}) { return h('input', { value, ...props }); }
export function select(options, value, props = {}) { const s = h('select', props, ...options.map(x => { const [v, label] = Array.isArray(x) ? x : [x, x]; return h('option', { value: v }, label); })); if (value !== null && value !== undefined)
    s.value = value; return s; }
export function download(name, data, type = 'application/json') { const body = typeof data === 'string' ? data : JSON.stringify(data, null, 2) + '\n'; const url = URL.createObjectURL(new Blob([body], { type })); const a = h('a', { href: url, download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
export function toast(message, error = false) { const host = document.querySelector('#notifications'); host.replaceChildren(h('div', { class: 'toast' + (error ? ' error' : '') }, icon(error ? 'shield' : 'check'), h('span', {}, message))); setTimeout(() => host.replaceChildren(), 7000); }
export function dialog(title, ...children) { const d = h('dialog', { class: 'modal' }, h('div', { class: 'modal-heading' }, h('h2', {}, title), button('Close', () => d.close(), { variant: 'icon-only', name: 'close', 'aria-label': 'Close dialog' })), h('div', { class: 'modal-body' }, children)); d.addEventListener('close', () => d.remove()); document.body.append(d); d.showModal(); return d; }
export const pretty = (value) => h('pre', { class: 'json' }, JSON.stringify(value, null, 2));
export function details(label, value) { return h('details', {}, h('summary', {}, label), typeof value === 'object' ? pretty(value) : h('p', {}, value)); }
export function empty(title, body, action = null) { return h('div', { class: 'empty' }, h('div', { class: 'empty-mark' }, icon('box', 36)), h('h2', {}, title), h('p', {}, body), action); }
export function date(value) { return value ? new Date(value).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Not observed'; }
export function kv(label, value) { return h('div', { class: 'kv' }, h('dt', {}, label), h('dd', {}, value ?? 'Unknown')); }
