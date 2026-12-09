import React from 'react';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button.jsx';
import WorkspacePageHeader from '@/components/WorkspacePageHeader.jsx';
import ReceivingCompanySelector from './ReceivingCompanySelector.jsx';
import { useReceiving } from '../workspace/ReceivingProvider.jsx';

export default function ReceivingPageHeader({ title, description, children }) {
  const { screen, navigate, busy } = useReceiving();
  const showNewInspection = screen === 'dashboard' || screen === 'inspection';

  return (
    <WorkspacePageHeader
      module="CONFERÊNCIA"
      className="mt-0.5!"
      title={title}
      description={description}
    >
      <div className="workspace-page-header-controls items-end!">
        <ReceivingCompanySelector />
        {showNewInspection && (
          <Button
            className="inline-flex min-h-[42px] items-center justify-center gap-[7px] rounded-[9px] border border-[#146fe5] bg-[#146fe5] px-4 py-3 text-sm! font-semibold! leading-[1.2] text-white hover:bg-[#095ecb] print:hidden"
            onClick={() => navigate('new')}
            disabled={busy}
          >
            <Plus size={16} /> Nova conferência
          </Button>
        )}
        {children}
      </div>
    </WorkspacePageHeader>
  );
}
