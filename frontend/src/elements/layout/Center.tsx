import { ComponentPropsWithoutRef, forwardRef } from 'react';
import { makeComponentHookable } from 'shared';
import { SpacingProps, spacingStyle } from '@/lib/styleProps.ts';

export interface CenterProps extends SpacingProps, Omit<ComponentPropsWithoutRef<'div'>, keyof SpacingProps> {}

const Center = forwardRef<HTMLDivElement, CenterProps>(({ style, ...rest }, ref) => {
  const { m, mx, my, mt, mr, mb, ml, p, px, py, pt, pr, pb, pl, gap, rowGap, columnGap, h: _h, w: _w, miw: _miw, maw: _maw, mih: _mih, mah: _mah, ...domProps } = rest;
  return (
    <div
      ref={ref}
      className='flex items-center justify-center'
      style={{ ...spacingStyle({ m, mx, my, mt, mr, mb, ml, p, px, py, pt, pr, pb, pl, gap, rowGap, columnGap , h: _h, w: _w, miw: _miw, maw: _maw, mih: _mih, mah: _mah}), ...style }}
      {...domProps}
    />
  );
});

export default makeComponentHookable(Center);
