// The ONLY module sections import for accounts and pre-order reservations.
// Every function is async and resolves to { ok: true, ... } or { ok: false, field, error }.
// Validation lives here (trust boundary) so it also holds when the adapter is swapped.
//
// BACKEND SWAP: replace the `adapter` object below (the only place that touches storage).
//   Firebase: signUp -> createUserWithEmailAndPassword + updateProfile({displayName}); signIn ->
//     signInWithEmailAndPassword; signOut -> signOut(auth); currentUser -> resolve auth.currentUser
//     via onAuthStateChanged; saveOrder/getOrder -> setDoc/getDoc on `orders/{uid}` (enforce owner-only
//     reads and the price/qty rules in Firestore security rules; never trust the client total).
//   Supabase: supabase.auth.signUp / signInWithPassword / signOut / getUser, and upsert/select on an
//     `orders` table with row-level security (user_id = auth.uid()).
//   Map errors to { ok:false, field, error } and return users as { email, name }. Hash/salt code goes away.
// The default adapter is a localStorage MOCK: no server, no real security, no payment.
import { set } from '../state.js';

export const PRICE = 4999;
export const MAX_QTY = 5;
export const COLORWAYS = ['charcoal', 'cream', 'coral'];

const ok = (extra = {}) => ({ ok: true, ...extra });
const fail = (field, error) => ({ ok: false, field, error });
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const normEmail = (email) => String(email ?? '').trim().toLowerCase();

export function validateEmail(email) {
  const value = normEmail(email);
  return EMAIL_RE.test(value) && value.length <= 254 ? ok({ value }) : fail('email', 'Enter a valid email address.');
}

export function validatePassword(password) {
  const p = String(password ?? '');
  return p.length >= 8 && p.length <= 200 ? ok() : fail('password', 'Password must be at least 8 characters.');
}

// Indian PIN code: 6 digits, first digit 1-9.
export function validatePincode(pincode) {
  const value = String(pincode ?? '').trim();
  return /^[1-9][0-9]{5}$/.test(value) ? ok({ value }) : fail('pincode', 'Enter a valid 6-digit pincode.');
}

export function validateQty(qty) {
  const n = typeof qty === 'string' && qty.trim() === '' ? NaN : Number(qty);
  return Number.isInteger(n) && n >= 1 && n <= MAX_QTY ? ok({ value: n }) : fail('qty', `Choose 1 to ${MAX_QTY} units.`);
}

export function validateCity(city) {
  const value = String(city ?? '').trim().replace(/\s+/g, ' ');
  return value.length >= 2 && value.length <= 60 ? ok({ value }) : fail('city', 'Enter your shipping city.');
}

const REF_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 32 symbols, no look-alikes, so byte % 32 is unbiased
export const newRef = () => 'CLASP-' + [...crypto.getRandomValues(new Uint8Array(6))].map((b) => REF_CHARS[b % 32]).join('');

// ---- adapter: localStorage mock. Swap this whole object for Firebase/Supabase (see top of file). ----
const KEYS = { users: 'clasp-users', session: 'clasp-session', orders: 'clasp-orders' };
const read = (key, fallback) => {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
};
const write = (key, value) => localStorage.setItem(key, JSON.stringify(value));
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const hashPassword = async (password, salt) =>
  hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${salt}:${password}`)));
const sameHash = (a, b) => { // constant-time-ish: no early exit on the first differing character
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
};
const STORAGE_ERR = 'Could not save. Check that browser storage is enabled.';
const DUMMY_SALT = '0'.repeat(32);

export const adapter = {
  async signUp({ name, email, password }) {
    if (!globalThis.crypto?.subtle) return fail(null, 'This browser cannot create accounts on an insecure page.');
    const users = read(KEYS.users, {});
    if (Object.hasOwn(users, email)) return fail('email', 'An account with this email already exists.');
    const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
    users[email] = { name, email, salt, hash: await hashPassword(password, salt) };
    const user = { email, name };
    try { write(KEYS.users, users); write(KEYS.session, user); } catch { return fail(null, STORAGE_ERR); }
    return ok({ user });
  },
  async signIn({ email, password }) {
    if (!globalThis.crypto?.subtle) return fail(null, 'This browser cannot sign in on an insecure page.');
    const users = read(KEYS.users, {});
    const u = Object.hasOwn(users, email) ? users[email] : null;
    const hash = await hashPassword(password, u?.salt ?? DUMMY_SALT); // hash even for unknown emails, so timing does not reveal them
    if (!u || !sameHash(hash, u.hash)) return fail('password', 'Email or password is incorrect.');
    const user = { email: u.email, name: u.name };
    try { write(KEYS.session, user); } catch { return fail(null, STORAGE_ERR); }
    return ok({ user });
  },
  async signOut() {
    localStorage.removeItem(KEYS.session);
    return ok();
  },
  async currentUser() {
    return read(KEYS.session, null);
  },
  async saveOrder(user, order) {
    const all = read(KEYS.orders, {});
    all[user.email] = { ...order, ref: all[user.email]?.ref ?? newRef(), savedAt: new Date().toISOString() };
    try { write(KEYS.orders, all); } catch { return fail(null, STORAGE_ERR); }
    return ok({ order: all[user.email] });
  },
  async getOrder(user) {
    return read(KEYS.orders, {})[user.email] ?? null;
  },
};

// ---- public API ----
const run = async (fn) => {
  try { return await fn(); } catch (e) { console.warn('[clasp] api error:', e?.name); return fail(null, 'Something went wrong. Try again.'); } // name only: never log values
};

export const signUp = (name, email, password) => run(async () => {
  const n = String(name ?? '').trim().replace(/\s+/g, ' ').slice(0, 80);
  if (!n) return fail('name', 'Enter your name.');
  const e = validateEmail(email);
  if (!e.ok) return e;
  const p = validatePassword(password);
  if (!p.ok) return p;
  const r = await adapter.signUp({ name: n, email: e.value, password: String(password) });
  if (r.ok) set('user', r.user);
  return r;
});

export const signIn = (email, password) => run(async () => {
  const e = validateEmail(email);
  if (!e.ok) return e;
  if (!password) return fail('password', 'Enter your password.');
  const r = await adapter.signIn({ email: e.value, password: String(password) });
  if (r.ok) set('user', r.user);
  return r;
});

export const signOut = () => run(async () => {
  const r = await adapter.signOut();
  if (r.ok) set('user', null);
  return r;
});

export const currentUser = () => run(async () => ok({ user: (await adapter.currentUser()) ?? null }));

// order: { colorway, qty, city, pincode }. Total and reference are decided here, never by the caller.
export const saveOrder = (order) => run(async () => {
  const user = await adapter.currentUser();
  if (!user) return fail(null, 'Sign in to reserve.');
  const qty = validateQty(order?.qty);
  if (!qty.ok) return qty;
  if (!COLORWAYS.includes(order?.colorway)) return fail('colorway', 'Choose a colorway.');
  const city = validateCity(order?.city);
  if (!city.ok) return city;
  const pin = validatePincode(order?.pincode);
  if (!pin.ok) return pin;
  return adapter.saveOrder(user, { colorway: order.colorway, qty: qty.value, total: qty.value * PRICE, city: city.value, pincode: pin.value });
});

export const getOrder = () => run(async () => {
  const user = await adapter.currentUser();
  return ok({ order: user ? await adapter.getOrder(user) : null });
});

// Restore the session into state.user as soon as this module loads (not only when the section mounts).
if (typeof localStorage !== 'undefined') currentUser().then((r) => { if (r.ok && r.user) set('user', r.user); });
