import { useCallback, useEffect, useState } from 'react';
import { readPages } from '../../workspace/pagination.js';

export function useCatalogRecords(api) {
  const [products, setProducts] = useState([]);
  const [equivalences, setEquivalences] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const reload = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [productRows, equivalenceRows] = await Promise.all([
        readPages((page) =>
          api.select('products', {
            select: 'id,internal_code,name,unit,is_active,created_at',
            order: 'name,id',
            ...page,
          }),
        ),
        readPages((page) =>
          api.select('product_equivalences', {
            select:
              'id,product_id,supplier_id,supplier_product_code,source_unit,conversion_factor,validation_status,created_at,products(internal_code,name,unit),suppliers(legal_name,trade_name)',
            order: 'created_at.desc,id',
            ...page,
          }),
        ),
      ]);
      setProducts(productRows);
      setEquivalences(equivalenceRows);
    } catch (failure) {
      setError(failure.message || 'Não foi possível carregar os cadastros.');
    } finally {
      setLoading(false);
    }
  }, [api]);

  useEffect(() => {
    reload();
  }, [reload]);

  return { products, equivalences, loading, error, reload };
}
