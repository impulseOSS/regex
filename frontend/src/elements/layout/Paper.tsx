import { CSSProperties, ComponentPropsWithoutRef, forwardRef } from 'react';
import { makeComponentHookable } from 'shared';
import { cn } from '@/lib/utils.ts';
import { SpacingProps, radiusCss, spacingStyle } from '@/lib/styleProps.ts';

export interface PaperProps extends SpacingProps, Omit<ComponentPropsWithoutRef<'div'>, keyof SpacingProps> {
  radius?: string | number;
  shadow?: string | number;
  withBorder?: boolean;
  p?: import('@/lib/styleProps.ts').MantineSpacing;
}

const shadowClasses: Record<string, string> = {
  xs: 'shadow-xs',
  sm: 'shadow-sm',
  md: 'shadow-md',
  lg: 'shadow-lg',
  xl: 'shadow-xl',
  none: '',
};

const Paper = forwardRef<HTMLDivElement, PaperProps>(({ radius, shadow, withBorder, className, style, ...rest }, ref) => {
  const { m, mx, my, mt, mr, mb, ml, p, px, py, pt, pr, pb, pl, gap, rowGap, columnGap, h: _h, w: _w, miw: _miw, maw: _maw, mih: _mih, mah: _mah, ...domProps } = rest;
  return (
    <div
      ref={ref}
      className={cn('bg-card text-card-foreground', withBorder && 'border border-border', shadowClasses[shadow ?? ''] ?? '', className)}
      style={{
        borderRadius: radiusCss(radius),
        ...spacingStyle({ m, mx, my, mt, mr, mb, ml, p, px, py, pt, pr, pb, pl, gap, rowGap, columnGap , h: _h, w: _w, miw: _miw, maw: _maw, mih: _mih, mah: _mah}),
        ...style,
      } satisfies CSSProperties}
      {...domProps}
    />
  );
});

export default makeComponentHookable(Paper);
