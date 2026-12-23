import { ComponentPropsWithoutRef, CSSProperties, forwardRef } from 'react';
import { makeComponentHookable } from 'shared';
import { cn } from '@/lib/utils.ts';
import { SpacingProps, fontSizeCss, fontWeightCss, spacingStyle, textColorClass } from '@/lib/styleProps.ts';

export type TitleOrder = 1 | 2 | 3 | 4 | 5 | 6;

export interface TitleProps extends SpacingProps, Omit<ComponentPropsWithoutRef<'h2'>, keyof SpacingProps | 'color'> {
  order?: TitleOrder;
  size?: string | number;
  fz?: string | number;
  fw?: string | number;
  c?: string;
  lh?: string | number;
  ta?: CSSProperties['textAlign'];
  styles?: Record<string, CSSProperties>;
  vars?: Record<string, string>;
  mod?: CSSProperties | CSSProperties[];
  textWrap?: CSSProperties['textWrap'];
  lineClamp?: number | string;
}

const orderTags: Record<number, 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6'> = { 1: 'h1', 2: 'h2', 3: 'h3', 4: 'h4', 5: 'h5', 6: 'h6' };
const orderClasses: Record<number, string> = {
  1: 'text-3xl tracking-tight',
  2: 'text-2xl tracking-tight',
  3: 'text-xl tracking-tight',
  4: 'text-lg',
  5: 'text-base',
  6: 'text-sm',
};

const Title = forwardRef<HTMLHeadingElement, TitleProps>(({ order = 2, size, fz, fw = 600, c, lh, ta, lineClamp, style, className, children, ...rest }, ref) => {
  const { m, mx, my, mt, mr, mb, ml, p, px, py, pt, pr, pb, pl, gap, rowGap, columnGap, styles: _styles, vars: _vars, mod, textWrap, h: _h, w: _w, miw: _miw, maw: _maw, mih: _mih, mah: _mah, ...domProps } = rest as TitleProps;
  const Tag = orderTags[order] ?? 'h2';
  const modStyles = Array.isArray(mod) ? Object.assign({}, ...mod) : mod;
  return (
    <Tag
      ref={ref}
      className={cn('font-semibold text-balance', orderClasses[order] ?? orderClasses[2], c ? textColorClass(c) : '', className)}
      style={{
        fontSize: fontSizeCss(fz ?? size),
        fontWeight: fontWeightCss(fw),
        textAlign: ta,
        lineHeight: lh,
        textWrap,
        ...(lineClamp ? { display: '-webkit-box', WebkitLineClamp: lineClamp, WebkitBoxOrient: 'vertical' as const, overflow: 'hidden' } : {}),
        ...spacingStyle({ m, mx, my, mt, mr, mb, ml, p, px, py, pt, pr, pb, pl, gap, rowGap, columnGap , h: _h, w: _w, miw: _miw, maw: _maw, mih: _mih, mah: _mah}),
        ...modStyles,
        ...style,
      }}
      {...domProps}
    >
      {children}
    </Tag>
  );
});

export default makeComponentHookable(Title);
