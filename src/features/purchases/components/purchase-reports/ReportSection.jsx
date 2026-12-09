import React from 'react';
import { cn } from 'cn';
import { mutedClassName } from './report-constants.js';

export default function ReportSection({ title, description, className, children }) {
  return (
    <section className={cn('py-3.75', className)}>
      {title && <h3 className="mb-4 text-[15px] font-semibold">{title}</h3>}
      {description && <p className={cn('mb-4', mutedClassName)}>{description}</p>}
      {children}
    </section>
  );
}
