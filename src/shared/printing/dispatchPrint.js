const escapeHtml = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char],
  );

export function buildDispatchPrintHtml(
  items,
  { createdAt = new Date(), unparsedCount = 0, batchLabel = '' } = {},
) {
  if (!items.length)
    throw new Error(
      'Nenhum produto identificado para imprimir. Interprete ou complete os itens na prévia.',
    );
  const suppliers = new Map();
  const key = (name) =>
    name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ')
      .toLocaleLowerCase('pt-BR');
  for (const [index, item] of items.entries()) {
    if (!Number.isSafeInteger(Number(item.quantity)) || Number(item.quantity) <= 0)
      throw new Error(`Confira a quantidade do item ${index + 1} antes de imprimir.`);
    const supplier = item.supplier?.trim() || 'Fornecedor não informado';
    if (!suppliers.has(key(supplier)))
      suppliers.set(key(supplier), {
        name: supplier,
        missing: !item.supplier?.trim(),
        sellers: new Map(),
        count: 0,
      });
    const group = suppliers.get(key(supplier)),
      seller = item.seller?.trim() || 'Vendedor não informado';
    if (!group.sellers.has(key(seller)))
      group.sellers.set(key(seller), { name: seller, missing: !item.seller?.trim(), items: [] });
    group.sellers.get(key(seller)).items.push(item);
    group.count++;
  }
  const collator = new Intl.Collator('pt-BR', { sensitivity: 'base', numeric: true });
  const compare = (a, b) =>
    Number(a.missing) - Number(b.missing) || collator.compare(a.name, b.name);
  return `<!doctype html><html lang="pt-BR"><head><meta charset="UTF-8"><title>Import Laser — Conferência de expedição</title></head><body class="m-0 font-sans text-[11pt] text-[#111]">
${[...suppliers.values()]
  .sort(compare)
  .map(
    (
      supplier,
      index,
    ) => `<section class="[page:dispatch] ${index ? 'break-before-page' : ''}" data-print-page="true" data-print-supplier="${escapeHtml(supplier.name)}"><header><h1 class="mb-[5mm] mt-0 text-[17pt]">IMPORT LASER · Conferência de expedição</h1><div class="my-[3mm] text-[15pt] font-bold">Fornecedor: ${escapeHtml(supplier.name)}</div>${batchLabel ? `<p class="my-[2mm] text-[10pt]">Solicitação: ${escapeHtml(batchLabel)}</p>` : ''}<p class="my-[2mm] text-[10pt]">Destinação dos itens por vendedor</p><p class="my-[2mm] text-[10pt]">Emitido em ${escapeHtml(createdAt.toLocaleString('pt-BR'))} · ${supplier.count} item(ns)</p></header>
${unparsedCount && index === 0 ? `<p class="border border-[#888] p-[3mm] text-[10pt]">A mensagem contém ${Number(unparsedCount)} texto(s) não convertido(s) em itens. Confira a prévia para garantir que todos os produtos foram incluídos.</p>` : ''}
${[...supplier.sellers.values()]
  .sort(compare)
  .map(
    (
      seller,
    ) => `<section><h2 class="mb-[3mm] mt-[7mm] text-[13pt] [break-after:avoid]">Vendedor: ${escapeHtml(seller.name)}</h2><table class="mb-[5mm] w-full table-fixed border-collapse [&_th]:border [&_th]:border-[#aaa] [&_th]:p-[3mm] [&_th]:text-left [&_th]:align-top [&_th]:whitespace-pre-wrap [&_th]:[overflow-wrap:anywhere] [&_td]:border [&_td]:border-[#aaa] [&_td]:p-[3mm] [&_td]:text-left [&_td]:align-top [&_td]:whitespace-pre-wrap [&_td]:[overflow-wrap:anywhere] [&_th]:bg-[#eee] [&_th:first-child]:w-[23%] [&_th:nth-child(2)]:w-[18%] [&_th:nth-child(3)]:w-[10%] [&_th:nth-child(3)]:text-center [&_td:nth-child(3)]:text-center [&_thead]:[display:table-header-group] [&_tr]:[break-inside:avoid]"><thead><tr><th>Cliente</th><th>Fornecedor</th><th>Qtd.</th><th>Item / descrição</th></tr></thead><tbody>
${seller.items.map((item) => `<tr><td>${escapeHtml(item.client?.trim() || 'Cliente não informado')}</td><td>${escapeHtml(item.supplier?.trim() || 'Fornecedor não informado')}</td><td>${escapeHtml(item.quantity)}</td><td>${escapeHtml(item.sku?.trim() || 'Item não informado')}</td></tr>`).join('\n')}
</tbody></table></section>`,
  )
  .join(
    '\n',
  )}<footer class="mt-[6mm] text-[9pt] text-[#444]">Folha para conferência e destinação dos itens na expedição.</footer></section>`,
  )
  .join('\n')}</body></html>`;
}

function copyStylesheets(sourceDocument, targetDocument) {
  const pending = [];
  for (const source of sourceDocument.head.querySelectorAll('style, link[rel="stylesheet"]')) {
    const clone = source.cloneNode(true);
    if (clone.tagName === 'LINK') {
      pending.push(
        new Promise((resolve, reject) => {
          clone.addEventListener('load', resolve, { once: true });
          clone.addEventListener('error', reject, { once: true });
          targetDocument.head.appendChild(clone);
        }),
      );
    } else {
      targetDocument.head.appendChild(clone);
    }
  }
  return Promise.all(pending);
}

export function printDispatch(items, options) {
  const html = buildDispatchPrintHtml(items, options);
  document.querySelector('iframe[data-dispatch-print]')?.remove();
  const frame = document.createElement('iframe');
  frame.dataset.dispatchPrint = 'true';
  frame.title = 'Impressão para conferência de expedição';
  frame.setAttribute('aria-hidden', 'true');
  frame.setAttribute('sandbox', 'allow-same-origin allow-modals');
  frame.className = 'fixed -left-[10000px] top-0 h-px w-[210mm] border-0';
  return new Promise((resolve, reject) => {
    frame.onload = async () => {
      try {
        const target = frame.contentWindow;
        await copyStylesheets(document, target.document);
        target.addEventListener('afterprint', () => frame.remove(), { once: true });
        target.focus();
        target.print();
        resolve();
      } catch {
        frame.remove();
        reject(new Error('Não foi possível abrir a impressão. Tente novamente neste navegador.'));
      }
    };
    frame.onerror = () => {
      frame.remove();
      reject(new Error('Não foi possível preparar a folha de impressão.'));
    };
    frame.srcdoc = html;
    document.body.appendChild(frame);
  });
}
