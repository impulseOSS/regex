import { CSSProperties, ComponentPropsWithoutRef, forwardRef } from 'react';
import { makeComponentHookable } from 'shared';
import { SpacingProps, mantineColorCss, responsiveValue, spacingCss, spacingStyle, type ResponsiveValue } from '@/lib/styleProps.ts';

export interface GroupProps extends SpacingProps, Omit<ComponentPropsWithoutRef<'div'>, keyof SpacingProps> {
  justify?: ResponsiveValue<CSSProperties['justifyContent']>;
  align?: ResponsiveValue<CSSProperties['alignItems']>;
  wrap?: ResponsiveValue<'nowrap' | 'wrap' | 'wrap-reverse'>;
  grow?: boolean;
  preventGrowOverflow?: boolean;
  flexWrap?: ResponsiveValue<CSSProperties['flexWrap']>;
  c?: string;
}

const Group = forwardRef<HTMLDivElement, GroupProps>(({ justify, align, wrap, grow, gap = 'md', c, style, children, ...rest }, ref) => {
  const { m, mx, my, mt, mr, mb, ml, p, px, py, pt, pr, pb, pl, rowGap, columnGap, preventGrowOverflow: _preventGrowOverflow, flexWrap, h: _h, w: _w, miw: _miw, maw: _maw, mih: _mih, mah: _mah, ...domProps } = rest;
  return (
    <div
      ref={ref}
      className='flex'
      style={{
        justifyContent: responsiveValue(justify),
        alignItems: responsiveValue(align),
        color: c ? (c === 'dimmed' ? 'var(--muted-foreground)' : mantineColorCss(c)) : undefined,
        flexWrap: responsiveValue(flexWrap ?? wrap) ?? 'wrap',
        gap: spacingCss(gap),
        ...spacingStyle({ m, mx, my, mt, mr, mb, ml, p, px, py, pt, pr, pb, pl, rowGap, columnGap , h: _h, w: _w, miw: _miw, maw: _maw, mih: _mih, mah: _mah}),
        ...style,
      }}
      {...domProps}
    >
      {grow
        ? (Array.isArray(children) ? children : [children]).map((child, index) => (
            <div key={index} style={{ flexGrow: 1 }} className='min-w-0'>
              {child as React.ReactNode}
            </div>
          ))
        : children}
    </div>
  );
});

export default makeComponentHookable(Group);
