// Firestore security rules check. Needs the Firestore emulator; run with `npm run test:backend`.
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, setDoc, getDoc, updateDoc, deleteDoc, serverTimestamp, Timestamp, setLogLevel } from 'firebase/firestore';

setLogLevel('silent'); // expected PERMISSION_DENIED rejections would otherwise flood the output

const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080').split(':');
const env = await initializeTestEnvironment({
  projectId: 'demo-clasp',
  firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'), host, port: Number(port) },
});

const alice = env.authenticatedContext('alice', { email: 'alice@example.com' }).firestore();
const bob = env.authenticatedContext('bob', { email: 'bob@example.com' }).firestore();
const anon = env.unauthenticatedContext().firestore();

const good = () => ({
  uid: 'alice', email: 'alice@example.com', colorway: 'charcoal', qty: 2, total: 9998,
  city: 'Bengaluru', pincode: '560001', ref: 'CLASP-AB23CD', createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
});
const mine = (db) => doc(db, 'orders', 'alice');

let n = 0;
const expect = async (label, p, pass) => { await (pass ? assertSucceeds(p) : assertFails(p)); n++; console.log(`  ok  ${label}`); };

await env.clearFirestore();

// Create: only valid data, only by the owner
for (const [label, patch] of [
  ['wrong total', { total: 1 }],
  ['qty above max', { qty: 6, total: 6 * 4999 }],
  ['qty zero', { qty: 0, total: 0 }],
  ['fractional qty', { qty: 1.5, total: 1.5 * 4999 }],
  ['unknown colorway', { colorway: 'pink' }],
  ['retired colorway (coral)', { colorway: 'coral' }],
  ['bad pincode', { pincode: '056001' }],
  ['short city', { city: 'B' }],
  ['city not in the list', { city: 'Atlantis' }],
  ['pincode of another city', { pincode: '110001' }],
  ['city in different case', { city: 'bengaluru' }],
  ['malformed ref', { ref: 'CLASP-0OIL11' }],
  ['email not the signed-in one', { email: 'someone@example.com' }],
  ['uid not the owner', { uid: 'bob' }],
  ['client-chosen timestamp', { updatedAt: Timestamp.fromMillis(0) }],
  ['extra field', { paid: true }],
]) await expect(`reject create: ${label}`, setDoc(mine(alice), { ...good(), ...patch }), false);
await expect('reject create: missing field', setDoc(mine(alice), (({ city, ...rest }) => rest)(good())), false);
await expect('reject create: signed out', setDoc(mine(anon), good()), false);
await expect('reject create: in someone else\'s doc', setDoc(mine(bob), good()), false);
await expect('reject create: outside /orders', setDoc(doc(alice, 'users', 'alice'), { name: 'x' }), false);
await expect('allow create: valid reservation', setDoc(mine(alice), good()), true);

// Read: owner only
await expect('allow read: owner', getDoc(mine(alice)), true);
await expect('reject read: other user', getDoc(mine(bob)), false);
await expect('reject read: signed out', getDoc(mine(anon)), false);

// Update: valid edits keep ref and createdAt
await expect('allow update: change qty and colorway',
  updateDoc(mine(alice), { qty: 3, total: 3 * 4999, colorway: 'cream', updatedAt: serverTimestamp() }), true);
await expect('allow update: move to another city with its pincode',
  updateDoc(mine(alice), { city: 'Mumbai', pincode: '400001', updatedAt: serverTimestamp() }), true);
await expect('reject update: city without its pincode', updateDoc(mine(alice), { city: 'Delhi', updatedAt: serverTimestamp() }), false);
await expect('reject update: change ref', updateDoc(mine(alice), { ref: 'CLASP-ZZZZZZ', updatedAt: serverTimestamp() }), false);
await expect('reject update: change createdAt', updateDoc(mine(alice), { createdAt: serverTimestamp(), updatedAt: serverTimestamp() }), false);
await expect('reject update: total out of step', updateDoc(mine(alice), { qty: 4, updatedAt: serverTimestamp() }), false);
await expect('reject update: by other user', updateDoc(mine(bob), { qty: 1, total: 4999, updatedAt: serverTimestamp() }), false);

// Delete: closed
await expect('reject delete: owner', deleteDoc(mine(alice)), false);

await env.cleanup();
console.log(`rules.check: ${n} checks passed`);
