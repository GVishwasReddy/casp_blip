// End-to-end check of src/lib/api.js on the Firebase adapter, against the Auth + Firestore emulators.
// Run with `npm run test:backend` (starts the emulators, runs this, stops them).
import assert from 'node:assert/strict';

const mem = new Map();
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => mem.set(k, String(v)),
  removeItem: (k) => mem.delete(k),
};
globalThis.document = { documentElement: { dataset: {} } }; // state.js reads the theme at import

const api = await import('../src/lib/api.js');
const state = await import('../src/state.js');
const { createFirebaseAdapter } = await import('../src/lib/firebase-adapter.js');

const emulatorHost = (process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080').split(':')[0];
api.useAdapter(createFirebaseAdapter(
  { apiKey: 'demo-key', authDomain: 'demo-clasp.firebaseapp.com', projectId: 'demo-clasp', appId: 'demo' },
  { emulatorHost, newRef: api.newRef },
));

const email = `asha+${Date.now()}@example.com`;

// Accounts
assert.equal((await api.signUp('Asha', email, 'short')).field, 'password', 'validation runs before Firebase');
const up = await api.signUp('Asha', ` ${email.toUpperCase()} `, 'correct-horse');
assert.equal(up.ok, true, up.error);
assert.equal(up.user.email, email);
assert.equal(state.get('user').name, 'Asha');
const dup = await api.signUp('Asha', email, 'correct-horse');
assert.deepEqual([dup.ok, dup.field], [false, 'email'], 'duplicate email is reported on the email field');

assert.equal((await api.signOut()).ok, true);
assert.equal(state.get('user'), null);
assert.equal((await api.currentUser()).user, null);
const wrong = await api.signIn(email, 'wrong-password');
const unknown = await api.signIn(`nobody+${Date.now()}@example.com`, 'correct-horse');
assert.equal(wrong.ok, false);
assert.equal(wrong.error, unknown.error, 'same message for wrong password and unknown email');
assert.equal((await api.signIn(email, 'correct-horse')).ok, true);
assert.equal((await api.currentUser()).user.name, 'Asha', 'display name survives sign-in');

// Reservations
assert.equal((await api.getOrder()).order, null);
const order = { colorway: 'charcoal', qty: 2, city: 'Bengaluru', pincode: '560001', total: 1 };
const saved = await api.saveOrder(order);
assert.equal(saved.ok, true, saved.error);
assert.match(saved.order.ref, /^CLASP-[A-HJ-NP-Z2-9]{6}$/);
assert.equal(saved.order.total, 2 * 4999, 'total computed by api.js, accepted by the rules');

const again = await api.saveOrder({ ...order, qty: 3, colorway: 'cream' });
assert.equal(again.ok, true, again.error);
assert.equal(again.order.ref, saved.order.ref, 'editing keeps the reference');
const got = (await api.getOrder()).order;
assert.deepEqual([got.qty, got.colorway, got.total, got.ref], [3, 'cream', 3 * 4999, saved.order.ref]);
assert.match(got.savedAt, /^\d{4}-\d\d-\d\dT/, 'server timestamp comes back as ISO');

for (const bad of [{ ...order, qty: 9 }, { ...order, pincode: '12' }, { ...order, city: '' }, { ...order, colorway: 'pink' }]) {
  assert.equal((await api.saveOrder(bad)).ok, false);
}

await api.signOut();
assert.equal((await api.saveOrder(order)).ok, false, 'signed out cannot reserve');
assert.equal((await api.getOrder()).order, null);

console.log('firebase.check: all assertions passed');
process.exit(0); // the Firebase SDK keeps sockets open
