import React from 'react';

export default function ReceivingPageHeader({ title, description, companySelector, children }) {
  return (
    <header className="rx-header">
      <div className="w-full">
        <div className='-translate-y-4'>
          {companySelector}
        </div>
        <div className="w-full flex items-center justify-between">
          <div>
            <span className="rx-eyebrow">IMPORT LASER / CONFERÊNCIA</span>
            <h1>{title}</h1>
            <p>{description}</p>
          </div>
          <div className="rx-header-actions">
            {children}
          </div>
        </div>
      </div>
    </header>
  );
}
