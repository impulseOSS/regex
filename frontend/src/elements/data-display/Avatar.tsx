import { ComponentPropsWithoutRef, CSSProperties, forwardRef } from 'react';
import { Avatar as ReuiAvatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar.tsx';
import { makeComponentHookable } from 'shared';
import { useComputedColorScheme } from '@/lib/colorScheme.ts';
import { cn } from '@/lib/utils.ts';
import { colorVariantClasses, radiusCss } from '@/lib/styleProps.ts';
import { useGlobalStore } from '@/stores/global.ts';

export interface AvatarProps extends Omit<ComponentPropsWithoutRef<'div'>, 'color'> {
  src?: string | null;
  name?: string | null;
  alt?: string;
  color?: string;
  variant?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | number | string;
  radius?: string | number;
  component?: React.ElementType;
  styles?: Record<string, CSSProperties>;
  vars?: Record<string, string>;
  mod?: CSSProperties | CSSProperties[];
}

const sizeClasses: Record<string, string> = {
  xs: 'size-5 text-[8px]',
  sm: 'size-6 text-[10px]',
  md: 'size-8 text-xs',
  lg: 'size-10 text-sm',
  xl: 'size-14 text-base',
};

function initialsOf(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

const Avatar = forwardRef<HTMLDivElement, AvatarProps>(({ src, name, alt, color, variant, size = 'md', radius, className, style, children, ...rest }, ref) => {
  const { component, styles, vars, mod, ...domProps } = rest as AvatarProps;
  void component; void styles; void vars; void mod;
  const isLight = useComputedColorScheme('dark') === 'light';
  const appIcon = useGlobalStore((state) =>
    isLight ? (state.settings.app.iconLight ?? state.settings.app.icon) : state.settings.app.icon,
  );

  const resolvedSrc = src ?? (name ? null : appIcon);
  const sizeClass = typeof size === 'number' ? '' : sizeClasses[size as string] ?? sizeClasses.md;

  return (
    <ReuiAvatar
      ref={ref as React.Ref<HTMLDivElement>}
      className={cn(sizeClass, color === 'initials' ? 'bg-muted text-muted-foreground' : color ? colorVariantClasses(color, variant ?? 'light') : '', className)}
      style={{
        borderRadius: radius !== undefined ? radiusCss(radius) : undefined,
        ...(typeof size === 'number' ? { width: size, height: size } : {}),
        ...style,
      }}
      {...(domProps as object)}
    >
      {resolvedSrc ? <AvatarImage src={resolvedSrc} alt={alt ?? name ?? ''} /> : null}
      <AvatarFallback>{children ?? (name ? initialsOf(name) : null)}</AvatarFallback>
    </ReuiAvatar>
  );
});

const AvatarGroup = forwardRef<HTMLDivElement, ComponentPropsWithoutRef<'div'>>(({ className, children, ...rest }, ref) => (
  <div ref={ref} className={cn('flex -space-x-2 [&>*]:ring-2 [&>*]:ring-background', className)} {...rest}>
    {children}
  </div>
));

export { AvatarGroup };

export default makeComponentHookable(Avatar);
