import { describe, it, expect } from 'vitest';
import { createPendingRequest } from '../../client/src/services/liveSignals.js';

describe('client call request ownership', () => {
  it('rejects duplicate clicks until the owner settles', () => {
    const pending = createPendingRequest();
    const finish = pending.begin();
    expect(typeof finish).toBe('function');
    expect(pending.begin()).toBe(null);
    expect(finish()).toBe(true);
    expect(typeof pending.begin()).toBe('function');
  });
  it('ignores an old ACK after disconnect without unlocking a new call', () => {
    const pending = createPendingRequest();
    const oldFinish = pending.begin();
    pending.cancel();
    const newFinish = pending.begin();
    expect(oldFinish()).toBe(false);
    expect(pending.begin()).toBe(null);
    expect(newFinish()).toBe(true);
    expect(typeof pending.begin()).toBe('function');
  });
  it('settles a request only once and cancellation is idempotent', () => {
    const pending = createPendingRequest();
    const finish = pending.begin();
    expect(finish()).toBe(true);
    expect(finish()).toBe(false);
    pending.cancel();
    pending.cancel();
    expect(typeof pending.begin()).toBe('function');
  });
});
