import { ReactNode, useEffect, useMemo, useRef } from 'react';
import { ComboboxData, ComboboxItem, ComboboxRenderOption, OptionsFilter, defaultOptionsFilter, getParsedComboboxData, isOptionsGroup } from '@/lib/combobox.ts';
import Spinner from '@/elements/feedback/Spinner.tsx';

export interface InfiniteScroll {
  hasMore: boolean;
  loadingMore: boolean;
  onLoadMore: () => void;
}

export const LOAD_MORE_VALUE = '__infinite_scroll_load_more__';

export function LoadMoreOption({ loadingMore, onLoadMore }: Omit<InfiniteScroll, 'hasMore'>) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element || loadingMore) return;

    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) onLoadMore();
    });
    observer.observe(element);

    return () => observer.disconnect();
  }, [loadingMore, onLoadMore]);

  return (
    <div ref={ref} className='select-load-more flex w-full justify-center py-1'>
      <Spinner size={16} />
    </div>
  );
}

type ParsedOptions = ReturnType<typeof getParsedComboboxData>;

function dedupeOptions(data: ParsedOptions): ParsedOptions {
  const seen = new Set<unknown>();
  const keep = (item: { value: unknown }) => {
    if (seen.has(item.value)) return false;
    seen.add(item.value);
    return true;
  };

  return data
    .map((item) => (isOptionsGroup(item) ? { ...item, items: item.items.filter(keep) } : item))
    .filter((item) => (isOptionsGroup(item) ? item.items.length > 0 : keep(item)));
}

export function useInfiniteScrollOptions<Item extends ComboboxItem = ComboboxItem>({
  infiniteScroll,
  data,
  filter,
  renderOption,
}: {
  infiniteScroll?: InfiniteScroll;
  data?: ComboboxData;
  filter?: OptionsFilter;
  renderOption?: ComboboxRenderOption<Item>;
}): { data?: ComboboxData; filter?: OptionsFilter; renderOption?: ComboboxRenderOption<Item> } {
  const parsedData = useMemo(
    () => (infiniteScroll ? (dedupeOptions(getParsedComboboxData(data)) as ComboboxData) : data),
    [data, infiniteScroll],
  );

  if (!infiniteScroll) return { data, filter, renderOption };

  const { hasMore, loadingMore, onLoadMore } = infiniteScroll;

  return {
    data: parsedData,
    filter: ((input: Parameters<OptionsFilter>[0]) => {
      const filtered = (filter ?? defaultOptionsFilter)(input);
      if (!hasMore) return filtered;

      return [
        ...filtered,
        {
          value: LOAD_MORE_VALUE,
          label: '',
          disabled: true,
        },
      ];
    }) as OptionsFilter,
    renderOption: ((input: Parameters<ComboboxRenderOption<Item>>[0]) => {
      if (input.option.value === LOAD_MORE_VALUE) {
        return <LoadMoreOption loadingMore={loadingMore} onLoadMore={onLoadMore} />;
      }
      return renderOption ? renderOption(input) : (input.option.label as ReactNode);
    }) as ComboboxRenderOption<Item>,
  };
}
