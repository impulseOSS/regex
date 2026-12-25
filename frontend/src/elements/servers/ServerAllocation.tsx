import { z } from 'zod';
import CopyOnClick from '@/elements/CopyOnClick.tsx';
import ScrollingText from '@/elements/ScrollingText.tsx';
import RedactedText from '@/elements/typography/RedactedText.tsx';
import { formatAllocation } from '@/lib/domain/server.ts';
import { serverSchema } from '@/lib/schemas/server/server.ts';
import { useTranslations } from '@/providers/TranslationProvider.tsx';

/* Quiet inline address — secondary label text that tints on hover and
 * copies on click, instead of a boxed chip. */
function AllocationChip({ content, children, shrink }: { content: string; children: string; shrink?: boolean }) {
  return (
    <CopyOnClick content={content} className={shrink ? 'shrink-0' : 'min-w-0'}>
      <span
        className={
          'inline-flex max-w-full items-center rounded-md px-2 py-1 -my-1 text-[0.8125rem] text-(--apple-text-secondary) cursor-pointer transition-colors duration-150 ease-(--apple-ease) hover:bg-(--apple-fill) hover:text-(--mantine-color-text)' +
          (shrink ? ' text-nowrap' : ' min-w-0')
        }
      >
        {shrink ? (
          children
        ) : (
          <ScrollingText>
            <RedactedText value={children} />
          </ScrollingText>
        )}
      </span>
    </CopyOnClick>
  );
}

export default function ServerAllocation({ server }: { server: z.infer<typeof serverSchema> }) {
  const { t } = useTranslations();

  if (!server.allocation) {
    return (
      <span className='text-[0.8125rem] text-(--apple-text-secondary) truncate'>
        {t('common.server.noAllocation', {})}
      </span>
    );
  }

  if (server.egg.separatePort) {
    const host = server.allocation.ipAlias ?? server.allocation.ip;
    const port = server.allocation.port.toString();

    return (
      <div className='flex flex-row gap-2 min-w-0'>
        <AllocationChip content={host}>{host}</AllocationChip>
        <AllocationChip content={port} shrink>
          {port}
        </AllocationChip>
      </div>
    );
  }

  const address = formatAllocation(server.allocation);

  return <AllocationChip content={address}>{address}</AllocationChip>;
}
