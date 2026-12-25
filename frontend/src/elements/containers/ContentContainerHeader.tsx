import { faSearch } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { Group, Text, Title, TitleOrder } from '@mantine/core';
import classNames from 'classnames';
import { Dispatch, ReactNode, SetStateAction } from 'react';
import { useTranslations } from '@/providers/TranslationProvider.tsx';
import TextInput from '../input/TextInput.tsx';
import { useNavbarPageHeader } from './useNavbarPageHeader.ts';

export interface ContentContainerHeaderProps {
  title: string;
  subtitle?: string;
  hideTitleComponent?: boolean;
  titleOrder?: TitleOrder;
  search?: string;
  setSearch?: Dispatch<SetStateAction<string>>;
  contentRight?: ReactNode;
  hoistToNavbar?: boolean;
}

/* Apple large-title header (HIG: typography, layout): a bold, tightly
 * tracked title with a quiet footnote underneath, and an iOS-style
 * capsule search field when the page is searchable. */
export default function ContentContainerHeader({
  title,
  subtitle,
  hideTitleComponent,
  titleOrder,
  search,
  setSearch,
  contentRight,
  hoistToNavbar = false,
}: ContentContainerHeaderProps) {
  const { t } = useTranslations();
  const hoisted = useNavbarPageHeader({ title, subtitle }, hoistToNavbar && !hideTitleComponent);

  if (hideTitleComponent) return null;

  const titleBlock = (
    <div className={classNames('min-w-0', { 'hidden lg:block': hoisted })}>
      <Title
        order={titleOrder ?? 1}
        className='tracking-[-0.03em]! leading-[1.05]!'
        style={titleOrder && titleOrder > 2 ? undefined : { fontWeight: 700, fontSize: '2.25rem' }}
      >
        {title}
      </Title>
      {subtitle ? (
        <Text size='sm' c='dimmed' mt={2}>
          {subtitle}
        </Text>
      ) : null}
    </div>
  );

  const searchField = setSearch && (
    <TextInput
      placeholder={t('common.input.search', {})}
      value={search}
      onChange={(e) => setSearch(e.target.value)}
      leftSection={<FontAwesomeIcon icon={faSearch} size='sm' />}
      radius='xl'
      w={250}
      classNames={{ input: 'rounded-full!' }}
    />
  );

  if (setSearch) {
    return (
      <Group justify='space-between' mb='lg' align='end'>
        {titleBlock}
        <Group gap='sm'>
          {searchField}
          {contentRight}
        </Group>
      </Group>
    );
  }

  if (contentRight) {
    return (
      <Group justify='space-between' mb='lg' align='end'>
        {titleBlock}
        <Group gap='sm'>{contentRight}</Group>
      </Group>
    );
  }

  return <div className={classNames('mb-6', { 'hidden lg:block': hoisted })}>{titleBlock}</div>;
}
