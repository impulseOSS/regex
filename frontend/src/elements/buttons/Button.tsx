import { ComponentPropsWithoutRef, CSSProperties, MouseEvent as ReactMouseEvent, forwardRef } from 'react';
import { Loader2 } from 'lucide-react';
import { Button as ReuiButton, buttonVariants } from '@/components/ui/button.tsx';
import { makeComponentHookable } from 'shared';
import { cn } from '@/lib/utils.ts';
import { ElementVariant, MantineSpacing, SpacingProps, colorVariantClasses, mantineColorCss, radiusCss, spacingStyle } from '@/lib/styleProps.ts';

export interface ButtonProps
  extends SpacingProps,
    Omit<ComponentPropsWithoutRef<'button'>, keyof SpacingProps | 'onClick' | 'color' | 'value'> {
  variant?: ElementVariant;
  color?: string;
  c?: string;
  size?: 'compact-xs' | 'compact-sm' | 'xs' | 'sm' | 'md' | 'lg' | 'xl' | (string & {});
  radius?: string | number;
  leftSection?: React.ReactNode;
  rightSection?: React.ReactNode;
  loading?: boolean;
  loaderProps?: Record<string, unknown>;
  autoContrast?: boolean;
  gradient?: { from?: string; to?: string; deg?: number };
  justify?: string;
  fullWidth?: boolean;
  component?: React.ElementType;
  href?: string;
  styles?: Record<string, CSSProperties>;
  vars?: Record<string, string>;
  mod?: CSSProperties | CSSProperties[];
  w?: MantineSpacing | string;
  h?: MantineSpacing | string | number;
  maw?: MantineSpacing | string;
  miw?: MantineSpacing | string;
  stopPropagation?: boolean;
  type?: 'button' | 'submit' | 'reset';
  onClick?: (event: ReactMouseEvent<HTMLButtonElement, MouseEvent>) => void | Promise<void>;
}

const sizeMap: Record<string, 'default' | 'xs' | 'sm' | 'lg' | 'icon' | 'icon-xs' | 'icon-sm' | 'icon-lg'> = {
  'compact-xs': 'xs',
  'compact-sm': 'sm',
  xs: 'xs',
  sm: 'sm',
  md: 'default',
  lg: 'lg',
  xl: 'lg',
};

const variantMap: Record<string, 'default' | 'secondary' | 'outline' | 'ghost' | 'destructive' | 'link'> = {
  filled: 'default',
  light: 'secondary',
  outline: 'outline',
  subtle: 'ghost',
  transparent: 'ghost',
  default: 'ghost',
  gradient: 'default',
  white: 'secondary',
};

const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      children, className, type = 'button', onClick, loading, disabled, variant = 'filled', color, c, size = 'md', radius, leftSection,
      rightSection, loaderProps, autoContrast, gradient, justify, fullWidth, component, href, styles, vars, mod, w, h, maw, miw, style,
      stopPropagation, ...rest
    },
    ref,
  ) => {
    const { m, mx, my, mt, mr, mb, ml, p, px, py, pt, pr, pb, pl, gap, rowGap, columnGap, variant: _domVariant, size: _domSize, color: _domColor, h: _h, w: _w, miw: _miw, maw: _maw, mih: _mih, mah: _mah, ...domProps } = rest as ButtonProps;
    void loaderProps; void autoContrast; void justify; void vars; void styles; void _domVariant; void _domSize; void _domColor;
    const modStyles = Array.isArray(mod) ? Object.assign({}, ...mod) : mod;
    const mergedStyle: CSSProperties = {
      color: c ? (c === 'dimmed' ? 'var(--muted-foreground)' : mantineColorCss(c)) : undefined,
      cursor: loading ? 'wait' : undefined,
      width: fullWidth ? '100%' : (maw as string | undefined) ? undefined : (w as string | undefined),
      height: h !== undefined ? (typeof h === 'number' ? h : (h as string | undefined)) : undefined,
      maxWidth: maw as string | undefined,
      minWidth: miw as string | undefined,
      borderRadius: radiusCss(radius),
      ...(gradient ? { backgroundImage: `linear-gradient(${gradient.deg ?? 90}deg, ${gradient.from}, ${gradient.to})` } : {}),
      ...spacingStyle({ m, mx, my, mt, mr, mb, ml, p, px, py, pt, pr, pb, pl, gap, rowGap, columnGap , h: _h, w: _w, miw: _miw, maw: _maw, mih: _mih, mah: _mah}),
      ...modStyles,
      ...style,
    };

    const handleClick = (event: ReactMouseEvent<HTMLButtonElement, MouseEvent>) => {
      if (stopPropagation) event.stopPropagation();
      void onClick?.(event);
    };

    const content = (
      <>
        {loading ? <Loader2 className='size-4 animate-spin' aria-hidden /> : leftSection}
        {children}
        {rightSection}
      </>
    );

    const colorClasses = color ? colorVariantClasses(color, variant) : '';
    const reuiVariant: 'default' | 'destructive' | 'ghost' | 'link' | 'outline' | 'secondary' = color ? 'ghost' : (variantMap[variant as string] ?? 'default');
    const reuiSize: 'default' | 'icon' | 'icon-lg' | 'icon-sm' | 'icon-xs' | 'lg' | 'sm' | 'xs' = sizeMap[size as string] ?? 'default';

    if (component === 'a' || (href && !component)) {
      return (
        <a
          ref={ref as React.Ref<HTMLAnchorElement>}
          href={disabled ? undefined : href}
          className={cn(buttonVariants({ variant: reuiVariant, size: reuiSize }), colorClasses, className)}
          style={mergedStyle}
          onClick={handleClick as unknown as React.MouseEventHandler<HTMLAnchorElement>}
          aria-disabled={disabled || loading}
          {...(domProps as object)}
        >
          {content}
        </a>
      );
    }

    if (component && component !== 'button') {
      const Tag = component as React.ElementType;
      return (
        <Tag
          ref={ref}
          type={type}
          className={cn(buttonVariants({ variant: reuiVariant, size: reuiSize }), colorClasses, className)}
          style={mergedStyle}
          onClick={handleClick}
          disabled={disabled}
          aria-disabled={disabled || loading}
          {...domProps}
        >
          {content}
        </Tag>
      );
    }

    return (
      <ReuiButton
        ref={ref}
        type={type}
        variant={reuiVariant}
        size={reuiSize}
        className={cn(colorClasses, className)}
        style={mergedStyle}
        onClick={handleClick}
        disabled={disabled}
        aria-disabled={disabled || loading}
        {...domProps}
      >
        {content}
      </ReuiButton>
    );
  },
);

export default makeComponentHookable(Button);
