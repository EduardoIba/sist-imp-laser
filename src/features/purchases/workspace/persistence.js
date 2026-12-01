import { DATA_KEY, loadDatabase } from '../../../shared/data/storage.js';

export const PURCHASE_READ_ERROR =
  'Não foi possível carregar os dados locais. Os dados originais foram preservados. Libere espaço no navegador e recarregue para tentar novamente.';

export function getBrowserStorage(browser = globalThis) {
  try {
    return browser.localStorage;
  } catch {
    return null;
  }
}

export function initializePurchaseData({ storage, initial, cloudData, saveCloud }) {
  if (saveCloud) return { db: { ...initial, ...cloudData }, error: '' };
  try {
    return { db: loadDatabase(storage, initial), error: '' };
  } catch {
    return { db: initial, error: PURCHASE_READ_ERROR };
  }
}

export function persistPurchaseData(storage, db) {
  try {
    storage.setItem(DATA_KEY, JSON.stringify(db));
    return true;
  } catch {
    return false;
  }
}
