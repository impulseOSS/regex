import { X } from 'lucide-react';
import {
  CSSProperties,
  ReactNode,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { cn } from '@/lib/utils.ts';

/**
 * Minimal local replacement for `@gfazioli/mantine-window`: draggable,
 * resizable floating windows with a stacking context managed by `Window.Group`.
 */

interface WindowGroupContextValue {
  takeZIndex: () => number;
  takeOffset: () => number;
}

const WindowGroupContext = createContext<WindowGroupContextValue>({
  takeZIndex: () => 100,
  takeOffset: () => 0,
});

export interface WindowGroupProps {
  children?: ReactNode;
  withinPortal?: boolean;
  zIndexStrategy?: string;
  initialZIndex?: number;
  showToolsButton?: boolean;
}

export function WindowGroup({ children, initialZIndex = 100 }: WindowGroupProps) {
  const zCounter = useRef(initialZIndex);
  const offsetCounter = useRef(0);
  const takeZIndex = useCallback(() => ++zCounter.current, []);
  const takeOffset = useCallback(() => {
    const offset = (offsetCounter.current % 10) * 28;
    offsetCounter.current += 1;
    return offset;
  }, []);
  return <WindowGroupContext.Provider value={{ takeZIndex, takeOffset }}>{children}</WindowGroupContext.Provider>;
}

export interface WindowProps {
  id?: string;
  className?: string;
  style?: CSSProperties;
  title?: ReactNode;
  children?: ReactNode;
  controlsPosition?: 'left' | 'right';
  draggable?: boolean | string;
  opened?: boolean;
  shadow?: string;
  onClose?: () => void;
  defaultWidth?: string | number;
  defaultHeight?: string | number;
  width?: string | number;
  height?: string | number;
  withScrollArea?: boolean;
  styles?: {
    root?: CSSProperties;
    header?: CSSProperties;
    content?: CSSProperties;
    title?: CSSProperties;
  };
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

function parseSize(value: string | number | undefined, viewport: number, fallback: number): number {
  if (value === undefined) return fallback;
  if (typeof value === 'number') return value;
  if (value.trim().endsWith('%')) {
    const percent = parseFloat(value);
    return Number.isNaN(percent) ? fallback : (percent / 100) * viewport;
  }
  const parsed = parseFloat(value);
  return Number.isNaN(parsed) ? fallback : parsed;
}

function WindowComponent({
  id,
  className,
  style,
  title,
  children,
  controlsPosition = 'right',
  draggable = true,
  opened = true,
  onClose,
  defaultWidth,
  defaultHeight,
  width,
  height,
  styles,
}: WindowProps) {
  const group = useContext(WindowGroupContext);
  const [zIndex, setZIndex] = useState(() => group.takeZIndex());
  const [offset] = useState(() => group.takeOffset());
  const [box, setBox] = useState<Box>(() => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const w = Math.min(parseSize(width ?? defaultWidth, vw, vw * 0.5), vw - 16);
    const h = Math.min(parseSize(height ?? defaultHeight, vh, vh * 0.5), vh - 16);
    return {
      w,
      h,
      x: Math.max(8, (vw - w) / 2 + offset),
      y: Math.max(8, (vh - h) / 2 + offset),
    };
  });
  const boxRef = useRef(box);
  boxRef.current = box;

  useEffect(() => {
    if (opened) setZIndex(group.takeZIndex());
    // only on mount/open
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opened]);

  const bringToFront = useCallback(() => {
    setZIndex((current) => {
      const next = group.takeZIndex();
      return next > current ? next : current;
    });
  }, [group]);

  const startDrag = (event: React.PointerEvent) => {
    if (!draggable || event.button !== 0) return;
    bringToFront();
    const startX = event.clientX;
    const startY = event.clientY;
    const origin = boxRef.current;
    const move = (moveEvent: PointerEvent) => {
      setBox({
        ...boxRef.current,
        x: origin.x + (moveEvent.clientX - startX),
        y: Math.max(0, origin.y + (moveEvent.clientY - startY)),
      });
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const startResize = (mode: 'right' | 'bottom' | 'corner') => (event: React.PointerEvent) => {
    if (event.button !== 0) return;
    event.stopPropagation();
    bringToFront();
    const startX = event.clientX;
    const startY = event.clientY;
    const origin = boxRef.current;
    const move = (moveEvent: PointerEvent) => {
      const next = { ...boxRef.current };
      if (mode === 'right' || mode === 'corner') next.w = Math.max(280, origin.w + (moveEvent.clientX - startX));
      if (mode === 'bottom' || mode === 'corner') next.h = Math.max(160, origin.h + (moveEvent.clientY - startY));
      setBox(next);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  if (!opened) return null;

  const closeButton = onClose ? (
    <button
      type='button'
      aria-label='Close'
      onPointerDown={(event) => event.stopPropagation()}
      onClick={onClose}
      className='inline-flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground'
    >
      <X className='size-4' />
    </button>
  ) : null;

  return (
    <div
      id={id}
      data-mantine-window
      className={cn(
        'fixed flex flex-col overflow-hidden rounded-lg border border-border bg-popover text-popover-foreground shadow-2xl',
        className,
      )}
      style={{
        left: box.x,
        top: box.y,
        width: box.w,
        height: box.h,
        zIndex,
        ...styles?.root,
        ...style,
      }}
      onPointerDown={bringToFront}
    >
      <div
        className='flex h-10 shrink-0 items-center gap-1 border-b border-border px-2 select-none'
        style={{ cursor: draggable ? 'grab' : undefined, touchAction: 'none', ...styles?.header }}
        onPointerDown={startDrag}
      >
        {controlsPosition === 'left' && closeButton}
        <div className='min-w-0 flex-1 truncate text-sm font-medium' style={styles?.title}>
          {title}
        </div>
        {controlsPosition === 'right' && closeButton}
      </div>
      <div className='flex min-h-0 flex-1 flex-col overflow-auto' style={styles?.content}>
        {children}
      </div>
      <div
        aria-hidden
        className='absolute top-0 right-0 bottom-0 w-1.5 cursor-ew-resize'
        style={{ touchAction: 'none' }}
        onPointerDown={startResize('right')}
      />
      <div
        aria-hidden
        className='absolute right-0 bottom-0 left-0 h-1.5 cursor-ns-resize'
        style={{ touchAction: 'none' }}
        onPointerDown={startResize('bottom')}
      />
      <div
        aria-hidden
        className='absolute right-0 bottom-0 size-4 cursor-nwse-resize'
        style={{ touchAction: 'none' }}
        onPointerDown={startResize('corner')}
      />
    </div>
  );
}

export const Window = Object.assign(WindowComponent, { Group: WindowGroup });
