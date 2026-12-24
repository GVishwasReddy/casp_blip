import './preorder.css';
import { get, set, subscribe } from '../state.js';
import { secHead } from '../lib/ui.js';
import { mountKao } from '../lib/kao.js';
import * as api from '../lib/api.js';

const COLORWAYS = [
  { id: 'charcoal', name: 'Black', hex: '#1c1c1c' },
  { id: 'cream', name: 'White', hex: '#f2f2f2' },
];
const cwName = (id) => COLORWAYS.find((c) => c.id === id)?.name ?? id;
const STEPS = ['Account', 'Your CLASP', 'Review', 'Payment'];
const STEP_OF = { auth: 1, order: 2, review: 3, done: 4 };
const fmt = (n) => `Rs ${n.toLocaleString('en-IN')}`;
const NOTE = 'Reservation only. No payment is taken.';
const X_ICON = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>';
const G_ICON = '<svg viewBox="0 0 18 18" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62z"/><path fill="currentColor" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18z"/><path fill="currentColor" d="M3.97 10.72a5.4 5.4 0 0 1 0-3.44V4.95H.96a9 9 0 0 0 0 8.1l3.01-2.33z"/><path fill="currentColor" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.59C13.46.89 11.43 0 9 0A9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58z"/></svg>';
const CHECK_ICON = '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select,textarea,[tabindex="0"]';

// Tiny DOM builder: text kids are inserted as text nodes (no innerHTML, so names cannot inject markup).
function h(tag, attrs = {}, ...kids) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v === true ? '' : String(v));
  }
  node.append(...kids.filter((x) => x !== undefined && x !== null && x !== false));
  return node;
}

// ---- module state (one section, one drawer) ----
let drawer, sheet, body, stepsEl, cta, mineEl;
let isOpen = false;
let opener = null;
let view = 'auth';
let draft = { qty: 1, city: '', pincode: '' };

// ---- form helpers ----
const field = (key, label, { hint, ...attrs } = {}) =>
  h('div', { class: 'po-field' },
    h('label', { for: `po-${key}` }, label),
    h('input', { id: `po-${key}`, name: key, 'aria-describedby': hint ? `po-hint-${key}` : null, ...attrs }),
    hint ? h('p', { class: 'po-hint', id: `po-hint-${key}` }, hint) : null,
    h('p', { class: 'po-err', id: `po-err-${key}`, 'aria-live': 'polite' }));

const clearErr = (form, key) => {
  form.querySelectorAll(key ? `#po-err-${key}` : '.po-err').forEach((p) => { p.textContent = ''; });
  form.querySelectorAll(key ? `[name="${key}"]` : '[aria-invalid]').forEach((n) => {
    n.removeAttribute('aria-invalid');
    n.setAttribute('aria-describedby', n.getAttribute('aria-describedby')?.split(' ').filter((id) => !id.startsWith('po-err-')).join(' ') || '');
    if (!n.getAttribute('aria-describedby')) n.removeAttribute('aria-describedby');
  });
};

// Inline error under the field (or the form-level slot), mark invalid, move focus to the field.
function showErr(form, key, message) {
  clearErr(form);
  const slot = (key && form.querySelector(`#po-err-${key}`)) || form.querySelector('#po-err-form');
  slot.textContent = message;
  const target = key ? form.querySelector(`[name="${key}"]`) : null;
  if (!target) return;
  target.setAttribute('aria-invalid', 'true');
  target.setAttribute('aria-describedby', [target.getAttribute('aria-describedby'), slot.id].filter(Boolean).join(' '));
  target.focus();
}

// Scrollable content + pinned footer inside one <form>.
function formView(id, title, scroll, foot, onsubmit) {
  const form = h('form', { id, class: 'po-form', novalidate: true, onsubmit, oninput: (e) => e.target.name && clearErr(form, e.target.name) },
    h('div', { class: 'po-scroll' }, h('h3', { class: 'po-h3', id: 'po-step-title', tabindex: '-1' }, title), ...scroll),
    h('div', { class: 'po-foot' }, h('p', { class: 'po-err', id: 'po-err-form', 'aria-live': 'polite' }), ...foot));
  return form;
}

