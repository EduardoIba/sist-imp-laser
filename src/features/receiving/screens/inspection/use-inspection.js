import { useCallback, useRef, useState } from 'react';
import { ROLE } from '@/shared/auth/roles.js';
import { checkedQuantity } from '../../domain/receivingWorkflow.js';
import { selectAll } from '../../workspace/pagination.js';

export function useInspection({ api, role, run, loadLists, setFeedback }) {
  const apiRef = useRef(api);
  apiRef.current = api;
  const [selected, setSelected] = useState(null);
  const [items, setItems] = useState([]);
  const [distribution, setDistribution] = useState([]);
  const [dirty, setDirty] = useState(false);

  async function open(note) {
    const current = apiRef.current;
    const filter = { invoice_id: 'eq.' + note.id };
    const [original, saved, allocations, inspections] = await Promise.all([
      selectAll(current, 'invoice_items', { ...filter, order: 'item_number' }),
      selectAll(current, 'inspection_items', { ...filter, order: 'id' }),
      selectAll(current, 'distribution_items', {
        ...filter,
        order: 'purchase_request_id,product_id,customer_id',
      }),
      current.select('receiving_inspections', {
        ...filter,
        select: 'status,inspector_id,completed_at',
      }),
    ]);
    const byItem = new Map(saved.map((row) => [row.invoice_item_id, row]));
    setItems(
      original.map((item) => {
        const previous = byItem.get(item.id);
        return {
          ...item,
          productId: previous ? previous.product_id || '' : item.product_id || '',
          received: previous ? String(previous.received_quantity) : '',
          notes: previous?.notes || '',
          substitutionDecision: previous?.substitution_decision || '',
          saved: Boolean(previous),
        };
      }),
    );
    setDistribution(allocations);
    setDirty(false);
    setSelected({ ...note, inspection: inspections[0], canOverride: role === ROLE.ADMINISTRATOR });
  }

  function change(id, field, value) {
    setDirty(true);
    setItems((previous) =>
      previous.map((item) =>
        item.id === id
          ? {
              ...item,
              [field]: value,
              ...(field === 'productId' ? { substitutionDecision: '' } : {}),
            }
          : item,
      ),
    );
  }

  const clearSelection = useCallback(() => {
    setSelected(null);
  }, []);

  function save(complete) {
    run(async () => {
      const filled = items.filter((item) => item.received !== '');
      if (complete && filled.length !== items.length)
        throw new Error('Informe a quantidade fÃ­sica de todos os itens, inclusive zero.');
      if (items.some((item) => item.saved && item.received === ''))
        throw new Error('Informe a nova quantidade para o item jÃ¡ salvo, inclusive zero.');
      if (filled.some((item) => !checkedQuantity(item.received)))
        throw new Error('Informe quantidades nÃ£o negativas com atÃ© quatro casas decimais.');
      const substitute = filled.find(
        (item) => item.productId && item.productId !== item.product_id && !item.notes.trim(),
      );
      if (substitute)
        throw new Error(
          'Justifique a substituiÃ§Ã£o em â€œProduto e observaÃ§Ãµesâ€ para ' +
            substitute.description +
            '.',
        );
      const undecidedSubstitution = filled.find(
        (item) =>
          item.productId && item.productId !== item.product_id && !item.substitutionDecision,
      );
      if (undecidedSubstitution)
        throw new Error(
          'Escolha aceitar ou deixar pendente a substituiÃ§Ã£o de ' +
            undecidedSubstitution.description +
            '.',
        );
      await apiRef.current.rpc('save_inspection', {
        note_id: selected.id,
        items: filled.map(({ id, received, productId, notes, substitutionDecision }) => ({
          id,
          received,
          productId,
          notes,
          substitutionDecision,
        })),
        complete,
      });
      setDirty(false);
      const note = complete ? { ...selected, status: 'received' } : selected;
      setSelected(note);
      setFeedback(
        complete ? 'ConferÃªncia finalizada e distribuiÃ§Ã£o registrada.' : 'Rascunho salvo.',
      );
      const { notes } = await loadLists();
      await open(notes.find((row) => row.id === note.id) || note);
    });
  }

  function download() {
    run(async () => {
      const source = await apiRef.current.rpc('get_invoice_xml', { note_id: selected.id });
      if (!source) throw new Error('XML indisponÃ­vel.');
      const url = URL.createObjectURL(new Blob([source], { type: 'application/xml' }));
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = selected.access_key + '.xml';
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
  }

  return {
    selected,
    items,
    setItems,
    distribution,
    dirty,
    setDirty,
    open,
    change,
    save,
    download,
    clearSelection,
  };
}
