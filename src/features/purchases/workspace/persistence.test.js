import test from 'node:test';
import assert from 'node:assert/strict';
import { DATA_KEY, PURCHASE_RESET_VERSION } from '../../../shared/data/storage.js';
import {
  getBrowserStorage,
  initializePurchaseData,
  persistPurchaseData,
  PURCHASE_READ_ERROR,
} from './persistence.js';

const initial = { requests: [], sellers: ['Default'] };

test('loads and merges cloud workspace over defaults', () => {
  const result = initializePurchaseData({
    storage: {
      getItem() {
        throw new Error('must not read local storage');
      },
    },
    initial,
    cloudData: { requests: [{ id: 'cloud' }] },
    saveCloud() {},
  });

  assert.deepEqual(result, { db: { ...initial, requests: [{ id: 'cloud' }] }, error: '' });
});

test('loads local purchase data through the existing storage schema', () => {
  const saved = {
    requests: [{ id: 'local' }],
    sellers: ['Local'],
    purchaseResetVersion: PURCHASE_RESET_VERSION,
  };
  const result = initializePurchaseData({
    storage: { getItem: (key) => (key === DATA_KEY ? JSON.stringify(saved) : null) },
    initial,
  });

  assert.deepEqual(result, { db: { ...saved, imports: [] }, error: '' });
});

test('preserves fallback data and recovery message when local data cannot load', () => {
  const result = initializePurchaseData({
    storage: {
      getItem() {
        throw new Error('storage unavailable');
      },
    },
    initial,
  });

  assert.deepEqual(result, { db: initial, error: PURCHASE_READ_ERROR });
});

test('handles a browser that throws while exposing localStorage', () => {
  const browser = Object.defineProperty({}, 'localStorage', {
    get() {
      throw new Error('storage access denied');
    },
  });

  assert.equal(getBrowserStorage(browser), null);
  assert.deepEqual(
    initializePurchaseData({ storage: getBrowserStorage(browser), initial }),
    { db: initial, error: PURCHASE_READ_ERROR },
  );
  assert.equal(persistPurchaseData(getBrowserStorage(browser), initial), false);
});

test('persists the complete purchase workspace using the existing storage key', () => {
  const db = { requests: [{ id: 'saved' }], sellers: ['A'] };
  const writes = [];
  const saved = persistPurchaseData({ setItem: (...args) => writes.push(args) }, db);

  assert.equal(saved, true);
  assert.deepEqual(writes, [[DATA_KEY, JSON.stringify(db)]]);
});

test('reports local write failure without throwing', () => {
  const saved = persistPurchaseData(
    {
      setItem() {
        throw new Error('storage unavailable');
      },
    },
    initial,
  );

  assert.equal(saved, false);
});
