import { Check, Loader2 } from 'lucide-react';
import { Children, ComponentPropsWithoutRef, createContext, forwardRef, ReactNode, useContext } from 'react';
import { makeComponentHookable } from 'shared';
import { cn } from '@/lib/utils.ts';
import { spacingStyle, type SpacingProps } from '@/lib/styleProps.ts';

export type StepperOrientation = 'horizontal' | 'vertical';

interface StepperContextValue {
  active: number;
  orientation: StepperOrientation;
  size: string;
  onStepClick?: (index: number) => void;
  total: number;
}

const StepperContext = createContext<StepperContextValue>({ active: 0, orientation: 'horizontal', size: 'md', total: 0 });

const StepIndexContext = createContext<number>(0);

export interface StepperProps extends SpacingProps, Omit<ComponentPropsWithoutRef<'div'>, keyof SpacingProps> {
  active?: number;
  orientation?: StepperOrientation;
  onStepClick?: (index: number) => void;
  size?: string;
  color?: string;
}

const sizeClasses: Record<string, string> = {
  xs: 'size-5 text-[10px]',
  sm: 'size-6 text-xs',
  md: 'size-7 text-sm',
  lg: 'size-8 text-base',
  xl: 'size-9 text-base',
};

const StepperRoot = forwardRef<HTMLDivElement, StepperProps>(
  ({ active = 0, orientation = 'horizontal', onStepClick, size = 'md', color, className, style, children, ...rest }, ref) => {
    void color;
    const { m, mx, my, mt, mr, mb, ml, p, px, py, pt, pr, pb, pl, gap, rowGap, columnGap, h, w, miw, maw, mih, mah, ...domProps } =
      rest as StepperProps;
    const total = Children.count(children);
    return (
      <StepperContext.Provider value={{ active, orientation, size, onStepClick, total }}>
        <div
          ref={ref}
          className={cn(orientation === 'vertical' ? 'flex flex-col' : 'flex items-start', className)}
          style={{ ...spacingStyle({ m, mx, my, mt, mr, mb, ml, p, px, py, pt, pr, pb, pl, gap, rowGap, columnGap, h, w, miw, maw, mih, mah }), ...style }}
          {...domProps}
        >
          {Children.toArray(children).map((child, index) => (
            <StepIndexContext.Provider key={index} value={index}>
              {child}
            </StepIndexContext.Provider>
          ))}
        </div>
      </StepperContext.Provider>
    );
  },
);

export interface StepperStepProps extends Omit<ComponentPropsWithoutRef<'div'>, 'title'> {
  label?: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  completedIcon?: ReactNode;
  disabled?: boolean;
  loading?: boolean;
  color?: string;
}

const StepperStep = forwardRef<HTMLDivElement, StepperStepProps>(
  ({ label, description, icon, completedIcon, disabled, loading, color, className, style, children, ...rest }, ref) => {
    void color;
    const { active, orientation, size, onStepClick, total } = useContext(StepperContext);
    const index = useContext(StepIndexContext);
    const state = disabled ? 'disabled' : index < active ? 'completed' : index === active ? 'active' : 'pending';
    const isLast = index >= total - 1;
    const clickable = !!onStepClick && !disabled;

    const circle = (
      <span
        className={cn(
          'inline-flex shrink-0 items-center justify-center rounded-full border font-medium [&_svg]:size-3.5',
          sizeClasses[size] ?? sizeClasses.md,
          state === 'active' && 'border-primary bg-primary text-primary-foreground',
          state === 'completed' && 'border-primary bg-primary text-primary-foreground',
          state === 'pending' && 'border-border bg-background text-muted-foreground',
          state === 'disabled' && 'border-border bg-muted text-muted-foreground opacity-50',
        )}
      >
        {loading ? (
          <Loader2 className='animate-spin' aria-hidden />
        ) : state === 'completed' ? (
          (completedIcon ?? <Check aria-hidden />)
        ) : icon !== undefined ? (
          icon
        ) : (
          index + 1
        )}
      </span>
    );

    const text = (
      <span className='min-w-0'>
        {label !== undefined && (
          <span
            className={cn(
              'block text-sm font-medium',
              state === 'pending' || state === 'disabled' ? 'text-muted-foreground' : 'text-foreground',
            )}
          >
            {label}
          </span>
        )}
        {description !== undefined && <span className='block text-xs text-muted-foreground'>{description}</span>}
        {state === 'active' && children}
      </span>
    );

    const content =
      orientation === 'vertical' ? (
        <>
          <span className='flex flex-col items-center'>
            {circle}
            {!isLast && (
              <span className={cn('mt-1 w-px flex-1', state === 'completed' ? 'bg-primary' : 'bg-border')} aria-hidden />
            )}
          </span>
          <span className={cn('min-w-0 flex-1', !isLast && 'pb-5')}>{text}</span>
        </>
      ) : (
        <>
          <span className='flex items-center gap-2'>
            {circle}
            {text}
          </span>
          {!isLast && <span className={cn('mx-2 mt-3 h-px min-w-4 flex-1', index < active ? 'bg-primary' : 'bg-border')} aria-hidden />}
        </>
      );

    const wrapperClass = cn(
      orientation === 'vertical' ? 'flex gap-3' : 'flex items-start',
      orientation === 'horizontal' && 'flex-1',
      clickable && 'cursor-pointer',
      className,
    );

    if (clickable) {
      return (
        <button
          ref={ref as React.Ref<HTMLButtonElement>}
          type='button'
          className={cn('text-left', wrapperClass)}
          style={style}
          onClick={() => onStepClick(index)}
          aria-current={state === 'active' ? 'step' : undefined}
          {...(rest as object)}
        >
          {content}
        </button>
      );
    }

    return (
      <div ref={ref} className={wrapperClass} style={style} aria-current={state === 'active' ? 'step' : undefined} {...rest}>
        {content}
      </div>
    );
  },
);

const Stepper = makeComponentHookable(StepperRoot, {
  Step: makeComponentHookable(StepperStep),
});

export default Stepper;
