import React from 'react';
import WorkspacePageHeader from '@/components/WorkspacePageHeader.jsx';

export default function ReceivingPageHeader({ title, description, companySelector, children }) {
  return (
    <WorkspacePageHeader module="CONFERÊNCIA" title={title} description={description}>
      <div className="workspace-page-header-controls">
        {companySelector}
        {children}
      </div>
    </WorkspacePageHeader>
  );
}
