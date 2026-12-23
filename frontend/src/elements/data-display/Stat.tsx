import { ComponentPropsWithoutRef, forwardRef } from 'react';
import { makeComponentHookable } from 'shared';
import { cn } from '@/lib/utils.ts';
import { mantineColorCss } from '@/lib/styleProps.ts';

export type StatClassNames = Partial<Record<'root' | 'body' | 'label' | 'value' | 'icon', string>>;
export type StatStyles = Partial<Record<'root' | 'body' | 'label' | 'value' | 'icon', React.CSSProperties>>;

export interface StatProps extends Omit<ComponentPropsWithoutRef<'div'>, 'color'> {
  size?: string | number;
  label?: React.ReactNode;
  value?: React.ReactNode;
  color?: string;
  thousandSeparator?: boolean | string;
  classNames?: StatClassNames;
  styles?: StatStyles;
  vars?: Record<string, string>;
  mod?: React.CSSProperties | React.CSSProperties[];
}

function formatStatValue(value: React.ReactNode, thousandSeparator?: boolean | string): React.ReactNode {
  if (!thousandSeparator) return value;
  const num = typeof value === 'number' ? value : typeof value === 'string' && /^-?\d+(\.\d+)?$/.test(value.trim()) ? Number(value) : NaN;
  if (Number.isNaN(num)) return value;
  return num.toLocaleString(undefined, { useGrouping: true, maximumFractionDigits: 20 });
}

const StatRoot = forwardRef<HTMLDivElement, StatProps>(
  ({ size, classNames, styles, vars, mod, className, style, children, label, value, color, thousandSeparator, ...rest }, ref) => {
    void size; void vars; void mod;
    const shorthand = label !== undefined || value !== undefined;
    return (
      <div ref={ref} className={cn('flex flex-col', classNames?.root, className)} style={{ ...styles?.root, ...style }} {...rest}>
        {shorthand ? (
          <>
            {label !== undefined && <StatLabel>{label}</StatLabel>}
            {value !== undefined && (
              <div className='text-2xl leading-tight font-semibold tabular-nums' style={{ color: color ? mantineColorCss(color) : undefined }}>
                {formatStatValue(value, thousandSeparator)}
              </div>
            )}
            {children}
          </>
        ) : (
          children
        )}
      </div>
    );
  },
);

export interface StatLabelProps extends Omit<ComponentPropsWithoutRef<'div'>, 'color'> {
  styles?: Record<string, React.CSSProperties>;
  vars?: Record<string, string>;
  mod?: React.CSSProperties | React.CSSProperties[];
}

const StatLabel = forwardRef<HTMLDivElement, StatLabelProps>(({ className, style, children, ...rest }, ref) => {
  const { styles, vars, mod, ...domProps } = rest as StatLabelProps;
  void vars; void mod;
  return (
    <div ref={ref} className={cn('text-xs font-medium text-muted-foreground', className)} style={{ ...styles?.label, ...style }} {...domProps}>
      {children}
    </div>
  );
});

export interface StatValueProps extends Omit<ComponentPropsWithoutRef<'div'>, 'color'> {
  suffix?: React.ReactNode;
  styles?: Record<string, React.CSSProperties>;
  vars?: Record<string, string>;
  mod?: React.CSSProperties | React.CSSProperties[];
}

const StatValue = forwardRef<HTMLDivElement, StatValueProps>(({ suffix, className, style, children, ...rest }, ref) => {
  const { styles, vars, mod, ...domProps } = rest as StatValueProps;
  void vars; void mod;
  return (
    <div ref={ref} className={cn('text-2xl leading-tight font-semibold tabular-nums', className)} style={{ ...styles?.value, ...style }} {...domProps}>
      {children}
      {suffix !== undefined && suffix !== null && suffix !== '' && (
        <span className='ml-1.5 text-base font-normal text-muted-foreground'>{suffix}</span>
      )}
    </div>
  );
});

export interface StatIconProps extends Omit<ComponentPropsWithoutRef<'div'>, 'color'> {
  styles?: Record<string, React.CSSProperties>;
  vars?: Record<string, string>;
  mod?: React.CSSProperties | React.CSSProperties[];
}

const StatIcon = forwardRef<HTMLDivElement, StatIconProps>(({ className, style, children, ...rest }, ref) => {
  const { styles, vars, mod, ...domProps } = rest as StatIconProps;
  void vars; void mod;
  return (
    <div ref={ref} className={cn('mb-1 inline-flex', className)} style={{ ...styles?.icon, ...style }} {...domProps}>
      {children}
    </div>
  );
});

const Stat = makeComponentHookable(StatRoot, {
  Label: makeComponentHookable(StatLabel),
  Value: makeComponentHookable(StatValue),
  Icon: makeComponentHookable(StatIcon),
});

export default Stat;
