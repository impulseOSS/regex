import { forwardRef, useEffect, useMemo, useRef, useState } from 'react';
import { makeComponentHookable } from 'shared';
import { ComboboxItem, ComboboxRenderOption, OptionsFilter, parseComboboxData } from '@/lib/combobox.ts';
import Spinner from '@/elements/feedback/Spinner.tsx';
import { SingleCombobox, type SingleComboboxProps } from '@/elements/input/Combobox.tsx';
import { InfiniteScroll, useInfiniteScrollOptions } from '@/elements/input/infiniteScrollOptions.tsx';
import { useTranslations } from '@/providers/TranslationProvider.tsx';

const passthroughFilter: OptionsFilter = ({ options }) => options;

export interface SelectProps extends Omit<SingleComboboxProps, 'filter' | 'renderOption'> {
  infiniteScroll?: InfiniteScroll;
  filter?: OptionsFilter;
  renderOption?: ComboboxRenderOption;
}

const Select = forwardRef<HTMLInputElement, SelectProps>(
  (
    {
      className,
      allowDeselect = false,
      data,
      value,
      onChange,
      searchValue,
      onSearchChange,
      nothingFoundMessage,
      infiniteScroll,
      filter,
      renderOption,
      ...rest
    },
    ref,
  ) => {
    const { t } = useTranslations();
    const infiniteOptions = useInfiniteScrollOptions({
      infiniteScroll,
      data,
      filter: filter ?? (onSearchChange ? passthroughFilter : undefined),
      renderOption,
    });

    const lastSelected = useRef<ComboboxItem | null>(null);
    const parsedItems = useMemo(
      () => parseComboboxData(data).flatMap((group) => group.items),
      [data],
    );

    const [displaySearch, setDisplaySearch] = useState(searchValue ?? '');
    const lastForwardedSearch = useRef(searchValue);

    useEffect(() => {
      if (searchValue !== undefined && searchValue !== lastForwardedSearch.current) {
        lastForwardedSearch.current = searchValue;
        setDisplaySearch(searchValue);
      }
    }, [searchValue]);

    const getSelectedLabel = () => {
      const selectedValue = value !== undefined ? value : lastSelected.current?.value;
      if (selectedValue == null) return null;

      return (
        parsedItems.find((item) => item.value === selectedValue)?.label ??
        (lastSelected.current?.value === selectedValue ? lastSelected.current.label : null)
      );
    };

    const searchProps: Pick<SingleComboboxProps, 'searchValue' | 'onSearchChange'> = onSearchChange
      ? {
          searchValue: displaySearch,
          onSearchChange: (search) => {
            setDisplaySearch(search);

            const forwarded = search === getSelectedLabel() ? '' : search;
            lastForwardedSearch.current = forwarded;
            onSearchChange(forwarded);
          },
        }
      : { searchValue };

    return (
      <SingleCombobox
        ref={ref}
        className={className}
        allowDeselect={allowDeselect}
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
        value={value}
        onChange={(v, option) => {
          lastSelected.current = option;
          onChange?.(v, option);
        }}
        {...searchProps}
        {...rest}
      />
    );
  },
);

export default makeComponentHookable(Select);
