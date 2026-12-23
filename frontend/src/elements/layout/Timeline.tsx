import { ComponentPropsWithoutRef, forwardRef } from 'react';
import { makeComponentHookable } from 'shared';
import { cn } from '@/lib/utils.ts';
import { mantineColorCss } from '@/lib/styleProps.ts';

export interface TimelineItemProps extends Omit<ComponentPropsWithoutRef<'div'>, 'title'> {
  title?: React.ReactNode;
  color?: string;
  bullet?: React.ReactNode;
  icon?: React.ReactNode;
  lineVariant?: 'solid' | 'dashed' | 'dotted';
  active?: boolean;
}

const TimelineItem = forwardRef<HTMLDivElement, TimelineItemProps>(({ title, color, bullet, icon, lineVariant, active, className, style, children, ...rest }, ref) => {
  const bulletContent = bullet ?? icon;
  return (
    <div ref={ref} className={cn('relative flex gap-3 pb-4 last:pb-0', className)} style={style} {...rest}>
      <div className='flex flex-col items-center'>
        <div
          className='flex size-6 shrink-0 items-center justify-center rounded-full border text-xs [&_svg]:size-3.5'
          style={{
            borderColor: color ? mantineColorCss(color) : undefined,
            backgroundColor: color && active !== false ? mantineColorCss(color) : undefined,
            color: color && active !== false ? 'white' : undefined,
          }}
        >
          {bulletContent ?? <span className='size-1.5 rounded-full bg-current' />}
        </div>
        <div className={cn('mt-1 w-px flex-1 bg-border', lineVariant === 'dashed' && 'border-l border-dashed border-border bg-transparent', lineVariant === 'dotted' && 'border-l border-dotted border-border bg-transparent')} />
      </div>
      <div className='min-w-0 pt-0.5'>
        {title && <div className='text-sm font-medium'>{title}</div>}
        {children && <div className='text-sm text-muted-foreground'>{children}</div>}
      </div>
    </div>
  );
});

export interface TimelineProps extends Omit<ComponentPropsWithoutRef<'div'>, 'color'> {
  active?: number;
  bulletSize?: string | number;
  lineWidth?: string | number;
  color?: string;
  reverseActive?: boolean;
}

const Timeline = makeComponentHookable(
  forwardRef<HTMLDivElement, TimelineProps>(({ active, bulletSize, lineWidth, color, reverseActive, className, style, ...rest }, ref) => {
    void active; void bulletSize; void lineWidth; void color; void reverseActive;
    return <div ref={ref} className={className} style={style} {...rest} />;
  }),
  {
    Item: makeComponentHookable(TimelineItem),
  },
);

export default Timeline;
