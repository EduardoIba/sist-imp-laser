import React, { useRef, useState } from 'react';
import { Button } from '@/components/ui/button.jsx';
import { Textarea } from '@/components/ui/textarea.jsx';
import { toast } from 'sonner';
import { quoteLines, renderQuote } from '../domain/quoteMessage.js';

export default function QuoteRequest({ rows, selected, scope, disabled }) {
  const [open, setOpen] = useState(false);
  const field = useRef(null);
  const lines = quoteLines(rows, scope);
  if (!lines.length) return null;
  const text = renderQuote(lines, scope);
  const units = Number(lines.reduce((n, line) => n + line.quantity, 0).toFixed(4));
  async function copy() {
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(text);
      else {
        field.current.select();
        if (!document.execCommand('copy')) throw Error('Cópia indisponível');
      }
      toast.success('Mensagem copiada.');
    } catch {
      field.current?.focus();
      field.current?.select();
      toast.error('Copie o texto selecionado com Ctrl+C.');
    }
  }
  return (
    <div className="mb-3 grid min-w-0 gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={disabled}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {open ? 'Fechar pedido' : 'Gerar solicitação de orçamento'}
        </Button>
        <small>
          {selected ? 'Somente itens selecionados' : 'Todos os saldos elegíveis visíveis'}
        </small>
      </div>
      {open && (
        <section
          aria-label="Solicitação de orçamento"
          className="grid min-w-0 gap-2 rounded-lg border bg-slate-50 p-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <strong aria-live="polite">
              {lines.length} {lines.length === 1 ? 'linha' : 'linhas'} · {units} un.
            </strong>
            <Button
              type="button"
              aria-label={'Copiar mensagem ' + scope.supplier_name}
              disabled={disabled}
              onClick={copy}
            >
              Copiar mensagem
            </Button>
          </div>
          <Textarea
            ref={field}
            aria-label={'Pedido para ' + scope.supplier_name}
            readOnly
            rows={Math.min(lines.length + 6, 15)}
            className="max-h-[50vh] bg-white"
            value={text}
          />
        </section>
      )}
    </div>
  );
}
