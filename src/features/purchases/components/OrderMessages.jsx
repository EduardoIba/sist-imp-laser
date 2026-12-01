import { Button } from '@/components/ui/button.jsx';
import { Textarea } from '@/components/ui/textarea.jsx';
import React, { useRef, useState } from 'react';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog.jsx';

export default function OrderMessages({ groups, onClose, onConfirm }) {
  const [messages, setMessages] = useState(groups);
  const fields = useRef([]);
  const confirming = useRef(false);
  async function confirmOrders() {
    if (confirming.current) return;
    confirming.current = true;
    try {
      await onConfirm(messages);
    } catch (error) {
      toast.error(error.message);
    } finally {
      confirming.current = false;
    }
  }
  async function copy(index) {
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(messages[index].text);
      else {
        fields.current[index].select();
        if (!document.execCommand('copy')) throw new Error('Cópia indisponível');
      }
      toast.success(`Mensagem de ${messages[index].title} copiada.`);
    } catch {
      fields.current[index].focus();
      fields.current[index].select();
      toast.error('Não foi possível copiar automaticamente. O texto está selecionado; use Ctrl+C.');
    }
  }
  return (
    <Dialog open onOpenChange={(open) => !open && onClose?.()}>
      <DialogContent className="orderDialog sm:max-w-3xl">
      <div className="panelHead">
        <DialogTitle id="order-title">Pedidos por fornecedor</DialogTitle>
        <Button type="button" className="secondary" onClick={onClose}>
          Fechar pedido
        </Button>
      </div>
      <DialogDescription className="muted">
        Uma mensagem por fornecedor com os produtos selecionados desta solicitação. Confira, edite e
        copie. Gerar ou copiar não registra uma compra.
      </DialogDescription>
      {messages.map((group, index) => (
        <div className="supplierMessage" key={group.id}>
          <label>
            {group.title}
            <Textarea
              ref={(element) => {
                fields.current[index] = element;
              }}
              aria-label={`Pedido para ${group.title}`}
              rows={Math.min(9, Math.max(3, group.text.split('\n').length + 1))}
              value={group.text}
              onChange={(e) =>
                setMessages((previous) =>
                  previous.map((entry, i) =>
                    i === index ? { ...entry, text: e.target.value } : entry,
                  ),
                )
              }
            />
          </label>
          {group.missingPrice && (
            <p className="muted">
              Há itens sem preço informado. Substitua “[informar valor]” antes de enviar.
            </p>
          )}
          <Button
            type="button"
            className="primary"
            aria-label={`Copiar mensagem ${group.title}`}
            disabled={!group.text.trim()}
            onClick={() => copy(index)}
          >
            Copiar mensagem
          </Button>
        </div>
      ))}
      {onConfirm && (
        <div className="importSummary">
          <p className="muted">
            Confirmar marca os{' '}
            {messages.reduce((sum, message) => sum + (message.requestIds?.length || 1), 0)} produtos
            selecionados como Pedido gerado, mantendo-os neste lote. Não registra compra nem
            comprova envio ao fornecedor.
          </p>
          <Button
            type="button"
            className="primary"
            disabled={messages.some((message) => !message.text.trim())}
            onClick={confirmOrders}
          >
            Confirmar pedido gerado
          </Button>
        </div>
      )}
      </DialogContent>
    </Dialog>
  );
}
