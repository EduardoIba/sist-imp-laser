import { SonnerAlert } from '@/components/ui/sonner-alert.jsx';
import React, { useEffect } from 'react';
import Sidebar from '@/features/navigation/Sidebar.jsx';
import { toast } from 'sonner';
import { useReceiving } from '../workspace/ReceivingProvider.jsx';

export default function ReceivingLayout({ children }) {
  const { error, sessionError, feedback, loading, busy } = useReceiving();

  useEffect(() => {
    const toastId = 'receiving-data-loading';
    if (loading) toast.loading('Carregando dados de conferência…', { id: toastId });
    else toast.dismiss(toastId);

    return () => toast.dismiss(toastId);
  }, [loading]);

  return (
    <div className="grid min-h-screen grid-cols-[max-content_minmax(0,1fr)] bg-[#f2f5fa] text-sm text-[#172640] max-[700px]:block print:block print:bg-white">
      <Sidebar className="print:hidden" />
      <main
        className="min-w-0 w-full px-9 py-8 max-[640px]:px-[13px] max-[640px]:py-5 print:p-0"
        aria-busy={loading || busy}
      >
        {(error || sessionError) && <SonnerAlert message={error || sessionError} />}
        {feedback && <SonnerAlert message={feedback} type="success" />}
        {children}
      </main>
    </div>
  );
}
