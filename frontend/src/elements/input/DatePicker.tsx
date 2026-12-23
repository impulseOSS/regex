import { X } from 'lucide-react';
import { forwardRef, ReactNode, useState } from 'react';
import { makeComponentHookable } from 'shared';
import ActionIcon from '@/elements/buttons/ActionIcon.tsx';
import TextInput from '@/elements/input/TextInput.tsx';
import { PickerCalendar, addMonths, normalizeDateValue, parseYMD } from '@/elements/input/PickerCalendar.tsx';
import Popover from '@/elements/overlays/Popover.tsx';
import { CommonInputProps } from '@/elements/input/InputWrapper.tsx';

export interface DatePickerProps extends CommonInputProps {
  value?: string | Date | null;
  defaultValue?: string | Date | null;
  defaultDate?: string | Date;
  minDate?: string | Date;
  maxDate?: string | Date;
  onChange?: (value: string | null) => void;
  clearable?: boolean;
  placeholder?: string;
  disabled?: boolean;
  size?: string;
  leftSection?: ReactNode;
  rightSection?: ReactNode;
  className?: string;
  style?: React.CSSProperties;
  id?: string;
  name?: string;
  data?: unknown;
  valueFormatter?: (value: string | null) => string;
  onDropdownOpen?: () => void;
  onDropdownClose?: () => void;
}

const DatePicker = forwardRef<HTMLInputElement, DatePickerProps>(
  (
    {
      value, defaultValue, defaultDate, minDate, maxDate, onChange, clearable = true, placeholder, disabled,
      leftSection, rightSection, className, label, valueFormatter, onDropdownOpen, onDropdownClose, ...rest
    },
    ref,
  ) => {
    const [internalValue, setInternalValue] = useState<string | null>(() => normalizeDateValue(defaultValue));
    const [opened, setOpened] = useState(false);
    const normalized = value !== undefined ? normalizeDateValue(value) : internalValue;
    const min = normalizeDateValue(minDate);
    const max = normalizeDateValue(maxDate);
    const [month, setMonth] = useState<Date>(() =>
      parseYMD(normalized ?? normalizeDateValue(defaultDate) ?? normalizeDateValue(maxDate) ?? '1970-01-01'),
    );

    const emit = (next: string | null) => {
      if (value === undefined) setInternalValue(next);
      onChange?.(next);
    };

    void onDropdownOpen; void onDropdownClose;
    const display = valueFormatter ? valueFormatter(normalized) : (normalized ?? '');

    return (
      <Popover
        opened={opened}
        onChange={setOpened}
        position='bottom-start'
        withinPortal
        disabled={disabled}
      >
        <Popover.Target>
          <TextInput
            ref={ref}
            className={className}
            label={label as ReactNode}
            placeholder={placeholder ?? (typeof label === 'string' ? label : undefined)}
            value={display}
            readOnly
            disabled={disabled}
            leftSection={leftSection}
            rightSection={
              clearable && normalized && !disabled ? (
                <ActionIcon
                  variant='subtle'
                  size='xs'
                  aria-label='Clear date'
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={(e) => {
                    e.stopPropagation();
                    emit(null);
                  }}
                >
                  <X className='size-3.5' />
                </ActionIcon>
              ) : (
                rightSection
              )
            }
            onClick={() => !disabled && setOpened(true)}
            onFocus={() => !disabled && setOpened(true)}
            {...(rest as Record<string, unknown>)}
          />
        </Popover.Target>
        <Popover.Dropdown className='p-0'>
          <PickerCalendar
            month={month}
            onMonthChange={setMonth}
            selected={normalized}
            minDate={min}
            maxDate={max}
            onSelect={(next) => {
              setMonth(parseYMD(next));
              emit(next);
              setOpened(false);
            }}
          />
          <span className='hidden'>{addMonths(month, 0).getFullYear()}</span>
        </Popover.Dropdown>
      </Popover>
    );
  },
);

export default makeComponentHookable(DatePicker);