const who = () => h('div', { class: 'po-who' },
  h('p', {}, 'Signed in as ', h('strong', {}, get('user')?.name)),
  h('button', { type: 'button', class: 'po-btn po-btn--ghost po-signout', onclick: signOutNow }, 'Sign out'));

const summary = (o) => h('dl', { class: 'po-summary' },
  h('dt', {}, 'Colorway'), h('dd', {}, cwName(o.colorway)),
  h('dt', {}, 'Quantity'), h('dd', {}, String(o.qty)),
  h('dt', {}, 'Price each'), h('dd', {}, `${fmt(api.PRICE)} incl. GST`),
  h('dt', {}, 'Total'), h('dd', { class: 'po-strong' }, `${fmt(o.qty * api.PRICE)} incl. GST`),
  h('dt', {}, 'Ship to'), h('dd', {}, `${o.city}, ${o.pincode}`));

// ---- views ----
function render(name, order) {
  view = name;
  const node = { auth: authView, order: () => orderView(order), review: reviewView, done: () => doneView(order) }[name]();
  body.replaceChildren(node);
  sheet.scrollTop = 0; // on short screens the sheet itself scrolls
  const cur = STEP_OF[name];
  [...stepsEl.children].forEach((li, i) => {
    const state = i + 1 < cur ? 'done' : i + 1 === cur ? 'current' : 'todo';
    li.dataset.state = state;
    state === 'current' ? li.setAttribute('aria-current', 'step') : li.removeAttribute('aria-current');
    const dot = li.firstChild;
    state === 'done' ? (dot.innerHTML = CHECK_ICON) : (dot.textContent = String(i + 1));
    li.lastChild.textContent = state === 'done' ? ' (completed)' : '';
  });
  body.querySelector('#po-step-title')?.focus({ preventScroll: true });
}

// Picks the first useful stage for the current session and order.
async function startView() {
  if (!get('user')) return render('auth');
  const { order } = await api.getOrder();
  order ? render('done', order) : render('order');
}

