// A clock tick or floating reaction should notify only the small UI that uses it.
export function createSignal(initial) {
  let value = initial;
  const subscribers = new Set();
  return {
    getSnapshot: () => value,
    subscribe(fn) { subscribers.add(fn); return () => subscribers.delete(fn); },
    set(next) {
      const updated = typeof next === 'function' ? next(value) : next;
      if (Object.is(updated, value)) return;
      value = updated;
      for (const fn of subscribers) fn();
    },
  };
}

// Room updates are JSON snapshots. Reuse unchanged card/roster/chat arrays and
// ignore duplicate snapshots, especially the acknowledgement + broadcast pair.
function sameValue(a, b) {
  if (Object.is(a, b)) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
  const ak = Object.keys(a), bk = Object.keys(b);
  if (ak.length !== bk.length) return false;
  return ak.every(k => Object.hasOwn(b,k) && sameValue(a[k],b[k]));
}
export function reconcileRoomSnapshot(previous, incoming) {
  if (!incoming) return null;
  // Countdown is handled independently. Nothing else observes this field.
  const {turnTimeRemaining, ...next} = incoming;
  if (!previous || previous.roomCode !== next.roomCode) return next;
  const keys = Object.keys(next);
  let changed = keys.length !== Object.keys(previous).length;
  for (const key of keys) {
    if (sameValue(previous[key], next[key])) next[key] = previous[key];
    else changed = true;
  }
  return changed ? next : previous;
}

// Only the request that owns a pending slot may release it. An old ACK can
// arrive after reconnect and must not unlock a newer call.
export function createPendingRequest() {
  let current = null;
  return {
    begin() {
      if (current) return null;
      const token = {};
      current = token;
      return () => {
        if (current !== token) return false;
        current = null;
        return true;
      };
    },
    cancel() { current = null; },
  };
}
