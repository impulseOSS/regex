import { ComponentPropsWithoutRef, CSSProperties, forwardRef } from 'react';
import { makeComponentHookable } from 'shared';
import { cn } from '@/lib/utils.ts';
import { spacingStyle, type SpacingProps } from '@/lib/styleProps.ts';
import { ElementVariant, colorVariantClasses, radiusCss } from '@/lib/styleProps.ts';

export interface ThemeIconProps extends SpacingProps, Omit<ComponentPropsWithoutRef<'div'>, 'color' | keyof SpacingProps> {
  variant?: ElementVariant;
  color?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | number | string;
  radius?: string | number;
  gradient?: { from?: string; to?: string; deg?: number };
  autoContrast?: boolean;
  styles?: Record<string, CSSProperties>;
  vars?: Record<string, string>;
  mod?: CSSProperties | CSSProperties[];
}

const sizeClasses: Record<string, string> = {
  xs: 'size-5 [&_svg]:size-3',
  sm: 'size-6 [&_svg]:size-3.5',
  md: 'size-8 [&_svg]:size-4',
  lg: 'size-10 [&_svg]:size-5',
  xl: 'size-12 [&_svg]:size-6',
};

const ThemeIcon = forwardRef<HTMLDivElement, ThemeIconProps>(({ variant = 'light', color, size = 'md', radius, gradient, className, style, children, ...rest }, ref) => {
  const { autoContrast, styles, vars, mod, m, mx, my, mt, mr, mb, ml, p, px, py, pt, pr, pb, pl, gap, rowGap, columnGap, h: _h, w: _w, miw: _miw, maw: _maw, mih: _mih, mah: _mah, ...domProps } = rest as ThemeIconProps;
  void autoContrast; void styles; void vars; void mod;
  return (
    <div
      ref={ref}
      className={cn(
        'inline-flex shrink-0 items-center justify-center [&_svg]:pointer-events-none',
        color ? colorVariantClasses(color, variant) : variant === 'filled' ? 'bg-primary text-primary-foreground' : 'bg-secondary text-secondary-foreground',
        radius === 'xl' || radius === '100%' ? 'rounded-full' : '',
        className,
      )}
      style={{
        ...(typeof size === 'number' ? { width: size, height: size } : { [`--theme-icon-size`]: undefined } as CSSProperties),
        ...(typeof size === 'string' && sizeClasses[size] ? {} : typeof size === 'string' ? { width: size, height: size } : {}),
        borderRadius: radius !== undefined && radius !== 'xl' ? radiusCss(radius) : undefined,
        ...(gradient ? { backgroundImage: `linear-gradient(${gradient.deg ?? 90}deg, ${gradient.from}, ${gradient.to})`, color: 'white' } : {}),
        ...spacingStyle({ m, mx, my, mt, mr, mb, ml, p, px, py, pt, pr, pb, pl, gap, rowGap, columnGap , h: _h, w: _w, miw: _miw, maw: _maw, mih: _mih, mah: _mah}),
        ...style,
      }}
      {...domProps}
    >
      <span className={cn('inline-flex items-center justify-center', typeof size === 'string' ? sizeClasses[size] : undefined)} style={typeof size === 'string' && !sizeClasses[size] ? undefined : undefined}>
        {children}
      </span>
    </div>
  );
});

export default makeComponentHookable(ThemeIcon);