function authView(mode = 'signin', email = '') {
  const signup = mode === 'signup';
  const tab = (m, label) => h('button', {
    type: 'button', role: 'tab', id: `po-tab-${m}`, class: 'po-tab',
    'aria-selected': String(mode === m), 'aria-controls': 'po-auth',
    tabindex: mode === m ? '0' : '-1',
    onclick: () => swap(m),
    onkeydown: (e) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); swap(m === 'signin' ? 'signup' : 'signin'); } },
  }, label);
  const swap = (m) => {
    const keep = body.querySelector('#po-email')?.value ?? '';
    body.replaceChildren(authView(m, keep));
    body.querySelector(`#po-tab-${m}`).focus();
  };

  const remember = () => body.querySelector('#po-remember')?.checked ?? true;
  // r is an api result; a form-level message goes in the footer slot
  const report = (r, sent) => {
    const f = body.querySelector('#po-auth');
    if (!r.ok) return showErr(f, r.field, r.error);
    clearErr(f);
    if (sent) f.querySelector('#po-err-form').textContent = sent;
  };
  let google = null;
  if (api.OAUTH) {
    google = h('button', { type: 'button', class: 'po-btn po-btn--ghost po-google', onclick: async () => report(await api.signInWithGoogle(remember())) });
    google.innerHTML = `${G_ICON}<span>Continue with Google</span>`;
  }

  const form = formView('po-auth', signup ? 'Create your account' : 'Sign in to reserve',
    [
      h('div', { class: 'po-tabs', role: 'tablist', 'aria-label': 'Account' }, tab('signin', 'Sign in'), tab('signup', 'Create account')),
      google,
      google ? h('p', { class: 'po-or' }, 'or use email') : null,
      signup ? field('name', 'Name', { type: 'text', autocomplete: 'name', required: true }) : null,
      field('email', 'Email', { type: 'email', autocomplete: 'email', required: true, value: email }),
      field('password', 'Password', {
        type: 'password', autocomplete: signup ? 'new-password' : 'current-password', required: true,
        hint: signup ? 'At least 8 characters.' : null,
      }),
      h('label', { class: 'po-check' },
        h('input', { type: 'checkbox', id: 'po-remember', name: 'remember', checked: true }),
        h('span', {}, 'Keep me signed in')),
      !signup && api.EMAIL_LINK ? h('button', {
        type: 'button', class: 'po-link po-maillink',
        onclick: async () => report(await api.emailLink(body.querySelector('#po-email').value, remember()), 'Check your inbox for the sign-in link.'),
      }, 'Email me a sign-in link instead') : null,
    ],
    [h('button', { type: 'submit', class: 'po-btn' }, signup ? 'Create account' : 'Sign in'), h('p', { class: 'po-fine' }, NOTE)],
    async (e) => {
      e.preventDefault();
      const f = e.currentTarget;
      const v = Object.fromEntries(new FormData(f));
      const btn = f.querySelector('button[type=submit]');
      btn.disabled = true;
      const r = signup ? await api.signUp(v.name, v.email, v.password, Boolean(v.remember)) : await api.signIn(v.email, v.password, Boolean(v.remember));
      btn.disabled = false;
      if (!r.ok) return showErr(f, r.field, r.error);
      await startView();
    });
  form.setAttribute('role', 'tabpanel');
  form.setAttribute('aria-labelledby', `po-tab-${mode}`);
  return form;
}

function orderView(prev) {
  if (prev) { draft = { qty: prev.qty, city: prev.city, pincode: prev.pincode }; if (COLORWAYS.some((c) => c.id === prev.colorway)) set('colorway', prev.colorway); }
  const total = h('p', { id: 'po-total', class: 'po-total', 'aria-live': 'polite' });
  const qty = h('input', {
    id: 'po-qty', name: 'qty', type: 'number', min: '1', max: String(api.MAX_QTY), step: '1',
    inputmode: 'numeric', value: String(draft.qty), 'aria-describedby': 'po-total',
    oninput: () => recalc(),
  });
  const recalc = () => {
    const r = api.validateQty(qty.value);
    total.replaceChildren(...(r.ok ? [h('span', {}, 'Total '), h('span', {}, `${fmt(r.value * api.PRICE)} incl. GST`)] : []));
  };
  const bump = (d) => () => {
    qty.value = String(Math.min(api.MAX_QTY, Math.max(1, (parseInt(qty.value, 10) || 1) + d)));
    clearErr(qty.form, 'qty');
    recalc();
  };
  recalc();

  return formView('po-order', 'Your CLASP',
    [
      who(),
      h('fieldset', { class: 'po-field' },
        h('legend', {}, 'Colorway'),
        h('div', { class: 'po-swatches' }, ...COLORWAYS.map((c) => h('label', { class: 'po-swatch' },
          h('input', { type: 'radio', name: 'colorway', value: c.id, checked: get('colorway') === c.id, onchange: () => set('colorway', c.id) }),
          h('i', { class: 'po-dot', style: `background:${c.hex}`, 'aria-hidden': 'true' }),
          h('span', {}, c.name))))),
      h('div', { class: 'po-field po-qtyrow' },
        h('div', {},
          h('label', { for: 'po-qty' }, 'Quantity'),
          h('p', { class: 'po-hint' }, `${fmt(api.PRICE)} each incl. GST (pre-order price)`)),
        h('div', { class: 'po-qty' },
          h('button', { type: 'button', 'aria-label': 'Decrease quantity', onclick: bump(-1) }, '−'),
          qty,
          h('button', { type: 'button', 'aria-label': 'Increase quantity', onclick: bump(1) }, '+')),
        h('p', { class: 'po-err', id: 'po-err-qty', 'aria-live': 'polite' })),
      h('div', { class: 'po-field' },
        h('label', { for: 'po-city' }, 'Shipping city'),
        h('select', { id: 'po-city', name: 'city', autocomplete: 'address-level2', required: true,
          onchange: (e) => clearErr(e.target.form, 'pincode') }, // a mismatch error is stale once the city changes
          h('option', { value: '' }, 'Choose your city'),
          ...Object.keys(api.CITIES).map((c) => h('option', { value: c, selected: c === draft.city }, c))),
        h('p', { class: 'po-err', id: 'po-err-city', 'aria-live': 'polite' })),
      field('pincode', 'Pincode', { type: 'text', inputmode: 'numeric', autocomplete: 'postal-code', maxlength: '6', required: true, value: draft.pincode }),
    ],
    [total, h('button', { type: 'submit', class: 'po-btn' }, 'Continue to review'), h('p', { class: 'po-fine' }, NOTE)],
    (e) => {
      e.preventDefault();
      const f = e.currentTarget;
      const v = Object.fromEntries(new FormData(f));
      const bad = [api.validateQty(v.qty), api.validateCity(v.city), api.validatePincode(v.pincode, v.city)].find((r) => !r.ok);
      if (bad) return showErr(f, bad.field, bad.error);
      draft = { qty: Number(v.qty), city: api.validateCity(v.city).value, pincode: v.pincode.trim() };
      render('review');
    });
}

