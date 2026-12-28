import React from 'react';

const tones = {
  blue: 'border-sky-100 from-white to-sky-50 text-sky-700',
  amber: 'border-amber-100 from-white to-amber-50 text-amber-700',
  green: 'border-emerald-100 from-white to-emerald-50 text-emerald-700',
  violet: 'border-violet-100 from-white to-violet-50 text-violet-700',
  cyan: 'border-cyan-100 from-white to-cyan-50 text-cyan-700',
  rose: 'border-rose-100 from-white to-rose-50 text-rose-700',
};

export default function Stat({ onClick, label, value, tone = 'blue', icon: Icon, className = '' }) {
  const Card = onClick ? 'button' : 'article';
  return (
    <Card
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`${onClick ? 'cursor-pointer text-left transition hover:shadow-md focus-visible:ring-2 focus-visible:ring-blue-600' : ''} min-w-0 rounded-[14px] border bg-gradient-to-br p-[17px] max-[640px]:p-[14px] ${tones[tone] || tones.blue} ${className}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <span className="mb-1.5 block text-xs text-[#586e8d]">{label}</span>
          <strong className="block text-[25px] leading-[1.1] tracking-[-0.025em] text-[#172640] max-[640px]:text-[21px]">
            {value}
          </strong>
        </div>
        {Icon && (
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-white/80 shadow-sm">
            <Icon size={17} strokeWidth={2.2} aria-hidden="true" />
          </span>
        )}
      </div>
    </Card>
  );
}
