// Firebase backend for src/lib/api.js: Firebase Auth (email + password) and one Firestore document per
// reservation at orders/{uid}. Loaded on demand by api.js only when Firebase is configured, so the mock
// build never downloads the SDK.
//
// api.js has already validated and normalised every input, and it computes the total. The Firestore rules
// (firestore.rules) check all of it again on the server, because the browser cannot be trusted.
import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth, connectAuthEmulator, createUserWithEmailAndPassword, signInWithEmailAndPassword,
  signOut as fbSignOut, updateProfile, GoogleAuthProvider, signInWithPopup, onAuthStateChanged,
  setPersistence, browserLocalPersistence, browserSessionPersistence,
} from 'firebase/auth';
import {
  getFirestore, connectFirestoreEmulator, doc, runTransaction, getDoc, serverTimestamp,
} from 'firebase/firestore/lite';

const ok = (extra = {}) => ({ ok: true, ...extra });
const fail = (field, error) => ({ ok: false, field, error });

// Firebase error codes -> the { field, error } shape the drawer already renders.
// Wrong password and unknown email share one message, so an attacker cannot probe which emails exist.
const BAD_LOGIN = 'Email or password is incorrect.';
const AUTH_ERRORS = {
  'auth/email-already-in-use': ['email', 'An account with this email already exists.'],
  'auth/invalid-email': ['email', 'Enter a valid email address.'],
  'auth/weak-password': ['password', 'Password must be at least 8 characters.'],
  'auth/password-does-not-meet-requirements': ['password', 'Choose a stronger password.'],
  'auth/invalid-credential': ['password', BAD_LOGIN],
  'auth/invalid-login-credentials': ['password', BAD_LOGIN],
  'auth/user-not-found': ['password', BAD_LOGIN],
  'auth/wrong-password': ['password', BAD_LOGIN],
  'auth/user-disabled': [null, 'This account is disabled.'],
  'auth/too-many-requests': [null, 'Too many attempts. Wait a minute and try again.'],
  'auth/network-request-failed': [null, 'No connection. Check your internet and try again.'],
  'auth/popup-blocked': [null, 'Your browser blocked the Google window. Allow pop-ups for this site and try again.'],
  'auth/popup-closed-by-user': [null, 'Google sign-in was closed before it finished.'],
  'auth/cancelled-popup-request': [null, 'Google sign-in was cancelled.'],
  'auth/operation-not-allowed': [null, 'This sign-in method is not turned on yet.'],
  'auth/unauthorized-domain': [null, 'Google sign-in is not allowed on this web address yet.'],
};
const mapAuthError = (e) => {
  const hit = AUTH_ERRORS[e?.code];
  if (hit) return fail(...hit);
  throw e; // unexpected: api.js turns it into a generic message and logs only the error name
};

const toUser = (u) => (u ? { email: u.email, name: u.displayName || u.email.split('@')[0] } : null);

// Firestore Timestamp -> ISO string, so the order has the same shape as the mock's.
const toOrder = (data) => {
  if (!data) return null;
  const { colorway, qty, total, city, pincode, ref, updatedAt } = data;
  return { colorway, qty, total, city, pincode, ref, savedAt: updatedAt?.toDate?.().toISOString() ?? null };
};

/**
 * @param {object} config  Firebase web config ({ apiKey, authDomain, projectId, appId, ... }).
 * @param {object} [opts]
 * @param {string|null} [opts.emulatorHost]  e.g. '127.0.0.1' to use the local Auth + Firestore emulators.
 * @param {() => string} opts.newRef  Reference generator from api.js (CLASP-XXXXXX).
 * @param {string} [opts.appName]  Separate app instance name (tests).
 */
export function createFirebaseAdapter(config, { emulatorHost = null, newRef, appName = '[DEFAULT]' } = {}) {
  const app = getApps().find((a) => a.name === appName) ?? initializeApp(config, appName);
  const auth = getAuth(app);
  const db = getFirestore(app);
  if (emulatorHost) {
    connectAuthEmulator(auth, `http://${emulatorHost}:9099`, { disableWarnings: true });
    connectFirestoreEmulator(db, emulatorHost, 8080);
  }
  const ready = () => auth.authStateReady();
  // "Keep me signed in": api.js stores the choice in localStorage before every sign-in call.
  const remember = async () => {
    let keep = true;
    try { keep = localStorage.getItem('clasp-remember') !== '0'; } catch { /* storage blocked: keep the default */ }
    await setPersistence(auth, keep ? browserLocalPersistence : browserSessionPersistence);
  };

  return {
    async signUp({ name, email, password }) {
      let cred;
      await remember();
      try { cred = await createUserWithEmailAndPassword(auth, email, password); } catch (e) { return mapAuthError(e); }
      await updateProfile(cred.user, { displayName: name });
      return ok({ user: { email: cred.user.email, name } });
    },
    async signIn({ email, password }) {
      await remember();
      try {
        const cred = await signInWithEmailAndPassword(auth, email, password);
        return ok({ user: toUser(cred.user) });
      } catch (e) { return mapAuthError(e); }
    },
    // Google opens a pop-up. The signed-in user then arrives through onChange, as with Supabase's redirect.
    async signInWithGoogle() {
      await remember();
      try { await signInWithPopup(auth, new GoogleAuthProvider()); } catch (e) { return mapAuthError(e); }
      return ok();
    },
    async emailLink() {
      return fail(null, 'Email links are not available yet. Use your password or Google.');
    },
    async onChange(cb) {
      onAuthStateChanged(auth, (u) => cb(toUser(u)));
    },
    async signOut() {
      await fbSignOut(auth);
      return ok();
    },
    async currentUser() {
      await ready(); // the persisted session is restored asynchronously on page load
      return toUser(auth.currentUser);
    },
    // One reservation per account. Saving again edits it and keeps its reference and creation time.
    async saveOrder(_user, order) {
      await ready();
      const u = auth.currentUser;
      if (!u) return fail(null, 'Sign in to reserve.');
      const ref = doc(db, 'orders', u.uid);
      const saved = await runTransaction(db, async (tx) => {
        const prev = await tx.get(ref);
        const keep = prev.exists() ? prev.data() : null;
        const data = {
          ...order,
          uid: u.uid,
          email: u.email,
          ref: keep?.ref ?? newRef(),
          createdAt: keep?.createdAt ?? serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        tx.set(ref, data);
        return data;
      });
      // serverTimestamp() has no value on the client until it is read back, so report the local time here.
      return ok({ order: { ...toOrder(saved), savedAt: new Date().toISOString() } });
    },
    async getOrder() {
      await ready();
      const u = auth.currentUser;
      if (!u) return null;
      const snap = await getDoc(doc(db, 'orders', u.uid));
      return snap.exists() ? toOrder(snap.data()) : null;
    },
  };
}
