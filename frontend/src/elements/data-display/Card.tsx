import {
  Card as MantineCard,
  CardProps as MantineCardProps,
  MantineColor,
  MantineSpacing,
  Progress,
} from '@mantine/core';
import classNames from 'classnames';
import { ComponentProps, forwardRef } from 'react';
import { makeComponentHookable } from 'shared';
import { usagePercent } from '@/lib/format/usage.ts';

export interface CardProps extends MantineCardProps {
  hoverable?: boolean;
  leftStripeClassName?: string;
  progress?: number | null;
  total?: number | null;
  progressColor?: MantineColor;
  progressMargin?: MantineSpacing;
}

/* Apple card: an elevated grouped-background surface — hairline border,
 * soft diffuse shadow, continuous corners (HIG: materials, dark mode). */
const Card = forwardRef<HTMLDivElement, CardProps & ComponentProps<'div'>>(
  (
    {
      className,
      pl,
      hoverable = false,
      leftStripeClassName,
      progress,
      total,
      progressColor,
      progressMargin = 'md',
      children,
      ...rest
    },
    ref,
  ) => {
    const percent = usagePercent(progress, total);

    return (
      <MantineCard
        ref={ref}
        className={classNames(
          'relative',
          'bg-(--apple-bg-elevated)! border-[0.5px]! border-(--apple-hairline)! shadow-(--apple-shadow-sm)',
          className,
          hoverable &&
            'transition-[background-color,box-shadow,transform]! duration-200 ease-(--apple-ease) hover:bg-(--apple-bg-elevated-2)! hover:shadow-(--apple-shadow-md) cursor-pointer active:scale-[0.995]',
        )}
        pl={typeof pl === 'number' && leftStripeClassName ? pl + 4 : leftStripeClassName ? 20 : pl}
        radius='lg'
        {...rest}
      >
        {leftStripeClassName && (
          <div className={classNames('absolute left-0 top-0 h-full w-1 mr-1 rounded-l-2xl', leftStripeClassName)} />
        )}
        {children}
        {percent !== null && (
          <MantineCard.Section mt={progressMargin}>
            <Progress value={percent} color={progressColor} size='sm' radius='xl' transitionDuration={400} />
          </MantineCard.Section>
        )}
      </MantineCard>
    );
  },
);

export default makeComponentHookable(Card);
