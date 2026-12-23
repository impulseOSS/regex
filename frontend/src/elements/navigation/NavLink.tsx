import { ComponentPropsWithoutRef, forwardRef, MouseEventHandler, ReactNode } from 'react';
import { NavLink as RouterNavLink } from 'react-router';
import { makeComponentHookable } from 'shared';
import { cn } from '@/lib/utils.ts';
import { colorVariantClasses, radiusCss } from '@/lib/styleProps.ts';

export interface NavLinkProps extends Omit<ComponentPropsWithoutRef<'a'>, 'color'> {
  to?: string;
  end?: boolean;
  label?: ReactNode;
  description?: ReactNode;
  leftSection?: ReactNode;
  rightSection?: ReactNode;
  active?: boolean;
  disabled?: boolean;
  color?: string;
  variant?: string;
  radius?: string | number;
  styles?: Partial<Record<'root' | 'body' | 'label' | 'description' | 'leftSection' | 'rightSection' | 'children', React.CSSProperties>>;
  classNames?: Partial<Record<'root' | 'body' | 'label' | 'description' | 'leftSection' | 'rightSection' | 'children', string>>;
  vars?: Record<string, string>;
  mod?: React.CSSProperties | React.CSSProperties[];
  children?: ReactNode;
}

const activeClasses = 'bg-accent text-accent-foreground font-medium';

const NavLink = forwardRef<HTMLAnchorElement | HTMLButtonElement, NavLinkProps>(
  (
    { to, end, label, description, leftSection, rightSection, active, disabled, color, variant, radius, styles, classNames, vars, mod, className, style, children, onClick, ...rest },
    ref,
  ) => {
    void vars; void mod;
    const hasBody = label !== undefined || description !== undefined;
    const body = hasBody ? (
      <span className={cn('flex min-w-0 flex-1 flex-col justify-center', classNames?.body)} style={styles?.body}>
        {label !== undefined && (
          <span className={cn('truncate text-sm leading-tight', classNames?.label)} style={styles?.label}>
            {label}
          </span>
        )}
        {description !== undefined && (
          <span className={cn('truncate text-xs leading-tight text-muted-foreground', classNames?.description)} style={styles?.description}>
            {description}
          </span>
        )}
      </span>
    ) : (
      children ?? null
    );
    const content = (
      <>
        {leftSection && (
          <span className={cn('flex shrink-0 items-center [&_svg]:size-4', classNames?.leftSection)} style={styles?.leftSection}>
            {leftSection}
          </span>
        )}
        {body}
        {rightSection && (
          <span className={cn('flex shrink-0 items-center', classNames?.rightSection)} style={styles?.rightSection}>
            {rightSection}
          </span>
        )}
      </>
    );
    const classes = cn(
      'flex items-center gap-3 rounded-md px-3 py-2 text-left transition-colors hover:bg-accent hover:text-accent-foreground',
      active ? activeClasses : '',
      disabled && 'pointer-events-none opacity-50',
      color && colorVariantClasses(color, variant),
      classNames?.root,
      className,
    );
    const radiusStyle = { borderRadius: radiusCss(radius), ...styles?.root, ...style };
    const handleClick: MouseEventHandler<HTMLAnchorElement | HTMLButtonElement> = (event) => {
      if (disabled) {
        event.preventDefault();
        return;
      }
      onClick?.(event as never);
    };

    if (to !== undefined) {
      return (
        <RouterNavLink
          ref={ref as React.Ref<HTMLAnchorElement>}
          to={to}
          end={end}
          className={classes}
          style={radiusStyle}
          onClick={handleClick as never}
          aria-disabled={disabled}
          children={content}
          {...(rest as object)}
        />
      );
    }

    return (
      <button
        ref={ref as React.Ref<HTMLButtonElement>}
        type="button"
        className={classes}
        style={radiusStyle}
        onClick={handleClick}
        disabled={disabled}
        {...(rest as object)}
      >
        {content}
      </button>
    );
  },
);

export default makeComponentHookable(NavLink);
