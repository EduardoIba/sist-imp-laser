import React, { useRef, useState } from 'react';

export default function OrderMessages({ groups, onClose, onConfirm }) {
  const [messages, setMessages] = useState(groups);
  const [feedback, setFeedback] = useState('');
  const fields = useRef([]);
  const confirming = useRef(false);
  async function confirmOrders() {
    if (confirming.current) return;
    confirming.current = true;
    try {
      await onConfirm(messages);
    } catch (error) {
      setFeedback(error.message);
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
      setFeedback(`Mensagem de ${messages[index].title} copiada.`);
    } catch {
      fields.current[index].focus();
      fields.current[index].select();
      setFeedback('Não foi possível copiar automaticamente. O texto está selecionado; use Ctrl+C.');
    }
  }
  return (
    <section
      className="my-5 rounded-xl border border-[#d8e0eb] bg-[#f6f8fc] p-5 [&_h3]:m-0 [&_h3]:text-[17px]"
      aria-labelledby="order-title"
    >
      <div className="mb-4 flex items-center justify-between gap-3 max-[700px]:flex-wrap [&_h2]:m-0">
        <h3 id="order-title">Pedidos por fornecedor</h3>
        <button
          type="button"
          className="cursor-pointer rounded-[10px] border border-[#d6deeb] bg-white px-[15px] py-[11px] text-[#34445b] disabled:cursor-not-allowed disabled:opacity-50"
          onClick={onClose}
        >
          Fechar pedido
        </button>
      </div>
      <p className="text-sm text-[#7c899c]">
        Uma mensagem por fornecedor com os produtos selecionados desta solicitação. Confira, edite e
        copie. Gerar ou copiar não registra uma compra.
      </p>
      {messages.map((group, index) => (
        <div
          className="my-4 [&_label]:block [&_textarea]:my-2 [&_textarea]:block [&_textarea]:w-full [&_textarea]:resize-y [&_textarea]:rounded-[9px] [&_textarea]:border [&_textarea]:border-[#d8e0eb] [&_textarea]:bg-white [&_textarea]:p-3 [&_textarea]:text-sm [&_textarea]:leading-[1.6] [&_textarea]:text-[#1d2c42]"
          key={group.id}
        >
          <label>
            {group.title}
            <textarea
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
            <p className="text-sm text-[#7c899c]">
              Há itens sem preço informado. Substitua “[informar valor]” antes de enviar.
            </p>
          )}
          <button
            type="button"
            className="cursor-pointer rounded-[10px] border border-[#176fe0] bg-[#176fe0] px-[17px] py-3 font-semibold text-white hover:bg-[#0f5cc2] disabled:cursor-not-allowed disabled:opacity-50"
            aria-label={`Copiar mensagem ${group.title}`}
            disabled={!group.text.trim()}
            onClick={() => copy(index)}
          >
            Copiar mensagem
          </button>
        </div>
      ))}
      {feedback && <p role="status">{feedback}</p>}
      {onConfirm && (
        <div className="mt-6 flex items-center justify-between gap-5 border-t border-[#e6ebf2] pt-5 max-[700px]:flex-col max-[700px]:items-stretch [&>button]:shrink-0 max-[700px]:[&>button]:w-full">
          <p className="text-sm text-[#7c899c]">
            Confirmar marca os{' '}
            {messages.reduce((sum, message) => sum + (message.requestIds?.length || 1), 0)} produtos
            selecionados como Pedido gerado, mantendo-os neste lote. Não registra compra nem
            comprova envio ao fornecedor.
          </p>
          <button
            type="button"
            className="cursor-pointer rounded-[10px] border border-[#176fe0] bg-[#176fe0] px-[17px] py-3 font-semibold text-white hover:bg-[#0f5cc2] disabled:cursor-not-allowed disabled:opacity-50"
            disabled={messages.some((message) => !message.text.trim())}
            onClick={confirmOrders}
          >
            Confirmar pedido gerado
          </button>
        </div>
      )}
    </section>
  );
}
