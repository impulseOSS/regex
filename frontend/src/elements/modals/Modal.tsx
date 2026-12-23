import { ComponentPropsWithoutRef, createContext, forwardRef, ReactNode, useCallback, useContext, useId, useRef, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog.tsx';
import { makeComponentHookable } from 'shared';
import { cn } from '@/lib/utils.ts';
import { radiusCss } from '@/lib/styleProps.ts';
import Group from '@/elements/layout/Group.tsx';

export interface ModalProps extends Omit<ComponentPropsWithoutRef<'div'>, 'title' | 'color'> {
  opened?: boolean;
  onClose: () => void;
  title?: ReactNode;
  children?: ReactNode;
  size?: string | number;
  centered?: boolean;
  withCloseButton?: boolean;
  withOverlay?: boolean;
  closeOnClickOutside?: boolean;
  closeOnEscape?: boolean;
  trapFocus?: boolean;
  autoFocus?: boolean;
  lockScroll?: boolean;
  keepMounted?: boolean;
  zIndex?: number;
  fullScreen?: boolean;
  radius?: string | number;
  padding?: string | number;
  overlayProps?: Record<string, unknown>;
  removeScrollProps?: Record<string, unknown>;
  classNames?: Partial<Record<'content' | 'header' | 'title' | 'body' | 'close' | 'overlay' | 'inner' | 'section', string>>;
  styles?: Partial<Record<'content' | 'header' | 'title' | 'body' | 'close' | 'overlay', React.CSSProperties>>;
  vars?: Record<string, string>;
  mod?: React.CSSProperties | React.CSSProperties[];
  withinPortal?: boolean;
  returnFocus?: boolean;
  onExitTransitionEnd?: () => void;
  onEnterTransitionEnd?: () => void;
  yOffset?: string | number;
  xOffset?: string | number;
  stackId?: string;
  transitionProps?: Record<string, unknown>;
  initialFocus?: number;
}

const sizeMaxWidth: Record<string, string> = {
  xs: '20rem',
  sm: '24rem',
  md: '28rem',
  lg: '38rem',
  xl: '48rem',
  xxl: '60rem',
  full: '100vw',
};

interface ModalStackContextValue {
  nextIndex: () => number;
}

const ModalStackContext = createContext<ModalStackContextValue | undefined>(undefined);

function ModalStack({ children }: { children: ReactNode }) {
  const counterRef = useRef(0);
  const [nextIndex] = useState(() => () => counterRef.current++);
  return <ModalStackContext.Provider value={{ nextIndex }}>{children}</ModalStackContext.Provider>;
}

const ModalBase = forwardRef<HTMLDivElement, ModalProps>(
  (
    {
      opened, onClose, title, children, size = 'md', centered = true, withCloseButton = true, withOverlay = true,
      closeOnClickOutside = true, closeOnEscape = true, trapFocus, autoFocus, lockScroll, keepMounted, zIndex, fullScreen,
      radius, padding, overlayProps, removeScrollProps, classNames, styles, vars, mod, withinPortal, returnFocus,
      onExitTransitionEnd, onEnterTransitionEnd, yOffset, xOffset, stackId, transitionProps, initialFocus,
      className, style, id, ...rest
    },
    ref,
  ) => {
    void trapFocus; void autoFocus; void lockScroll; void keepMounted; void overlayProps; void removeScrollProps; void vars; void mod;
    void withinPortal; void returnFocus; void onExitTransitionEnd; void onEnterTransitionEnd; void yOffset; void xOffset; void stackId;
    void transitionProps; void initialFocus;
    const stackContext = useContext(ModalStackContext);
    const depthRef = useRef<number | undefined>(undefined);
    if (stackContext && depthRef.current === undefined) {
      depthRef.current = stackContext.nextIndex();
    }
    const effectiveZIndex = (zIndex ?? 50) + (depthRef.current !== undefined && stackContext ? depthRef.current * 10 : 0);
    const maxWidth = typeof size === 'number' ? size : (sizeMaxWidth[size as string] ?? sizeMaxWidth.md);

    return (
      <Dialog open={opened} onOpenChange={(next) => !next && onClose?.()}>
        <DialogContent
          ref={ref as React.Ref<HTMLDivElement>}
          id={id}
          showCloseButton={withCloseButton}
          className={cn(
            !centered && 'top-6 translate-y-0',
            fullScreen && 'h-dvh max-w-full rounded-none sm:max-w-full',
            classNames?.content,
            className,
          )}
          style={{
            maxWidth: fullScreen ? '100vw' : maxWidth,
            zIndex: effectiveZIndex,
            borderRadius: fullScreen ? 0 : radiusCss(radius),
            padding: padding !== undefined ? (typeof padding === 'number' ? `${padding}px` : padding) : undefined,
            ...styles?.content,
            ...style,
          }}
          onEscapeKeyDown={(event) => {
            if (!closeOnEscape) event.preventDefault();
          }}
          onPointerDownOutside={(event) => {
            if (!closeOnClickOutside || !withOverlay) event.preventDefault();
          }}
          {...(rest as object)}
        >
          {title !== undefined && title !== null && title !== '' ? (
            <DialogHeader className={classNames?.header} style={styles?.header}>
              <DialogTitle className={classNames?.title} style={styles?.title}>
                {title}
              </DialogTitle>
            </DialogHeader>
          ) : (
            <DialogTitle className='sr-only'>{title ?? ''}</DialogTitle>
          )}
          <div className={classNames?.body} style={styles?.body}>
            {children}
          </div>
        </DialogContent>
      </Dialog>
    );
  },
);

export const Modal = makeComponentHookable(ModalBase, {
  Stack: makeComponentHookable(ModalStack),
});

export const ModalFooter = makeComponentHookable(({ children, className }: { children: React.ReactNode; className?: string }) => {
  return (
    <Group mt='md' justify='flex-end' className={className}>
      {children}
    </Group>
  );
});

/* ---------------- useModalsStack ---------------- */

export interface ModalsStackState {
  openedModal: string | null;
  openedModals: string[];
  opened: string[];
  [key: string]: boolean | string[] | string | null;
}

export interface ModalsStack {
  register: (key: string) => { opened: boolean; onClose: () => void; stackId: string };
  open: (key: string) => void;
  close: (key: string) => void;
  closeAll: () => void;
  pop: () => void;
  toggle: (key: string) => void;
  setup: (key: string, opened?: boolean) => void;
  state: ModalsStackState;
  current: { opened: string[] };
}

export function useModalsStack(keys: string[]): ModalsStack {
  void keys;
  const stackId = useId();
  const [openedModals, setOpenedModals] = useState<string[]>([]);
  const openedRef = useRef<string[]>([]);
  openedRef.current = openedModals;

  const open = useCallback((key: string) => {
    setOpenedModals((current) => (current.includes(key) ? current : [...current, key]));
  }, []);
  const close = useCallback((key: string) => {
    setOpenedModals((current) => current.filter((k) => k !== key));
  }, []);
  const closeAll = useCallback(() => setOpenedModals([]), []);
  const pop = useCallback(() => {
    setOpenedModals((current) => current.slice(0, -1));
  }, []);
  const register = useCallback(
    (key: string) => ({
      opened: openedRef.current.includes(key),
      onClose: () => close(key),
      stackId: `${stackId}-${key}`,
    }),
    [close, stackId],
  );

  const toggle = useCallback(
    (key: string) => (openedRef.current.includes(key) ? close(key) : open(key)),
    [close, open],
  );
  const setup = useCallback((key: string, opened: boolean = true) => (opened ? open(key) : close(key)), [close, open]);

  const keyState: Record<string, boolean> = {};
  for (const key of keys) keyState[key] = openedModals.includes(key);

  return {
    register,
    open,
    close,
    closeAll,
    pop,
    toggle,
    setup,
    state: {
      ...keyState,
      openedModal: openedModals[openedModals.length - 1] ?? null,
      openedModals,
      opened: openedModals,
    },
    current: { opened: openedModals },
  };
}
