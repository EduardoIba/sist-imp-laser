import { useCallback, useRef, useState } from 'react';
import { ROLE } from '@/shared/auth/roles.js';
import { associate, physicalValid } from '../../domain/inspectionPlan.js';
import { selectAll } from '../../workspace/pagination.js';

function editItem(item, field, value) {
  if (field === 'received' || field === 'confirmed') {
    const { previousReceived, ...row } = item;
    if (field === 'received') return { ...row, received: value };
    return value
      ? { ...row, previousReceived: item.received, received: String(item.invoiced_quantity) }
      : { ...row, received: previousReceived };
  }
  return {
    ...item,
    [field]: value,
    ...(field === 'productId' ? { substitutionDecision: '', localRequests: [] } : {}),
  };
}

export function useInspection({ api, pending, role, run, loadLists, setFeedback }) {
  const apiRef = useRef(api);
  apiRef.current = api;
  const [selected, setSelected] = useState(null);
  const [items, setItems] = useState([]);
  const [distribution, setDistribution] = useState([]);
  const [review, setReview] = useState(null);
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
        select: 'status,inspector_id,completed_at,local_links,confirmed_plan',
      }),
    ]);
    const byItem = new Map(saved.map((row) => [row.invoice_item_id, row]));
    setItems(
      original.map((item) => {
        const previous = byItem.get(item.id);
        const productId = previous ? previous.product_id || '' : item.product_id || '';
        const links = inspections[0]?.local_links?.[item.id];
        const match =
          note.status === 'received'
            ? { ...item, localRequests: links ?? [] }
            : associate(
                { ...item, productId, company_id: note.company_id },
                pending,
                note.supplier_id,
              );
        return {
          ...match,
          productId,
          ...(links && (match.ambiguous || !match.localRequests.length)
            ? { localRequests: links }
            : {}),
          received: previous ? String(previous.received_quantity) : '',
          notes: previous?.notes || '',
          substitutionDecision: previous?.substitution_decision || '',
          saved: Boolean(previous),
        };
      }),
    );
    setReview(null);
    setDistribution(allocations);
    setDirty(false);
    setSelected({ ...note, inspection: inspections[0], canOverride: role === ROLE.ADMINISTRATOR });
  }

  function change(id, field, value) {
    setDirty(true);
    setItems((previous) =>
      previous.map((item) => (item.id === id ? editItem(item, field, value) : item)),
    );
  }

  const clearSelection = useCallback(() => {
    setSelected(null);
  }, []);

  function save(complete, approved = null) {
    setReview(null);
    run(async () => {
      const filled = items.filter((item) => item.received !== '');
      if (complete && filled.length !== items.length)
        throw new Error('Informe a quantidade física de todos os itens, inclusive zero.');
      if (items.some((item) => item.saved && item.received === ''))
        throw new Error('Informe a nova quantidade para o item já salvo, inclusive zero.');
      if (filled.some((item) => !physicalValid(item.received, item.unit)))
        throw new Error(
          'Informe quantidades não negativas. Produtos unitários exigem números inteiros.',
        );
      const substitute = filled.find(
        (item) => item.productId && item.productId !== item.product_id && !item.notes.trim(),
      );
      if (substitute)
        throw new Error(
          'Justifique a substituição em “Produto e observações” para ' +
            substitute.description +
            '.',
        );
      const undecidedSubstitution = filled.find(
        (item) =>
          item.productId && item.productId !== item.product_id && !item.substitutionDecision,
      );
      if (undecidedSubstitution)
        throw new Error(
          'Escolha aceitar ou deixar pendente a substituição de ' +
            undecidedSubstitution.description +
            '.',
        );
      const payload = {
        note_id: selected.id,
        items: items
          .filter(
            (i) =>
              i.received !== '' ||
              i.localRequests.length ||
              selected.inspection?.local_links?.[i.id],
          )
          .map(({ id, received, productId, notes, substitutionDecision, localRequests }) => ({
            ...(localRequests.length ? { localRequests } : {}),
            id,
            received,
            productId,
            notes,
            substitutionDecision,
          })),
      };
      if (complete) {
        const result = await apiRef.current.rpc('review_inspection', { ...payload, approved });
        if (result.refresh) {
          const next = await loadLists();
          setItems(
            items.map((item) => {
              if (item.productId) return item;
              const match = associate(item, next.pending, selected.supplier_id);
              return match.ambiguous
                ? {
                    ...match,
                    localRequests: item.localRequests.filter((id) =>
                      next.pending.some(
                        (r) => r.request_id === id && r.supplier_id === selected.supplier_id,
                      ),
                    ),
                  }
                : match;
            }),
          );
          setFeedback('Os saldos mudaram. Revise a distribuição e confirme novamente.');
          return;
        }
        if (!result.saved) {
          setReview(result.plan);
          return;
        }
      } else await apiRef.current.rpc('save_inspection', { ...payload, complete: false });
      setDirty(false);
      const note = complete ? { ...selected, status: 'received' } : selected;
      setSelected(note);
      setFeedback(
        complete ? 'Conferência finalizada e distribuição registrada.' : 'Rascunho salvo.',
      );
      const { notes } = await loadLists();
      await open(notes.find((row) => row.id === note.id) || note);
    });
  }

  function download() {
    run(async () => {
      const source = await apiRef.current.rpc('get_invoice_xml', { note_id: selected.id });
      if (!source) throw new Error('XML indisponível.');
      const url = URL.createObjectURL(new Blob([source], { type: 'application/xml' }));
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = selected.access_key + '.xml';
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
  }

  return {
    review,
    setReview,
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
