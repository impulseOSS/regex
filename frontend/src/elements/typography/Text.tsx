import { ComponentPropsWithoutRef, CSSProperties, forwardRef } from 'react';
import { makeComponentHookable } from 'shared';
import { cn } from '@/lib/utils.ts';
import { MantineSpacing, SpacingProps, fontSizeCss, fontWeightCss, spacingStyle, textColorClass } from '@/lib/styleProps.ts';

export interface TextProps extends SpacingProps, Omit<ComponentPropsWithoutRef<'p'>, keyof SpacingProps | 'color' | 'title'> {
  component?: React.ElementType;
  size?: MantineSpacing | string;
  fz?: MantineSpacing | string | number;
  fs?: MantineSpacing | string | number;
  opacity?: number;
  fw?: string | number;
  ff?: string;
  c?: string;
  td?: string;
  tt?: string;
  ta?: CSSProperties['textAlign'];
  lh?: string | number;
  lineClamp?: number | string;
  truncate?: boolean | 'end' | 'start';
  inherit?: boolean;
  span?: boolean;
  title?: React.ReactNode;
  gradient?: { from?: string; to?: string; deg?: number };
  variant?: string;
  styles?: Record<string, CSSProperties>;
  vars?: Record<string, string>;
  mod?: CSSProperties | CSSProperties[];
}

const sizeClasses: Record<string, string> = {
  xs: 'text-xs',
  sm: 'text-sm',
  md: 'text-base',
  lg: 'text-lg',
  xl: 'text-xl',
};

const Text = forwardRef<HTMLParagraphElement, TextProps>(
  ({ component, size, fz, fs, opacity, fw, ff, c, td, tt, ta, lh, lineClamp, truncate, inherit, span, title, gradient, style, className, children, ...rest }, ref) => {
    const { m, mx, my, mt, mr, mb, ml, p, px, py, pt, pr, pb, pl, gap, rowGap, columnGap, variant: _variant, styles: _styles, vars: _vars, mod, h: _h, w: _w, miw: _miw, maw: _maw, mih: _mih, mah: _mah, ...domProps } = rest as TextProps;
    const Tag = (component ?? (span ? 'span' : 'p')) as React.ElementType;
    const fontFamily = ff === 'monospace' ? 'var(--font-mono)' : ff === 'heading' ? 'var(--font-heading, inherit)' : ff;
    const gradientStyle: CSSProperties | undefined = gradient
      ? { backgroundImage: `linear-gradient(${gradient.deg ?? 90}deg, ${gradient.from ?? 'var(--primary)'}, ${gradient.to ?? 'var(--primary)'})`, WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' }
      : undefined;
    const modStyles = Array.isArray(mod) ? Object.assign({}, ...mod) : mod;
    return (
      <Tag
        ref={ref}
        title={title as string | undefined}
        className={cn(
          !inherit && (fontSizeCss(fz) ? '' : sizeClasses[size as string] ?? ''),
          c ? textColorClass(c) : '',
          truncate && 'truncate',
          lineClamp && 'overflow-hidden',
          className,
        )}
        style={{
          fontSize: fontSizeCss(fz),
          fontStyle: typeof fs === 'string' && (fs === 'italic' || fs === 'normal' || fs === 'oblique') ? fs : undefined,
          opacity,
          fontWeight: fontWeightCss(fw),
          fontFamily,
          textDecoration: td,
          textTransform: tt as CSSProperties['textTransform'],
          textAlign: ta,
          lineHeight: typeof lh === 'string' && isNaN(Number(lh)) ? lh : (lh as number | undefined),
          ...(lineClamp ? { display: '-webkit-box', WebkitLineClamp: lineClamp, WebkitBoxOrient: 'vertical' as const } : {}),
          ...gradientStyle,
          ...spacingStyle({ m, mx, my, mt, mr, mb, ml, p, px, py, pt, pr, pb, pl, gap, rowGap, columnGap , h: _h, w: _w, miw: _miw, maw: _maw, mih: _mih, mah: _mah}),
          ...modStyles,
          ...style,
        }}
        {...domProps}
      >
        {children}
      </Tag>
    );
  },
);

export default makeComponentHookable(Text);
