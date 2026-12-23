import { ComponentPropsWithoutRef, createContext, forwardRef, ReactNode, useContext, useState } from 'react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu.tsx';
import { makeComponentHookable } from 'shared';
import { cn } from '@/lib/utils.ts';
import { colorVariantClasses, radiusCss } from '@/lib/styleProps.ts';

export type MenuClassNames = Partial<Record<'dropdown' | 'item' | 'label' | 'divider' | 'itemSection', string>>;
export type MenuStyles = Partial<Record<'dropdown' | 'item' | 'label', React.CSSProperties>>;

export interface MenuProps {
  opened?: boolean;
  defaultOpened?: boolean;
  onOpen?: () => void;
  onClose?: () => void;
  onChange?: (opened: boolean) => void;
  position?: string;
  offset?: number | string;
  withArrow?: boolean;
  shadow?: string | number;
  radius?: string | number;
  withinPortal?: boolean;
  closeOnItemClick?: boolean;
  closeOnClickOutside?: boolean;
  closeOnEscape?: boolean;
  trapFocus?: boolean;
  zIndex?: number;
  disabled?: boolean;
  trigger?: 'click' | 'hover' | 'manual';
  classNames?: MenuClassNames;
  styles?: MenuStyles;
  className?: string;
  style?: React.CSSProperties;
  id?: string;
  middlewares?: Record<string, unknown>;
  transitionProps?: Record<string, unknown>;
  dropdownPadding?: number | string;
  width?: string | number;
  children?: ReactNode;
}

export interface MenuDropdownProps extends Omit<ComponentPropsWithoutRef<'div'>, 'color'> {
  w?: string | number;
  maw?: string | number;
  miw?: string | number;
  radius?: string | number;
  shadow?: string | number;
  styles?: Record<string, React.CSSProperties>;
  vars?: Record<string, string>;
  mod?: React.CSSProperties | React.CSSProperties[];
}

export interface MenuItemProps extends Omit<ComponentPropsWithoutRef<'button'>, 'color' | 'type'> {
  leftSection?: React.ReactNode;
  rightSection?: React.ReactNode;
  color?: string;
  variant?: string;
  closeMenuOnClick?: boolean;
  component?: React.ElementType;
  styles?: Record<string, React.CSSProperties>;
  vars?: Record<string, string>;
  mod?: React.CSSProperties | React.CSSProperties[];
}

export interface MenuLabelProps extends Omit<ComponentPropsWithoutRef<'div'>, 'color'> {
  styles?: Record<string, React.CSSProperties>;
  vars?: Record<string, string>;
  mod?: React.CSSProperties | React.CSSProperties[];
}

export interface MenuDividerProps extends Omit<ComponentPropsWithoutRef<'div'>, 'color'> {
  color?: string;
  size?: string | number;
  label?: React.ReactNode;
  labelPosition?: string;
  styles?: Record<string, React.CSSProperties>;
  vars?: Record<string, string>;
  mod?: React.CSSProperties | React.CSSProperties[];
}

export interface MenuTargetProps {
  children?: ReactNode;
  refProp?: string;
}

interface MenuContextValue {
  width?: string | number;
  close: () => void;
  closeOnItemClick: boolean;
  classNames?: MenuClassNames;
  styles?: MenuStyles;
  position?: string;
  radius?: string | number;
  disabled?: boolean;
}

const MenuContext = createContext<MenuContextValue | undefined>(undefined);
const SubTargetContext = createContext(false);

function placement(position?: string) {
  const [sidePart, alignPart] = (position ?? 'bottom-start').split('-');
  const side = (['top', 'bottom', 'left', 'right'].includes(sidePart) ? sidePart : 'bottom') as 'top' | 'bottom' | 'left' | 'right';
  const align = (alignPart === 'start' ? 'start' : alignPart === 'end' ? 'end' : 'center') as 'start' | 'center' | 'end';
  return { side, align };
}

const MenuTarget = ({ children }: MenuTargetProps) => {
  const context = useContext(MenuContext);
  return (
    <DropdownMenuTrigger asChild disabled={context?.disabled}>
      {children as React.ReactElement}
    </DropdownMenuTrigger>
  );
};

const MenuDropdown = forwardRef<HTMLDivElement, MenuDropdownProps>(({ className, style, w, maw, miw, radius, shadow, styles, vars, mod, children, ...rest }, ref) => {
  void vars; void mod; void shadow;
  const context = useContext(MenuContext);
  const { side, align } = placement(context?.position);
  return (
    <DropdownMenuContent
      ref={ref as React.Ref<HTMLDivElement>}
      side={side}
      align={align}
      className={cn('min-w-44 p-1', context?.classNames?.dropdown, className)}
      style={{
        width: w ?? context?.width,
        maxWidth: maw,
        minWidth: miw ?? 176,
        borderRadius: radiusCss(radius),
        ...context?.styles?.dropdown,
        ...styles?.dropdown,
        ...style,
      } as React.CSSProperties}
      {...(rest as object)}
    >
      {children}
    </DropdownMenuContent>
  );
});

