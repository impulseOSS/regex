import type { ReactNode } from 'react';
import Box from '@/elements/layout/Box.tsx';
import Group from '@/elements/layout/Group.tsx';
import Title from '@/elements/typography/Title.tsx';
import classNames from 'classnames';
import { makeComponentHookable } from 'shared';
import Card from '@/elements/data-display/Card.tsx';
import Icon, { type IconLike } from '@/elements/data-display/Icon.tsx';

export interface TitleCardProps {
  title: string;
  icon?: IconLike;
  children: React.ReactNode;
  className?: string;
  titleClassName?: string;
  wrapperClassName?: string;
  iconClassName?: string;
  leftSection?: ReactNode;
  rightSection?: ReactNode;
}

function TitleCard({
  title,
  icon,
  children,
  className,
  titleClassName,
  iconClassName,
  wrapperClassName,
  leftSection,
  rightSection,
}: TitleCardProps) {
  return (
    <Card withBorder radius='md' p={0} className={className}>
      <Group
        id='title-card-header'
        className={classNames('bg-secondary light:bg-neutral-100', titleClassName)}
        style={{ borderBottom: '1px solid var(--border)' }}
        gap='sm'
        px='md'
        py='sm'
      >
        {leftSection}
        {icon && (
          <Box
            id='title-card-icon'
            className={classNames(
              'bg-muted light:bg-neutral-200',
              iconClassName,
            )}
            style={{
              width: 28,
              height: 28,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: 6,
            }}
          >
            <Icon icon={icon} />
          </Box>
        )}
        <Title order={5} fw={600}>
          {title}
        </Title>
        {rightSection}
      </Group>
      <div className={classNames('p-4 h-full', wrapperClassName)}>{children}</div>
    </Card>
  );
}

export default makeComponentHookable(TitleCard);
