import { ComponentPropsWithoutRef, MouseEvent as ReactMouseEvent, forwardRef } from 'react';
import { X } from 'lucide-react';
import { makeComponentHookable } from 'shared';
import { cn } from '@/lib/utils.ts';

export interface CloseButtonProps extends Omit<ComponentPropsWithoutRef<'button'>, 'onClick' | 'color' | 'type'> {
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | number | string;
  iconSize?: string | number;
  variant?: string;
  color?: string;
  onClick?: (event: ReactMouseEvent<HTMLButtonElement, MouseEvent>) => void | Promise<void>;
  styles?: Record<string, React.CSSProperties>;
  vars?: Record<string, string>;
  mod?: React.CSSProperties | React.CSSProperties[];
}

const sizeClasses: Record<string, string> = {
  xs: 'size-5 [&_svg]:size-3',
  sm: 'size-6 [&_svg]:size-3.5',
  md: 'size-7 [&_svg]:size-4',
  lg: 'size-8 [&_svg]:size-4',
  xl: 'size-9 [&_svg]:size-5',
};

const CloseButton = forwardRef<HTMLButtonElement, CloseButtonProps>(({ children, className, onClick, size = 'md', iconSize, variant, color, styles, vars, mod, ...rest }, ref) => {
  void variant; void color; void styles; void vars; void mod;
  const sizeClass = typeof size === 'number' ? '' : sizeClasses[size] ?? sizeClasses.md;
  return (
    <button
      ref={ref}
      type='button'
      aria-label='Close'
      className={cn(
        'inline-flex shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-all outline-none hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50',
        sizeClass,
        className,
      )}
      style={typeof size === 'number' ? { width: size, height: size } : undefined}
      onClick={(event) => void onClick?.(event)}
      {...rest}
    >
      {children ?? <X style={iconSize ? { width: iconSize, height: iconSize } : undefined} />}
    </button>
  );
});

export default makeComponentHookable(CloseButton);
export type { CloseButtonProps as ButtonProps };
