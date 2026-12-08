import React from 'react';

export default function WorkspacePageHeader({ module, title, description, children }) {
  return (
    <header className="workspace-page-header col-span-full">
      <div className="min-w-0">
        <span className="workspace-page-header-eyebrow">IMPORT LASER / {module}</span>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {children && <div className="workspace-page-header-actions">{children}</div>}
    </header>
  );
}
