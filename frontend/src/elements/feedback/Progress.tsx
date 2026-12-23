import { ComponentPropsWithoutRef, CSSProperties } from 'react';
import { makeComponentHookable } from 'shared';
import { cn } from '@/lib/utils.ts';
import { mantineColorCss, radiusCss, spacingStyle, type SpacingProps } from '@/lib/styleProps.ts';
import AnimatedHourglass from '@/elements/feedback/AnimatedHourglass.tsx';

export interface ProgressProps extends SpacingProps, Omit<ComponentPropsWithoutRef<'div'>, 'color' | keyof SpacingProps> {
  value?: number;
  color?: string;
  indeterminate?: boolean;
  hourglass?: boolean;
  withLabel?: boolean;
  size?: string | number;
  radius?: string | number;
  transitionDuration?: number;
  striped?: boolean;
  animated?: boolean;
  autoContrast?: boolean;
  styles?: Partial<Record<'root' | 'section' | 'label', CSSProperties>>;
  classNames?: Partial<Record<'root' | 'section' | 'label', string>>;
  vars?: Record<string, string>;
  mod?: CSSProperties | CSSProperties[];
  rootRef?: React.Ref<HTMLDivElement>;
}

const sizeClasses: Record<string, string> = { xs: 'h-1.5', sm: 'h-2', md: 'h-3', lg: 'h-4', xl: 'h-4' };

function Progress({
  value = 0,
  color = 'blue',
  indeterminate = false,
  className,
  hourglass = true,
  withLabel = true,
  size = 'xl',
  radius = 'xl',
  transitionDuration,
  striped,
  animated,
  autoContrast,
  styles,
  classNames,
  vars,
  mod,
  rootRef,
  style,
  m, mx, my, mt, mr, mb, ml, p: _p, px, py, pt, pr, pb, pl, gap, rowGap, columnGap,
  ...rest
}: ProgressProps) {
  void _p; void px; void py; void pt; void pr; void pb; void pl; void gap; void rowGap; void columnGap;
  void autoContrast; void vars; void mod;
  const isIndeterminate = indeterminate || !Number.isFinite(value);
  const clamped = isIndeterminate ? 0 : Math.min(100, Math.max(0, value));
  const label = clamped >= 100 ? '100%' : `${clamped.toFixed(1)}%`;
  const barColor = mantineColorCss(color);
  const heightClass = typeof size === 'number' ? '' : sizeClasses[size as string] ?? sizeClasses.xl;
  const heightStyle = typeof size === 'number' ? { height: size } : undefined;

  return (
    <div ref={rootRef} className={cn('flex flex-row items-center', classNames?.root, className)} style={{ ...spacingStyle({ m, mx, my, mt, mr, mb, ml }), ...styles?.root, ...style }} {...rest}>
      {hourglass && (
        <span className='mr-2'>
          <AnimatedHourglass />
        </span>
      )}

      <div
        role='progressbar'
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={isIndeterminate ? undefined : Math.round(clamped)}
        className={cn('relative grow overflow-hidden rounded-full bg-secondary', heightClass, classNames?.section)}
        style={{ borderRadius: radiusCss(radius), ...heightStyle, ...styles?.section }}
      >
        {isIndeterminate ? (
          <div
            className='absolute inset-y-0 w-2/5 animate-progress-indeterminate'
            style={{
              backgroundColor: barColor,
              borderRadius: radiusCss(radius),
              ...(striped
                ? { backgroundImage: 'repeating-linear-gradient(45deg, rgba(255,255,255,0.15) 0 10px, transparent 10px 20px)' }
                : {}),
            }}
          />
        ) : (
          <>
            <div
              className={cn(animated && striped && 'animate-stripes')}
              style={{
                height: '100%',
                width: `${clamped}%`,
                backgroundColor: barColor,
                borderRadius: radiusCss(radius),
                minWidth: clamped > 0 ? 'var(--progress-size, 1rem)' : undefined,
                transition: transitionDuration !== undefined ? `width ${transitionDuration}ms ease` : 'width var(--progress-transition-duration, 100ms) ease',
                backgroundImage: striped ? 'repeating-linear-gradient(45deg, rgba(255,255,255,0.15) 0 10px, transparent 10px 20px)' : undefined,
                ...styles?.section,
              }}
            />
            {withLabel && (
              <>
                <span className={cn('pointer-events-none absolute inset-0 flex items-center justify-center text-[11px] leading-none font-semibold tabular-nums text-foreground', classNames?.label)} style={styles?.label}>
                  {label}
                </span>
                <span
                  className={cn('pointer-events-none absolute inset-0 flex items-center justify-center text-[11px] leading-none font-semibold tabular-nums text-white', classNames?.label)}
                  style={{
                    clipPath: `inset(0 ${100 - clamped}% 0 0)`,
                    transition: 'clip-path var(--progress-transition-duration, 100ms) ease',
                  }}
                >
                  {label}
                </span>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export default makeComponentHookable(Progress, {
  Root: makeComponentHookable(ProgressRoot),
  Section: makeComponentHookable(ProgressSection),
});


export interface ProgressSectionProps extends Omit<ComponentPropsWithoutRef<'div'>, 'color' | 'value'> {
  value?: number;
  color?: string;
  striped?: boolean;
  animated?: boolean;
}

function ProgressSection({ value = 0, color, className, style, striped, animated, children, ...rest }: ProgressSectionProps) {
  const clamped = Math.min(100, Math.max(0, value));
  return (
    <div
      role='progressbar'
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clamped)}
      className={cn('h-full', animated && striped && 'animate-stripes', className)}
      style={{
        width: `${clamped}%`,
        backgroundColor: color ? mantineColorCss(color) : undefined,
        backgroundImage: striped ? 'repeating-linear-gradient(45deg, rgba(255,255,255,0.15) 0 10px, transparent 10px 20px)' : undefined,
        ...style,
      }}
      {...rest}
    >
      {children}
    </div>
  );
}

export interface ProgressRootProps extends Omit<ComponentPropsWithoutRef<'div'>, 'color'> {
  value?: number;
  color?: string;
  size?: string | number;
  radius?: string | number;
  striped?: boolean;
  animated?: boolean;
  autoContrast?: boolean;
  styles?: Partial<Record<'root' | 'section' | 'label', CSSProperties>>;
  classNames?: Partial<Record<'root' | 'section' | 'label', string>>;
}

/** Compound (Root/Section) variant used by the disk-usage bar. */
function ProgressRoot({ children, className, style, size, radius, styles, classNames, color: _color, autoContrast, value: _value, striped: _striped, animated: _animated, ...rest }: ProgressRootProps) {
  void _color; void autoContrast; void _value; void _striped; void _animated;
  const heightClass = typeof size === 'number' ? '' : sizeClasses[size as string] ?? sizeClasses.xl;
  const heightStyle = typeof size === 'number' ? { height: size } : undefined;
  return (
    <div
      className={cn('relative grow overflow-hidden rounded-full bg-secondary', heightClass, classNames?.root, className)}
      style={{ borderRadius: radiusCss(radius), ...heightStyle, ...styles?.root, ...style }}
      {...rest}
    >
      <div className='flex h-full w-full'>{children}</div>
    </div>
  );
}


