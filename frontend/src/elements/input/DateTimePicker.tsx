import { faCalendarDays } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { X } from 'lucide-react';
import { forwardRef, ReactNode, useState } from 'react';
import { makeComponentHookable } from 'shared';
import ActionIcon from '@/elements/buttons/ActionIcon.tsx';
import TextInput from '@/elements/input/TextInput.tsx';
import { PickerCalendar, normalizeDateValue, parseYMD, toYMD } from '@/elements/input/PickerCalendar.tsx';
import Popover from '@/elements/overlays/Popover.tsx';
import { CommonInputProps } from '@/elements/input/InputWrapper.tsx';
import { cn } from '@/lib/utils.ts';

export interface DateTimePickerProps extends CommonInputProps {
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
  onClick?: React.MouseEventHandler<HTMLInputElement>;
  valueFormatter?: (value: string | null) => string;
  onDropdownOpen?: () => void;
  onDropdownClose?: () => void;
}

function parseDateTime(value: string | Date | null | undefined): { date: string | null; time: string } {
  if (value === null || value === undefined || value === '') return { date: null, time: '00:00:00' };
  if (value instanceof Date) {
    const pad = (n: number) => String(n).padStart(2, '0');
    return {
      date: toYMD(value),
      time: `${pad(value.getHours())}:${pad(value.getMinutes())}:${pad(value.getSeconds())}`,
    };
  }
  const match = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?/.exec(value);
  if (match) return { date: match[1], time: `${match[2]}:${match[3]}:${match[4] ?? '00'}` };
  const date = normalizeDateValue(value);
  return { date, time: '00:00:00' };
}

const pad2 = (n: number) => String(n).padStart(2, '0');

const DateTimePicker = forwardRef<HTMLInputElement, DateTimePickerProps>(
  (
    {
      value, defaultValue, defaultDate, minDate, maxDate, onChange, clearable = true, placeholder, disabled,
      leftSection, rightSection, className, label, onClick, valueFormatter, onDropdownOpen, onDropdownClose, ...rest
    },
    ref,
  ) => {
    void onDropdownOpen; void onDropdownClose; void valueFormatter;
    const [internalValue, setInternalValue] = useState<string | null>(() => {
      const parsed = parseDateTime(defaultValue);
      return parsed.date ? `${parsed.date} ${parsed.time}` : null;
    });
    const [opened, setOpened] = useState(false);
    const current = value !== undefined ? value : internalValue;
    const { date, time } = parseDateTime(current);
    const [hour, minute, second] = time.split(':').map(Number);
    const min = normalizeDateValue(minDate);
    const max = normalizeDateValue(maxDate);
    const [month, setMonth] = useState<Date>(() =>
      parseYMD(date ?? normalizeDateValue(defaultDate) ?? '1970-01-01'),
    );

    const emit = (nextDate: string | null, h: number, m: number, s: number) => {
      const next = nextDate ? `${nextDate} ${pad2(h)}:${pad2(m)}:${pad2(s)}` : null;
      if (value === undefined) setInternalValue(next);
      onChange?.(next);
    };

    const display = date ? `${date} ${pad2(hour)}:${pad2(minute)}:${pad2(second)}` : '';
    const timeInputClass =
      'w-14 rounded-md border border-input bg-background px-1.5 py-1 text-center text-sm tabular-nums outline-none focus:border-ring';

    const timePart = (part: 'hour' | 'minute' | 'second', currentValue: number, maxPart: number) => (
      <input
        type='number'
        aria-label={part}
        className={timeInputClass}
        min={0}
        max={maxPart}
        value={pad2(currentValue)}
        disabled={disabled}
        onChange={(e) => {
          const next = Math.min(maxPart, Math.max(0, Number(e.currentTarget.value) || 0));
          if (part === 'hour') emit(date, next, minute, second);
          else if (part === 'minute') emit(date, hour, next, second);
          else emit(date, hour, minute, next);
        }}
      />
    );

    return (
      <Popover opened={opened} onChange={setOpened} position='bottom-start' withinPortal disabled={disabled}>
        <Popover.Target>
          <TextInput
            ref={ref}
            className={className}
            label={label as ReactNode}
            placeholder={placeholder ?? (typeof label === 'string' ? label : undefined)}
            value={display}
            readOnly
            disabled={disabled}
            leftSection={leftSection ?? <FontAwesomeIcon icon={faCalendarDays} />}
            rightSection={
              clearable && date && !disabled ? (
                <ActionIcon
                  variant='subtle'
                  size='xs'
                  aria-label='Clear date'
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={(e) => {
                    e.stopPropagation();
                    emit(null, hour, minute, second);
                  }}
                >
                  <X className='size-3.5' />
                </ActionIcon>
              ) : (
                rightSection
              )
            }
            onClick={(e) => {
              onClick?.(e);
              if (!disabled) setOpened(true);
            }}
            onFocus={() => !disabled && setOpened(true)}
            {...(rest as Record<string, unknown>)}
          />
        </Popover.Target>
        <Popover.Dropdown className='p-0'>
          <PickerCalendar
            month={month}
            onMonthChange={setMonth}
            selected={date}
            minDate={min}
            maxDate={max}
            onSelect={(next) => {
              setMonth(parseYMD(next));
              emit(next, hour, minute, second);
            }}
          />
          <div className='flex items-center justify-center gap-1.5 border-t border-border px-2 py-2.5'>
            {timePart('hour', hour, 23)}
            <span className='text-muted-foreground'>:</span>
            {timePart('minute', minute, 59)}
            <span className='text-muted-foreground'>:</span>
            {timePart('second', second, 59)}
          </div>
          <span className={cn('hidden')} />
        </Popover.Dropdown>
      </Popover>
    );
  },
);

export default makeComponentHookable(DateTimePicker);
