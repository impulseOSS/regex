import { ChevronLeft, ChevronRight } from 'lucide-react';
import { forwardRef, ReactNode, useMemo, useState } from 'react';
import { makeComponentHookable } from 'shared';
import ActionIcon from '@/elements/buttons/ActionIcon.tsx';
import TextInput from '@/elements/input/TextInput.tsx';
import { normalizeDateValue } from '@/elements/input/PickerCalendar.tsx';
import Popover from '@/elements/overlays/Popover.tsx';
import { CommonInputProps } from '@/elements/input/InputWrapper.tsx';
import { cn } from '@/lib/utils.ts';

export interface YearPickerProps extends CommonInputProps {
  value?: string | Date | null;
  defaultValue?: string | Date | null;
  defaultDate?: string | Date;
  minDate?: string | Date;
  maxDate?: string | Date;
  onChange?: (value: string | null) => void;
  placeholder?: string;
  disabled?: boolean;
  size?: string;
  leftSection?: ReactNode;
  rightSection?: ReactNode;
  className?: string;
  style?: React.CSSProperties;
  id?: string;
}

const YearPicker = forwardRef<HTMLInputElement, YearPickerProps>(
  (
    {
      value, defaultValue, defaultDate, minDate, maxDate, onChange, placeholder, disabled,
      leftSection, rightSection, className, label, ...rest
    },
    ref,
  ) => {
    const [internalValue, setInternalValue] = useState<string | null>(() => normalizeDateValue(defaultValue));
    const [opened, setOpened] = useState(false);
    const normalized = value !== undefined ? normalizeDateValue(value) : internalValue;
    const minYear = normalizeDateValue(minDate) ? Number((normalizeDateValue(minDate) as string).slice(0, 4)) : 1900;
    const maxYear = normalizeDateValue(maxDate) ? Number((normalizeDateValue(maxDate) as string).slice(0, 4)) : 2100;
    const initialYear = normalized
      ? Number(normalized.slice(0, 4))
      : normalizeDateValue(defaultDate)
        ? Number((normalizeDateValue(defaultDate) as string).slice(0, 4))
        : new Date().getFullYear();
    const [decadeStart, setDecadeStart] = useState(() => Math.floor(initialYear / 10) * 10);

    const years = useMemo(
      () => Array.from({ length: 12 }, (_, i) => decadeStart - 1 + i),
      [decadeStart],
    );

    const emit = (next: string | null) => {
      if (value === undefined) setInternalValue(next);
      onChange?.(next);
    };

    return (
      <Popover opened={opened} onChange={setOpened} position='bottom-start' withinPortal disabled={disabled}>
        <Popover.Target>
          <TextInput
            ref={ref}
            className={className}
            label={label as ReactNode}
            placeholder={placeholder ?? (typeof label === 'string' ? label : undefined)}
            value={normalized ? normalized.slice(0, 4) : ''}
            readOnly
            disabled={disabled}
            leftSection={leftSection}
            rightSection={rightSection}
            onClick={() => !disabled && setOpened(true)}
            onFocus={() => !disabled && setOpened(true)}
            {...(rest as Record<string, unknown>)}
          />
        </Popover.Target>
        <Popover.Dropdown className='p-2'>
          <div className='w-56 select-none'>
            <div className='mb-1 flex items-center justify-between'>
              <ActionIcon variant='subtle' size='sm' onClick={() => setDecadeStart((d) => d - 10)} aria-label='Previous decade'>
                <ChevronLeft className='size-4' />
              </ActionIcon>
              <span className='text-sm font-medium'>
                {decadeStart} – {decadeStart + 9}
              </span>
              <ActionIcon variant='subtle' size='sm' onClick={() => setDecadeStart((d) => d + 10)} aria-label='Next decade'>
                <ChevronRight className='size-4' />
              </ActionIcon>
            </div>
            <div className='grid grid-cols-3 gap-1'>
              {years.map((year) => {
                const selected = normalized !== null && Number(normalized.slice(0, 4)) === year;
                const outside = year < decadeStart || year > decadeStart + 9;
                const disabledYear = year < minYear || year > maxYear;
                return (
                  <button
                    key={year}
                    type='button'
                    disabled={disabledYear}
                    onClick={() => {
                      emit(`${year}-01-01`);
                      setOpened(false);
                    }}
                    className={cn(
                      'rounded-md px-2 py-1.5 text-sm transition-colors hover:bg-accent hover:text-accent-foreground disabled:pointer-events-none disabled:opacity-35',
                      selected && 'bg-primary font-medium text-primary-foreground hover:bg-primary hover:text-primary-foreground',
                      outside && !selected && 'text-muted-foreground opacity-60',
                    )}
                  >
                    {year}
                  </button>
                );
              })}
            </div>
          </div>
        </Popover.Dropdown>
      </Popover>
    );
  },
);

export default makeComponentHookable(YearPicker);
