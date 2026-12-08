import * as React from 'react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from './select.jsx';

function optionText(children) {
  return React.Children.toArray(children)
    .map((child) => (typeof child === 'string' || typeof child === 'number' ? child : ''))
    .join('');
}

export function SelectField({
  value,
  defaultValue,
  onChange,
  name,
  required,
  disabled,
  className,
  emptyMessage = 'Nenhuma opção encontrada',
  children,
  ...triggerProps
}) {
  const options = React.Children.toArray(children).filter(
    (child) => React.isValidElement(child) && child.type === 'option',
  );
  const emptyOption = options.find((option) => option.props.value === '');
  const selectableOptions = options.filter((option) => option.props.value !== '');

  return (
    <Select
      name={name}
      required={required}
      disabled={disabled}
      value={value === '' ? undefined : value}
      defaultValue={defaultValue === '' ? undefined : defaultValue}
      onValueChange={(nextValue) =>
        onChange?.({ target: { name, value: nextValue }, currentTarget: { name, value: nextValue } })
      }
    >
      <SelectTrigger className={className} {...triggerProps}>
        <SelectValue placeholder={emptyOption ? optionText(emptyOption.props.children) : undefined} />
      </SelectTrigger>
      <SelectContent>
        {selectableOptions.length === 0 ? (
          <SelectItem value="__empty_options__" disabled>
            {emptyMessage}
          </SelectItem>
        ) : (
          selectableOptions.map((option, index) => (
            <SelectItem
              key={option.key ?? option.props.value ?? index}
              value={String(option.props.value ?? optionText(option.props.children))}
              disabled={option.props.disabled}
            >
              {option.props.children}
            </SelectItem>
          ))
        )}
      </SelectContent>
    </Select>
  );
}
