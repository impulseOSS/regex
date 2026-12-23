import { forwardRef, ReactNode, useState } from 'react';
import { makeComponentHookable } from 'shared';
import TextInput from '@/elements/input/TextInput.tsx';
import Popover from '@/elements/overlays/Popover.tsx';
import { CommonInputProps } from '@/elements/input/InputWrapper.tsx';

export interface TimePickerProps extends CommonInputProps {
  value?: string | null;
  defaultValue?: string | null;
  onChange?: (value: string | null) => void;
  withSeconds?: boolean;
  format?: '12h' | '24h';
  placeholder?: string;
  disabled?: boolean;
  size?: string;
  leftSection?: ReactNode;
  rightSection?: ReactNode;
  className?: string;
  style?: React.CSSProperties;
  id?: string;
}

const pad2 = (n: number) => String(n).padStart(2, '0');

const TimePicker = forwardRef<HTMLInputElement, TimePickerProps>(
  (
    {
      value, defaultValue, onChange, withSeconds = false, format = '24h', placeholder, disabled,
      leftSection, rightSection, className, label, ...rest
    },
    ref,
  ) => {
    const [internalValue, setInternalValue] = useState<string | null>(defaultValue ?? null);
    const [opened, setOpened] = useState(false);
    const normalized = value !== undefined ? (value ?? '') : (internalValue ?? '');
    const [hPart, mPart, sPart] = normalized.split(':');
    const hour = Math.min(23, Math.max(0, Number(hPart) || 0));
    const minute = Math.min(59, Math.max(0, Number(mPart) || 0));
    const second = Math.min(59, Math.max(0, Number(sPart) || 0));

    const emit = (h: number, m: number, s: number) => {
      const next = withSeconds ? `${pad2(h)}:${pad2(m)}:${pad2(s)}` : `${pad2(h)}:${pad2(m)}`;
      if (value === undefined) setInternalValue(next);
      onChange?.(next);
    };

    const displayHour = format === '12h' ? (hour % 12 === 0 ? 12 : hour % 12) : hour;
    const selectClass =
      'w-16 rounded-md border border-input bg-background px-1.5 py-1.5 text-center text-sm tabular-nums outline-none focus:border-ring';

    return (
      <Popover opened={opened} onChange={setOpened} position='bottom-start' withinPortal disabled={disabled}>
        <Popover.Target>
          <TextInput
            ref={ref}
            className={className}
            label={label as ReactNode}
            placeholder={placeholder ?? (typeof label === 'string' ? label : undefined)}
            value={normalized}
            readOnly
            disabled={disabled}
            leftSection={leftSection}
            rightSection={rightSection}
            onClick={() => !disabled && setOpened(true)}
            onFocus={() => !disabled && setOpened(true)}
            {...(rest as Record<string, unknown>)}
          />
        </Popover.Target>
        <Popover.Dropdown className='p-2.5'>
          <div className='flex items-center gap-1.5'>
            <select
              aria-label='Hour'
              className={selectClass}
              value={displayHour}
              disabled={disabled}
              onChange={(e) => {
                const next = Number(e.currentTarget.value);
                const base = format === '12h' ? (hour >= 12 ? 12 : 0) : 0;
                emit(format === '12h' ? base + (next % 12) : next, minute, second);
              }}
            >
              {(format === '12h' ? [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] : Array.from({ length: 24 }, (_, i) => i)).map((h) => (
                <option key={h} value={h}>
                  {pad2(h)}
                </option>
              ))}
            </select>
            <span className='text-muted-foreground'>:</span>
            <select
              aria-label='Minute'
              className={selectClass}
              value={minute}
              disabled={disabled}
              onChange={(e) => emit(hour, Number(e.currentTarget.value), second)}
            >
              {Array.from({ length: 60 }, (_, i) => i).map((m) => (
                <option key={m} value={m}>
                  {pad2(m)}
                </option>
              ))}
            </select>
            {withSeconds && (
              <>
                <span className='text-muted-foreground'>:</span>
                <select
                  aria-label='Second'
                  className={selectClass}
                  value={second}
                  disabled={disabled}
                  onChange={(e) => emit(hour, minute, Number(e.currentTarget.value))}
                >
                  {Array.from({ length: 60 }, (_, i) => i).map((s) => (
                    <option key={s} value={s}>
                      {pad2(s)}
                    </option>
                  ))}
                </select>
              </>
            )}
            {format === '12h' && (
              <select
                aria-label='AM/PM'
                className={selectClass}
                value={hour >= 12 ? 'PM' : 'AM'}
                disabled={disabled}
                onChange={(e) => {
                  const pm = e.currentTarget.value === 'PM';
                  const base = displayHour % 12;
                  emit(pm ? base + 12 : base, minute, second);
                }}
              >
                <option value='AM'>AM</option>
                <option value='PM'>PM</option>
              </select>
            )}
          </div>
        </Popover.Dropdown>
      </Popover>
    );
  },
);

export default makeComponentHookable(TimePicker);
