import { ComponentPropsWithoutRef, forwardRef, useEffect, useRef, useState } from 'react';
import { useReducedMotion } from '@/lib/hooks.ts';
import { makeComponentHookable } from 'shared';

export interface RollingNumberProps extends Omit<ComponentPropsWithoutRef<'div'>, 'children'> {
  value: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  format?: (value: number) => string;
  styles?: Record<string, React.CSSProperties>;
  vars?: Record<string, string>;
  mod?: React.CSSProperties | React.CSSProperties[];
  startValue?: number;
  duration?: number;
  thousandSeparator?: boolean | string;
  animationDuration?: number;
}

function formatRolling(value: number, decimals: number, format?: (value: number) => string, thousandSeparator: boolean | string = true) {
  if (format) return format(value);
  return value.toLocaleString(undefined, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
    useGrouping: thousandSeparator !== false,
  });
}

const RollingNumber = forwardRef<HTMLDivElement, RollingNumberProps>(
  ({ value, decimals = 0, prefix, suffix, format, styles, vars, mod, startValue, duration, thousandSeparator = true, animationDuration, className, style, ...rest }, ref) => {
    void styles; void vars; void mod;
    const effectiveDuration = animationDuration ?? duration ?? 600;
    const reduceMotion = useReducedMotion();
    const [display, setDisplay] = useState(startValue ?? value);
    const previousRef = useRef(startValue ?? value);
    const rafRef = useRef<number | undefined>(undefined);

    useEffect(() => {
      const from = previousRef.current;
      const to = value;
      previousRef.current = to;
      if (reduceMotion || from === to) {
        setDisplay(to);
        return;
      }
      const start = performance.now();
      const tick = (now: number) => {
        const progress = Math.min(1, (now - start) / effectiveDuration);
        const eased = 1 - Math.pow(1 - progress, 3);
        setDisplay(from + (to - from) * eased);
        if (progress < 1) rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
      return () => cancelAnimationFrame(rafRef.current ?? 0);
    }, [value, effectiveDuration, reduceMotion]); // eslint-disable-line react-hooks/exhaustive-deps

    return (
      <div ref={ref} className={className} style={style} {...rest}>
        {prefix}
        {formatRolling(display, decimals, format, thousandSeparator)}
        {suffix}
      </div>
    );
  },
);

export default makeComponentHookable(RollingNumber);
