import { faBan } from '@fortawesome/free-solid-svg-icons';
import { mantineColorCss, type MantineColor } from '@/lib/styleProps.ts';
import classNames from 'classnames';
import { forwardRef, ReactNode } from 'react';
import { makeComponentHookable } from 'shared';
import Icon, { type IconLike } from '@/elements/data-display/Icon.tsx';

export interface BlockedOverlayProps {
  visible: boolean;
  title: ReactNode;
  description?: ReactNode;
  icon?: IconLike;
  color?: MantineColor;
  className?: string;
}

const BlockedOverlay = forwardRef<HTMLDivElement, BlockedOverlayProps>(
  ({ visible, title, description, icon = faBan, color = 'red', className }, ref) => {
    if (!visible) return null;

    return (
      <div
        ref={ref}
        className={classNames(
          'absolute inset-0 z-30 flex items-center justify-center p-3 pointer-events-none select-none',
          'rounded-[inherit] backdrop-blur-md',
          'border-2 border-dashed',
          className,
        )}
        style={{
          borderColor: mantineColorCss(color),
          backgroundColor: 'color-mix(in srgb, var(--background) 95%, transparent)',
        }}
      >
        <div className='flex flex-row items-center gap-3 min-w-0 rounded-lg px-4 py-3 bg-secondary border border-border shadow-xl'>
          <Icon icon={icon} className='text-2xl shrink-0' style={{ color: mantineColorCss(color) }} />
          <div className='flex flex-col min-w-0'>
            <div className='font-semibold leading-tight'>{title}</div>
            {description && (
              <div className='text-sm text-muted-foreground leading-tight mt-1'>{description}</div>
            )}
          </div>
        </div>
      </div>
    );
  },
);

export default makeComponentHookable(BlockedOverlay);
