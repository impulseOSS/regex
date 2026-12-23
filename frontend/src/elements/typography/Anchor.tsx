import { ComponentPropsWithoutRef, forwardRef } from 'react';
import { makeComponentHookable } from 'shared';
import { cn } from '@/lib/utils.ts';
import { SpacingProps, colorVariantClasses, fontSizeCss, fontWeightCss, spacingStyle, textColorClass } from '@/lib/styleProps.ts';

export interface AnchorProps
  extends SpacingProps,
    Omit<ComponentPropsWithoutRef<'a'>, keyof SpacingProps | 'color' | 'type'> {
  component?: React.ElementType;
  type?: string;
  size?: string | number;
  fz?: string | number;
  fw?: string | number;
  c?: string;
  color?: string;
  td?: string;
  underline?: boolean | 'hover' | 'always' | 'never';
  inherit?: boolean;
  variant?: string;
  styles?: Record<string, React.CSSProperties>;
  vars?: Record<string, string>;
  mod?: React.CSSProperties | React.CSSProperties[];
  lh?: string | number;
  ta?: React.CSSProperties['textAlign'];
}

const sizeClasses: Record<string, string> = { xs: 'text-xs', sm: 'text-sm', md: 'text-base', lg: 'text-lg', xl: 'text-xl' };

const Anchor = forwardRef<HTMLAnchorElement, AnchorProps>(
  ({ component, size, fz, fw, c, color, td, underline, inherit, style, className, children, ...rest }, ref) => {
    const { m, mx, my, mt, mr, mb, ml, p, px, py, pt, pr, pb, pl, gap, rowGap, columnGap, variant: _variant, styles: _styles, vars: _vars, mod, type, lh, ta, h: _h, w: _w, miw: _miw, maw: _maw, mih: _mih, mah: _mah, ...domProps } = rest as AnchorProps;
    const Tag = (component ?? 'a') as React.ElementType;
    const modStyles = Array.isArray(mod) ? Object.assign({}, ...mod) : mod;
    return (
      <Tag
        ref={ref}
        className={cn(
          'cursor-pointer transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50 rounded-xs',
          !inherit && 'text-primary dark:text-info-foreground',
          !inherit && !c && !color && 'text-primary',
          !inherit && (fontSizeCss(fz) ? '' : sizeClasses[size as string] ?? ''),
          c ? textColorClass(c) : color ? colorVariantClasses(color, 'text') : '',
          underline === 'always' || td === 'underline' ? 'underline underline-offset-4' : underline === 'never' || td === 'none' ? 'no-underline' : 'hover:underline underline-offset-4',
          className,
        )}
        style={{
          fontSize: fontSizeCss(fz),
          fontWeight: fontWeightCss(fw),
          textDecoration: td,
          lineHeight: lh,
          textAlign: ta,
          ...spacingStyle({ m, mx, my, mt, mr, mb, ml, p, px, py, pt, pr, pb, pl, gap, rowGap, columnGap , h: _h, w: _w, miw: _miw, maw: _maw, mih: _mih, mah: _mah}),
          ...modStyles,
          ...style,
        }}
        {...(type ? { type } : {})}
        {...domProps}
      >
        {children}
      </Tag>
    );
  },
);

export default makeComponentHookable(Anchor);
