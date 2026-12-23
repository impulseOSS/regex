import { faCubesStacked } from '@fortawesome/free-solid-svg-icons';
import classNames from 'classnames';
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react';
import { ComponentPropsWithoutRef, forwardRef, ReactNode, useEffect, useRef, useState } from 'react';
import {
  Pagination as ReuiPagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
} from '@/components/ui/pagination.tsx';
import { Table as ReuiTable, TableBody as ReuiTableBody, TableCell, TableHead as ReuiTableHead, TableHeader as ReuiTableHeader, TableRow as ReuiTableRow } from '@/components/ui/table.tsx';
import EmptyState from '@/elements/feedback/EmptyState.tsx';
import ErrorState from '@/elements/feedback/ErrorState.tsx';
import Spinner from '@/elements/feedback/Spinner.tsx';
import Group, { type GroupProps } from '@/elements/layout/Group.tsx';
import Checkbox from '@/elements/input/Checkbox.tsx';
import Select from '@/elements/input/Select.tsx';
import { isOverlayKeyEvent } from '@/lib/dom/overlayFocus.ts';
import { type LazyString, resolveString } from '@/lib/lazy.ts';
import { MantineSpacing, spacingCss } from '@/lib/styleProps.ts';
import { isActiveWindow, matchesShortcut } from '@/plugins/quick-actions/useKeyboardShortcuts.ts';
import { TABLE_PER_PAGE_OPTIONS } from '@/plugins/resource/useTablePerPage.ts';
import { useCurrentWindow } from '@/providers/CurrentWindowProvider.tsx';
import { getTranslations, useTranslations } from '@/providers/TranslationProvider.tsx';

export interface TableHeaderProps {
  name?: LazyString;
  hint?: LazyString;
  content?: ReactNode;
  className?: string;
  rightSection?: ReactNode;
  onClick?: () => void;
}

export const TableHeader = ({ name, hint, content, className, rightSection, onClick }: TableHeaderProps) => {
  if (content !== undefined) {
    return (
      <ReuiTableHead className={classNames('py-2', className)} onClick={onClick}>
        {content}
      </ReuiTableHead>
    );
  }

  const resolvedName = resolveString(name);
  if (!resolvedName) {
    return <ReuiTableHead className={classNames('py-2', className)} />;
  }

  const resolvedHint = resolveString(hint);

  return (
    <ReuiTableHead className={classNames('font-normal! whitespace-nowrap', className)} onClick={onClick}>
      <div className='flex flex-row items-center gap-2'>
        {resolvedHint ? (
          <div className='flex flex-col'>
            <span>{resolvedName}</span>
            <span className='text-xs text-muted-foreground'>{resolvedHint}</span>
          </div>
        ) : (
          <span>{resolvedName}</span>
        )}{' '}
        {rightSection}
      </div>
    </ReuiTableHead>
  );
};

export const TableHead = ({ children }: { children: ReactNode }) => {
  return (
    <ReuiTableHeader>
      <ReuiTableRow>{children}</ReuiTableRow>
    </ReuiTableHeader>
  );
};

export const TableBody = ({ children }: { children: ReactNode }) => {
  return <ReuiTableBody>{children}</ReuiTableBody>;
};

export type TableRowProps = ComponentPropsWithoutRef<'tr'> & { bg?: string };
export type TableCellProps = ComponentPropsWithoutRef<'td'>;

export const TableRow = forwardRef<HTMLTableRowElement, TableRowProps>(({ className, children, onMouseDown, bg, style, ...rest }, ref) => {
  return (
    <ReuiTableRow
      ref={ref}
      className={className}
      style={bg ? { backgroundColor: bg, ...style } : style}
      onMouseDown={(e) => {
        if (e.shiftKey && rest.onClick) e.preventDefault();
        onMouseDown?.(e);
      }}
      {...rest}
    >
      {children}
    </ReuiTableRow>
  );
});

export const TableData = forwardRef<HTMLTableCellElement, TableCellProps>(({ className, children, ...rest }, ref) => {
  return (
    <TableCell ref={ref} className={classNames('whitespace-nowrap', className)} {...rest}>
      {children}
    </TableCell>
  );
});

function paginationRange(current: number, total: number): Array<number | 'ellipsis'> {
  const pages = new Set<number>([1, total]);
  for (const page of [current - 1, current, current + 1]) {
    if (page >= 1 && page <= total) pages.add(page);
  }
  const sorted = [...pages].sort((a, b) => a - b);
  const range: Array<number | 'ellipsis'> = [];
  sorted.forEach((page, index) => {
    if (index > 0 && page - sorted[index - 1] > 1) range.push('ellipsis');
    range.push(page);
  });
  return range;
}

interface PaginationProps<T> {
  data: Pagination<T>;
  onPageSelect: (page: number) => void;
  onPerPageSelect?: (perPage: number) => void;
  error?: string | null;
}

