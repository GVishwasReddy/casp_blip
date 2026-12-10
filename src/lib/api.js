// The ONLY module sections import for accounts and pre-order reservations.
// Every function is async and resolves to { ok: true, ... } or { ok: false, field, error }.
// Validation lives here (trust boundary) so it also holds when the adapter is swapped.
//
// Backends (docs/BACKEND.md), chosen once at load:
//   supabase  VITE_SUPABASE_URL + VITE_SUPABASE_ANON_KEY. Google, password and email link. Row-level security in supabase/.
//   firebase  VITE_FIREBASE_API_KEY + _PROJECT_ID (+ _AUTH_DOMAIN, _APP_ID). Google and password. Rules in firestore.rules.
//   mock      neither: localStorage only, no server and no real security.
// VITE_BACKEND=supabase|firebase|mock forces one. With no setting, Supabase wins when both are configured.
// No payment is taken in any of them.
import { get, set } from '../state.js';
import { supabaseAdapter } from './supabase.js';

export const PRICE = 4999;
export const MAX_QTY = 5;
export const COLORWAYS = ['charcoal', 'cream'];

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

// City -> accepted pincode prefixes (first 3 digits).
// shortcut: major cities only, prefix match (neighbouring towns can share one); use a full pincode table if users report gaps.
export const CITIES = Object.fromEntries(
  ('Agra=282,283;Ahmedabad=380,382;Ajmer=305;Aligarh=202;Amritsar=143;Aurangabad=431;Bareilly=243;Belagavi=590,591;Bengaluru=560,562;Bhopal=462;Bhubaneswar=751,752;Bikaner=334;Chandigarh=160;Chennai=600;Coimbatore=641,642;Cuttack=753,754;Dehradun=248;Delhi=110;Dhanbad=826,828;Durgapur=713;Faridabad=121;Gandhinagar=382;Ghaziabad=201;Gorakhpur=273;Guntur=522;Gurugram=122;Guwahati=781;Gwalior=474,475;Hubballi=580;Hyderabad=500,501;Imphal=795;Indore=452,453;Jabalpur=482,483;Jaipur=302,303;Jalandhar=144;Jammu=180,181;Jamshedpur=831,832;Jodhpur=342;Kalaburagi=585;Kanpur=208,209;Kochi=682,683;Kohima=797;Kolhapur=416;Kolkata=700;Kota=324,325;Kozhikode=673;Lucknow=226,227;Ludhiana=141;Madurai=625;Mangaluru=574,575;Meerut=250;Mumbai=400;Mysuru=570,571;Nagpur=440,441;Nashik=422;Navi Mumbai=400,410;New Delhi=110;Noida=201;Panaji=403;Patna=800,801;Prayagraj=211,212;Puducherry=605;Pune=410,411,412;Raipur=492,493;Rajkot=360;Ranchi=834,835;Salem=636;Shillong=793;Shimla=171;Siliguri=734;Srinagar=190,191;Surat=394,395;Thane=400,401,421;Thiruvananthapuram=695;Thrissur=680;Tiruchirappalli=620,621;Tirunelveli=627;Udaipur=313;Vadodara=390,391;Varanasi=221;Vijayawada=520,521;Visakhapatnam=530,531;Warangal=506')
    .split(';').map((s) => s.split('=')).map(([city, pins]) => [city, pins.split(',')]));

// Indian PIN code: 6 digits, first digit 1-9. With a city, the pincode must also belong to it.
export function validatePincode(pincode, city) {
  const value = String(pincode ?? '').trim();
  if (!/^[1-9][0-9]{5}$/.test(value)) return fail('pincode', 'Enter a valid 6-digit pincode.');
  if (city !== undefined && !CITIES[city]?.includes(value.slice(0, 3))) return fail('pincode', `This pincode does not match ${city}.`);
  return ok({ value });
}

export function validateQty(qty) {
  const n = typeof qty === 'string' && qty.trim() === '' ? NaN : Number(qty);
  return Number.isInteger(n) && n >= 1 && n <= MAX_QTY ? ok({ value: n }) : fail('qty', `Choose 1 to ${MAX_QTY} units.`);
}

export function validateCity(city) {
  const value = String(city ?? '').trim().replace(/\s+/g, ' ');
  return Object.hasOwn(CITIES, value) ? ok({ value }) : fail('city', 'Choose your shipping city.');
}

const REF_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 32 symbols, no look-alikes, so byte % 32 is unbiased
export const newRef = () => 'CLASP-' + [...crypto.getRandomValues(new Uint8Array(6))].map((b) => REF_CHARS[b % 32]).join('');

