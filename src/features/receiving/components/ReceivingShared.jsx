import React from 'react';

export function Catalog({ api, suppliers, products, run, busy }) {
  function submit(name, keys) {
    return (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const data = new FormData(form);
      run(async () => {
        await api.rpc(name, Object.fromEntries(keys.map((key) => [key, data.get(key)])));
        form.reset();
      });
    };
  }

  const supplierSelect = (name) => (
    <select required name={name}>
      <option value="">Selecione</option>
      {suppliers.map((supplier) => (
        <option key={supplier.id} value={supplier.id}>
          {supplier.legal_name}
        </option>
      ))}
    </select>
  );

  return (
    <div className="grid grid-cols-3 gap-4 max-[860px]:grid-cols-1 [&_form_label]:mb-2.5 [&_h2]:text-[15px]">
      <form
        className="min-w-0 rounded-[14px] bg-white p-[22px_24px] [&+&]:mt-5 [&_h2]:mb-[14px] [&_h2]:mt-0 [&_h2]:text-[17px] [&_h3]:my-2 [&_h3]:text-[13px]"
        onSubmit={submit('set_supplier_cnpj', ['target', 'document'])}
      >
        <h2>Fornecedor</h2>
        <label>Fornecedor{supplierSelect('target')}</label>
        <label>
          CNPJ
          <input name="document" pattern="[0-9]{14}" placeholder="14 dígitos" required />
        </label>
        <button
          className="inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-[7px] rounded-[9px] border border-[#146fe5] bg-[#146fe5] px-4 py-3 text-[13px] font-semibold leading-[1.2] text-white hover:bg-[#095ecb] disabled:cursor-not-allowed disabled:opacity-[0.62]"
          disabled={busy}
        >
          Vincular CNPJ
        </button>
      </form>
      <form
        className="min-w-0 rounded-[14px] bg-white p-[22px_24px] [&+&]:mt-5 [&_h2]:mb-[14px] [&_h2]:mt-0 [&_h2]:text-[17px] [&_h3]:my-2 [&_h3]:text-[13px]"
        onSubmit={submit('register_product', ['code', 'description', 'stock_unit'])}
      >
        <h2>Produto</h2>
        <label>
          Código interno
          <input name="code" required />
        </label>
        <label>
          Descrição
          <input name="description" required />
        </label>
        <label>
          Unidade
          <input name="stock_unit" required />
        </label>
        <button
          className="inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-[7px] rounded-[9px] border border-[#146fe5] bg-[#146fe5] px-4 py-3 text-[13px] font-semibold leading-[1.2] text-white hover:bg-[#095ecb] disabled:cursor-not-allowed disabled:opacity-[0.62]"
          disabled={busy}
        >
          Cadastrar produto
        </button>
      </form>
      <form
        className="min-w-0 rounded-[14px] bg-white p-[22px_24px] [&+&]:mt-5 [&_h2]:mb-[14px] [&_h2]:mt-0 [&_h2]:text-[17px] [&_h3]:my-2 [&_h3]:text-[13px]"
        onSubmit={submit('validate_equivalence', [
          'product',
          'supplier',
          'external_code',
          'external_unit',
        ])}
      >
        <h2>Equivalência</h2>
        <label>
          Produto
          <select name="product" required>
            <option value="">Selecione</option>
            {products.map((product) => (
              <option key={product.id} value={product.id}>
                {product.internal_code} · {product.name}
              </option>
            ))}
          </select>
        </label>
        <label>Fornecedor{supplierSelect('supplier')}</label>
        <label>
          Código no fornecedor
          <input name="external_code" required />
        </label>
        <label>
          Unidade no fornecedor
          <input name="external_unit" required />
        </label>
        <button
          className="inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-[7px] rounded-[9px] border border-[#146fe5] bg-[#146fe5] px-4 py-3 text-[13px] font-semibold leading-[1.2] text-white hover:bg-[#095ecb] disabled:cursor-not-allowed disabled:opacity-[0.62]"
          disabled={busy}
        >
          Validar equivalência
        </button>
      </form>
    </div>
  );
}

export function Occurrences({ alerts, onResolve }) {
  return (
    <section className="mb-5 rounded-[15px] border border-[#e6ebf2] bg-white p-[23px] shadow-[0_5px_20px_#233d6410] max-[700px]:p-[15px] [&_h2]:mb-5 [&_h2]:mt-0 [&_h2]:text-[17px]">
      <h2>Ocorrências de conferência</h2>
      {!alerts.length && <p>Nenhuma ocorrência registrada.</p>}
      {alerts.map((alert) => (
        <div key={alert.id} className="mt-3 space-y-3">
          <p>
            {alert.description} · {alert.status === 'resolved' ? 'Resolvida' : 'Em aberto'}
          </p>
          {alert.resolution_notes && <p>{alert.resolution_notes}</p>}
          {alert.status === 'open' && (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                onResolve(alert.id, new FormData(event.currentTarget).get('justification'));
              }}
            >
              <label>
                Resolução
                <input name="justification" required />
              </label>
              <button className="cursor-pointer rounded-[10px] border border-[#d6deeb] bg-white px-[15px] py-[11px] text-[#34445b] disabled:cursor-not-allowed disabled:opacity-50">
                Registrar resolução
              </button>
            </form>
          )}
        </div>
      ))}
    </section>
  );
}
