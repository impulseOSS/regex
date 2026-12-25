import { BadgeProps, Badge as MantineBadge } from '@mantine/core';
import classNames from 'classnames';
import { forwardRef } from 'react';
import { makeComponentHookable } from 'shared';
import Spinner from '@/elements/feedback/Spinner.tsx';

/* Apple badge: tinted capsule, semibold label (HIG: badges). */
const Badge = forwardRef<HTMLDivElement, BadgeProps & { loading?: boolean }>(
  ({ className, loading, color, leftSection, ...rest }, ref) => {
    return (
      <MantineBadge
        ref={ref}
        className={classNames(className, 'font-[590]! tracking-[0.01em]!')}
        color={loading ? 'gray' : color}
        leftSection={loading ? <Spinner size={10} /> : leftSection}
        aria-busy={loading || undefined}
        {...rest}
      />
    );
  },
);

export default makeComponentHookable(Badge);
