import { CSSProperties, ComponentPropsWithoutRef, forwardRef } from 'react';
import { makeComponentHookable } from 'shared';
import { SpacingProps, responsiveValue, spacingStyle, type ResponsiveValue } from '@/lib/styleProps.ts';

export interface FlexProps extends SpacingProps, Omit<ComponentPropsWithoutRef<'div'>, keyof SpacingProps> {
  direction?: ResponsiveValue<'row' | 'column' | 'row-reverse' | 'column-reverse'>;
  justify?: ResponsiveValue<CSSProperties['justifyContent']>;
  align?: ResponsiveValue<CSSProperties['alignItems']>;
  wrap?: ResponsiveValue<'nowrap' | 'wrap' | 'wrap-reverse'>;
}

const Flex = forwardRef<HTMLDivElement, FlexProps>(({ direction, justify, align, wrap, style, ...rest }, ref) => {
  const { m, mx, my, mt, mr, mb, ml, p, px, py, pt, pr, pb, pl, gap, rowGap, columnGap, h: _h, w: _w, miw: _miw, maw: _maw, mih: _mih, mah: _mah, ...domProps } = rest;
  return (
    <div
      ref={ref}
      style={{
        display: 'flex',
        flexDirection: responsiveValue(direction),
        justifyContent: responsiveValue(justify),
        alignItems: responsiveValue(align),
        flexWrap: responsiveValue(wrap),
        ...spacingStyle({ m, mx, my, mt, mr, mb, ml, p, px, py, pt, pr, pb, pl, gap, rowGap, columnGap , h: _h, w: _w, miw: _miw, maw: _maw, mih: _mih, mah: _mah}),
        ...style,
      }}
      {...domProps}
    />
  );
});

export default makeComponentHookable(Flex);
