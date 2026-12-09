// Shared store. Keys: theme, colorway, mood, explode(0..1), user, section(id in view), notify(counter), shake(counter), pet(counter), drawer(bool)
const s = { theme: document.documentElement.dataset.theme || 'light', colorway: 'charcoal', mood: 'happy', explode: 0, user: null, section: 'hero', notify: 0, shake: 0, pet: 0, drawer: false };
const subs = new Set();
export const get = (k) => s[k];
export const set = (k, v) => { if (s[k] === v) return; s[k] = v; subs.forEach((f) => f(k, v)); };
export const bump = (k) => set(k, s[k] + 1); // counters: fire-and-forget events (notify, shake)
export const subscribe = (f) => (subs.add(f), () => subs.delete(f));
