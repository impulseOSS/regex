import { forwardRef } from 'react';
import { makeComponentHookable } from 'shared';
import Spinner from '@/elements/feedback/Spinner.tsx';
import { MultiCombobox, type MultiComboboxProps } from '@/elements/input/Combobox.tsx';
import { InfiniteScroll, useInfiniteScrollOptions } from '@/elements/input/infiniteScrollOptions.tsx';
import { useTranslations } from '@/providers/TranslationProvider.tsx';
import type { OptionsFilter } from '@/lib/combobox.ts';

const passthroughFilter: OptionsFilter = ({ options }) => options;

export interface MultiSelectProps extends Omit<MultiComboboxProps, 'filter' | 'renderOption'> {
  infiniteScroll?: InfiniteScroll;
  filter?: OptionsFilter;
  renderOption?: MultiComboboxProps['renderOption'];
}

const MultiSelect = forwardRef<HTMLInputElement, MultiSelectProps>(
  ({ className, nothingFoundMessage, infiniteScroll, data, filter, renderOption, ...rest }, ref) => {
    const { t } = useTranslations();
    const infiniteOptions = useInfiniteScrollOptions({
      infiniteScroll,
      data,
      filter: filter ?? (rest.onSearchChange ? passthroughFilter : undefined),
      renderOption,
    });

    return (
      <MultiCombobox
        ref={ref}
        className={className}
        nothingFoundMessage={
          rest.loading ? (
            <div className='flex justify-center'>
              <Spinner size={16} />
            </div>
          ) : (
            (nothingFoundMessage ?? t('elements.selectInput.noResults', {}))
          )
        }
        data={infiniteOptions.data}
        filter={infiniteOptions.filter}
        renderOption={infiniteOptions.renderOption}
        {...rest}
      />
    );
  },
);

export default makeComponentHookable(MultiSelect);
