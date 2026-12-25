import type { ReactNode } from 'react';
import { Box, Group, Title } from '@mantine/core';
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
    <Card radius='lg' p={0} className={className}>
      <Group
        id='title-card-header'
        className={classNames(titleClassName)}
        style={{ borderBottom: '0.5px solid var(--apple-separator)' }}
        gap='sm'
        px='md'
        py='sm'
      >
        {leftSection}
        {icon && (
          <Box
            id='title-card-icon'
            className={classNames(iconClassName)}
            style={{
              width: 28,
              height: 28,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: 8,
              backgroundColor: 'var(--apple-fill)',
              color: 'var(--apple-text-secondary)',
              fontSize: '0.875rem',
            }}
          >
            <Icon icon={icon} />
          </Box>
        )}
        <Title order={5} fw={590} className='tracking-[-0.01em]!'>
          {title}
        </Title>
        {rightSection}
      </Group>
      <div className={classNames('p-4 h-full', wrapperClassName)}>{children}</div>
    </Card>
  );
}

export default makeComponentHookable(TitleCard);