const MenuItem = forwardRef<HTMLDivElement, MenuItemProps & ComponentPropsWithoutRef<'button'>>(
  ({ leftSection, rightSection, color, variant, closeMenuOnClick, component, styles, vars, mod, className, style, children, onClick, ...rest }, ref) => {
    void component; void vars; void mod;
    const context = useContext(MenuContext);
    const inSubTarget = useContext(SubTargetContext);
    const isDestructive = color === 'red';
    const classes = cn(
      'cursor-pointer gap-2',
      color && !isDestructive ? colorVariantClasses(color, variant ?? 'text') : '',
      context?.classNames?.item,
      className,
    );
    const content = (
      <>
        {leftSection}
        <span className='flex-1'>{children}</span>
        {rightSection}
      </>
    );
    const handleClick = (event: React.MouseEvent<HTMLDivElement>) => {
      onClick?.(event as unknown as React.MouseEvent<HTMLButtonElement>);
      if (!inSubTarget && (closeMenuOnClick ?? context?.closeOnItemClick ?? true)) context?.close();
    };

    if (inSubTarget) {
      return (
        <DropdownMenuSubTrigger
          ref={ref as React.Ref<HTMLDivElement>}
          className={classes}
          style={{ ...context?.styles?.item, ...styles?.item, ...style }}
          {...(rest as object)}
          onClick={handleClick}
        >
          {content}
        </DropdownMenuSubTrigger>
      );
    }

    return (
      <DropdownMenuItem
        ref={ref as React.Ref<HTMLDivElement>}
        variant={isDestructive ? 'destructive' : 'default'}
        className={classes}
        style={{ ...context?.styles?.item, ...styles?.item, ...style }}
        {...(rest as object)}
        onClick={handleClick}
      >
        {content}
      </DropdownMenuItem>
    );
  },
);

const MenuDivider = forwardRef<HTMLDivElement, MenuDividerProps>(({ className, style, label, ...rest }, ref) => {
  const context = useContext(MenuContext);
  const { color, size, labelPosition, styles, vars, mod, ...domProps } = rest as MenuDividerProps;
  void color; void size; void labelPosition; void styles; void vars; void mod;
  if (label) {
    return (
      <div ref={ref} className={cn('flex items-center gap-2 px-2 py-1 text-xs text-muted-foreground', className)} style={style} {...domProps}>
        <DropdownMenuSeparator className='flex-1' />
        {label}
        <DropdownMenuSeparator className='flex-1' />
      </div>
    );
  }
  return <DropdownMenuSeparator ref={ref as React.Ref<HTMLDivElement>} className={cn('-mx-1 my-1', context?.classNames?.divider, className)} style={style} {...(domProps as object)} />;
});

const MenuLabel = forwardRef<HTMLDivElement, MenuLabelProps>(({ className, style, children, ...rest }, ref) => {
  const context = useContext(MenuContext);
  const { styles, vars, mod, ...domProps } = rest as MenuLabelProps;
  void vars; void mod;
  return (
    <DropdownMenuLabel ref={ref as React.Ref<HTMLDivElement>} className={cn(context?.classNames?.label, className)} style={{ ...context?.styles?.label, ...styles?.label, ...style }} {...(domProps as object)}>
      {children}
    </DropdownMenuLabel>
  );
});

const MenuSubTarget = ({ children }: { children?: ReactNode }) => {
  return <SubTargetContext.Provider value={true}>{children}</SubTargetContext.Provider>;
};

const MenuSubDropdown = forwardRef<HTMLDivElement, MenuDropdownProps>(({ className, style, w, maw, miw, children, ...rest }, ref) => {
  const context = useContext(MenuContext);
  return (
    <DropdownMenuSubContent
      ref={ref as React.Ref<HTMLDivElement>}
      className={cn('min-w-44 p-1', context?.classNames?.dropdown, className)}
      style={{ width: w, maxWidth: maw, minWidth: miw ?? 176, ...context?.styles?.dropdown, ...style } as React.CSSProperties}
      {...(rest as object)}
    >
      {children}
    </DropdownMenuSubContent>
  );
});

const MenuSubRoot = ({ children, opened, onOpen, onClose, disabled, position: _position }: { children?: ReactNode; opened?: boolean; onOpen?: () => void; onClose?: () => void; disabled?: boolean; position?: string }) => {
  void _position;
  return (
    <DropdownMenuSub open={disabled ? false : opened} onOpenChange={(next) => (next ? onOpen?.() : onClose?.())}>
      {children}
    </DropdownMenuSub>
  );
};

const MenuSubItem = MenuItem;

const Menu = makeComponentHookable(
  ({ opened, defaultOpened = false, onOpen, onClose, onChange, position, closeOnItemClick = true, radius, disabled, width, classNames, styles, children, ...rest }: MenuProps) => {
    void rest;
    const [internalOpen, setInternalOpen] = useState(defaultOpened);
    const open = opened ?? internalOpen;
    const setOpen = (next: boolean) => {
      if (opened === undefined) setInternalOpen(next);
      onChange?.(next);
      if (next) onOpen?.();
      else onClose?.();
    };
    return (
      <DropdownMenu open={open} onOpenChange={setOpen}>
        <MenuContext.Provider value={{ width, close: () => setOpen(false), closeOnItemClick, classNames, styles, position, radius, disabled }}>{children}</MenuContext.Provider>
      </DropdownMenu>
    );
  },
  {
    Target: makeComponentHookable(MenuTarget),
    Dropdown: makeComponentHookable(MenuDropdown),
    Divider: makeComponentHookable(MenuDivider),
    Label: makeComponentHookable(MenuLabel),
    Item: makeComponentHookable(MenuItem),
    Group: makeComponentHookable(({ children, className }: { children?: ReactNode; className?: string }) => <div className={className}>{children}</div>),
    Sub: Object.assign(makeComponentHookable(MenuSubRoot), {
      Target: makeComponentHookable(MenuSubTarget),
      Dropdown: makeComponentHookable(MenuSubDropdown),
      Item: makeComponentHookable(MenuSubItem),
    }),
  },
);

export default Menu;
