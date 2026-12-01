import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { DATA_KEY } from '../../../shared/data/storage.js';
import { DEFAULT_SELLERS } from '../../../shared/data/sellers.js';
import { DEFAULT_SUPPLIERS } from '../../../shared/data/catalogs.js';
import { getBrowserStorage, initializePurchaseData, persistPurchaseData } from './persistence.js';

const initial = { suppliers: DEFAULT_SUPPLIERS, sellers: DEFAULT_SELLERS, requests: [] };

export function usePurchasesData({ cloudData, saveCloud }) {
  const [boot] = useState(() =>
    initializePurchaseData({ storage: getBrowserStorage(), initial, cloudData, saveCloud }),
  );
  const [db, setDb] = useState(boot.db);

  useEffect(() => {
    if (boot.error || saveCloud) return;
    if (!persistPurchaseData(getBrowserStorage(), db)) {
      toast.error(
        'Não foi possível salvar no navegador. Use o backup em Configurações e libere espaço antes de continuar.',
      );
    }
  }, [boot.error, db, saveCloud]);

  async function updateRecords(next) {
    try {
      if (saveCloud) next = await saveCloud(next, db);
      else localStorage.setItem(DATA_KEY, JSON.stringify(next));
      setDb(next);
      return true;
    } catch (error) {
      toast.error(
        saveCloud
          ? error.message
          : 'Não foi possível salvar no navegador. Libere espaço e tente novamente.',
      );
      return false;
    }
  }

  return { boot, db, setDb, updateRecords, saveCloud };
}