// "Keep me signed in": the session lives in localStorage, or in sessionStorage (gone when the tab closes).
const REMEMBER = 'clasp-remember';
export const setRemember = (on) => { try { localStorage.setItem(REMEMBER, on ? '1' : '0'); } catch {} };
export const rememberStore = {
  getItem: (k) => globalThis.sessionStorage?.getItem(k) ?? localStorage.getItem(k),
  setItem: (k, v) => {
    const keep = localStorage.getItem(REMEMBER) !== '0';
    (keep ? localStorage : sessionStorage).setItem(k, v);
    (keep ? globalThis.sessionStorage : localStorage)?.removeItem(k);
  },
  removeItem: (k) => { localStorage.removeItem(k); globalThis.sessionStorage?.removeItem(k); },
};

// ---- adapter: localStorage mock ----
const KEYS = { users: 'clasp-users', session: 'clasp-session', orders: 'clasp-orders' };
const read = (key, fallback) => {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
};
const write = (key, value) => localStorage.setItem(key, JSON.stringify(value));
const writeSession = (user) => rememberStore.setItem(KEYS.session, JSON.stringify(user));
const readSession = () => { try { return JSON.parse(rememberStore.getItem(KEYS.session)); } catch { return null; } };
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

const mockAdapter = {
  async signUp({ name, email, password }) {
    if (!globalThis.crypto?.subtle) return fail(null, 'This browser cannot create accounts on an insecure page.');
    const users = read(KEYS.users, {});
    if (Object.hasOwn(users, email)) return fail('email', 'An account with this email already exists.');
    const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
    users[email] = { name, email, salt, hash: await hashPassword(password, salt) };
    const user = { email, name };
    try { write(KEYS.users, users); writeSession(user); } catch { return fail(null, STORAGE_ERR); }
    return ok({ user });
  },
  async signIn({ email, password }) {
    if (!globalThis.crypto?.subtle) return fail(null, 'This browser cannot sign in on an insecure page.');
    const users = read(KEYS.users, {});
    const u = Object.hasOwn(users, email) ? users[email] : null;
    const hash = await hashPassword(password, u?.salt ?? DUMMY_SALT); // hash even for unknown emails, so timing does not reveal them
    if (!u || !sameHash(hash, u.hash)) return fail('password', 'Email or password is incorrect.');
    const user = { email: u.email, name: u.name };
    try { writeSession(user); } catch { return fail(null, STORAGE_ERR); }
    return ok({ user });
  },
  async signInWithGoogle() {
    return fail(null, 'Google sign-in is not connected yet.');
  },
  async emailLink() {
    return fail(null, 'Email links are not connected yet.');
  },
  async signOut() {
    rememberStore.removeItem(KEYS.session);
    return ok();
  },
  async currentUser() {
    return readSession();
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

// ---- backend choice ----
// Each import.meta.env value is written out in full so Vite replaces it at build time and drops unused code.
const env = import.meta.env ? {
  DEV: import.meta.env.DEV,
  VITE_BACKEND: import.meta.env.VITE_BACKEND,
  VITE_SUPABASE_URL: import.meta.env.VITE_SUPABASE_URL,
  VITE_SUPABASE_ANON_KEY: import.meta.env.VITE_SUPABASE_ANON_KEY,
  VITE_FIREBASE_API_KEY: import.meta.env.VITE_FIREBASE_API_KEY,
  VITE_FIREBASE_AUTH_DOMAIN: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  VITE_FIREBASE_PROJECT_ID: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  VITE_FIREBASE_APP_ID: import.meta.env.VITE_FIREBASE_APP_ID,
  VITE_FIREBASE_EMULATOR_HOST: import.meta.env.VITE_FIREBASE_EMULATOR_HOST,
} : {}; // undefined under plain node
const haveSupabase = Boolean(env.VITE_SUPABASE_URL && env.VITE_SUPABASE_ANON_KEY);
const FIREBASE_CONFIG = env.VITE_FIREBASE_API_KEY && env.VITE_FIREBASE_PROJECT_ID
  ? { apiKey: env.VITE_FIREBASE_API_KEY, authDomain: env.VITE_FIREBASE_AUTH_DOMAIN, projectId: env.VITE_FIREBASE_PROJECT_ID, appId: env.VITE_FIREBASE_APP_ID }
  : null;
const wanted = env.VITE_BACKEND || (haveSupabase ? 'supabase' : FIREBASE_CONFIG ? 'firebase' : 'mock');
export const BACKEND = (wanted === 'supabase' && haveSupabase) || (wanted === 'firebase' && FIREBASE_CONFIG) ? wanted : 'mock';

const here = () => location.origin + location.pathname;

// The Firebase SDK is code-split: it only downloads when this backend is chosen. Calls wait for it to load.
const lazyAdapter = (loading) => new Proxy({}, {
  get: (_t, name) => (name === 'onChange' || name === 'signUp' || name === 'signIn' || name === 'signInWithGoogle' || name === 'emailLink'
    || name === 'signOut' || name === 'currentUser' || name === 'saveOrder' || name === 'getOrder')
    ? async (...args) => (await loading)[name](...args)
    : undefined,
});
const firebaseLoading = () => import('./firebase-adapter.js').then((m) => m.createFirebaseAdapter(FIREBASE_CONFIG, { emulatorHost: env.VITE_FIREBASE_EMULATOR_HOST || null, newRef }));

export let adapter = BACKEND === 'supabase'
  ? supabaseAdapter(
    import('@supabase/supabase-js').then(({ createClient }) => createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY, { auth: { storage: rememberStore } })),
    typeof location === 'undefined' ? '' : here())
  : BACKEND === 'firebase' ? lazyAdapter(firebaseLoading())
    : mockAdapter;
// Tests only: run the public API against another adapter (for example Firebase on the emulators).
export function useAdapter(a) { adapter = a; }

// Off in a production build with no backend, so visitors never see a button that cannot work.
const live = BACKEND !== 'mock';
export const OAUTH = live || Boolean(env.DEV); // Google button
export const EMAIL_LINK = BACKEND === 'supabase' || (BACKEND === 'mock' && Boolean(env.DEV)); // "email me a link" button

// ---- public API ----
// A backend that never answers (offline, outage) must not leave the drawer silently stuck: give up after a while.
export const limits = { timeoutMs: 12000 }; // a plain object so tests can shorten it
const SLOW = 'This is taking too long. Check your connection and try again.';
const withTimeout = (promise) => {
  let timer;
  const slow = new Promise((resolve) => { timer = setTimeout(() => resolve(fail(null, SLOW)), limits.timeoutMs); });
  return Promise.race([promise, slow]).finally(() => clearTimeout(timer));
};
const run = async (fn) => {
  try { return await withTimeout(fn()); } catch (e) { console.warn('[clasp] api error:', e?.name); return fail(null, 'Something went wrong. Try again.'); } // name only: never log values
};

export const signUp = (name, email, password, remember = true) => run(async () => {
  const n = String(name ?? '').trim().replace(/\s+/g, ' ').slice(0, 80);
  if (!n) return fail('name', 'Enter your name.');
  const e = validateEmail(email);
  if (!e.ok) return e;
  const p = validatePassword(password);
  if (!p.ok) return p;
  setRemember(remember);
  const r = await adapter.signUp({ name: n, email: e.value, password: String(password) });
  if (r.ok) set('user', r.user);
  return r;
});

export const signIn = (email, password, remember = true) => run(async () => {
  const e = validateEmail(email);
  if (!e.ok) return e;
  if (!password) return fail('password', 'Enter your password.');
  setRemember(remember);
  const r = await adapter.signIn({ email: e.value, password: String(password) });
  if (r.ok) set('user', r.user);
  return r;
});

const RESUME = 'clasp-resume'; // reopen the drawer after coming back from Google or an email link
export const signInWithGoogle = (remember = true) => run(async () => {
  setRemember(remember);
  globalThis.sessionStorage?.setItem(RESUME, '1');
  const r = await adapter.signInWithGoogle();
  if (!r.ok) globalThis.sessionStorage?.removeItem(RESUME);
  return r;
});

export const emailLink = (email, remember = true) => run(async () => {
  const e = validateEmail(email);
  if (!e.ok) return e;
  setRemember(remember);
  return adapter.emailLink(e.value);
});

// Payment gateway goes here (create the order and verify the signature on the server, never in the browser).
export const startPayment = async () => fail(null, 'Payments are not open yet. Nothing was charged.');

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
  const pin = validatePincode(order?.pincode, city.value);
  if (!pin.ok) return pin;
  return adapter.saveOrder(user, { colorway: order.colorway, qty: qty.value, total: qty.value * PRICE, city: city.value, pincode: pin.value });
});

export const getOrder = () => run(async () => {
  const user = await adapter.currentUser();
  return ok({ order: user ? await adapter.getOrder(user) : null });
});

// Restore the session into state.user as soon as this module loads (not only when the section mounts).
const adopt = (user) => {
  if (get('user')?.email !== user?.email) set('user', user);
  if (user && globalThis.sessionStorage?.getItem(RESUME)) { sessionStorage.removeItem(RESUME); set('drawer', true); }
};
if (typeof localStorage !== 'undefined') {
  if (adapter.onChange) adapter.onChange(adopt).catch((e) => console.warn('[clasp] sign-in unavailable:', e?.name));
  else currentUser().then((r) => { if (r.ok && r.user) set('user', r.user); });
}
