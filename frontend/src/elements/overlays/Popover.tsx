import { ComponentPropsWithoutRef, createContext, forwardRef, ReactNode, useContext, useState } from 'react';
import { Popover as ReuiPopover, PopoverContent, PopoverTrigger } from '@/components/ui/popover.tsx';
import { makeComponentHookable } from 'shared';
import { cn } from '@/lib/utils.ts';
import { spacingCss } from '@/lib/styleProps.ts';

export interface PopoverProps {
  opened?: boolean;
  defaultOpened?: boolean;
  onChange?: (opened: boolean) => void;
  onOpen?: () => void;
  onClose?: () => void;
  onDismiss?: () => void;
  position?: string;
  offset?: number | string;
  withArrow?: boolean;
  shadow?: string | number;
  radius?: string | number;
  withinPortal?: boolean;
  zIndex?: number;
  trapFocus?: boolean;
  closeOnEscape?: boolean;
  closeOnClickOutside?: boolean;
  returnFocus?: boolean;
  arrowSize?: number;
  arrowPosition?: string;
  middlewares?: Record<string, unknown>;
  classNames?: Partial<Record<'dropdown' | 'arrow', string>>;
  styles?: Partial<Record<'dropdown' | 'arrow', React.CSSProperties>>;
  id?: string;
  disabled?: boolean;
  width?: string | number;
  transitionProps?: Record<string, unknown>;
  children?: ReactNode;
}

export interface PopoverDropdownProps extends Omit<ComponentPropsWithoutRef<'div'>, 'color'> {
  w?: string | number;
  maw?: string | number;
  miw?: string | number;
  radius?: string | number;
  shadow?: string | number;
  styles?: Record<string, React.CSSProperties>;
  vars?: Record<string, string>;
  mod?: React.CSSProperties | React.CSSProperties[];
  p?: string | number;
}

export interface PopoverTargetProps {
  children?: ReactNode;
  refProp?: string;
}

interface PopoverContextValue {
  open: boolean;
  width?: string | number;
  setOpen: (open: boolean) => void;
  position?: string;
  classNames?: PopoverProps['classNames'];
  styles?: PopoverProps['styles'];
  disabled?: boolean;
}

const PopoverContext = createContext<PopoverContextValue | undefined>(undefined);

function placement(position?: string) {
  const [sidePart, alignPart] = (position ?? 'bottom').split('-');
  const side = (['top', 'bottom', 'left', 'right'].includes(sidePart) ? sidePart : 'bottom') as 'top' | 'bottom' | 'left' | 'right';
  const align = (alignPart === 'start' ? 'start' : alignPart === 'end' ? 'end' : 'center') as 'start' | 'center' | 'end';
  return { side, align };
}

const PopoverTarget = ({ children }: PopoverTargetProps) => {
  const context = useContext(PopoverContext);
  return (
    <PopoverTrigger asChild disabled={context?.disabled}>
      {children as React.ReactElement}
    </PopoverTrigger>
  );
};

const PopoverDropdown = forwardRef<HTMLDivElement, PopoverDropdownProps>(({ className, style, w, maw, miw, radius, shadow, styles, vars, mod, p, children, ...rest }, ref) => {
  void vars; void mod;
  const context = useContext(PopoverContext);
  const { side, align } = placement(context?.position);
  void radius; void shadow;
  return (
    <PopoverContent
      ref={ref as React.Ref<HTMLDivElement>}
      side={side}
      align={align}
      className={cn('w-auto p-3', context?.classNames?.dropdown, className)}
      style={{ width: w ?? context?.width, maxWidth: maw, minWidth: miw, padding: spacingCss(p), ...context?.styles?.dropdown, ...styles?.dropdown, ...style } as React.CSSProperties}
      {...(rest as object)}
    >
      {children}
    </PopoverContent>
  );
});

const Popover = makeComponentHookable(
  ({ opened, defaultOpened = false, onChange, onOpen, onClose, onDismiss, position, classNames, styles, disabled, width, children, ...rest }: PopoverProps) => {
    void rest;
    const [internalOpen, setInternalOpen] = useState(defaultOpened);
    const open = opened ?? internalOpen;
    const setOpen = (next: boolean) => {
      if (opened === undefined) setInternalOpen(next);
      onChange?.(next);
      if (next) onOpen?.();
      else { onClose?.(); onDismiss?.(); }
    };
    return (
      <ReuiPopover open={open} onOpenChange={setOpen}>
        <PopoverContext.Provider value={{ open, setOpen, position, classNames, styles, disabled, width }}>{children}</PopoverContext.Provider>
      </ReuiPopover>
    );
  },
  {
    Target: makeComponentHookable(PopoverTarget),
    Dropdown: makeComponentHookable(PopoverDropdown),
    Close: makeComponentHookable(({ children }: { children?: ReactNode }) => <>{children}</>),
  },
);

export default Popover;
