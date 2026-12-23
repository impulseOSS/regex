import * as React from 'react';
import { ComponentPropsWithoutRef, forwardRef } from 'react';
import { makeComponentHookable } from 'shared';
import { cn } from '@/lib/utils.ts';
import { MantineSize, SpacingProps, radiusCss, spacingStyle } from '@/lib/styleProps.ts';

export interface SegmentedControlItem {
  value: string;
  label: React.ReactNode;
  disabled?: boolean;
}

export interface SegmentedControlProps extends SpacingProps, Omit<ComponentPropsWithoutRef<'div'>, keyof SpacingProps | 'onChange' | 'defaultValue'> {
  data: Array<SegmentedControlItem | string>;
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  size?: MantineSize;
  radius?: string | number;
  fullWidth?: boolean;
  disabled?: boolean;
  color?: string;
  orientation?: 'horizontal' | 'vertical';
  name?: string;
  styles?: Partial<Record<'root' | 'indicator' | 'label' | 'control', React.CSSProperties>>;
  vars?: Record<string, string>;
  mod?: React.CSSProperties | React.CSSProperties[];
}

const sizeClasses: Record<string, string> = {
  xs: 'text-xs px-2 py-1',
  sm: 'text-xs px-2.5 py-1.5',
  md: 'text-sm px-3 py-1.5',
  lg: 'text-sm px-4 py-2',
  xl: 'text-base px-5 py-2.5',
};

const SegmentedControl = forwardRef<HTMLDivElement, SegmentedControlProps>(
  ({ data, value, defaultValue, onChange, size = 'sm', radius, fullWidth, disabled, color: _color, orientation = 'horizontal', styles, vars, mod, className, style, ...rest }, ref) => {
    void vars; void mod;
    const { m, mx, my, mt, mr, mb, ml, p, px, py, pt, pr, pb, pl, gap, rowGap, columnGap, name: _name, h: _h, w: _w, miw: _miw, maw: _maw, mih: _mih, mah: _mah, ...domProps } = rest;
    const [uncontrolled, setUncontrolled] = useUncontrolledValue(value, defaultValue);
    const current = value ?? uncontrolled;

    return (
      <div
        ref={ref}
        role='radiogroup'
        className={cn(
          'inline-flex items-center gap-0.5 rounded-md bg-muted p-0.5 text-muted-foreground',
          orientation === 'vertical' && 'flex-col items-stretch',
          fullWidth && 'flex w-full',
          className,
        )}
        style={{ borderRadius: radiusCss(radius), ...spacingStyle({ m, mx, my, mt, mr, mb, ml, p, px, py, pt, pr, pb, pl, gap, rowGap, columnGap , h: _h, w: _w, miw: _miw, maw: _maw, mih: _mih, mah: _mah}), ...styles?.root, ...style }}
        {...domProps}
      >
        {data.map((item) => {
          const normalized: SegmentedControlItem = typeof item === 'string' ? { value: item, label: item } : item;
          const selected = current === normalized.value;
          return (
            <button
              key={normalized.value}
              type='button'
              role='radio'
              aria-checked={selected}
              disabled={disabled || normalized.disabled}
              onClick={() => {
                if (value === undefined) setUncontrolled(normalized.value);
                onChange?.(normalized.value);
              }}
              className={cn(
                'inline-flex items-center justify-center whitespace-nowrap rounded-sm font-medium transition-colors outline-none',
                sizeClasses[size] ?? sizeClasses.sm,
                fullWidth && 'flex-1',
                selected ? 'bg-background text-foreground shadow-sm' : 'hover:text-foreground',
                (disabled || normalized.disabled) && 'pointer-events-none opacity-50',
              )}
            >
              {normalized.label}
            </button>
          );
        })}
      </div>
    );
  },
);

function useUncontrolledValue(value: string | undefined, defaultValue: string | undefined) {
  const [state, setState] = React.useState(defaultValue);
  return [value !== undefined ? value : state, setState] as const;
}

export default makeComponentHookable(SegmentedControl);
