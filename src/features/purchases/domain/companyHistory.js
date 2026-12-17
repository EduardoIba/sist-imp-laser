export async function history(api, company, current) {
  const rows = new Map();
  let cursor = {};
  while (current()) {
    const page = await api.rpc('list_company_purchases', { target_company: company, ...cursor });
    if (!current()) return null;
    if (!Array.isArray(page)) throw Error('Resposta inválida');
    const size = rows.size;
    for (const row of page) rows.set(row.id, row);
    if (page.length < 100) return [...rows.values()];
    const last = page.at(-1);
    if (size === rows.size || !last.time || last.id == null) throw Error('Página inválida');
    cursor = { before_time: last.time, before_id: last.id };
  }
  return null;
}
