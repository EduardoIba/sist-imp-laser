import { unitary } from '../../../../domain/inspectionPlan.js';
import React, { useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog.jsx';
import { Button } from '@/components/ui/button.jsx';
import { Input } from '@/components/ui/input.jsx';
import { number } from '../../../../domain/receivingWorkflow.js';
import { batchLabel, noteLabel } from '../../../../domain/receivingReports.js';

export default function ReceiptDialog({ item, close, busy, record }) {
  const [review, setReview] = useState(null);
  const { row, share, note } = item;
  const step = unitary(share.unit) ? 1 : 0.0001;
  function submit(event) {
    event.preventDefault();
    if (review) return record(review, close);
    const form = new FormData(event.currentTarget);
    setReview({
      operation_id: crypto.randomUUID(),
      issue_id: share.event_id,
      demand_id: row.request_id,
      expected_balance: share.quantity,
      amount: form.get('amount'),
      observation: form.get('observation').trim(),
      order_reference: form.get('reference').trim() || null,
    });
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) close();
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogTitle>Registrar recebimento</DialogTitle>
        <DialogDescription>
          {note.supplierName} · {batchLabel(row.batch_sequence)} · {noteLabel(note)}
        </DialogDescription>
        <div className="rounded-lg bg-blue-50 p-4 text-sm">
          <strong>{row.customer_name}</strong>
          <p>{row.product_name}</p>Saldo desta falta{' '}
          <strong>{number.format(share.quantity)}</strong>
        </div>
        <form className="grid gap-4 text-sm" onSubmit={submit}>
          <label>
            Quantidade recebida ({share.unit})
            <Input
              name="amount"
              type="number"
              step={step}
              min={step}
              max={share.quantity}
              required
              readOnly={!!review}
            />
          </label>
          <label>
            Observação
            <Input name="observation" required pattern=".*\S.*" readOnly={!!review} />
          </label>
          <label>
            Referência do pedido (opcional)
            <Input name="reference" readOnly={!!review} />
          </label>
          {review && (
            <p role="status">
              Confirmar a alocação de {number.format(review.amount)} para {row.customer_name}? A
              conferência original será preservada.
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => (review ? setReview(null) : close())}
            >
              {review ? 'Voltar' : 'Cancelar'}
            </Button>
            <Button type="submit" disabled={busy}>
              {review ? 'Confirmar recebimento' : 'Revisar recebimento'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
