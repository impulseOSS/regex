import { useCallback, useEffect, useRef, useState } from 'react';

/** Mantine-compatible: merges multiple refs (callback or object refs) into one callback ref. */
export function useMergedRef<T>(...refs: Array<React.Ref<T> | undefined | null>): React.RefCallback<T> {
  return useCallback(
    (node: T | null) => {
      for (const ref of refs) {
        if (typeof ref === 'function') {
          (ref as (instance: T | null) => void)(node);
        } else if (ref && typeof ref === 'object') {
          (ref as React.MutableRefObject<T | null>).current = node;
        }
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [...refs],
  );
}

export function useDebouncedValue<T>(value: T, wait: number): [T, () => void] {
  const [debouncedValue, setDebouncedValue] = useState(value);
  const timeoutRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    timeoutRef.current = window.setTimeout(() => setDebouncedValue(value), wait);
    return () => window.clearTimeout(timeoutRef.current);
  }, [value, wait]);

  const cancel = useCallback(() => window.clearTimeout(timeoutRef.current), []);
  return [debouncedValue, cancel];
}

export interface DebouncedCallback<T extends (...args: any[]) => void> {
  (...args: Parameters<T>): void;
  cancel: () => void;
  flush: (...args: Parameters<T>) => void;
}

export interface DebouncedCallbackOptions {
  delay?: number;
  leading?: boolean;
  trailing?: boolean;
  flushOnUnmount?: boolean;
}

/** Mantine-shaped debounced callback: a callable with `cancel`/`flush` attached. */
export function useDebouncedCallback<T extends (...args: any[]) => void>(
  fn: T,
  waitOrOptions: number | DebouncedCallbackOptions,
): DebouncedCallback<T> {
  const options: DebouncedCallbackOptions = typeof waitOrOptions === 'number' ? { delay: waitOrOptions } : waitOrOptions;
  const wait = options.delay ?? 200;
  const timeoutRef = useRef<number | undefined>(undefined);
  const pendingArgsRef = useRef<Parameters<T> | null>(null);
  const fnRef = useRef(fn);
  fnRef.current = fn;

  const debounced = useCallback(
    (...args: Parameters<T>) => {
      pendingArgsRef.current = args;
      window.clearTimeout(timeoutRef.current);
      timeoutRef.current = window.setTimeout(() => {
        pendingArgsRef.current = null;
        fnRef.current(...args);
      }, wait);
    },
    [wait],
  );

  const cancel = useCallback(() => {
    window.clearTimeout(timeoutRef.current);
    pendingArgsRef.current = null;
  }, []);

  const flush = useCallback((...args: Parameters<T>) => {
    window.clearTimeout(timeoutRef.current);
    const pending = pendingArgsRef.current;
    pendingArgsRef.current = null;
    fnRef.current(...(args.length > 0 ? args : (pending ?? args)));
  }, []);

  useEffect(() => {
    if (!options.flushOnUnmount) return;
    return () => {
      const pending = pendingArgsRef.current;
      window.clearTimeout(timeoutRef.current);
      pendingArgsRef.current = null;
      if (pending) fnRef.current(...pending);
    };
  }, [options.flushOnUnmount]);

  return Object.assign(debounced, { cancel, flush }) as DebouncedCallback<T>;
}

/** Mantine-compatible countdown to a target timestamp (ms). */
export function useCountdown({ targetDate, interval = 1000, onComplete }: { targetDate?: number | null; interval?: number; onComplete?: () => void }) {
  const [count, setCount] = useState(() => (targetDate ? Math.max(0, targetDate - Date.now()) : 0));
  const completedRef = useRef(false);

  useEffect(() => {
    completedRef.current = false;
    const update = () => {
      if (!targetDate) {
        setCount(0);
        return;
      }
      const remaining = Math.max(0, targetDate - Date.now());
      setCount(remaining);
      if (remaining <= 0 && !completedRef.current) {
        completedRef.current = true;
        onComplete?.();
      }
    };
    update();
    const id = window.setInterval(update, interval);
    return () => window.clearInterval(id);
  }, [targetDate, interval, onComplete]);

  return { count };
}

export function useReducedMotion(initialValue = false) {
  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return initialValue;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (event: MediaQueryListEvent) => setPrefersReducedMotion(event.matches);
    media.addEventListener?.('change', onChange);
    setPrefersReducedMotion(media.matches);
    return () => media.removeEventListener?.('change', onChange);
  }, []);

  return prefersReducedMotion;
}

export function useUncontrolled<T>({
  value,
  defaultValue,
  finalValue,
  onChange,
}: {
  value?: T;
  defaultValue?: T;
  finalValue?: T;
  onChange?: (value: T, ...extra: unknown[]) => void;
}) {
  const [uncontrolledValue, setUncontrolledValue] = useState(defaultValue);
  const isControlled = value !== undefined;
  const currentValue = isControlled ? value : uncontrolledValue;

  const handleChange = useCallback(
    (newValue: T, ...extra: unknown[]) => {
      if (!isControlled) setUncontrolledValue(newValue);
      onChange?.(newValue, ...extra);
    },
    [isControlled, onChange],
  );

  return [currentValue ?? finalValue, handleChange, !isControlled] as const;
}

export function useIntersection<T extends HTMLElement = HTMLElement>(options?: IntersectionObserverInit & { preceedingMarginCheck?: boolean }) {
  const [ref, setRef] = useState<T | null>(null);
  const [entry, setEntry] = useState<IntersectionObserverEntry | null>(null);
  const clipped = useRef(false);

  useEffect(() => {
    if (!ref) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry && !clipped.current) setEntry(entry);
      },
      options,
    );
    observer.observe(ref);
    return () => {
      clipped.current = true;
      observer.disconnect();
    };
  }, [ref]);

  return { ref: setRef, entry };
}

export function useDisclosure(initialState = false, options?: { onOpen?: () => void; onClose?: () => void }) {
  const [opened, setOpened] = useState(initialState);
  const open = useCallback(() => {
    setOpened(true);
    options?.onOpen?.();
  }, [options]);
  const close = useCallback(() => {
    setOpened(false);
    options?.onClose?.();
  }, [options]);
  const toggle = useCallback(() => {
    setOpened((current) => {
      if (current) options?.onClose?.();
      else options?.onOpen?.();
      return !current;
    });
  }, [options]);

  return [opened, { open, close, toggle }] as const;
}

export function useClickOutside<T extends HTMLElement = HTMLElement>(onClose: () => void, events: string[] = ['mousedown', 'touchstart']) {
  const ref = useRef<T | null>(null);

  useEffect(() => {
    const listener = (event: Event) => {
      if (ref.current && !ref.current.contains(event.target as Node)) onClose();
    };
    for (const eventName of events) document.addEventListener(eventName, listener);
    return () => {
      for (const eventName of events) document.removeEventListener(eventName, listener);
    };
  }, [onClose, events]);

  return ref;
}
