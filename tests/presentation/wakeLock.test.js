/**
 * @vitest
 * Unit tests for the Screen Wake Lock manager (WakeLockManager).
 */
import { describe, it, expect } from 'vitest';
import { WakeLockManager } from '../../src/presentation/wakeLock.js';

function makeFakeSentinel() {
  return {
    released: false,
    releaseCalls: 0,
    addEventListenerCalls: [],
    release() {
      this.released = true;
      this.releaseCalls += 1;
    },
    addEventListener(type, listener) {
      this.addEventListenerCalls.push([type, listener]);
    },
  };
}

function makeManager({ requestImpl } = {}) {
  const sentinel = makeFakeSentinel();
  const navigatorRef = {
    wakeLock: {
      request: requestImpl ?? (async () => sentinel),
    },
  };
  const documentRef = { visibilityState: 'visible', addEventListener: () => {} };
  return new WakeLockManager({ navigatorRef, documentRef });
}

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('WakeLockManager', () => {
  it('isSupported returns true when the API is available', () => {
    const manager = makeManager();
    expect(manager.isSupported()).toBe(true);
  });

  it('request acquires the lock and stores the sentinel', async () => {
    const manager = makeManager();
    const result = await manager.request();
    expect(result).toBe(true);
    expect(manager.active).toBe(true);
    expect(manager.sentinel).not.toBeNull();
  });

  it('returns true without re-requesting once a sentinel exists', async () => {
    const manager = makeManager();
    await manager.request();
    const result2 = await manager.request();
    expect(result2).toBe(true);
    expect(manager.sentinel).not.toBeNull();
  });

  it('release releases the lock and clears the sentinel', async () => {
    const manager = makeManager();
    await manager.request();
    expect(manager.sentinel).not.toBeNull();
    await manager.release();
    expect(manager.active).toBe(false);
    expect(manager.sentinel).toBeNull();
  });

  it('does not throw when release is called without a pending sentinel', async () => {
    const manager = makeManager();
    await expect(manager.release()).resolves.toBeUndefined();
    expect(manager.sentinel).toBeNull();
  });

  it('handles an unsupported environment gracefully', async () => {
    const manager = new WakeLockManager({
      navigatorRef: {},
      documentRef: { visibilityState: 'visible', addEventListener: () => {} },
    });
    expect(manager.isSupported()).toBe(false);
    await expect(manager.request()).resolves.toBe(false);
    expect(manager.sentinel).toBeNull();
  });

  it('deduplicates concurrent requests while one is pending', async () => {
    const d = deferred();
    let requestCalls = 0;
    const manager = makeManager({
      requestImpl: async () => {
        requestCalls += 1;
        return d.promise;
      },
    });

    const first = manager.request();
    const second = manager.request();
    // The second call must not trigger another navigator request.
    expect(requestCalls).toBe(1);
    expect(await second).toBe(true);

    // Resolve the first pending request.
    d.resolve(makeFakeSentinel());
    expect(await first).toBe(true);
    expect(requestCalls).toBe(1);
    expect(manager.sentinel).not.toBeNull();
  });

  it('releases a pending sentinel when the run ends before the request resolves', async () => {
    const d = deferred();
    const releasedSentinel = makeFakeSentinel();
    let requestCalls = 0;
    const manager = makeManager({
      requestImpl: async () => {
        requestCalls += 1;
        return d.promise;
      },
    });

    const pending = manager.request();
    // End the run while the request is in flight.
    await manager.release();
    d.resolve(releasedSentinel);
    expect(await pending).toBe(false);
    expect(requestCalls).toBe(1);
    expect(releasedSentinel.released).toBe(true);
    expect(manager.sentinel).toBeNull();
  });

  it('catches errors when navigator.wakeLock.request throws', async () => {
    let requestCalls = 0;
    const manager = makeManager({
      requestImpl: async () => {
        requestCalls += 1;
        throw new Error('denied');
      },
    });

    const result = await manager.request();
    expect(result).toBe(false);
    expect(manager.sentinel).toBeNull();
    // `active` reflects the desired state (the run wants the screen awake);
    // it is not flipped by a failed request.
    expect(manager.active).toBe(true);
    expect(requestCalls).toBe(1);
  });

  it('clears the sentinel when the release event fires', async () => {
    const sentinel = makeFakeSentinel();
    const manager = makeManager({
      requestImpl: async () => sentinel,
    });

    await manager.request();
    expect(manager.sentinel).toBe(sentinel);
    // Fire the release event listener registered on the sentinel.
    const listener = sentinel.addEventListenerCalls.find(([type]) => type === 'release')?.[1];
    expect(typeof listener).toBe('function');
    listener();
    expect(manager.sentinel).toBeNull();
  });
});
