import { CSSProperties, ComponentPropsWithoutRef, forwardRef } from 'react';
import { makeComponentHookable } from 'shared';
import { MantineSpacing, SpacingProps, spacingStyle } from '@/lib/styleProps.ts';

export interface BoxProps extends SpacingProps, Omit<ComponentPropsWithoutRef<'div'>, keyof SpacingProps | 'color'> {
  mod?: CSSProperties | CSSProperties[];
  w?: MantineSpacing | string;
  h?: MantineSpacing | string;
  miw?: MantineSpacing | string;
  mah?: MantineSpacing | string;
  mih?: MantineSpacing | string;
  maw?: MantineSpacing | string;
  pos?: string;
  top?: MantineSpacing | string;
  right?: MantineSpacing | string;
  bottom?: MantineSpacing | string;
  left?: MantineSpacing | string;
  inset?: MantineSpacing | string;
  c?: string;
  bg?: string;
  opacity?: number;
  display?: string;
  fw?: string | number;
  fz?: string | number;
  lh?: string | number;
  ta?: string;
}

const Box = forwardRef<HTMLDivElement, BoxProps>(
  ({ mod, w, h, miw, mah, mih, maw, pos, top, right, bottom, left, inset, c, bg, style, ...rest }, ref) => {
    const { m, mx, my, mt, mr, mb, ml, p, px, py, pt, pr, pb, pl, gap, rowGap, columnGap, h: _h, w: _w, miw: _miw, maw: _maw, mih: _mih, mah: _mah, ...domProps } = rest as BoxProps;
    const extraStyle: CSSProperties = {
      width: w as string | undefined,
      height: h as string | undefined,
      minWidth: miw as string | undefined,
      maxHeight: mah as string | undefined,
      minHeight: mih as string | undefined,
      maxWidth: maw as string | undefined,
      position: pos as CSSProperties['position'],
      top: top as string | undefined,
      right: right as string | undefined,
      bottom: bottom as string | undefined,
      left: left as string | undefined,
      inset: inset as string | undefined,
      color: c === 'dimmed' ? 'var(--muted-foreground)' : c,
      backgroundColor: bg === 'dimmed' ? 'var(--muted)' : bg,
    };
    const modStyles = Array.isArray(mod) ? Object.assign({}, ...mod) : mod;
    return (
      <div
        ref={ref}
        style={{ ...spacingStyle({ m, mx, my, mt, mr, mb, ml, p, px, py, pt, pr, pb, pl, gap, rowGap, columnGap , h: _h, w: _w, miw: _miw, maw: _maw, mih: _mih, mah: _mah}), ...extraStyle, ...modStyles, ...style }}
        {...domProps}
      />
    );
  },
);

export default makeComponentHookable(Box);
