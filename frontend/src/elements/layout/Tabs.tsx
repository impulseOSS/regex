import { ComponentPropsWithoutRef, forwardRef } from 'react';
import { Tabs as ReuiTabs, TabsContent, TabsList as ReuiTabsList, TabsTrigger } from '@/components/ui/tabs.tsx';
import { makeComponentHookable } from 'shared';
import { cn } from '@/lib/utils.ts';
import { SpacingProps, spacingStyle } from '@/lib/styleProps.ts';

export interface TabsProps extends SpacingProps, Omit<ComponentPropsWithoutRef<'div'>, keyof SpacingProps | 'onChange' | 'defaultValue'> {
  value?: string | null;
  defaultValue?: string | null;
  onChange?: (value: string | null) => void;
  orientation?: 'horizontal' | 'vertical';
  keepMounted?: boolean;
  radius?: string | number;
  color?: string;
  variant?: string;
  inverted?: boolean;
  activateTabWithKeyboard?: boolean;
}

const TabsRoot = forwardRef<HTMLDivElement, TabsProps>(({ value, defaultValue, onChange, keepMounted, className, style, children, ...rest }, ref) => {
  const { m, mx, my, mt, mr, mb, ml, p, px, py, pt, pr, pb, pl, gap, rowGap, columnGap, orientation: _orientation, radius: _radius, color: _color, variant: _variant, inverted: _inverted, activateTabWithKeyboard: _activateTabWithKeyboard, h: _h, w: _w, miw: _miw, maw: _maw, mih: _mih, mah: _mah, ...domProps } = rest;
  void keepMounted;
  return (
    <ReuiTabs
      ref={ref as React.Ref<HTMLDivElement>}
      value={value ?? undefined}
      defaultValue={defaultValue ?? undefined}
      onValueChange={onChange ? (next) => onChange(next) : undefined}
      className={className}
      style={{ ...spacingStyle({ m, mx, my, mt, mr, mb, ml, p, px, py, pt, pr, pb, pl, gap, rowGap, columnGap , h: _h, w: _w, miw: _miw, maw: _maw, mih: _mih, mah: _mah}), ...style }}
      {...(domProps as object)}
    >
      {children}
    </ReuiTabs>
  );
});

export interface TabsListProps extends SpacingProps, Omit<ComponentPropsWithoutRef<'div'>, 'grow' | keyof SpacingProps> {
  grow?: boolean;
  justify?: string;
  position?: string;
}

const TabsList = forwardRef<HTMLDivElement, TabsListProps>(({ grow, justify, position, className, style, ...rest }, ref) => {
  void position;
  const { m, mx, my, mt, mr, mb, ml, p, px, py, pt, pr, pb, pl, gap, rowGap, columnGap, h: _h, w: _w, miw: _miw, maw: _maw, mih: _mih, mah: _mah, ...domProps } = rest as TabsListProps;
  return (
    <ReuiTabsList
      ref={ref as React.Ref<HTMLDivElement>}
      className={cn(grow && 'w-full', className)}
      style={{ justifyContent: justify as React.CSSProperties['justifyContent'], ...spacingStyle({ m, mx, my, mt, mr, mb, ml, p, px, py, pt, pr, pb, pl, gap, rowGap, columnGap , h: _h, w: _w, miw: _miw, maw: _maw, mih: _mih, mah: _mah}), ...style }}
      {...(domProps as object)}
    />
  );
});

export interface TabsTabProps extends Omit<ComponentPropsWithoutRef<'button'>, 'value'> {
  value: string;
  leftSection?: React.ReactNode;
  rightSection?: React.ReactNode;
  color?: string;
}

const TabsTab = forwardRef<HTMLButtonElement, TabsTabProps>(({ value, leftSection, rightSection, className, style, children, ...rest }, ref) => {
  return (
    <TabsTrigger ref={ref as React.Ref<HTMLButtonElement>} value={value} className={className} style={style} {...(rest as object)}>
      {leftSection}
      {children}
      {rightSection}
    </TabsTrigger>
  );
});

export interface TabsPanelProps extends SpacingProps, Omit<ComponentPropsWithoutRef<'div'>, 'value' | keyof SpacingProps> {
  value: string;
  keepMounted?: boolean;
}

const TabsPanel = forwardRef<HTMLDivElement, TabsPanelProps>(({ value, keepMounted, className, style, children, ...rest }, ref) => {
  const { m, mx, my, mt, mr, mb, ml, p, px, py, pt, pr, pb, pl, gap, rowGap, columnGap, h: _h, w: _w, miw: _miw, maw: _maw, mih: _mih, mah: _mah, ...domProps } = rest;
  return (
    <TabsContent ref={ref as React.Ref<HTMLDivElement>} value={value} forceMount={keepMounted ? true : undefined} className={className} style={{ ...spacingStyle({ m, mx, my, mt, mr, mb, ml, p, px, py, pt, pr, pb, pl, gap, rowGap, columnGap , h: _h, w: _w, miw: _miw, maw: _maw, mih: _mih, mah: _mah}), ...style }} {...(domProps as object)}>
      {children}
    </TabsContent>
  );
});

const Tabs = makeComponentHookable(TabsRoot, {
  List: makeComponentHookable(TabsList),
  Tab: makeComponentHookable(TabsTab),
  Panel: makeComponentHookable(TabsPanel),
});

export default Tabs;
