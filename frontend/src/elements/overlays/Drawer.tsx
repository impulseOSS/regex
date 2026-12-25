import { DrawerProps, Drawer as MantineDrawer } from '@mantine/core';
import { forwardRef } from 'react';
import { makeComponentHookable } from 'shared';

/* Apple sheet presentation: dimmed, softly blurred backdrop and large
 * continuous corners on the exposed edge. */
const Drawer = forwardRef<HTMLDivElement, DrawerProps>(({ children, className, ...rest }, ref) => {
  return (
    <MantineDrawer
      overlayProps={{
        backgroundOpacity: 0.4,
        blur: 8,
      }}
      removeScrollProps={{ removeScrollBar: false }}
      radius='xl'
      ref={ref}
      className={className}
      {...rest}
    >
      {children}
    </MantineDrawer>
  );
});

export default makeComponentHookable(Drawer);
