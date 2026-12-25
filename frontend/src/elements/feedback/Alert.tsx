import { AlertProps, Alert as MantineAlert } from '@mantine/core';
import { deepmerge } from 'deepmerge-ts';
import { forwardRef } from 'react';
import { makeComponentHookable } from 'shared';
import Icon, { type IconLike } from '@/elements/data-display/Icon.tsx';

/* Apple banner-style alert: soft tinted surface, continuous corners
 * (shape and tint come from the theme's Alert extension). */
const Alert = forwardRef<HTMLDivElement, Omit<AlertProps, 'icon'> & { icon?: IconLike }>(
  ({ className, styles, icon, ...rest }, ref) => {
    return (
      <MantineAlert
        ref={ref}
        className={className}
        styles={deepmerge(styles, {
          wrapper: { width: '100%' },
          body: { justifyContent: 'center' },
          icon: { alignSelf: 'center', marginTop: 0, marginInlineEnd: '0.75rem' },
          message: { fontSize: 'var(--mantine-font-size-sm)' },
          title: { fontSize: 'var(--mantine-font-size-sm)' },
        })}
        icon={icon && <Icon icon={icon} size='lg' />}
        {...rest}
      />
    );
  },
);

export default makeComponentHookable(Alert);
