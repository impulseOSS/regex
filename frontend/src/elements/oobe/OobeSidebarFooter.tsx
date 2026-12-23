import Progress from '@/elements/feedback/Progress.tsx';
import Group from '@/elements/layout/Group.tsx';
import Text from '@/elements/typography/Text.tsx';
import { useTranslations } from '@/providers/TranslationProvider.tsx';

interface Props {
  complete: number;
  total: number;
}

export default function OobeSidebarFooter({ complete, total }: Props) {
  const { t } = useTranslations();

  const pct = Math.trunc((complete / total) * 100);

  return (
    <div className='border border-border rounded-lg mt-auto p-2 justify-between items-center min-h-fit'>
      <Progress value={pct} color='blue' hourglass={false} withLabel={false} radius='xl' mb={6} />
      <Group justify='space-between'>
        <Text size='sm'>{t('pages.oobe.sidebar.progress', { complete, total })}</Text>
        <Text size='sm'>{pct}%</Text>
      </Group>
    </div>
  );
}
