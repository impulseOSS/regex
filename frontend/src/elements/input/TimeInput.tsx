import { forwardRef } from 'react';
import { makeComponentHookable } from 'shared';
import TextInput, { type TextInputProps } from '@/elements/input/TextInput.tsx';

export interface TimeInputProps extends Omit<TextInputProps, 'type'> {
  withSeconds?: boolean;
  withDropdown?: boolean;
}

const TimeInput = forwardRef<HTMLInputElement, TimeInputProps>(({ withSeconds, withDropdown, ...rest }, ref) => {
  void withDropdown;
  return <TextInput ref={ref} type='time' step={withSeconds ? 1 : 60} {...rest} />;
});

export default makeComponentHookable(TimeInput);
