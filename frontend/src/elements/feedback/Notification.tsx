import { ComponentPropsWithoutRef, forwardRef } from 'react';
import { X } from 'lucide-react';
import { makeComponentHookable } from 'shared';
import { cn } from '@/lib/utils.ts';
import { mantineColorCss, radiusCss } from '@/lib/styleProps.ts';

export interface NotificationProps extends Omit<ComponentPropsWithoutRef<'div'>, 'title' | 'color'> {
  title?: React.ReactNode;
  message?: React.ReactNode;
  color?: string;
  icon?: React.ReactNode;
  withCloseButton?: boolean;
  onClose?: () => void;
  loading?: boolean;
  radius?: string | number;
  classNames?: Partial<Record<'root' | 'icon' | 'content' | 'title' | 'description' | 'closeButton', string>>;
  styles?: Partial<Record<'root' | 'icon' | 'content' | 'title' | 'description' | 'closeButton', React.CSSProperties>>;
  vars?: Record<string, string>;
  mod?: React.CSSProperties | React.CSSProperties[];
  autoContrast?: boolean;
}

const Notification = forwardRef<HTMLDivElement, NotificationProps>(
  ({ className, title, message, color, icon, withCloseButton = false, onClose, loading, radius, classNames, styles, style, children, ...rest }, ref) => {
    const { vars, mod, autoContrast, ...domProps } = rest;
    void vars; void mod; void autoContrast;
    const accent = color ? mantineColorCss(color) : undefined;
    return (
      <div
        ref={ref}
        className={cn('relative flex items-start gap-3 rounded-md border border-border bg-popover p-3.5 text-popover-foreground shadow-lg', classNames?.root, className)}
        style={{ borderRadius: radiusCss(radius), ...styles?.root, ...style }}
        {...domProps}
      >
        {icon && (
          <span className={cn('mt-0.5 shrink-0 [&_svg]:size-4', classNames?.icon)} style={{ color: accent, ...styles?.icon }}>
            {icon}
          </span>
        )}
        {!icon && accent && <span className='mt-1.5 size-2 shrink-0 rounded-full' style={{ backgroundColor: accent }} aria-hidden />}
        {loading && <span className='mt-0.5 size-4 shrink-0 animate-spin rounded-full border-2 border-muted-foreground/30 border-t-foreground' aria-hidden />}
        <div className={cn('min-w-0 flex-1', classNames?.content)} style={styles?.content}>
          {title && (
            <div className={cn('text-sm leading-snug font-semibold', classNames?.title)} style={styles?.title}>
              {title}
            </div>
          )}
          {(children ?? message) !== undefined && (children ?? message) !== null && (
            <div className={cn('text-sm leading-snug', classNames?.description)} style={styles?.description}>
              {children ?? message}
            </div>
          )}
        </div>
        {withCloseButton && onClose && (
          <button
            type='button'
            aria-label='Close notification'
            className={cn('shrink-0 cursor-pointer rounded-sm opacity-60 transition-opacity hover:opacity-100', classNames?.closeButton)}
            style={styles?.closeButton}
            onClick={onClose}
          >
            <X className='size-4' />
          </button>
        )}
      </div>
    );
  },
);

export default makeComponentHookable(Notification);
