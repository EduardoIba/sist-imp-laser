import React from 'react';
import { cn } from 'cn';
import { reportTabs } from './report-constants.js';

export default function PurchaseReportTabs({ selectedTab, onSelect }) {
  function handleKeyDown(event, currentIndex) {
    let nextIndex;
    if (event.key === 'ArrowRight') nextIndex = (currentIndex + 1) % reportTabs.length;
    else if (event.key === 'ArrowLeft') {
      nextIndex = (currentIndex - 1 + reportTabs.length) % reportTabs.length;
    } else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = reportTabs.length - 1;
    else return;

    event.preventDefault();
    const nextTab = reportTabs[nextIndex];
    onSelect(nextTab.id);
    event.currentTarget.parentElement
      .querySelector(`[id="purchase-report-tab-${nextTab.id}"]`)
      ?.focus();
  }

  return (
    <>
      <div
        className="mb-2 flex flex-nowrap gap-1.5 overflow-x-auto border-b border-[#e6ebf2] pb-3 "
        role="tablist"
        aria-label="Tabelas dos relatórios de compras"
      >
        {reportTabs.map((tab, index) => {
          const selected = selectedTab === tab.id;
          return (
            <button
              key={tab.id}
              id={`purchase-report-tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={`purchase-report-panel-${tab.id}`}
              tabIndex={selected ? 0 : -1}
              className={cn(
                'shrink-0 rounded-lg border bg-white px-[14px] py-[10px] text-sm! font-semibold! text-[#53647c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#176fe0]',
                selected
                  ? 'border-[#176fe0] bg-[#eef4ff] font-[650] text-[#176fe0]'
                  : 'border-[#d8e0eb]',
              )}
              onClick={() => onSelect(tab.id)}
              onKeyDown={(event) => handleKeyDown(event, index)}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
      <p className="mb-4 text-xs text-[#7c899c] sm:hidden">
        Deslize para ver os outros relatórios.
      </p>
    </>
  );
}