function reviewView() {
  const order = { colorway: get('colorway'), ...draft };
  return formView('po-review', 'Review and reserve',
    [
      who(),
      summary(order),
      h('label', { class: 'po-check' },
        h('input', { type: 'checkbox', name: 'ack', id: 'po-ack' }),
        h('span', {}, 'I understand this is a reservation and shipping dates are estimates')),
      h('p', { class: 'po-err', id: 'po-err-ack', 'aria-live': 'polite' }),
    ],
    [
      h('button', { type: 'submit', class: 'po-btn' }, 'Reserve now'),
      h('button', { type: 'button', class: 'po-btn po-btn--ghost', onclick: () => render('order') }, 'Back to details'),
      h('p', { class: 'po-fine' }, NOTE),
    ],
    async (e) => {
      e.preventDefault();
      const f = e.currentTarget;
      if (!f.elements.ack.checked) return showErr(f, 'ack', 'Tick the box to confirm you understand.');
      const btn = f.querySelector('button[type=submit]');
      btn.disabled = true;
      const r = await api.saveOrder(order);
      btn.disabled = false;
      if (!r.ok) return showErr(f, r.field === 'colorway' ? null : r.field, r.error);
      render('done', r.order);
      refreshMine();
    });
}

// Interface only: no card or bank details are ever typed into this site.
function paymentPanel(order) {
  const status = h('p', { class: 'po-fine', 'aria-live': 'polite' });
  return h('fieldset', { class: 'po-field po-pay' },
    h('legend', {}, 'Payment'),
    h('div', { class: 'po-methods' },
      ...['UPI', 'Credit or debit card', 'Net banking'].map((m, i) => h('label', { class: 'po-method' },
        h('input', { type: 'radio', name: 'po-method', checked: i === 0 }), h('span', {}, m)))),
    h('button', { type: 'button', class: 'po-btn po-btn--ghost', onclick: async () => { status.textContent = (await api.startPayment()).error; } },
      `Pay ${fmt(order.qty * api.PRICE)}`),
    status);
}

