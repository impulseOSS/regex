import { CSSProperties, ComponentPropsWithoutRef, forwardRef } from 'react';
import { makeComponentHookable } from 'shared';
import { SpacingProps, responsiveValue, spacingStyle, type ResponsiveValue } from '@/lib/styleProps.ts';

export interface StackProps extends SpacingProps, Omit<ComponentPropsWithoutRef<'div'>, keyof SpacingProps> {
  align?: ResponsiveValue<CSSProperties['alignItems']>;
  h?: string | number;
  justify?: ResponsiveValue<CSSProperties['justifyContent']>;
}

const Stack = forwardRef<HTMLDivElement, StackProps>(({ align, justify, gap = 'md', h, style, ...rest }, ref) => {
  const { m, mx, my, mt, mr, mb, ml, p, px, py, pt, pr, pb, pl, rowGap, columnGap, w: _w, miw: _miw, maw: _maw, mih: _mih, mah: _mah, ...domProps } = rest;
  return (
    <div
      ref={ref}
      className='flex flex-col'
      style={{
        alignItems: responsiveValue(align),
        justifyContent: responsiveValue(justify),
        ...spacingStyle({ gap, h, m, mx, my, mt, mr, mb, ml, p, px, py, pt, pr, pb, pl, rowGap, columnGap , w: _w, miw: _miw, maw: _maw, mih: _mih, mah: _mah}),
        ...style,
      }}
      {...domProps}
    />
  );
});

export default makeComponentHookable(Stack);
