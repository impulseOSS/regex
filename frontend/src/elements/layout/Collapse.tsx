import { ComponentPropsWithoutRef, forwardRef } from 'react';
import { Collapsible, CollapsibleContent } from '@/components/ui/collapsible.tsx';
import { makeComponentHookable } from 'shared';
import { SpacingProps, spacingStyle } from '@/lib/styleProps.ts';

export interface CollapseProps extends SpacingProps, Omit<ComponentPropsWithoutRef<'div'>, keyof SpacingProps> {
  in?: boolean;
  opened?: boolean;
  expanded?: boolean;
  keepMountedMode?: string;
  transitionDuration?: number;
  transitionTimingFunction?: string;
  onTransitionEnd?: () => void;
}

const Collapse = forwardRef<HTMLDivElement, CollapseProps>(({ in: openedProp, opened, expanded, keepMountedMode: _keepMountedMode, style, children, ...rest }, ref) => {
  const { m, mx, my, mt, mr, mb, ml, p, px, py, pt, pr, pb, pl, gap, rowGap, columnGap, transitionDuration: _transitionDuration, transitionTimingFunction: _transitionTimingFunction, onTransitionEnd: _onTransitionEnd, h: _h, w: _w, miw: _miw, maw: _maw, mih: _mih, mah: _mah, ...domProps } = rest;
  return (
    <Collapsible open={openedProp ?? opened ?? expanded ?? true}>
      <CollapsibleContent
        ref={ref as React.Ref<HTMLDivElement>}
        style={{ ...spacingStyle({ m, mx, my, mt, mr, mb, ml, p, px, py, pt, pr, pb, pl, gap, rowGap, columnGap , h: _h, w: _w, miw: _miw, maw: _maw, mih: _mih, mah: _mah}), ...style }}
        {...(domProps as object)}
      >
        {children}
      </CollapsibleContent>
    </Collapsible>
  );
});

export default makeComponentHookable(Collapse);
