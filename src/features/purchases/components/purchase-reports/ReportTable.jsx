import { cn } from 'cn';
import React from 'react';
import { tableClassName } from './report-constants.js';

export default function ReportTable({ children, fillHeight = false }) {
  return (
    <>
      <p className="mb-2 text-xs text-[#7c899c] sm:hidden">
        Deslize a tabela na horizontal para ver todas as colunas.
      </p>
      <div className={cn('overflow-x-auto', fillHeight && 'min-h-0 flex flex-1 flex-col')}>
        <table className={cn(tableClassName, fillHeight && 'min-h-0 flex-1')}>{children}</table>
      </div>
    </>
  );
}
