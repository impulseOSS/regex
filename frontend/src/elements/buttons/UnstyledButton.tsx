import { ComponentPropsWithoutRef, CSSProperties, forwardRef } from 'react';
import { makeComponentHookable } from 'shared';
import { mantineColorCss } from '@/lib/styleProps.ts';

export interface UnstyledButtonProps extends Omit<ComponentPropsWithoutRef<'button'>, 'type'> {
  component?: React.ElementType;
  type?: 'button' | 'submit' | 'reset';
  c?: string;
  color?: string;
  styles?: Record<string, React.CSSProperties>;
  vars?: Record<string, string>;
  mod?: React.CSSProperties | React.CSSProperties[];
}

const UnstyledButton = forwardRef<HTMLButtonElement, UnstyledButtonProps>(({ component, styles, vars, mod, c, color, style, children, ...rest }, ref) => {
  void styles; void vars; void mod;
  const resolved = c ?? color;
  const mergedStyle: CSSProperties = {
    color: resolved ? (resolved === 'dimmed' ? 'var(--muted-foreground)' : mantineColorCss(resolved)) : undefined,
    ...style,
  };
  if (component && component !== 'button') {
    const Tag = component as React.ElementType;
    return <Tag ref={ref} style={mergedStyle} {...rest}>{children}</Tag>;
  }
  return <button ref={ref} type={rest.type ?? 'button'} style={mergedStyle} {...rest}>{children}</button>;
});

export default makeComponentHookable(UnstyledButton);
