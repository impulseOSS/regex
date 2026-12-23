import { ChevronDown, ChevronUp } from 'lucide-react';
import { forwardRef, useEffect, useRef, useState } from 'react';
import { makeComponentHookable } from 'shared';
import { cn } from '@/lib/utils.ts';
import TextInput, { type TextInputProps } from '@/elements/input/TextInput.tsx';

export interface NumberInputProps extends Omit<TextInputProps, 'type' | 'value' | 'onChange' | 'defaultValue'> {
  value?: number | string | null;
  defaultValue?: number | string;
  onChange?: (value: number | '') => void;
  min?: number;
  max?: number;
  step?: number;
  decimalScale?: number;
  fixedDecimalScale?: boolean;
  thousandSeparator?: boolean | string;
  decimalSeparator?: string;
  allowNegative?: boolean;
  allowDecimal?: boolean;
  hideControls?: boolean;
  clampBehavior?: 'strict' | 'blur' | 'native';
  startValue?: number;
  endValue?: number;
  withAsterisk?: boolean;
  /** For callers that ignore `''`: an input left empty shows the current `value` again on blur. */
  restoreOnEmptyBlur?: boolean;
  trimLeadingZeroesOnBlur?: boolean;
  suffix?: React.ReactNode;
  prefix?: React.ReactNode;
}

function formatNumber(value: number, props: NumberInputProps) {
  const decimals = props.fixedDecimalScale && props.decimalScale !== undefined ? props.decimalScale : undefined;
  const formatted = value.toLocaleString(undefined, {
    minimumFractionDigits: decimals ?? 0,
    maximumFractionDigits: props.decimalScale ?? 20,
  });
  return formatted;
}

const NumberInput = forwardRef<HTMLInputElement, NumberInputProps>(
  ({ value, defaultValue, onChange, min, max, step = 1, hideControls, allowNegative = true, decimalScale, fixedDecimalScale, thousandSeparator = true, decimalSeparator = '.', restoreOnEmptyBlur, trimLeadingZeroesOnBlur, onBlur, onFocus, rightSection, suffix, prefix, leftSection, ...rest }, ref) => {
    void trimLeadingZeroesOnBlur;
    const [raw, setRaw] = useState<string>(() => {
      const initial = value ?? defaultValue;
      if (initial === '' || initial === null || initial === undefined) return '';
      const num = typeof initial === 'number' ? initial : Number(initial);
      return isNaN(num) ? String(initial) : thousandSeparator ? formatNumber(num, { decimalScale }) : String(num);
    });
    const [focused, setFocused] = useState(false);
    const previousValueRef = useRef(value);

    useEffect(() => {
      if (focused) return;
      if (value === '' || value === null || value === undefined) {
        setRaw('');
        return;
      }
      const num = typeof value === 'number' ? value : Number(value);
      if (!isNaN(num)) setRaw(thousandSeparator ? formatNumber(num, { decimalScale }) : String(num));
      previousValueRef.current = value;
    }, [value, focused, thousandSeparator, decimalScale]);

    const parseRaw = (text: string): number | '' => {
      const cleaned = text.replace(/,/g, '').replace(new RegExp(`\\${decimalSeparator === '.' ? '.' : decimalSeparator}`, 'g'), '.').trim();
      if (cleaned === '' || cleaned === '-') return '';
      const num = Number(cleaned);
      return isNaN(num) ? '' : num;
    };

    const emit = (text: string) => {
      setRaw(text);
      const parsed = parseRaw(text);
      if (parsed === '') {
        onChange?.('');
        return;
      }
      let next = parsed;
      if (!allowNegative) next = Math.max(0, next);
      onChange?.(next);
    };

    const clamp = (num: number) => {
      let next = num;
      if (min !== undefined) next = Math.max(min, next);
      if (max !== undefined) next = Math.min(max, next);
      if (!allowNegative) next = Math.max(0, next);
      return next;
    };

    const stepBy = (direction: 1 | -1) => {
      const current = parseRaw(raw);
      const base = current === '' ? 0 : current;
      const next = clamp(base + direction * step);
      const text = thousandSeparator ? formatNumber(next, { decimalScale, fixedDecimalScale }) : String(next);
      setRaw(text);
      onChange?.(next);
    };

    const controls = !hideControls ? (
      <div className='flex flex-col'>
        <button
          type='button'
          tabIndex={-1}
          aria-label='Increment'
          className='flex h-4 items-center justify-center px-1 text-muted-foreground hover:text-foreground disabled:opacity-40'
          disabled={rest.disabled}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => stepBy(1)}
        >
          <ChevronUp className='size-3.5' />
        </button>
        <button
          type='button'
          tabIndex={-1}
          aria-label='Decrement'
          className='flex h-4 items-center justify-center px-1 text-muted-foreground hover:text-foreground disabled:opacity-40'
          disabled={rest.disabled}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => stepBy(-1)}
        >
          <ChevronDown className='size-3.5' />
        </button>
      </div>
    ) : undefined;

    return (
      <TextInput
        ref={ref}
        type='text'
        inputMode='decimal'
        value={raw}
        onChange={(event) => emit(event.currentTarget.value)}
        onFocus={(event) => {
          setFocused(true);
          onFocus?.(event);
        }}
        onBlur={(event) => {
          setFocused(false);
          const parsed = parseRaw(event.currentTarget.value);
          if (parsed === '') {
            if (restoreOnEmptyBlur) {
              const current = previousValueRef.current;
              const num = typeof current === 'number' ? current : Number(current);
              setRaw(current === '' || current === null || current === undefined || isNaN(num) ? '' : thousandSeparator ? formatNumber(num, { decimalScale }) : String(num));
            } else {
              setRaw('');
            }
          } else {
            const next = clamp(parsed);
            setRaw(thousandSeparator ? formatNumber(next, { decimalScale, fixedDecimalScale }) : String(next));
            if (next !== parsed) onChange?.(next);
          }
          onBlur?.(event);
        }}
        leftSection={
          prefix !== undefined ? <span className='flex items-center pl-1 text-sm text-muted-foreground'>{prefix}</span> : leftSection
        }
        rightSection={
          suffix !== undefined ? (
            <span className='flex items-center gap-1 pr-1'>
              <span className='text-sm text-muted-foreground'>{suffix}</span>
              {controls ?? rightSection}
            </span>
          ) : (
            (controls ?? rightSection)
          )
        }
        {...rest}
        className={cn(rest.className)}
      />
    );
  },
);

export default makeComponentHookable(NumberInput);
