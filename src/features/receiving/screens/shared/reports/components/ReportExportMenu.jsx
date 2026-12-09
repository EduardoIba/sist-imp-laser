import React from 'react';
import { Button } from '@/components/ui/button.jsx';
import { Download, FileSpreadsheet } from 'lucide-react';

const primaryButtonClassName =
  'inline-flex min-h-[42px] items-center font-semibold! justify-center gap-[7px] rounded-[9px] border border-[#146fe5] bg-[#146fe5] px-4 py-3 text-sm! leading-[1.2] text-white hover:bg-[#095ecb]';

export default function ReportExportMenu({ exportOpen, setExportOpen, download }) {
  return (
    <div className="relative flex-none print:hidden">
      <Button
        className={primaryButtonClassName}
        aria-expanded={exportOpen}
        onClick={() => setExportOpen(!exportOpen)}
      >
        <Download size={15} /> Exportar PDF / CSV
      </Button>
      {exportOpen && (
        <div className="absolute right-0 top-[calc(100%+8px)] z-20 w-max rounded-lg bg-white p-1.5 shadow-[0_8px_24px_#15294720]">
          <Button
            className="flex items-center gap-1.5 border-0 bg-transparent p-2 text-xs text-[#172640] hover:bg-[#eef3fb]"
            onClick={download}
          >
            <FileSpreadsheet size={15} /> Baixar CSV
          </Button>
          <Button
            className="flex items-center gap-1.5 border-0 bg-transparent p-2 text-xs text-[#172640] hover:bg-[#eef3fb]"
            onClick={() => {
              setExportOpen(false);
              window.print();
            }}
          >
            Imprimir / salvar PDF
          </Button>
        </div>
      )}
    </div>
  );
}
