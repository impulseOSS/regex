import { ComponentPropsWithoutRef, forwardRef, useRef, useState } from 'react';
import { makeComponentHookable } from 'shared';
import { cn } from '@/lib/utils.ts';
import { radiusCss } from '@/lib/styleProps.ts';
import { inputSizeClass } from './InputWrapper.tsx';

export interface PinInputProps extends Omit<ComponentPropsWithoutRef<'input'>, 'size' | 'value' | 'onChange' | 'color' | 'type'> {
  length?: number;
  type?: 'alphanumeric' | 'number' | ((value: string) => boolean);
  mask?: boolean;
  oneTimeCode?: boolean;
  manageFocus?: boolean;
  autoFocus?: boolean;
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  onComplete?: (value: string) => void;
  size?: string;
  radius?: string | number;
  gap?: string | number;
  error?: boolean | string;
  placeholder?: string;
  ariaLabel?: string;
}

const PinInput = forwardRef<HTMLInputElement, PinInputProps>(
  ({ length = 4, type = 'alphanumeric', mask, oneTimeCode, manageFocus = true, autoFocus, value: valueProp, defaultValue = '', onChange, onComplete, size, radius, gap, error, placeholder, className, id, style, ariaLabel, ...rest }, ref) => {
    const [uncontrolled, setUncontrolled] = useState(defaultValue);
    const value = valueProp ?? uncontrolled;
    const inputsRef = useRef<Array<HTMLInputElement | null>>([]);
    const firstRef = useRef<HTMLInputElement | null>(null);

    const isAllowed = (char: string) => {
      if (typeof type === 'function') return type(char);
      if (type === 'number') return /^[0-9]$/.test(char);
      return /^[a-zA-Z0-9]$/.test(char);
    };

    const commit = (next: string) => {
      if (valueProp === undefined) setUncontrolled(next);
      onChange?.(next);
      if (next.length === length) onComplete?.(next);
    };

    const setChar = (index: number, char: string) => {
      const filtered = char.split('').filter(isAllowed).join('');
      if (!filtered) return;
      if (filtered.length > 1) {
        // paste
        const next = (value.slice(0, index) + filtered + value.slice(index)).slice(0, length);
        commit(next);
        if (manageFocus) {
          const focusIndex = Math.min(index + filtered.length, length - 1);
          inputsRef.current[focusIndex]?.focus();
        }
        return;
      }
      const chars = value.padEnd(length, ' ').split('');
      chars[index] = filtered;
      const next = chars.join('').trimEnd();
      // keep contiguous value up to filled length for single-char typing at cursor
      const contiguous = (value.slice(0, index) + filtered).slice(0, length);
      commit(contiguous.length >= next.length ? contiguous : next);
      if (manageFocus && index < length - 1) inputsRef.current[index + 1]?.focus();
    };

    return (
      <div className={cn('flex items-center', className)} style={{ gap: typeof gap === 'number' ? gap : undefined, ...style }}>
        {Array.from({ length }, (_, index) => (
          <input
            key={index}
            ref={(node) => {
              inputsRef.current[index] = node;
              if (index === 0) {
                firstRef.current = node;
                if (typeof ref === 'function') ref(node);
                else if (ref && typeof ref === 'object') (ref as React.MutableRefObject<HTMLInputElement | null>).current = node;
              }
            }}
            id={index === 0 ? id : undefined}
            aria-label={ariaLabel ?? `Pin digit ${index + 1}`}
            autoFocus={autoFocus && index === 0}
            autoComplete={oneTimeCode && index === 0 ? 'one-time-code' : 'off'}
            inputMode={type === 'number' ? 'numeric' : 'text'}
            type={mask ? 'password' : 'text'}
            value={value[index] ?? ''}
            placeholder={placeholder}
            data-error={error || undefined}
            aria-invalid={error ? true : undefined}
            className={cn(
              'w-10 shrink-0 rounded-md border border-input bg-transparent text-center text-sm shadow-xs outline-none transition-shadow',
              'focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]',
              'aria-invalid:border-destructive',
              inputSizeClass(size) || 'h-9',
              index > 0 && 'ml-2',
            )}
            style={{ borderRadius: radiusCss(radius) }}
            onChange={(event) => {
              const next = event.currentTarget.value;
              if (next.length > 1) setChar(index, next);
              else if (next === '') {
                const chars = value.split('');
                chars[index] = '';
                commit(chars.join('').replace(/\s/g, ''));
                if (manageFocus && index > 0) inputsRef.current[index - 1]?.focus();
              } else setChar(index, next);
            }}
            onKeyDown={(event) => {
              if (event.key === 'Backspace' && !value[index] && manageFocus && index > 0) {
                inputsRef.current[index - 1]?.focus();
              } else if (event.key === 'ArrowLeft' && manageFocus && index > 0) {
                inputsRef.current[index - 1]?.focus();
              } else if (event.key === 'ArrowRight' && manageFocus && index < length - 1) {
                inputsRef.current[index + 1]?.focus();
              }
            }}
            onPaste={(event) => {
              if (!manageFocus) return;
              const text = event.clipboardData.getData('text');
              if (text.length > 1) {
                event.preventDefault();
                setChar(index, text);
              }
            }}
            {...rest}
          />
        ))}
      </div>
    );
  },
);

export default makeComponentHookable(PinInput);
