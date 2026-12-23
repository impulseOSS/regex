import { ComponentPropsWithoutRef, forwardRef } from 'react';
import { ChevronRight } from 'lucide-react';
import { makeComponentHookable } from 'shared';
import { cn } from '@/lib/utils.ts';
import { SpacingProps, spacingStyle } from '@/lib/styleProps.ts';

export interface BreadcrumbsProps extends SpacingProps, Omit<ComponentPropsWithoutRef<'nav'>, keyof SpacingProps> {
  separator?: React.ReactNode;
  separatorMargin?: string | number;
  styles?: Record<string, React.CSSProperties>;
  vars?: Record<string, string>;
  mod?: React.CSSProperties | React.CSSProperties[];
}

const Breadcrumbs = forwardRef<HTMLDivElement, BreadcrumbsProps>(({ separator, separatorMargin, className, style, children, ...rest }, ref) => {
  const { m, mx, my, mt, mr, mb, ml, p, px, py, pt, pr, pb, pl, gap, rowGap, columnGap, styles, vars, mod, h: _h, w: _w, miw: _miw, maw: _maw, mih: _mih, mah: _mah, ...domProps } = rest as BreadcrumbsProps;
  void styles; void vars; void mod;
  const items = Array.isArray(children) ? children : [children];
  const separatorNode = separator ?? <ChevronRight className='size-3.5 text-muted-foreground' aria-hidden />;
  return (
    <nav ref={ref as React.Ref<HTMLDivElement>} aria-label='Breadcrumb' className={cn(className)} style={{ ...spacingStyle({ m, mx, my, mt, mr, mb, ml, p, px, py, pt, pr, pb, pl, gap, rowGap, columnGap , h: _h, w: _w, miw: _miw, maw: _maw, mih: _mih, mah: _mah}), ...style }} {...domProps}>
      <ol className='flex flex-wrap items-center gap-1'>
        {items.map((child, index) => (
          <li key={index} className='flex items-center gap-1'>
            {index > 0 && (
              <span aria-hidden style={{ marginInline: separatorMargin }}>{separatorNode}</span>
            )}
            {child}
          </li>
        ))}
      </ol>
    </nav>
  );
});

export default makeComponentHookable(Breadcrumbs);
