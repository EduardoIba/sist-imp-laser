export async function readPages(fetchPage) {
  const pageSize = 500;
  const rows = [];
  for (let offset = 0; ; offset += pageSize) {
    const page = await fetchPage({ limit: pageSize, offset });
    rows.push(...page);
    if (page.length < pageSize) return rows;
  }
}

export const selectAll = (api, table, query) =>
  readPages((page) => api.select(table, { ...query, ...page }));
