import { SonnerAlert } from '@/components/ui/sonner-alert.jsx';
import React, { useEffect } from 'react';
import Sidebar from '@/features/navigation/Sidebar.jsx';
import { toast } from 'sonner';
import { useReceiving } from '../workspace/ReceivingProvider.jsx';
import '../components/receiving.css';

export default function ReceivingLayout({ children }) {
  const { error, sessionError, feedback, loading, busy } = useReceiving();

  useEffect(() => {
    const toastId = 'receiving-data-loading';
    if (loading) toast.loading('Carregando dados de conferência…', { id: toastId });
    else toast.dismiss(toastId);

    return () => toast.dismiss(toastId);
  }, [loading]);

  return (
    <div className="rx-app">
      <Sidebar />
      <main className="rx-main max-w-none! w-full! mx-0!" aria-busy={loading || busy}>
        {(error || sessionError) && <SonnerAlert message={error || sessionError} />}
        {feedback && <SonnerAlert message={feedback} type="success" />}
        {children}
      </main>
    </div>
  );
}