// Boarding-pass receipt: details on top, a tear line, then the reference stub.
function boardingPass(order) {
  const item = (label, value, cls) => h('div', { class: cls }, h('dt', {}, label), h('dd', {}, value));
  return h('div', { class: 'po-pass' },
    h('p', { class: 'po-pass-head' }, h('strong', {}, 'CLASP'), h('span', {}, 'Reserved, not paid')),
    h('dl', { class: 'po-pass-main' },
      item('Passenger', get('user').name, 'po-wide'),
      item('Ship to', `${order.city} ${order.pincode}`, 'po-wide po-big'),
      item('Colorway', cwName(order.colorway)),
      item('Quantity', String(order.qty)),
      item('Price each', fmt(api.PRICE)),
      item('Total incl. GST', fmt(order.qty * api.PRICE), 'po-total-cell')),
    h('div', { class: 'po-tear', 'aria-hidden': 'true' }),
    h('dl', { class: 'po-stub' }, h('dt', {}, 'Reference'), h('dd', { class: 'po-ref' }, order.ref)));
}

function doneView(order) {
  return h('div', { class: 'po-form' },
    h('div', { class: 'po-scroll' },
      h('h3', { class: 'po-h3', id: 'po-step-title', tabindex: '-1' }, 'Reservation received.'),
      boardingPass(order),
      paymentPanel(order),
      h('p', { class: 'po-fine' }, `${NOTE} Shipping dates are estimates.`)),
    h('div', { class: 'po-foot po-foot--row' },
      h('button', { type: 'button', class: 'po-btn', onclick: () => render('order', order) }, 'Edit reservation'),
      h('button', { type: 'button', class: 'po-btn po-btn--ghost', onclick: signOutNow }, 'Sign out')));
}

async function signOutNow() {
  await api.signOut();
  draft = { qty: 1, city: '', pincode: '' };
  render('auth');
  refreshMine();
}

// ---- drawer behaviour ----
const root = document.documentElement;
const inertTargets = () => ['#nav', 'main', '#footer', '#stage'].map((s) => document.querySelector(s)).filter(Boolean);

async function openDrawer() {
  if (isOpen) return;
  isOpen = true;
  opener = document.activeElement;
  await startView();
  if (!isOpen) return; // closed while loading
  root.style.setProperty('--po-sbw', `${innerWidth - root.clientWidth}px`);
  root.classList.add('po-lock');
  inertTargets().forEach((n) => { n.inert = true; });
  fitKeyboard();
  drawer.classList.add('is-open');
  body.querySelector('#po-step-title')?.focus({ preventScroll: true });
}

