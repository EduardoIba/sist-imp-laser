export const date = (value) => (value ? new Date(value).toLocaleDateString('pt-BR') : '—');
export const batchLabel = (value) => 'Lote ' + String(value).padStart(3, '0');
export const noteLabel = (note) => 'NF-e ' + note.invoice_number;
export const statusOf = (note) =>
  note.status === 'received'
    ? ['Finalizada', 'success']
    : note.inspection?.status === 'in_progress'
      ? ['Em conferência', 'blue']
      : ['Aguardando', 'warning'];
