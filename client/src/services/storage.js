// Embedded/private browsers can deny storage reads or writes independently.
// Retain failed writes (including removals) instead of resurrecting stale disk data.
export function safeStorage(kind) {
  const memory = new Map();
  const pending = new Set();
  return {
    getItem(key) {
      if (pending.has(key)) return memory.get(key) ?? null;
      try {
        const value = window[kind].getItem(key);
        if (value === null) memory.delete(key); else memory.set(key, value);
        return value;
      } catch { return memory.get(key) ?? null; }
    },
    setItem(key, value) {
      const text = String(value);
      memory.set(key, text);
      try { window[kind].setItem(key, text); pending.delete(key); }
      catch { pending.add(key); }
    },
    removeItem(key) {
      memory.delete(key);
      try { window[kind].removeItem(key); pending.delete(key); }
      catch { pending.add(key); }
    },
  };
}
export const local = safeStorage('localStorage');
export const session = safeStorage('sessionStorage');
