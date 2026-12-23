import { ComponentPropsWithoutRef, forwardRef } from 'react';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet.tsx';
import { makeComponentHookable } from 'shared';
import { cn } from '@/lib/utils.ts';
import { radiusCss } from '@/lib/styleProps.ts';

export interface DrawerProps extends Omit<ComponentPropsWithoutRef<'div'>, 'title' | 'color'> {
  opened?: boolean;
  defaultOpened?: boolean;
  onClose?: () => void;
  title?: React.ReactNode;
  position?: 'left' | 'right' | 'top' | 'bottom';
  size?: string | number;
  withCloseButton?: boolean;
  closeOnClickOutside?: boolean;
  closeOnEscape?: boolean;
  overlayProps?: Record<string, unknown>;
  lockScroll?: boolean;
  trapFocus?: boolean;
  padding?: string | number;
  radius?: string | number;
  zIndex?: number;
  closeButtonProps?: Record<string, unknown>;
  classNames?: Partial<Record<'content' | 'header' | 'title' | 'close' | 'body' | 'overlay' | 'inner', string>>;
  styles?: Partial<Record<'content' | 'header' | 'title' | 'body', React.CSSProperties>>;
  vars?: Record<string, string>;
  mod?: React.CSSProperties | React.CSSProperties[];
  removeScrollProps?: Record<string, unknown>;
  withinPortal?: boolean;
  offset?: string | number;
}

const Drawer = forwardRef<HTMLDivElement, DrawerProps>(
  (
    {
      opened, onClose, title, position = 'right', size, withCloseButton = true, closeOnClickOutside = true, closeOnEscape = true,
      overlayProps, lockScroll, trapFocus, padding, radius, zIndex, closeButtonProps, classNames, styles, vars, mod,
      removeScrollProps, withinPortal, offset, className, style, children, ...rest
    },
    ref,
  ) => {
    void offset;
    void overlayProps; void lockScroll; void trapFocus; void vars; void mod; void removeScrollProps; void withinPortal; void closeButtonProps;
    const isHorizontal = position === 'left' || position === 'right';
    const sizeValue = size ?? 'md';
    const sizeStyle: React.CSSProperties =
      typeof sizeValue === 'number'
        ? isHorizontal
          ? { width: sizeValue }
          : { height: sizeValue }
        : sizeValue === 'full'
          ? isHorizontal
            ? { width: '100%' }
            : { height: '100%' }
          : isHorizontal
            ? { width: sizeValue === 'xs' ? '16rem' : sizeValue === 'sm' ? '20rem' : sizeValue === 'lg' ? '28rem' : sizeValue === 'xl' ? '36rem' : '24rem' }
            : { height: sizeValue === 'xs' ? '16rem' : sizeValue === 'sm' ? '20rem' : sizeValue === 'lg' ? '28rem' : sizeValue === 'xl' ? '36rem' : '24rem' };

    return (
      <Sheet open={opened} onOpenChange={(next) => !next && onClose?.()}>
        <SheetContent
          ref={ref as React.Ref<HTMLDivElement>}
          side={position}
          showCloseButton={withCloseButton}
          className={cn(classNames?.content, className)}
          style={{
            ...sizeStyle,
            maxWidth: isHorizontal ? '100vw' : undefined,
            maxHeight: !isHorizontal ? '100vh' : undefined,
            padding: padding !== undefined ? (typeof padding === 'number' ? padding : padding) : undefined,
            borderRadius: radiusCss(radius),
            zIndex,
            ...styles?.content,
            ...style,
          } as React.CSSProperties}
          onEscapeKeyDown={(event) => {
            if (!closeOnEscape) event.preventDefault();
          }}
          onPointerDownOutside={(event) => {
            if (!closeOnClickOutside) event.preventDefault();
          }}
          {...(rest as object)}
        >
          {title !== undefined && title !== null && title !== '' && (
            <SheetHeader className={classNames?.header} style={styles?.header}>
              <SheetTitle className={classNames?.title} style={styles?.title}>
                {title}
              </SheetTitle>
            </SheetHeader>
          )}
          {children}
        </SheetContent>
      </Sheet>
    );
  },
);

export default makeComponentHookable(Drawer);
