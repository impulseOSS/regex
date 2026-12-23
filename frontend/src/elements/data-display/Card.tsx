import { ComponentPropsWithoutRef, CSSProperties, forwardRef } from 'react';
import { makeComponentHookable } from 'shared';
import { cn } from '@/lib/utils.ts';
import { usagePercent } from '@/lib/format/usage.ts';
import { MantineSpacing, SpacingProps, radiusCss, spacingCss, spacingStyle } from '@/lib/styleProps.ts';
import { Progress } from '@/components/ui/progress.tsx';

export interface CardProps extends SpacingProps, Omit<ComponentPropsWithoutRef<'div'>, keyof SpacingProps> {
  radius?: string | number;
  shadow?: string | number;
  withBorder?: boolean;
  padding?: MantineSpacing;
  hoverable?: boolean;
  leftStripeClassName?: string;
  progress?: number | null;
  total?: number | null;
  progressColor?: string;
  progressMargin?: MantineSpacing;
  styles?: Record<string, CSSProperties>;
  vars?: Record<string, string>;
  mod?: CSSProperties | CSSProperties[];
}

const shadowClasses: Record<string, string> = { xs: 'shadow-xs', sm: 'shadow-sm', md: 'shadow-md', lg: 'shadow-lg', xl: 'shadow-xl', none: '' };

export interface CardSectionProps extends SpacingProps, Omit<ComponentPropsWithoutRef<'div'>, keyof SpacingProps> {
  inheritPadding?: boolean;
  withBorder?: boolean;
  styles?: Record<string, CSSProperties>;
  vars?: Record<string, string>;
  mod?: CSSProperties | CSSProperties[];
}

const CardSection = forwardRef<HTMLDivElement, CardSectionProps>(({ inheritPadding, withBorder, className, style, children, ...rest }, ref) => {
  const { m, mx, my, mt, mr, mb, ml, p, px, py, pt, pr, pb, pl, gap, rowGap, columnGap, styles, vars, mod, h: _h, w: _w, miw: _miw, maw: _maw, mih: _mih, mah: _mah, ...domProps } = rest as CardSectionProps;
  void styles; void vars; void mod;
  return (
    <div
      ref={ref}
      className={cn(withBorder && 'border-t border-border', className)}
      style={{
        ...(inheritPadding ? { paddingInline: 'var(--card-padding, 1rem)', marginInline: 'calc(-1 * var(--card-padding, 1rem))' } : {}),
        ...spacingStyle({ m, mx, my, mt, mr, mb, ml, p, px, py, pt, pr, pb, pl, gap, rowGap, columnGap , h: _h, w: _w, miw: _miw, maw: _maw, mih: _mih, mah: _mah}),
        ...style,
      }}
      {...domProps}
    >
      {children}
    </div>
  );
});

const Card = forwardRef<HTMLDivElement, CardProps & ComponentPropsWithoutRef<'div'>>(
  (
    {
      className, pl, hoverable = false, leftStripeClassName, progress, total, progressColor, progressMargin = 'md', children,
      radius = 'md', shadow, withBorder = true, padding, style, ...rest
    },
    ref,
  ) => {
    const { m, mx, my, mt, mr, mb, ml, p, px, py, pt, pr, pb, pl: restPl, gap, rowGap, columnGap, styles, vars, mod, h: _h, w: _w, miw: _miw, maw: _maw, mih: _mih, mah: _mah, ...domProps } = rest as CardProps;
    void styles; void vars; void mod;
    const percent = usagePercent(progress, total);
    const paddingCss = spacingCss(padding ?? p ?? 'md');
    const leftPadding = typeof pl === 'number' && leftStripeClassName ? `${pl + 4}px` : leftStripeClassName ? '1.25rem' : undefined;

    return (
      <div
        ref={ref}
        className={cn(
          'relative overflow-hidden bg-card text-card-foreground',
          withBorder && 'border border-border',
          shadowClasses[shadow as string] ?? (shadow ? '' : 'shadow-sm'),
          hoverable && 'cursor-pointer transition-colors hover:bg-accent/40',
          className,
        )}
        style={{
          borderRadius: radiusCss(radius),
          ['--card-padding' as string]: paddingCss ?? '1rem',
          padding: paddingCss,
          paddingLeft: leftPadding ?? restPl,
          ...spacingStyle({ m, mx, my, mt, mr, mb, ml, pt, pr, pb, px, py, gap, rowGap, columnGap , h: _h, w: _w, miw: _miw, maw: _maw, mih: _mih, mah: _mah}),
          ...style,
        } as CSSProperties}
        {...domProps}
      >
        {leftStripeClassName && <div className={cn('absolute top-0 left-0 h-full w-1', leftStripeClassName)} />}
        {children}
        {percent !== null && (
          <CardSection mt={progressMargin} inheritPadding>
            <Progress
              value={percent}
              className='h-1.5'
              style={progressColor ? ({ ['--progress-color' as string]: progressColor } as CSSProperties) : undefined}
            />
          </CardSection>
        )}
      </div>
    );
  },
);

export default makeComponentHookable(Card, {
  Section: makeComponentHookable(CardSection),
});
