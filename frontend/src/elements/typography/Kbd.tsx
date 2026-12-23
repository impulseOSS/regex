import { forwardRef } from 'react';
import { Kbd as ReuiKbd } from '@/components/ui/kbd.tsx';
import { makeComponentHookable } from 'shared';
import { cn } from '@/lib/utils.ts';

export interface KbdProps extends Omit<React.ComponentPropsWithoutRef<'kbd'>, 'size'> {
  size?: string;
  styles?: Record<string, React.CSSProperties>;
  vars?: Record<string, string>;
  mod?: React.CSSProperties | React.CSSProperties[];
}

const sizeClasses: Record<string, string> = {
  xs: 'px-1 text-[10px]',
  sm: 'px-1.5 text-xs',
  md: 'px-1.5 text-sm',
  lg: 'px-2 text-base',
  xl: 'px-2.5 text-lg',
};

const Kbd = forwardRef<HTMLElement, KbdProps>(({ size, styles, vars, mod, className, ...rest }, ref) => {
  void styles; void vars; void mod;
  return <ReuiKbd ref={ref as React.Ref<HTMLElement>} className={cn(sizeClasses[size as string] ?? '', className)} {...rest} />;
});

export default makeComponentHookable(Kbd);
