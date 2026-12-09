import React from 'react';
import { Button } from './button.jsx';
import { Popover, PopoverContent, PopoverTrigger } from './popover.jsx';

export function PopoverDisclosure({ children, className, ...props }) {
  const items = React.Children.toArray(children);
  const summary = items.find((item) => React.isValidElement(item) && item.type === 'summary');
  const content = items.filter((item) => item !== summary);

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" size="sm" className={className}>
          {summary?.props.children}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="popover-disclosure-content" {...props}>
        {content}
      </PopoverContent>
    </Popover>
  );
}
