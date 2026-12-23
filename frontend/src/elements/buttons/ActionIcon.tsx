import { ComponentPropsWithoutRef, CSSProperties, forwardRef } from 'react';
import { Loader2 } from 'lucide-react';
import { makeComponentHookable } from 'shared';
import { cn } from '@/lib/utils.ts';
import { ElementVariant, SpacingProps, colorVariantClasses, radiusCss, spacingStyle } from '@/lib/styleProps.ts';

export interface ActionIconProps
  extends SpacingProps,
    Omit<ComponentPropsWithoutRef<'button'>, keyof SpacingProps | 'color' | 'type'> {
  variant?: ElementVariant;
  color?: string;
  c?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | number | string;
  radius?: string | number;
  loading?: boolean;
  loaderProps?: Record<string, unknown>;
  autoContrast?: boolean;
  gradient?: { from?: string; to?: string; deg?: number };
  component?: React.ElementType;
  href?: string;
  styles?: Record<string, CSSProperties>;
  vars?: Record<string, string>;
  mod?: CSSProperties | CSSProperties[];
  type?: string;
}

const sizeClasses: Record<string, string> = {
  xs: 'size-6 [&_svg]:size-3.5',
  sm: 'size-7 [&_svg]:size-4',
  md: 'size-8 [&_svg]:size-4',
  lg: 'size-9 [&_svg]:size-4.5',
  xl: 'size-11 [&_svg]:size-5',
};

const ActionIcon = forwardRef<HTMLButtonElement, ActionIconProps>(
  ({ variant, color, c, size = 'md', radius, loading, children, className, style, component, href, gradient, ...rest }, ref) => {
    const { m, mx, my, mt, mr, mb, ml, p, px, py, pt, pr, pb, pl, gap, rowGap, columnGap, loaderProps, autoContrast, styles, vars, mod, type, h: _h, w: _w, miw: _miw, maw: _maw, mih: _mih, mah: _mah, ...domProps } = rest as ActionIconProps;
    void loaderProps; void autoContrast; void styles; void vars; void mod;
    const modStyles = Array.isArray(mod) ? undefined : undefined;
    void modStyles;
    const resolvedColor = color ?? c;
    const sizeClass = typeof size === 'number' ? '' : sizeClasses[size] ?? sizeClasses.md;
    const computedStyle: CSSProperties = {
      ...(typeof size === 'number' ? { width: size, height: size } : {}),
      borderRadius: radiusCss(radius),
      ...(gradient ? { backgroundImage: `linear-gradient(${gradient.deg ?? 90}deg, ${gradient.from}, ${gradient.to})` } : {}),
      ...spacingStyle({ m, mx, my, mt, mr, mb, ml, p, px, py, pt, pr, pb, pl, gap, rowGap, columnGap , h: _h, w: _w, miw: _miw, maw: _maw, mih: _mih, mah: _mah}),
      ...style,
    };
    const classes = cn(
      'inline-flex shrink-0 cursor-pointer items-center justify-center whitespace-nowrap transition-all outline-none select-none disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 focus-visible:ring-2 focus-visible:ring-ring/50',
      !resolvedColor && variant === 'filled' && 'bg-primary text-primary-foreground hover:bg-primary/90',
      !resolvedColor && variant === 'light' && 'bg-secondary text-secondary-foreground hover:bg-secondary/80',
      !resolvedColor && variant === 'outline' && 'border border-input bg-background hover:bg-accent hover:text-accent-foreground',
      !resolvedColor && (!variant || variant === 'subtle' || variant === 'transparent' || variant === 'default') && 'hover:bg-accent hover:text-accent-foreground',
      resolvedColor && colorVariantClasses(resolvedColor, variant ?? 'subtle'),
      sizeClass,
      className,
    );
    const content = loading ? <Loader2 className='size-4 animate-spin' aria-hidden /> : children;
    if (component === 'a' || href) {
      const Tag = (component ?? 'a') as React.ElementType;
      return <Tag ref={ref as React.Ref<HTMLAnchorElement>} href={href} className={classes} style={computedStyle} {...domProps}>{content}</Tag>;
    }
    if (component && component !== 'button') {
      const Tag = component as React.ElementType;
      return <Tag ref={ref} type={'button'} className={classes} style={computedStyle} {...domProps}>{content}</Tag>;
    }
    return (
      <button ref={ref} type={(type ?? 'button') as 'button' | 'submit' | 'reset'} className={classes} style={computedStyle} disabled={loading || (domProps as { disabled?: boolean }).disabled} {...domProps}>
        {content}
      </button>
    );
  },
);

export default makeComponentHookable(ActionIcon);
