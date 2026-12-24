// Supabase adapter (see supabase/schema.sql and docs/BACKEND.md). Same shape as the local mock in api.js.
const COLUMNS = 'ref,colorway,qty,total,city,pincode';
const ok = (extra = {}) => ({ ok: true, ...extra });
const fail = (field, error) => ({ ok: false, field, error });

export const toUser = (u) => (u ? { email: u.email, name: u.user_metadata?.full_name || u.user_metadata?.name || u.email.split('@')[0] } : null);

// client: a promise of a supabase-js client. redirectTo: where Google and email links come back to.
export function supabaseAdapter(client, redirectTo) {
  const auth = async () => (await client).auth;
  const orders = async () => (await client).from('orders');
  return {
    async signUp({ name, email, password }) {
      const { data, error } = await (await auth()).signUp({ email, password, options: { data: { full_name: name }, emailRedirectTo: redirectTo } });
      if (error) return fail(null, error.message);
      if (!data.session) return fail(null, 'Check your email to confirm your account, then sign in.');
      return ok({ user: toUser(data.user) });
    },
    async signIn({ email, password }) {
      const { data, error } = await (await auth()).signInWithPassword({ email, password });
      if (error) return fail('password', error.code === 'email_not_confirmed' ? 'Confirm your email first, using the link we sent.' : 'Email or password is incorrect.');
      return ok({ user: toUser(data.user) });
    },
    async signInWithGoogle() {
      const { error } = await (await auth()).signInWithOAuth({ provider: 'google', options: { redirectTo } });
      return error ? fail(null, 'Google sign-in did not start. Try again.') : ok();
    },
    async emailLink(email) {
      const { error } = await (await auth()).signInWithOtp({ email, options: { emailRedirectTo: redirectTo } });
      return error ? fail('email', 'Could not send the link. Wait a minute and try again.') : ok();
    },
    async signOut() {
      const { error } = await (await auth()).signOut({ scope: 'local' }); // this device only
      return error ? fail(null, 'Could not sign out. Try again.') : ok();
    },
    async currentUser() {
      return toUser((await (await auth()).getSession()).data.session?.user);
    },
    async onChange(cb) {
      // deferred: calling Supabase from inside this callback can deadlock the client
      (await auth()).onAuthStateChange((_event, session) => setTimeout(() => cb(toUser(session?.user)), 0));
    },
    async saveOrder(_user, { colorway, qty, city, pincode }) {
      const { data, error } = await (await orders()).upsert({ colorway, qty, city, pincode }, { onConflict: 'user_id' }).select(COLUMNS).single();
      return error ? fail(null, 'Could not save your reservation. Try again.') : ok({ order: data });
    },
    async getOrder() {
      const { data, error } = await (await orders()).select(COLUMNS).maybeSingle(); // row-level security returns only your row
      if (error) throw error;
      return data;
    },
  };
}
