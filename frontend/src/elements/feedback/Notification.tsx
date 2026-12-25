import { Notification as MantineNotification, NotificationProps } from '@mantine/core';
import { forwardRef } from 'react';
import { makeComponentHookable } from 'shared';

/* Apple notification banner: frosted material, generous corners
 * (material and radius come from the theme's Notification extension). */
const Notification = forwardRef<HTMLDivElement, NotificationProps>(({ className, ...rest }, ref) => {
  return <MantineNotification ref={ref} className={className} radius='lg' withCloseButton={false} {...rest} />;
});

export default makeComponentHookable(Notification);
