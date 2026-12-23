import { ComponentPropsWithoutRef, forwardRef } from 'react';
import { makeComponentHookable } from 'shared';
import { MantineSpacing, SpacingProps, spacingCss, spacingStyle } from '@/lib/styleProps.ts';

export interface ListItemProps extends Omit<ComponentPropsWithoutRef<'li'>, 'value'> {
  icon?: React.ReactNode;
  value?: React.ReactNode;
}

const ListItem = forwardRef<HTMLLIElement, ListItemProps>(({ icon, value, className, style, children, ...rest }, ref) => {
  return (
    <li ref={ref} className={className} style={style} {...rest}>
      <div className='flex items-start gap-2'>
        {icon}
        <span>{children ?? value}</span>
      </div>
    </li>
  );
});

export interface ListProps extends SpacingProps, Omit<ComponentPropsWithoutRef<'ul'>, keyof SpacingProps> {
  size?: MantineSpacing;
  spacing?: MantineSpacing;
  icon?: React.ReactNode;
  center?: boolean;
  withPadding?: boolean;
}

const List = makeComponentHookable(
  forwardRef<HTMLUListElement, ListProps>(({ size, spacing, icon, center, withPadding, style, children, ...rest }, ref) => {
    const { m, mx, my, mt, mr, mb, ml, p, px, py, pt, pr, pb, pl, gap, rowGap, columnGap, h: _h, w: _w, miw: _miw, maw: _maw, mih: _mih, mah: _mah, ...domProps } = rest;
    void size; void icon; void center; void withPadding;
    return (
      <ul
        ref={ref}
        className='flex flex-col'
        style={{
          gap: spacingCss(spacing ?? gap),
          ...spacingStyle({ m, mx, my, mt, mr, mb, ml, p, px, py, pt, pr, pb, pl, rowGap, columnGap , h: _h, w: _w, miw: _miw, maw: _maw, mih: _mih, mah: _mah}),
          ...style,
        }}
        {...domProps}
      >
        {children}
      </ul>
    );
  }),
  {
    Item: makeComponentHookable(ListItem),
  },
);

export default List;
