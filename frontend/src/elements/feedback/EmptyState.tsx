import { ReactNode } from 'react';
import { makeComponentHookable } from 'shared';
import Icon, { type IconLike } from '@/elements/data-display/Icon.tsx';
import ThemeIcon from '@/elements/data-display/ThemeIcon.tsx';
import Paper from '@/elements/layout/Paper.tsx';
import Text from '@/elements/typography/Text.tsx';
import Title from '@/elements/typography/Title.tsx';

export interface EmptyStateProps {
  icon: IconLike;
  title: string;
  description: ReactNode;
  flush?: boolean;
  children?: ReactNode;
}

/* Apple empty state: a quiet glyph on a soft circle, a headline and a
 * secondary subhead — mirrors SF Symbol placeholder views in HIG. */
function EmptyState({ icon, title, description, flush = false, children }: EmptyStateProps) {
  const content = (
    <>
      <ThemeIcon
        size={64}
        radius='xl'
        mb='md'
        style={{
          backgroundColor: 'var(--apple-fill)',
          color: 'var(--apple-text-secondary)',
        }}
      >
        <Icon icon={icon} style={{ fontSize: '1.5rem' }} />
      </ThemeIcon>
      <Title order={4} mb={6} style={{ letterSpacing: '-0.014em' }}>
        {title}
      </Title>
      <Text c='dimmed' size='sm' maw={420} mb='md' style={{ lineHeight: 1.5 }}>
        {description}
      </Text>
      {children}
    </>
  );

  return flush ? (
    <div
      className='flex flex-col items-center'
      style={{ textAlign: 'center', paddingBlock: 'var(--mantine-spacing-xl)' }}
    >
      {content}
    </div>
  ) : (
    <Paper p='xl' radius='lg' style={{ textAlign: 'center' }} className='flex flex-col items-center'>
      {content}
    </Paper>
  );
}

export default makeComponentHookable(EmptyState);
