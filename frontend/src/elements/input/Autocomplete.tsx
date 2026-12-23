import { forwardRef } from 'react';
import { makeComponentHookable } from 'shared';
import { SingleCombobox, type SingleComboboxProps } from '@/elements/input/Combobox.tsx';

export interface AutocompleteProps extends Omit<SingleComboboxProps, 'value' | 'onChange' | 'allowDeselect' | 'defaultValue'> {
  value?: string;
  onChange?: (value: string) => void;
  onOptionSubmit?: (option: string) => void;
  onSubmit?: (value: string) => void;
}

const Autocomplete = forwardRef<HTMLInputElement, AutocompleteProps>(
  ({ className, value, onChange, onOptionSubmit, onSubmit, ...rest }, ref) => {
    return (
      <SingleCombobox
        ref={ref}
        className={className}
        freeText
        searchable
        value={value ?? ''}
        onChange={(next) => onChange?.(next ?? '')}
        onOptionSubmit={onOptionSubmit}
        onSubmit={onSubmit}
        {...rest}
      />
    );
  },
);

export default makeComponentHookable(Autocomplete);