export function Pagination<T>({
  data,
  onPageSelect,
  onPerPageSelect,
  error,
  withShortcuts = true,
  ...props
}: PaginationProps<T> & { withShortcuts?: boolean } & GroupProps) {
  const { t } = useTranslations();

  const { id: windowId } = useCurrentWindow();

  const [pendingPage, setPendingPage] = useState<number | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  const totalPages = data.total === 0 ? 0 : Math.ceil(data.total / data.perPage);
  const currentPage = pendingPage ?? data.page;

  useEffect(() => {
    setPendingPage(null);
  }, [data.page]);

  useEffect(() => {
    if (!error || pendingPage === null) return;

    // hand the page back to the parent too, otherwise selecting the failed page again would not refetch it
    setPendingPage(null);
    onPageSelect(data.page);
  }, [error]);

  const setPage = (page: number) => {
    if (page < 1 || page > totalPages || page === currentPage) {
      return;
    }

    setPendingPage(page);
    onPageSelect(page);
  };

  useEffect(() => {
    if (!withShortcuts || totalPages <= 1) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (!isActiveWindow(windowId)) return;

      const target = event.target as HTMLElement;
      const isInputFocused =
        target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.isContentEditable;

      if (isInputFocused || isOverlayKeyEvent(event, rootRef.current)) return;
      // paginations inside collapsed sections stay mounted
      if (!rootRef.current?.checkVisibility()) return;

      if (matchesShortcut(event, 'table.firstPage')) {
        event.preventDefault();
        setPage(1);
      } else if (matchesShortcut(event, 'table.previousPage')) {
        event.preventDefault();
        setPage(currentPage - 1);
      } else if (matchesShortcut(event, 'table.lastPage')) {
        event.preventDefault();
        setPage(totalPages);
      } else if (matchesShortcut(event, 'table.nextPage')) {
        event.preventDefault();
        setPage(currentPage + 1);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [currentPage, totalPages, withShortcuts, onPageSelect, windowId]);

  const isFirstPage = currentPage === 1;
  const isLastPage = currentPage >= totalPages;

  const rangeStart = (currentPage - 1) * data.perPage + 1;
  const rangeEnd = Math.min(currentPage * data.perPage, data.total);

  const withPerPage = !!onPerPageSelect && data.total > TABLE_PER_PAGE_OPTIONS[0];

  return isFirstPage && isLastPage && !withPerPage ? null : (
    <Group ref={rootRef} justify='space-between' hidden={rangeEnd === 0} {...props}>
      <p className='text-sm leading-5 text-muted-foreground'>
        {t('common.table.pagination.results', {
          start: rangeStart,
          end: rangeEnd,
          total: data.total,
        })}
      </p>
      <Group gap='xs'>
        {withPerPage && (
          <Select
            className='w-32'
            aria-label={t('common.table.pagination.perPageLabel', {})}
            data={TABLE_PER_PAGE_OPTIONS.map((option) => ({
              value: option.toString(),
              label: t('common.table.pagination.perPage', { count: option }),
            }))}
            value={data.perPage.toString()}
            onChange={(value) => value && onPerPageSelect(Number(value))}
          />
        )}
        {totalPages > 1 && (
          <ReuiPagination className='mx-0 w-auto'>
            <PaginationContent>
              <PaginationItem>
                <PaginationLink href='#' aria-label='First page' className={isFirstPage ? 'pointer-events-none opacity-40' : ''} onClick={(e) => {
                  e.preventDefault();
                  setPage(1);
                }}>
                  <ChevronsLeft className='size-4' />
                </PaginationLink>
              </PaginationItem>
              <PaginationItem>
                <PaginationLink href='#' aria-label='Previous page' className={isFirstPage ? 'pointer-events-none opacity-40' : ''} onClick={(e) => {
                  e.preventDefault();
                  setPage(currentPage - 1);
                }}>
                  <ChevronLeft className='size-4' />
                </PaginationLink>
              </PaginationItem>
              {paginationRange(currentPage, totalPages).map((page, index) =>
                page === 'ellipsis' ? (
                  <PaginationItem key={`ellipsis-${index}`}>
                    <PaginationEllipsis />
                  </PaginationItem>
                ) : (
                  <PaginationItem key={page}>
                    <PaginationLink
                      href='#'
                      isActive={page === currentPage}
                      onClick={(e) => {
                        e.preventDefault();
                        setPage(page);
                      }}
                    >
                      {page}
                    </PaginationLink>
                  </PaginationItem>
                ),
              )}
              <PaginationItem>
                <PaginationLink href='#' aria-label='Next page' className={isLastPage ? 'pointer-events-none opacity-40' : ''} onClick={(e) => {
                  e.preventDefault();
                  setPage(currentPage + 1);
                }}>
                  <ChevronRight className='size-4' />
                </PaginationLink>
              </PaginationItem>
              <PaginationItem>
                <PaginationLink href='#' aria-label='Last page' className={isLastPage ? 'pointer-events-none opacity-40' : ''} onClick={(e) => {
                  e.preventDefault();
                  setPage(totalPages);
                }}>
                  <ChevronsRight className='size-4' />
                </PaginationLink>
              </PaginationItem>
            </PaginationContent>
          </ReuiPagination>
        )}
      </Group>
    </Group>
  );
}

export const NoItems = () => {
  const { t } = useTranslations();

  return (
    <EmptyState
      flush
      icon={faCubesStacked}
      title={t('common.table.empty.title', {})}
      description={t('common.table.empty.description', {})}
    />
  );
};

export interface TableProps {
  columns: (LazyString | TableHeaderProps)[];
  loading?: boolean;
  error?: string | null;
  pagination?: Pagination<unknown>;
  onPageSelect?: (page: number) => void;
  onPerPageSelect?: (perPage: number) => void;
  allowSelect?: boolean;
  flush?: boolean;
  empty?: ReactNode;
  verticalSpacing?: MantineSpacing;
  children: ReactNode;
}

export default function Table({
  columns,
  loading,
  error,
  pagination,
  onPageSelect,
  onPerPageSelect,
  allowSelect = true,
  flush = false,
  empty,
  verticalSpacing,
  children,
}: TableProps) {
  return (
    <div
      className={flush ? undefined : 'overflow-hidden rounded-md border border-border bg-card'}
      style={verticalSpacing ? ({ ['--table-vspace' as string]: spacingCss(verticalSpacing) } as React.CSSProperties) : undefined}
    >
      {!error && pagination && onPageSelect && pagination.total > pagination.perPage && (
        <Pagination
          data={pagination}
          m='xs'
          onPageSelect={onPageSelect}
          onPerPageSelect={onPerPageSelect}
          withShortcuts={false}
        />
      )}

      <div className='overflow-x-auto'>
        <div className='relative' style={loading ? { minHeight: '10rem' } : undefined}>
          <ReuiTable
            className={classNames(
              allowSelect ? undefined : 'select-none',
              loading && 'pointer-events-none opacity-50 transition-opacity',
              verticalSpacing && '[&_td]:py-[var(--table-vspace)]',
              '[&_thead]:sticky [&_thead]:top-0 [&_thead]:z-10 [&_thead]:bg-card',
            )}
          >
            <TableHead>
              {columns.map((column, index) => (
                <TableHeader key={`column-${index}`} {...(typeof column === 'object' ? column : { name: column })} />
              ))}
            </TableHead>
            <ReuiTableBody>{!error && !(pagination?.total === 0 && !loading) && children}</ReuiTableBody>
          </ReuiTable>

          {loading && (
            <div className='pointer-events-none absolute inset-0 z-20 flex items-center justify-center'>
              <Spinner />
            </div>
          )}
        </div>
      </div>

      {error ? (
        <div className='p-2.5'>
          <ErrorState error={error} />
        </div>
      ) : (
        pagination?.total === 0 && !loading && <div className='p-2.5'>{empty ?? <NoItems />}</div>
      )}

      {!error && pagination && onPageSelect && (
        <Pagination data={pagination} m='xs' onPageSelect={onPageSelect} onPerPageSelect={onPerPageSelect} />
      )}
    </div>
  );
}

interface TableSelectionHeaderProps {
  checked: boolean;
  indeterminate: boolean;
  onChange: (checked: boolean) => void;
}

export const tableSelectionHeader = ({
  checked,
  indeterminate,
  onChange,
}: TableSelectionHeaderProps): TableHeaderProps => {
  const { t } = getTranslations();

  return {
    className: 'pl-4 w-10 text-center',
    content: (
      <Checkbox
        checked={checked}
        indeterminate={indeterminate}
        onChange={(e) => onChange(e.target.checked)}
        aria-label={t('common.button.selectAll', {})}
        classNames={{ input: 'cursor-pointer!' }}
      />
    ),
  };
};

interface TableSelectionCellProps {
  id: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean, range: boolean) => void;
}

export const TableSelectionCell = ({ id, checked, disabled, onChange }: TableSelectionCellProps) => {
  const { t } = useTranslations();

  return (
    <TableData
      className='pl-4 relative cursor-pointer w-10 text-center'
      onMouseDown={(e) => {
        if (e.shiftKey) e.preventDefault();
      }}
      onClick={(e) => {
        e.stopPropagation();
        if (!disabled) onChange(!checked, e.shiftKey);
      }}
    >
      <Checkbox
        id={id}
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked, 'shiftKey' in e.nativeEvent && !!e.nativeEvent.shiftKey)}
        onClick={(e) => e.stopPropagation()}
        aria-label={t('common.table.selectRow', {})}
        classNames={{ input: 'cursor-pointer!' }}
      />
    </TableData>
  );
};

/** Compound table-parts alias matching the old `Table.Thead` etc. shape. */
export const TableParts = {
  Thead: TableHead,
  Tbody: TableBody,
  Tr: TableRow,
  Td: TableData,
};
