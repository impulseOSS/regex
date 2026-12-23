import { ComponentPropsWithoutRef, forwardRef } from 'react';
import { makeComponentHookable } from 'shared';
import { cn } from '@/lib/utils.ts';
import { mantineColorCss, spacingCss, type MantineSpacing } from '@/lib/styleProps.ts';

export interface CodeProps extends Omit<ComponentPropsWithoutRef<'code'>, 'color'> {
  block?: boolean;
  color?: string;
  c?: string;
  w?: MantineSpacing | string;
  styles?: Record<string, React.CSSProperties>;
  vars?: Record<string, string>;
  mod?: React.CSSProperties | React.CSSProperties[];
}

const Code = forwardRef<HTMLElement, CodeProps>(({ block, color, c, w, styles, vars, mod, className, style, children, ...rest }, ref) => {
  void styles; void vars; void mod;
  const codeStyle: React.CSSProperties = { color: (c ?? color) ? mantineColorCss(c ?? color) : undefined, width: spacingCss(w), ...style };
  if (block) {
    return (
      <pre ref={ref as React.Ref<HTMLPreElement>} className={cn('overflow-x-auto rounded-md bg-muted p-3 font-mono text-sm whitespace-pre', className)} style={codeStyle} {...rest}>
        <code>{children}</code>
      </pre>
    );
  }
  return (
    <code ref={ref as React.Ref<HTMLElement>} className={cn('rounded bg-muted px-1 py-0.5 font-mono text-[0.85em] whitespace-nowrap', className)} style={codeStyle} {...rest}>
      {children}
    </code>
  );
});

export default makeComponentHookable(Code);
