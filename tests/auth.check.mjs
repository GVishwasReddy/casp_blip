// Self-check for src/lib/api.js (and the auth.js re-export). Run: node tests/auth.check.mjs
import assert from 'node:assert/strict';

const mem = new Map();
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => mem.set(k, String(v)),
  removeItem: (k) => mem.delete(k),
};

const tab = new Map();
globalThis.sessionStorage = {
  getItem: (k) => (tab.has(k) ? tab.get(k) : null),
  setItem: (k, v) => tab.set(k, String(v)),
  removeItem: (k) => tab.delete(k),
};
globalThis.document = { documentElement: { dataset: {} } }; // state.js reads the theme at import
const auth = await import('../src/lib/api.js');
const state = await import('../src/state.js');
const legacy = await import('../src/lib/auth.js');
assert.equal(legacy.signIn, auth.signIn, 'auth.js must re-export api.js');

// Pure validators
assert.deepEqual(auth.validateEmail('  A@B.co '), { ok: true, value: 'a@b.co' });
assert.equal(auth.validateEmail('bad').ok, false);
assert.equal(auth.validateEmail('').field, 'email');
assert.equal(auth.validatePassword('1234567').ok, false);
assert.equal(auth.validatePassword('12345678').ok, true);
assert.equal(auth.validatePincode('560001').ok, true);
assert.equal(auth.validatePincode('056001').ok, false);
assert.equal(auth.validatePincode('56000').ok, false);
assert.equal(auth.validatePincode('5600011').ok, false);
assert.equal(auth.validateQty('3').ok, true);
for (const q of ['0', '6', '1.5', '', 'x', null]) assert.equal(auth.validateQty(q).ok, false, `qty ${q}`);
assert.equal(auth.validateCity(' B ').ok, false);
assert.equal(auth.validateCity(' New  Delhi ').value, 'New Delhi');

// City and pincode must match
assert.equal(auth.validatePincode('560001', 'Bengaluru').ok, true);
assert.equal(auth.validatePincode('400001', 'Bengaluru').field, 'pincode');
assert.equal(auth.validateCity('Atlantis').field, 'city');

// Account flow
const bad = await auth.signUp('Asha', 'asha@example.com', 'short');
assert.equal(bad.ok, false);
assert.equal(bad.field, 'password');

const up = await auth.signUp('Asha', ' Asha@Example.com ', 'correct-horse');
assert.equal(up.ok, true);
assert.equal(up.user.email, 'asha@example.com');
assert.equal(state.get('user').name, 'Asha', 'signUp sets state.user');
assert.equal((await auth.signUp('Asha', 'asha@example.com', 'correct-horse')).ok, false);

const stored = mem.get('clasp-users');
assert.ok(!stored.includes('correct-horse'), 'password must not be stored in plain text');
assert.match(stored, /"hash":"[0-9a-f]{64}"/);

assert.equal((await auth.signOut()).ok, true);
assert.equal(state.get('user'), null, 'signOut clears state.user');
assert.equal((await auth.currentUser()).user, null);
assert.equal((await auth.signIn('asha@example.com', 'wrong-password')).ok, false);
assert.equal((await auth.signIn('asha@example.com', 'correct-horse')).ok, true);
assert.equal((await auth.currentUser()).user.name, 'Asha');
assert.equal((await auth.signIn('nobody@example.com', 'correct-horse')).error, (await auth.signIn('asha@example.com', 'wrong-password')).error, 'same error for unknown email and wrong password');

// Orders
assert.equal((await auth.getOrder()).order, null);
const order = { colorway: 'cream', qty: 2, city: 'Bengaluru', pincode: '560001', total: 1 };
const saved = await auth.saveOrder(order);
assert.equal(saved.ok, true);
assert.match(saved.order.ref, /^CLASP-[A-Z2-9]{6}$/);
assert.equal(saved.order.total, 2 * 4999, 'total is computed server-side, not taken from the caller');
const again = await auth.saveOrder({ ...order, qty: 3 });
assert.equal(again.order.ref, saved.order.ref, 'editing keeps the reference');
assert.equal((await auth.getOrder()).order.qty, 3);
for (const bad of [{ ...order, qty: 9 }, { ...order, pincode: '12' }, { ...order, city: '' }, { ...order, pincode: '400001' }, { ...order, colorway: 'pink' }]) {
  assert.equal((await auth.saveOrder(bad)).ok, false);
}
await auth.signOut();
assert.equal((await auth.saveOrder(order)).ok, false);
assert.equal((await auth.getOrder()).order, null);