// On-screen keyboard: lift the sheet by the hidden part of the visual viewport, and keep the focused field in view.
const vv = window.visualViewport;
function fitKeyboard() {
  if (!drawer) return;
  // pinch zoom also shrinks and moves the visual viewport: undo it, only the keyboard counts
  const zoomed = vv?.scale > 1.01, vh = vv ? vv.height * vv.scale : innerHeight;
  const kb = Math.max(0, innerHeight - vh - (zoomed ? 0 : vv?.offsetTop ?? 0));
  drawer.style.setProperty('--po-kb', `${kb}px`);
  drawer.style.setProperty('--po-vh', `${vh}px`);
}
vv?.addEventListener('resize', fitKeyboard);
vv?.addEventListener('scroll', fitKeyboard);
document.addEventListener('focusin', (e) => {
  if (!isOpen || !sheet?.contains(e.target) || !/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
  fitKeyboard();
  setTimeout(() => e.target.scrollIntoView({ block: 'center', behavior: 'smooth' }), 300);
});

function closeDrawer() {
  if (!isOpen) return;
  isOpen = false;
  drawer.classList.remove('is-open');
  root.classList.remove('po-lock');
  inertTargets().forEach((n) => { n.inert = false; });
  (opener?.isConnected && opener !== document.body ? opener : cta).focus({ preventScroll: true });
}

function onKey(e) { // document-level so Esc and Tab work even when focus has fallen back to <body>
  if (!isOpen) return;
  if (e.key === 'Escape') return set('drawer', false);
  if (e.key !== 'Tab') return;
  const items = [...sheet.querySelectorAll(FOCUSABLE)].filter((n) => n.tabIndex >= 0 && n.getClientRects().length);
  const first = items[0];
  const last = items.at(-1);
  if (!sheet.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
  else if (e.shiftKey && (document.activeElement === first || document.activeElement.id === 'po-step-title')) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
}

// ---- section ----
async function refreshMine() {
  const user = get('user');
  const { order } = user ? await api.getOrder() : {};
  mineEl.replaceChildren();
  if (!order) return;
  mineEl.append(
    h('p', { class: 'po-mine-title' }, 'Your reservation'),
    h('p', { class: 'po-mine-ref' }, order.ref),
    h('p', { class: 'po-fine' }, `${order.qty} × ${cwName(order.colorway)}, ${fmt(order.total ?? order.qty * api.PRICE)} incl. GST`),
    h('button', { type: 'button', class: 'po-link', onclick: () => set('drawer', true) }, 'View or edit reservation'));
}

export default function mount(el) {
  cta = h('button', { type: 'button', class: 'po-btn', onclick: () => set('drawer', true) }, 'Reserve your CLASP');
  mineEl = h('div', { class: 'po-mine' });
  const face = h('canvas', { class: 'kao po-kao', 'aria-hidden': 'true' });
  const kao = mountKao(face);
  // Dot lights up when you reach for the button
  for (const [ev, m] of [['pointerenter', 'hearts'], ['focus', 'hearts'], ['pointerleave', 'idle'], ['blur', 'idle']]) cta.addEventListener(ev, () => kao.setMood(m));
  const head = h('div'); head.innerHTML = secHead('07', 'Pre-order');
  el.append(h('div', { class: 'wrap po-wrap' },
    head.firstChild,
    h('h2', { 'data-rv': 'up' }, 'Pre-order'),
    h('div', { class: 'po-offer', 'data-rv': 'up' },
      face,
      h('p', { class: 'po-price' },
        h('span', { class: 'po-amt' }, fmt(api.PRICE)),
        h('span', { class: 'po-amt-note' }, 'incl. GST. Pre-order price, may change.')),
      cta,
      h('p', { class: 'po-fine' }, NOTE),
      mineEl),
    h('div', { class: 'po-incl', 'data-rv': 'up' },
      h('h3', {}, 'What is included'),
      h('ul', {},
        h('li', {}, 'CLASP Dot keychain device'),
        h('li', {}, 'Built-in rechargeable battery'),
        h('li', {}, 'Accessories to be confirmed'),
        h('li', {}, 'Your choice of Black or White')))));

  stepsEl = h('ol', { class: 'po-steps', 'aria-label': 'Progress' },
    ...STEPS.map((t) => h('li', {}, h('span', { class: 'po-num', 'aria-hidden': 'true' }), h('span', { class: 'po-steplbl' }, t), h('span', { class: 'po-sr' }))));
  body = h('div', { class: 'po-body' });
  const close = h('button', { type: 'button', class: 'po-close', 'aria-label': 'Close', onclick: () => set('drawer', false) });
  close.innerHTML = X_ICON;
  sheet = h('div', { class: 'po-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'po-title' },
    h('div', { class: 'po-head' }, h('h2', { id: 'po-title' }, 'Reserve your CLASP'), close),
    stepsEl, body);
  drawer = h('div', { class: 'po-drawer' },
    h('div', { class: 'po-backdrop', onclick: () => set('drawer', false) }), sheet);
  document.body.append(drawer);
  document.addEventListener('keydown', onKey);

  subscribe((k, v) => {
    if (k === 'drawer') v ? openDrawer() : closeDrawer();
    else if (k === 'colorway') body.querySelectorAll('input[name=colorway]').forEach((r) => { r.checked = r.value === v; });
    else if (k === 'user') refreshMine();
  });
  refreshMine();
  if (get('drawer')) openDrawer();
}
