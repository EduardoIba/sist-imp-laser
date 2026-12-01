import { SonnerAlert } from '@/components/ui/sonner-alert.jsx';
import React from 'react';
import Sidebar from '@/features/navigation/Sidebar.jsx';
import { useReceiving } from '../workspace/ReceivingProvider.jsx';
import '../components/receiving.css';

export default function ReceivingLayout({ children }) {
  const { error, sessionError, feedback, loading, busy } = useReceiving();

  return (
    <div className="rx-app">
      <Sidebar />
      <main className="rx-main" aria-busy={loading || busy}>
        {(error || sessionError) && <SonnerAlert message={error || sessionError} />}
        {feedback && <SonnerAlert message={feedback} type="success" />}
        {loading && (
          <div className="rx-notice" role="status">
            Carregando dados de conferência…
          </div>
        )}
        {children}
      </main>
    </div>
  );
}
