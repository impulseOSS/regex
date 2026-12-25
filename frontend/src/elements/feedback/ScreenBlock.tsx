import { Title } from '@mantine/core';
import { Children, ReactNode } from 'react';
import { makeComponentHookable } from 'shared';
import Card from '@/elements/data-display/Card.tsx';

function ScreenBlock({ title, content, children }: { title: string; content: string; children?: ReactNode }) {
  return (
    <div className='flex items-center justify-center lg:mt-10 mt-4'>
      <Card className='w-full max-w-md text-center' padding='xl'>
        <Title order={3} className='tracking-[-0.014em]!'>
          {title}
        </Title>
        <div className='text-sm text-(--mantine-color-dimmed) mt-2'>{content}</div>
        {Children.toArray(children).length > 0 && (
          <div className='flex flex-row flex-wrap items-center justify-center gap-3 mt-4'>{children}</div>
        )}
      </Card>
    </div>
  );
}

export default makeComponentHookable(ScreenBlock);
