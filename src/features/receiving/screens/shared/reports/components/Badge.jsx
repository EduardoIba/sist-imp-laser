import React from 'react';

export default function Badge({ tone = 'blue', children }) {
  const tones = {
    blue: 'bg-[#e7f0ff] text-[#175ba7]',
    neutral: 'bg-[#eef3fb] text-[#586e8d]',
    success: 'bg-[#e4f5ea] text-[#17623c]',
    warning: 'bg-[#fff1d7] text-[#835109]',
    danger: 'bg-[#ffeeee] text-[#a62727]',
  };

  return (
    <span
      className={`inline-block w-fit whitespace-nowrap rounded-md px-2 py-[5px] text-[11px] font-semibold ${tones[tone] || tones.blue}`}
    >
      {children}
    </span>
  );
}
