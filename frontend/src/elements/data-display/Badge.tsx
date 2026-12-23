import { ComponentPropsWithoutRef, CSSProperties, forwardRef } from 'react';
import { Badge as ReuiBadge } from '@/components/ui/badge.tsx';
import { makeComponentHookable } from 'shared';
import { cn } from '@/lib/utils.ts';
import { ElementVariant, colorVariantClasses, radiusCss, spacingStyle, type SpacingProps } from '@/lib/styleProps.ts';
import Spinner from '@/elements/feedback/Spinner.tsx';

export interface BadgeProps extends SpacingProps, Omit<ComponentPropsWithoutRef<'span'>, 'color' | 'title' | keyof SpacingProps> {
  variant?: ElementVariant | 'dot';
  color?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | (string & {});
  radius?: string | number;
  leftSection?: React.ReactNode;
  rightSection?: React.ReactNode;
  fullWidth?: boolean;
  circle?: boolean;
  loading?: boolean;
  title?: React.ReactNode;
  styles?: Record<string, CSSProperties>;
  vars?: Record<string, string>;
  mod?: CSSProperties | CSSProperties[];
  autoContrast?: boolean;
  tt?: string;
  gradient?: { from?: string; to?: string; deg?: number };
}

const variantMap: Record<string, 'default' | 'secondary' | 'outline' | 'destructive' | 'ghost' | 'link'> = {
  filled: 'default',
  light: 'secondary',
  outline: 'outline',
  subtle: 'ghost',
  transparent: 'ghost',
  default: 'secondary',
  gradient: 'default',
  dot: 'secondary',
  white: 'secondary',
};

const sizeClasses: Record<string, string> = {
  xs: 'h-5 text-[10px] px-1.5',
  sm: 'h-5 text-[11px] px-2',
  md: 'h-6 text-xs px-2.5',
  lg: 'h-7 text-sm px-3',
  xl: 'h-8 text-sm px-3.5',
};

const Badge = forwardRef<HTMLSpanElement, BadgeProps>(
  ({ className, loading, color, variant = 'filled', size = 'md', radius, leftSection, rightSection, fullWidth, circle, title, gradient, tt, style, children, ...rest }, ref) => {
    const { styles, vars, mod, autoContrast, m, mx, my, mt, mr, mb, ml, p, px, py, pt, pr, pb, pl, gap, rowGap, columnGap, h: _h, w: _w, miw: _miw, maw: _maw, mih: _mih, mah: _mah, ...domProps } = rest as BadgeProps;
    void styles; void vars; void mod; void autoContrast;
    const resolvedColor = loading ? 'gray' : color;
    const isDot = variant === 'dot';
    return (
      <ReuiBadge
        ref={ref as React.Ref<HTMLSpanElement>}
        variant={resolvedColor ? 'ghost' : variantMap[variant] ?? 'default'}
        className={cn(
          'font-semibold',
          sizeClasses[size as string] ?? '',
          fullWidth && 'w-full justify-center',
          circle && 'rounded-full',
          resolvedColor && colorVariantClasses(resolvedColor, variant === 'dot' ? 'light' : variant),
          className,
        )}
        style={{
          borderRadius: radiusCss(radius),
          textTransform: tt as React.CSSProperties['textTransform'],
          ...(gradient ? { backgroundImage: `linear-gradient(${gradient.deg ?? 90}deg, ${gradient.from}, ${gradient.to})`, color: 'white', border: 'none' } : {}),
          ...spacingStyle({ m, mx, my, mt, mr, mb, ml, p, px, py, pt, pr, pb, pl, gap, rowGap, columnGap , h: _h, w: _w, miw: _miw, maw: _maw, mih: _mih, mah: _mah}),
          ...style,
        }}
        aria-busy={loading || undefined}
        title={title as string | undefined}
        {...(domProps as object)}
      >
        {isDot && <span className='size-1.5 rounded-full bg-current' aria-hidden />}
        {loading ? <Spinner size={10} /> : leftSection}
        {children}
        {rightSection}
      </ReuiBadge>
    );
  },
);

export default makeComponentHookable(Badge);
