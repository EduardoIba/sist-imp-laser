import React, { useState } from 'react';
import { Button } from './button.jsx';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from './collapsible.jsx';

export function Disclosure({ children, open, defaultOpen, className, onToggle, ...props }) {
  const [isOpen, setIsOpen] = useState(() => open ?? defaultOpen ?? false);
  const items = React.Children.toArray(children);
  const summary = items.find((item) => React.isValidElement(item) && item.type === 'summary');
  const content = items.filter((item) => item !== summary);

  return (
    <Collapsible
      open={isOpen}
      onOpenChange={(nextOpen) => {
        setIsOpen(nextOpen);
        onToggle?.({ target: { open: nextOpen } });
      }}
      className={className}
      {...props}
    >
      {summary && (
        <CollapsibleTrigger asChild>
          <Button type="button" variant="ghost" className="shadcn-disclosure-trigger">
            {summary.props.children}
          </Button>
        </CollapsibleTrigger>
      )}
      <CollapsibleContent className="shadcn-disclosure-content">{content}</CollapsibleContent>
    </Collapsible>
  );
}