// Session restore on module load (fresh module instance, session already in storage)
await auth.signIn('asha@example.com', 'correct-horse');
state.set('user', null);
await import('../src/lib/api.js?restore');
await new Promise((r) => setTimeout(r, 0));
assert.equal(state.get('user')?.email, 'asha@example.com', 'session restored into state.user on load');

// Remember me: unticked keeps the session in the tab only
await auth.signOut();
assert.equal((await auth.signIn('asha@example.com', 'correct-horse', false)).ok, true);
assert.ok(tab.has('clasp-session') && !mem.has('clasp-session'), 'not remembered');
assert.equal((await auth.signIn('asha@example.com', 'correct-horse', true)).ok, true);
assert.ok(mem.has('clasp-session') && !tab.has('clasp-session'), 'remembered');

// Without a backend these say so instead of failing silently
assert.equal((await auth.signInWithGoogle()).ok, false);
assert.equal(tab.has('clasp-resume'), false);
assert.equal((await auth.emailLink('bad')).field, 'email');
assert.equal((await auth.startPayment()).ok, false);

// Supabase adapter against a stand-in client
const { supabaseAdapter } = await import('../src/lib/supabase.js');
const calls = [];
const row = { ref: 'CLASP-1A2B3C4D', colorway: 'cream', qty: 2, total: 9998, city: 'Pune', pincode: '411001' };
const user = { email: 'g@example.com', user_metadata: { full_name: 'Gita' } };
let session = null;
const db = supabaseAdapter(Promise.resolve({
  auth: {
    signUp: async () => ({ data: { user, session }, error: null }),
    signInWithPassword: async () => ({ data: {}, error: { code: 'invalid_credentials' } }),
    getSession: async () => ({ data: { session } }),
  },
  from: () => ({ upsert: (values, opts) => (calls.push([values, opts]), { select: () => ({ single: async () => ({ data: row, error: null }) }) }) }),
}), 'https://example.test/');
assert.match((await db.signUp({ name: 'Gita', email: user.email, password: 'x'.repeat(8) })).error, /Check your email/);
assert.equal((await db.signIn({ email: user.email, password: 'nope' })).field, 'password');
assert.equal(await db.currentUser(), null);
session = { user };
assert.deepEqual(await db.currentUser(), { email: 'g@example.com', name: 'Gita' });
await db.saveOrder(null, { colorway: 'cream', qty: 2, city: 'Pune', pincode: '411001', total: 1 });
assert.deepEqual(calls[0], [{ colorway: 'cream', qty: 2, city: 'Pune', pincode: '411001' }, { onConflict: 'user_id' }], 'total is never sent');

// The database must offer exactly what the form offers.
const sql = (await import('node:fs')).readFileSync(new URL('../supabase/schema.sql', import.meta.url), 'utf8');
const quoted = (re) => [...sql.match(re)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
assert.deepEqual(quoted(/colorway in \(([^)]*)\)/), auth.COLORWAYS);
assert.deepEqual(quoted(/array\[([^\]]*)\]/), Object.entries(auth.CITIES).flatMap(([c, ps]) => ps.map((p) => `${c}=${p}`)));

// A backend that never answers must fail with a clear message, not hang the drawer
const realAdapter = auth.adapter;
auth.useAdapter({ ...realAdapter, currentUser: () => new Promise(() => {}), getOrder: () => new Promise(() => {}) });
auth.limits.timeoutMs = 50;
const slow = await auth.getOrder();
assert.equal(slow.ok, false);
assert.match(slow.error, /taking too long/i);
assert.equal((await auth.saveOrder({ colorway: 'charcoal', qty: 1, city: 'Bengaluru', pincode: '560001' })).ok, false);
auth.limits.timeoutMs = 12000;
auth.useAdapter(realAdapter);
assert.equal((await auth.currentUser()).ok, true, 'api works again once the backend answers');

console.log('auth.check: all assertions passed');
