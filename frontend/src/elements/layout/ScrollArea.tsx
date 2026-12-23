import { ComponentPropsWithoutRef, forwardRef } from 'react';
import { ScrollArea as ReuiScrollArea } from '@/components/ui/scroll-area.tsx';
import { makeComponentHookable } from 'shared';
import { SpacingProps, spacingStyle } from '@/lib/styleProps.ts';

export interface ScrollAreaProps extends SpacingProps, Omit<ComponentPropsWithoutRef<'div'>, keyof SpacingProps> {
  type?: 'always' | 'scroll' | 'hover' | 'auto';
  scrollbarSize?: string | number;
  offsetScrollbars?: boolean | 'present';
  h?: string | number;
  mah?: string | number;
  scrollbars?: boolean | 'x' | 'y' | 'xy';
  scrollFade?: boolean;
  viewportRef?: React.Ref<HTMLDivElement>;
  viewportProps?: Record<string, unknown>;
  classNames?: Partial<Record<'root' | 'viewport' | 'scrollbar' | 'thumb' | 'corner' | 'content', string>>;
}

const ScrollArea = forwardRef<HTMLDivElement, ScrollAreaProps>(({ h, mah, style, className, children, ...rest }, ref) => {
  const { m, mx, my, mt, mr, mb, ml, p, px, py, pt, pr, pb, pl, gap, rowGap, columnGap, type: _type, scrollbarSize: _scrollbarSize, offsetScrollbars: _offsetScrollbars, scrollbars, scrollFade, viewportRef, viewportProps, classNames, w: _w, miw: _miw, maw: _maw, mih: _mih, ...domProps } = rest;
  void scrollbars; void scrollFade; void viewportRef; void viewportProps;
  return (
    <ReuiScrollArea
      ref={ref as React.Ref<HTMLDivElement>}
      className={[className, classNames?.root].filter(Boolean).join(' ') || undefined}
      style={{
        height: h,
        maxHeight: mah,
        ...spacingStyle({ m, mx, my, mt, mr, mb, ml, p, px, py, pt, pr, pb, pl, gap, rowGap, columnGap, w: _w, miw: _miw, maw: _maw, mih: _mih}),
        ...style,
      }}
      {...(domProps as object)}
    >
      {children}
    </ReuiScrollArea>
  );
});

const ScrollAreaAutosize = forwardRef<HTMLDivElement, ScrollAreaProps>(({ h, mah, style, children, ...rest }, ref) => {
  const { m, mx, my, mt, mr, mb, ml, p, px, py, pt, pr, pb, pl, gap, rowGap, columnGap, type: _type, scrollbarSize: _scrollbarSize, offsetScrollbars: _offsetScrollbars, w: _w, miw: _miw, maw: _maw, mih: _mih, ...domProps } = rest;
  return (
    <div
      ref={ref}
      className='overflow-y-auto'
      style={{
        height: h ?? '100%',
        maxHeight: mah,
        ...spacingStyle({ m, mx, my, mt, mr, mb, ml, p, px, py, pt, pr, pb, pl, gap, rowGap, columnGap, w: _w, miw: _miw, maw: _maw, mih: _mih}),
        ...style,
      }}
      {...domProps}
    >
      {children}
    </div>
  );
});

export default makeComponentHookable(ScrollArea, {
  Autosize: makeComponentHookable(ScrollAreaAutosize),
});
