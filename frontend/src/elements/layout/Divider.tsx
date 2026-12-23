import { ComponentPropsWithoutRef, forwardRef } from 'react';
import { Separator } from '@/components/ui/separator.tsx';
import { makeComponentHookable } from 'shared';
import { cn } from '@/lib/utils.ts';
import { SpacingProps, spacingStyle } from '@/lib/styleProps.ts';

export interface DividerProps extends SpacingProps, Omit<ComponentPropsWithoutRef<'div'>, keyof SpacingProps | 'color'> {
  orientation?: 'horizontal' | 'vertical';
  size?: string | number;
  color?: string;
  label?: React.ReactNode;
  labelPosition?: 'left' | 'center' | 'right';
}

const Divider = forwardRef<HTMLDivElement, DividerProps>(({ orientation = 'horizontal', label, labelPosition = 'center', className, style, ...rest }, ref) => {
  const { m, mx, my, mt, mr, mb, ml, p, px, py, pt, pr, pb, pl, gap, rowGap, columnGap, size: _size, color: _color, h: _h, w: _w, miw: _miw, maw: _maw, mih: _mih, mah: _mah, ...domProps } = rest;

  if (!label) {
    return (
      <Separator
        ref={ref as React.Ref<HTMLDivElement>}
        orientation={orientation}
        className={className}
        style={{ ...spacingStyle({ m, mx, my, mt, mr, mb, ml, p, px, py, pt, pr, pb, pl, gap, rowGap, columnGap , h: _h, w: _w, miw: _miw, maw: _maw, mih: _mih, mah: _mah}), ...style }}
        {...(domProps as object)}
      />
    );
  }

  return (
    <div ref={ref} className={cn('flex items-center gap-3', orientation === 'vertical' && 'flex-col', className)} style={{ ...spacingStyle({ m, mx, my, mt, mr, mb, ml, p, px, py, pt, pr, pb, pl, gap, rowGap, columnGap , h: _h, w: _w, miw: _miw, maw: _maw, mih: _mih, mah: _mah}), ...style }} {...domProps}>
      {labelPosition === 'left' ? null : <Separator className='flex-1' orientation={orientation} />}
      <span className='text-xs text-muted-foreground whitespace-nowrap'>{label}</span>
      {labelPosition === 'right' ? null : <Separator className='flex-1' orientation={orientation} />}
    </div>
  );
});

export default makeComponentHookable(Divider);
