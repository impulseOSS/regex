import { ComponentPropsWithoutRef, forwardRef } from 'react';
import { X } from 'lucide-react';
import { Alert as ReuiAlert, AlertAction, AlertDescription, AlertTitle } from '@/components/ui/alert.tsx';
import { makeComponentHookable } from 'shared';
import { cn } from '@/lib/utils.ts';
import { ElementVariant, colorVariantClasses, mantineColorCss, radiusCss, spacingStyle, type SpacingProps } from '@/lib/styleProps.ts';
import Icon, { type IconLike } from '@/elements/data-display/Icon.tsx';

export interface AlertProps extends SpacingProps, Omit<ComponentPropsWithoutRef<'div'>, 'title' | 'color' | keyof SpacingProps> {
  title?: React.ReactNode;
  icon?: IconLike;
  color?: string;
  variant?: ElementVariant;
  radius?: string | number;
  withCloseButton?: boolean;
  onClose?: () => void;
  closeButtonLabel?: string;
  autoContrast?: boolean;
  gradient?: { from?: string; to?: string; deg?: number };
  classNames?: Partial<Record<'root' | 'title' | 'body' | 'icon' | 'message' | 'closeButton', string>>;
  styles?: Partial<Record<'root' | 'title' | 'body' | 'icon' | 'message', React.CSSProperties>>;
  vars?: Record<string, string>;
  mod?: React.CSSProperties | React.CSSProperties[];
}

const Alert = forwardRef<HTMLDivElement, Omit<AlertProps, 'icon'> & { icon?: IconLike }>(
  ({ className, styles, classNames, title, icon, color, variant = 'light', radius, withCloseButton, onClose, closeButtonLabel, gradient, style, children, ...rest }, ref) => {
    const { autoContrast, vars, mod, m, mx, my, mt, mr, mb, ml, p, px, py, pt, pr, pb, pl, gap, rowGap, columnGap, h: _h, w: _w, miw: _miw, maw: _maw, mih: _mih, mah: _mah, ...domProps } = rest;
    void autoContrast; void vars; void mod;
    const isFilled = variant === 'filled' || variant === 'gradient';
    return (
      <ReuiAlert
        ref={ref as React.Ref<HTMLDivElement>}
        variant={color === 'red' || variant === 'filled' ? (variant === 'filled' ? 'default' : 'destructive') : 'default'}
        className={cn(
          'relative text-left',
          color ? colorVariantClasses(color, variant) : variant === 'filled' ? 'bg-primary text-primary-foreground' : 'bg-card text-card-foreground',
          classNames?.root,
          className,
        )}
        style={{
          borderRadius: radiusCss(radius),
          ...(gradient ? { backgroundImage: `linear-gradient(${gradient.deg ?? 90}deg, ${gradient.from}, ${gradient.to})`, color: '#fff', borderColor: 'transparent' } : {}),
          ...(color && variant === 'filled' ? { color: '#fff' } : {}),
          ...spacingStyle({ m, mx, my, mt, mr, mb, ml, p, px, py, pt, pr, pb, pl, gap, rowGap, columnGap , h: _h, w: _w, miw: _miw, maw: _maw, mih: _mih, mah: _mah}),
          ...styles?.root,
          ...style,
        }}
        {...(domProps as object)}
      >
        {icon && (
          <span className={cn('text-xl leading-none [&_svg]:size-5', classNames?.icon)} style={styles?.icon} aria-hidden>
            <Icon icon={icon} />
          </span>
        )}
        <div className={cn('flex min-w-0 flex-col gap-0.5', classNames?.body)} style={styles?.body}>
          {title && (
            <AlertTitle className={classNames?.title} style={styles?.title}>
              {title}
            </AlertTitle>
          )}
          {children && (
            <AlertDescription
              className={cn(isFilled ? 'text-current opacity-90' : undefined, classNames?.message)}
              style={styles?.message}
            >
              {children}
            </AlertDescription>
          )}
        </div>
        {withCloseButton && onClose && (
          <AlertAction>
            <button
              type='button'
              aria-label={closeButtonLabel ?? 'Close'}
              className='cursor-pointer rounded-sm opacity-70 transition-opacity hover:opacity-100'
              onClick={onClose}
            >
              <X className='size-4' />
            </button>
          </AlertAction>
        )}
        <span className='hidden' style={{ color: color ? mantineColorCss(color) : undefined }} />
      </ReuiAlert>
    );
  },
);

export default makeComponentHookable(Alert);
