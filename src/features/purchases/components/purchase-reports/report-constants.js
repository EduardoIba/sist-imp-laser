export const currency = (value) =>
  Number(value || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export const panelClassName =
  'mb-5 rounded-[15px] border border-[#e6ebf2] bg-white p-4 shadow-[0_5px_20px_#233d6410] sm:p-[23px]';
export const mutedClassName = 'text-sm text-[#7c899c]';
export const tableClassName = 'w-full border-collapse whitespace-nowrap text-xs';
export const headingCellClassName = 'bg-[#f6f8fc] px-[11px] py-[13px] text-left text-[#64748b]';
export const totalHeadingCellClassName =
  'bg-[#eef4ff] px-[11px] py-[13px] text-left text-[#64748b]';
export const bodyCellClassName = 'border-b border-[#edf1f6] px-[11px] py-[13px] align-top';
export const emptyCellClassName = 'h-40 text-center text-[#8390a3]';
export const productCellClassName = 'min-w-[180px] max-w-[360px] whitespace-normal leading-[1.5]';

export const reportTabs = [
  { id: 'products', label: 'Itens mais comprados' },
  { id: 'history', label: 'Histórico de compras' },
  { id: 'pending', label: 'Solicitações pendentes' },
];
