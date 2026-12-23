import { Check, ChevronDown, Loader2, X } from 'lucide-react';
import { forwardRef, useEffect, useMemo, useRef, useState } from 'react';
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover.tsx';
import { cn } from '@/lib/utils.ts';
import {
  ComboboxData,
  ComboboxItem,
  ComboboxProps as ComboboxPositionProps,
  ComboboxRenderOption,
  OptionsFilter,
  defaultOptionsFilter,
  parseComboboxData,
} from '@/lib/combobox.ts';
import { radiusCss } from '@/lib/styleProps.ts';
import Spinner from '@/elements/feedback/Spinner.tsx';
import { CommonInputProps, InputWrapper, errorAriaProps, inputSizeClass, useGeneratedId } from './InputWrapper.tsx';

export interface ComboboxCommonProps extends CommonInputProps {
  data?: ComboboxData;
  placeholder?: string;
  disabled?: boolean;
  readOnly?: boolean;
  name?: string;
  searchable?: boolean;
  searchValue?: string;
  onSearchChange?: (search: string) => void;
  clearable?: boolean;
  loading?: boolean;
  nothingFoundMessage?: React.ReactNode;
  maxDropdownHeight?: number | string;
  comboboxProps?: ComboboxPositionProps;
  filter?: OptionsFilter;
  renderOption?: ComboboxRenderOption;
  leftSection?: React.ReactNode;
  rightSection?: React.ReactNode;
  leftSectionWidth?: number | string;
  leftSectionProps?: React.HTMLAttributes<HTMLDivElement>;
  rightSectionWidth?: number | string;
  withCheckIcon?: boolean;
  onDropdownOpen?: () => void;
  onDropdownClose?: () => void;
  dropdownOpened?: boolean;
  onFocus?: React.FocusEventHandler<HTMLInputElement>;
  onBlur?: React.FocusEventHandler<HTMLInputElement>;
  autoComplete?: string;
  autoCorrect?: string;
  autoCapitalize?: string;
  tabIndex?: number;
  form?: string;
  autoFocus?: boolean;
  limit?: number;
  variant?: string;
  defaultDropdownOpened?: boolean;
  selectFirstOptionOnChange?: boolean;
  rightSectionPointerEvents?: 'all' | 'none' | 'auto';
  leftSectionPointerEvents?: 'all' | 'none' | 'auto';
  onKeyDown?: React.KeyboardEventHandler<HTMLInputElement>;
  inputWrapperOrder?: string[];
}

function useComboboxOpen(externalOpened: boolean | undefined, onOpen?: () => void, onClose?: () => void, defaultOpened = false) {
  const [internalOpen, setInternalOpen] = useState(defaultOpened);
  const open = externalOpened ?? internalOpen;
  const setOpen = (next: boolean) => {
    if (externalOpened === undefined) setInternalOpen(next);
    if (next) onOpen?.();
    else onClose?.();
  };
  return { open, setOpen };
}

function popoverPlacement(comboboxProps?: ComboboxPositionProps) {
  const position = typeof comboboxProps?.position === 'string' ? comboboxProps.position : 'bottom-start';
  const [sidePart, alignPart] = position.split('-');
  const side = (['top', 'bottom', 'left', 'right'].includes(sidePart) ? sidePart : 'bottom') as 'top' | 'bottom' | 'left' | 'right';
  const align = (alignPart === 'end' ? 'end' : alignPart === 'center' ? 'center' : 'start') as 'start' | 'center' | 'end';
  return { side, align };
}

interface FlatEntry {
  item: ComboboxItem;
  group?: string;
}

function flattenGroups(groups: ReturnType<typeof parseComboboxData>): FlatEntry[] {
  const entries: FlatEntry[] = [];
  for (const group of groups) {
    for (const item of group.items) entries.push({ item, group: group.group });
  }
  return entries;
}

function applyLimit(groups: ReturnType<typeof parseComboboxData>, limit?: number): ReturnType<typeof parseComboboxData> {
  if (limit === undefined || limit <= 0) return groups;
  let remaining = limit;
  const result: ReturnType<typeof parseComboboxData> = [];
  for (const group of groups) {
    if (remaining <= 0) break;
    const items = group.items.slice(0, remaining);
    if (items.length) result.push({ ...group, items });
    remaining -= items.length;
  }
  return result;
}

function filterData(
  data: ComboboxData | undefined,
  filter: OptionsFilter | undefined,
  externalSearch: boolean,
  search: string,
  limit?: number,
): ReturnType<typeof parseComboboxData> {
  if (!data) return [];
  if (filter) return applyLimit(parseComboboxData(filter({ options: data, search })), limit);
  if (externalSearch) return applyLimit(parseComboboxData(data), limit);
  return parseComboboxData(defaultOptionsFilter({ options: data, search: search ?? '' }));
}

function OptionsList({
  groups,
  activeValue,
  checkedValues,
  renderOption,
  nothingFoundMessage,
  loading,
  maxDropdownHeight,
  withCheckIcon = true,
  onSelect,
  onHover,
  listRef,
}: {
  groups: ReturnType<typeof parseComboboxData>;
  activeValue: string | null;
  checkedValues: Set<string>;
  renderOption?: ComboboxRenderOption;
  nothingFoundMessage?: React.ReactNode;
  loading?: boolean;
  maxDropdownHeight?: number | string;
  withCheckIcon?: boolean;
  onSelect: (item: ComboboxItem) => void;
  onHover: (value: string) => void;
  listRef: React.RefObject<HTMLDivElement | null>;
}) {
  const flat = flattenGroups(groups);
  if (loading && flat.length === 0) {
    return (
      <div className='flex justify-center py-3'>
        <Spinner size={16} />
      </div>
    );
  }
  if (flat.length === 0) {
    return <div className='px-3 py-2 text-sm text-muted-foreground'>{nothingFoundMessage ?? null}</div>;
  }

  return (
    <div ref={listRef} className='max-h-(--combobox-max-height) overflow-y-auto p-1' style={{ ['--combobox-max-height' as string]: maxDropdownHeight ?? 260 } as React.CSSProperties}>
      {groups.map((group, groupIndex) => (
        <div key={groupIndex}>
          {group.group && <div className='px-2 pt-2 pb-1 text-xs font-medium text-muted-foreground'>{group.group}</div>}
          {group.items.map((item) => {
            const checked = checkedValues.has(item.value);
            const active = activeValue === item.value;
            return (
              <button
                key={item.value}
                type='button'
                role='option'
                aria-selected={checked}
                data-combobox-option
                data-active={active || undefined}
                data-checked={checked || undefined}
                disabled={item.disabled}
                className={cn(
                  'flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-sm outline-none',
                  active && 'bg-accent text-accent-foreground',
                  item.disabled && 'pointer-events-none opacity-50',
                )}
                onMouseDown={(event) => event.preventDefault()}
                onMouseEnter={() => onHover(item.value)}
                onClick={() => !item.disabled && onSelect(item)}
              >
                <span className='min-w-0 flex-1 truncate'>
                  {renderOption ? renderOption({ option: item, checked, active, combobox: { click: () => onSelect(item), close: () => undefined } }) : item.label}
                </span>
                {withCheckIcon && checked && <Check className='size-4 shrink-0' aria-hidden />}
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}

/* ============================== Single select ============================== */

export interface SingleComboboxProps extends ComboboxCommonProps {
  value?: string | null;
  defaultValue?: string | null;
  onChange?: (value: string | null, option: ComboboxItem | null) => void;
  allowDeselect?: boolean;
  /** placeholder falls back to a string label, matching the old wrappers */
  freeText?: boolean;
  onOptionSubmit?: (option: string) => void;
  onSubmit?: (value: string) => void;
}

export const SingleCombobox = forwardRef<HTMLInputElement, SingleComboboxProps>(
  (
    {
      data, value: valueProp, defaultValue, onChange, allowDeselect = false, searchable = false, searchValue, onSearchChange,
      clearable, loading, nothingFoundMessage, maxDropdownHeight, comboboxProps, filter, renderOption, leftSection, leftSectionProps, rightSection,
      withCheckIcon = true, onDropdownOpen, onDropdownClose, dropdownOpened, defaultDropdownOpened, freeText = false, onOptionSubmit, onSubmit,
      placeholder, disabled, readOnly, label, className, classNames, styles, size, radius, id, error, description,
      onFocus, onBlur, onKeyDown, limit, variant, selectFirstOptionOnChange, rightSectionPointerEvents, leftSectionPointerEvents, inputWrapperOrder, autoCorrect, autoCapitalize, autoComplete, ...rest
    },
    ref,
  ) => {
    const inputId = useGeneratedId(id);
    void variant; void selectFirstOptionOnChange; void rightSectionPointerEvents; void inputWrapperOrder;
    const { open, setOpen } = useComboboxOpen(dropdownOpened, onDropdownOpen, onDropdownClose, defaultDropdownOpened);
    const [uncontrolledValue, setUncontrolledValue] = useState<string | null>(defaultValue ?? null);
    const value = valueProp !== undefined ? valueProp : uncontrolledValue;

    const [internalSearch, setInternalSearch] = useState('');
    const search = searchValue !== undefined ? searchValue : internalSearch;
    const setSearch = (next: string) => {
      if (searchValue === undefined) setInternalSearch(next);
      onSearchChange?.(next);
    };

    const [activeValue, setActiveValue] = useState<string | null>(null);
    const listRef = useRef<HTMLDivElement | null>(null);
    const lastSelectedRef = useRef<ComboboxItem | null>(null);

    const allItems = useMemo(() => flattenGroups(parseComboboxData(data)).map((e) => e.item), [data]);
    const selectedItem = useMemo(() => {
      if (value == null) return null;
      return allItems.find((item) => item.value === value) ?? (lastSelectedRef.current?.value === value ? lastSelectedRef.current : null);
    }, [allItems, value]);

    const groups = useMemo(
      () => filterData(data, filter, Boolean(onSearchChange) && !freeText, open ? search : '', limit),
      [data, filter, onSearchChange, freeText, open, search, limit],
    );
    const flat = useMemo(() => flattenGroups(groups).filter((e) => !e.item.disabled), [groups]);

    const selectItem = (item: ComboboxItem) => {
      lastSelectedRef.current = item;
      if (valueProp === undefined) setUncontrolledValue(item.value);
      onChange?.(item.value, item);
      onOptionSubmit?.(item.value);
      if (freeText) {
        setSearch(item.value);
      } else {
        setSearch('');
      }
      setOpen(false);
    };

    const clearValue = () => {
      if (valueProp === undefined) setUncontrolledValue(null);
      onChange?.(null, null);
      setSearch('');
      if (!freeText) setOpen(false);
    };

    const moveActive = (direction: 1 | -1) => {
      if (flat.length === 0) return;
      const currentIndex = flat.findIndex((e) => e.item.value === activeValue);
      const nextIndex = currentIndex === -1 ? (direction === 1 ? 0 : flat.length - 1) : (currentIndex + direction + flat.length) % flat.length;
      setActiveValue(flat[nextIndex].item.value);
    };

    useEffect(() => {
      if (!open) return;
      setActiveValue(selectedItem?.value ?? flat[0]?.item.value ?? null);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open]);

    useEffect(() => {
      if (!open || !activeValue || !listRef.current) return;
      listRef.current.querySelector(`[data-combobox-option][data-active="true"]`)?.scrollIntoView({ block: 'nearest' });
    }, [activeValue, open]);

    const displayed =
      freeText ? (valueProp ?? uncontrolledValue ?? '') : open && (searchable || searchValue !== undefined) ? search : (selectedItem?.label ?? '');

    const showClear = clearable && (freeText ? Boolean(displayed) : value != null) && !disabled && !readOnly;
    const { side, align } = popoverPlacement(comboboxProps);
    const widthStyle = comboboxProps?.width !== undefined ? { width: comboboxProps.width } : undefined;

    const {
      m, mx, my, mt, mr, mb, ml, p, px, py, pt, pr, pb: _pb, pl, gap: _gap, rowGap: _rowGap, columnGap: _columnGap,
      maw, miw, w, withAsterisk, required, wrapperProps, labelProps, descriptionProps, errorProps,
      leftSectionWidth, rightSectionWidth, size: _size, radius: _radius, name: _name, h: _h, mih: _mih, mah: _mah, ...domProps
    } = rest as SingleComboboxProps;
    void _size; void _radius; void _name;
    void leftSectionWidth; void rightSectionWidth;

    return (
      <InputWrapper
        label={label}
        description={description}
        error={error}
        withAsterisk={withAsterisk}
        required={required}
        wrapperProps={wrapperProps}
        labelProps={labelProps}
        descriptionProps={descriptionProps}
        errorProps={errorProps}
        classNames={classNames}
        styles={styles}
        inputId={inputId}
        className={className}
        maw={maw}
        miw={miw}
        w={w}
        m={m} mx={mx} my={my} mt={mt} mr={mr} mb={mb} ml={ml}
        p={p} px={px} py={py} pt={pt} pr={pr} pb={pl} pl={pl}
      >
        <Popover open={open && !disabled && !readOnly} onOpenChange={(next) => setOpen(next)}>
          <PopoverAnchor asChild>
            <div className={cn('relative', classNames?.wrapper)} style={styles?.wrapper}>
              {leftSection && (
                <div {...leftSectionProps} className={cn(leftSectionProps?.className, (leftSectionPointerEvents === undefined || leftSectionPointerEvents === 'none') && 'pointer-events-none', 'absolute inset-y-0 left-0 flex items-center pl-2.5 text-muted-foreground [&_svg]:size-4')}>
                  {leftSection}
                </div>
              )}
              <input
                {...(domProps as React.InputHTMLAttributes<HTMLInputElement>)}
                ref={ref}
                id={inputId}
                autoCorrect={autoCorrect}
                autoCapitalize={autoCapitalize}
                autoComplete={autoComplete}
                value={displayed}
                disabled={disabled}
                readOnly={readOnly || (!searchable && !freeText)}
                placeholder={placeholder ?? (typeof label === 'string' ? label : undefined)}
                className={cn(
                  'cn-input flex h-9 w-full min-w-0 rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs transition-[color,box-shadow] outline-none selection:bg-primary selection:text-primary-foreground placeholder:text-muted-foreground disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50',
                  'focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]',
                  'aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40',
                  inputSizeClass(size),
                  leftSection && 'pl-8',
                  rightSection || showClear || !freeText ? 'pr-8' : '',
                  searchable || freeText ? 'cursor-text' : 'cursor-pointer',
                  classNames?.input,
                )}
                style={{ borderRadius: radiusCss(radius), ...styles?.input }}
                {...errorAriaProps(inputId, error, description)}
                onFocus={(event) => {
                  onFocus?.(event);
                  if (!disabled && !readOnly) {
                    setOpen(true);
                    if (searchable && !freeText) setSearch('');
                  }
                }}
                onBlur={(event) => {
                  onBlur?.(event);
                  // delay close so option mousedown (preventDefaulted) / click can fire
                  window.setTimeout(() => {
                    setOpen(false);
                    if (!freeText && searchable) setSearch('');
                  }, 120);
                }}
                onChange={(event) => {
                  const next = event.currentTarget.value;
                  if (freeText) {
                    if (valueProp === undefined) setUncontrolledValue(next);
                    onChange?.(next, null);
                    setSearch(next);
                    setOpen(true);
                  } else {
                    setSearch(next);
                    setOpen(true);
                  }
                }}
                onClick={() => {
                  if (!disabled && !readOnly && !searchable && !freeText) setOpen(!open);
                }}
                onKeyDown={(event) => {
                  onKeyDown?.(event);
                  if (disabled || readOnly) return;
                  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                    event.preventDefault();
                    if (!open) setOpen(true);
                    moveActive(event.key === 'ArrowDown' ? 1 : -1);
                  } else if (event.key === 'Enter' && open) {
                    const activeItem = flat.find((e) => e.item.value === activeValue);
                    if (activeItem) {
                      event.preventDefault();
                      if (allowDeselect && activeItem.item.value === value && !freeText) clearValue();
                      else selectItem(activeItem.item);
                    } else if (!freeText) {
                      event.preventDefault();
                    } else {
                      onSubmit?.(displayed);
                    }
                  } else if (event.key === 'Escape') {
                    setOpen(false);
                  }
                }}
              />
              <div className='absolute inset-y-0 right-0 flex items-center gap-1 pr-2'>
                {loading && <Loader2 className='size-4 animate-spin text-muted-foreground' aria-hidden />}
                {showClear && (
                  <button
                    type='button'
                    aria-label='Clear'
                    tabIndex={-1}
                    className='cursor-pointer rounded-sm text-muted-foreground hover:text-foreground'
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={clearValue}
                  >
                    <X className='size-4' />
                  </button>
                )}
                {rightSection}
                {!freeText && <ChevronDown className={cn('size-4 text-muted-foreground transition-transform', open && 'rotate-180')} aria-hidden />}
              </div>
            </div>
          </PopoverAnchor>
          <PopoverContent
            side={side}
            align={align}
            sideOffset={4}
            className='w-(--radix-popover-trigger-width) p-0'
            style={widthStyle}
            onOpenAutoFocus={(event) => event.preventDefault()}
            onCloseAutoFocus={(event) => event.preventDefault()}
          >
            <OptionsList
              groups={groups}
              activeValue={activeValue}
              checkedValues={new Set(value != null ? [value] : [])}
              renderOption={renderOption}
              nothingFoundMessage={nothingFoundMessage}
              loading={loading}
              maxDropdownHeight={maxDropdownHeight}
              withCheckIcon={withCheckIcon && !freeText}
              listRef={listRef}
              onHover={setActiveValue}
              onSelect={(item) => {
                if (allowDeselect && item.value === value && !freeText) clearValue();
                else selectItem(item);
              }}
            />
          </PopoverContent>
        </Popover>
      </InputWrapper>
    );
  },
);

/* ============================== Multi select ============================== */

export interface MultiComboboxProps extends ComboboxCommonProps {
  value?: string[];
  defaultValue?: string[];
  onChange?: (value: string[], options: ComboboxItem[]) => void;
  hidePickedOptions?: boolean;
  maxValues?: number;
  onCreate?: (query: string) => { value: string; label: string } | undefined;
}

export const MultiCombobox = forwardRef<HTMLInputElement, MultiComboboxProps>(
  (
    {
      data, value: valueProp, defaultValue = [], onChange, searchable = true, searchValue, onSearchChange, clearable,
      loading, nothingFoundMessage, maxDropdownHeight, comboboxProps, filter, renderOption, leftSection, rightSection,
      withCheckIcon = true, onDropdownOpen, onDropdownClose, dropdownOpened, defaultDropdownOpened, hidePickedOptions = false, maxValues, onCreate,
      placeholder, disabled, readOnly, label, className, classNames, styles, size: _size, radius, id, error, description, onFocus, onBlur, onKeyDown, limit, variant, selectFirstOptionOnChange, rightSectionPointerEvents, leftSectionPointerEvents: _leftSectionPointerEvents, inputWrapperOrder, autoCorrect, autoCapitalize, autoComplete, ...rest
    },
    ref,
  ) => {
    const inputId = useGeneratedId(id);
    void variant; void selectFirstOptionOnChange; void rightSectionPointerEvents; void inputWrapperOrder;
    const { open, setOpen } = useComboboxOpen(dropdownOpened, onDropdownOpen, onDropdownClose, defaultDropdownOpened);
    const [uncontrolledValue, setUncontrolledValue] = useState<string[]>(defaultValue);
    const value = valueProp ?? uncontrolledValue;

    const [internalSearch, setInternalSearch] = useState('');
    const search = searchValue !== undefined ? searchValue : internalSearch;
    const setSearch = (next: string) => {
      if (searchValue === undefined) setInternalSearch(next);
      onSearchChange?.(next);
    };

    const [activeValue, setActiveValue] = useState<string | null>(null);
    const listRef = useRef<HTMLDivElement | null>(null);
    const inputRef = useRef<HTMLInputElement | null>(null);
    const createdRef = useRef<Map<string, ComboboxItem>>(new Map());

    const allItems = useMemo(() => flattenGroups(parseComboboxData(data)).map((e) => e.item), [data]);
    const itemByValue = useMemo(() => {
      const map = new Map<string, ComboboxItem>();
      for (const item of allItems) map.set(item.value, item);
      for (const [v, item] of createdRef.current) map.set(v, item);
      return map;
    }, [allItems]);

    const groups = useMemo(() => {
      let next = filterData(data, filter, Boolean(onSearchChange), open ? search : '', limit);
      if (hidePickedOptions) {
        next = next
          .map((group) => ({ ...group, items: group.items.filter((item) => !value.includes(item.value)) }))
          .filter((group) => group.items.length > 0);
      }
      return next;
    }, [data, filter, onSearchChange, open, search, hidePickedOptions, value, limit]);

    const flat = useMemo(() => flattenGroups(groups).filter((e) => !e.item.disabled), [groups]);

    const commit = (nextValues: string[]) => {
      if (valueProp === undefined) setUncontrolledValue(nextValues);
      onChange?.(nextValues, nextValues.map((v) => itemByValue.get(v)).filter(Boolean) as ComboboxItem[]);
    };

    const toggleItem = (item: ComboboxItem) => {
      if (value.includes(item.value)) {
        commit(value.filter((v) => v !== item.value));
      } else {
        if (maxValues !== undefined && value.length >= maxValues) return;
        createdRef.current.set(item.value, item);
        commit([...value, item.value]);
      }
      setSearch('');
      inputRef.current?.focus();
    };

    const removeValue = (remove: string) => commit(value.filter((v) => v !== remove));

    const moveActive = (direction: 1 | -1) => {
      if (flat.length === 0) return;
      const currentIndex = flat.findIndex((e) => e.item.value === activeValue);
      const nextIndex = currentIndex === -1 ? (direction === 1 ? 0 : flat.length - 1) : (currentIndex + direction + flat.length) % flat.length;
      setActiveValue(flat[nextIndex].item.value);
    };

    useEffect(() => {
      if (!open) return;
      setActiveValue(flat[0]?.item.value ?? null);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open]);

    useEffect(() => {
      if (!open || !activeValue || !listRef.current) return;
      listRef.current.querySelector(`[data-combobox-option][data-active="true"]`)?.scrollIntoView({ block: 'nearest' });
    }, [activeValue, open]);

    const { side, align } = popoverPlacement(comboboxProps);
    const widthStyle = comboboxProps?.width !== undefined ? { width: comboboxProps.width } : undefined;
    const showClear = clearable && value.length > 0 && !disabled && !readOnly;

    const {
      m, mx, my, mt, mr, mb, ml, p, px, py, pt, pr, pb: _pb, pl, gap: _gap, rowGap: _rowGap, columnGap: _columnGap,
      maw, miw, w, withAsterisk, required, wrapperProps, labelProps, descriptionProps, errorProps,
      leftSectionWidth: _leftSectionWidth, rightSectionWidth: _rightSectionWidth, size: _sizeDom, radius: _radius, name: _name, h: _h, mih: _mih, mah: _mah, ...domProps
    } = rest as MultiComboboxProps;
    void _sizeDom; void _radius; void _name;

    return (
      <InputWrapper
        label={label}
        description={description}
        error={error}
        withAsterisk={withAsterisk}
        required={required}
        wrapperProps={wrapperProps}
        labelProps={labelProps}
        descriptionProps={descriptionProps}
        errorProps={errorProps}
        classNames={classNames}
        styles={styles}
        inputId={inputId}
        className={className}
        maw={maw}
        miw={miw}
        w={w}
        m={m} mx={mx} my={my} mt={mt} mr={mr} mb={mb} ml={ml}
        p={p} px={px} py={py} pt={pt} pr={pr} pb={pl} pl={pl}
      >
        <Popover open={open && !disabled && !readOnly} onOpenChange={(next) => setOpen(next)}>
          <PopoverAnchor asChild>
            <div
              className={cn(
                'relative flex min-h-9 w-full flex-wrap items-center gap-1 rounded-md border border-input bg-transparent px-2 py-1 text-sm shadow-xs transition-[color,box-shadow]',
                'focus-within:border-ring focus-within:ring-ring/50 focus-within:ring-[3px]',
                'aria-invalid:border-destructive',
                disabled && 'pointer-events-none opacity-50',
                classNames?.input,
              )}
              style={{ borderRadius: radiusCss(radius), ...styles?.input }}
              onClick={() => {
                if (!disabled && !readOnly) {
                  setOpen(true);
                  inputRef.current?.focus();
                }
              }}
            >
              {leftSection && <span className='flex items-center text-muted-foreground [&_svg]:size-4'>{leftSection}</span>}
              {value.map((v) => {
                const item = itemByValue.get(v);
                return (
                  <span
                    key={v}
                    className='inline-flex h-6 max-w-full items-center gap-1 rounded-md bg-secondary px-2 text-xs font-medium text-secondary-foreground'
                  >
                    <span className='max-w-48 truncate'>{item?.label ?? v}</span>
                    {!disabled && !readOnly && (
                      <button
                        type='button'
                        aria-label={`Remove ${item?.label ?? v}`}
                        tabIndex={-1}
                        className='cursor-pointer rounded-sm opacity-70 hover:opacity-100'
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={(event) => {
                          event.stopPropagation();
                          removeValue(v);
                        }}
                      >
                        <X className='size-3' />
                      </button>
                    )}
                  </span>
                );
              })}
              <input
                {...(domProps as React.InputHTMLAttributes<HTMLInputElement>)}
                ref={(node) => {
                  inputRef.current = node;
                  if (typeof ref === 'function') ref(node);
                  else if (ref && typeof ref === 'object') (ref as React.MutableRefObject<HTMLInputElement | null>).current = node;
                }}
                id={inputId}
                autoCorrect={autoCorrect}
                autoCapitalize={autoCapitalize}
                autoComplete={autoComplete}
                value={search}
                disabled={disabled}
                readOnly={readOnly || !searchable}
                placeholder={value.length > 0 ? undefined : (placeholder ?? (typeof label === 'string' ? label : undefined))}
                className='min-w-24 flex-1 bg-transparent outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed'
                {...errorAriaProps(inputId, error, description)}
                onFocus={(event) => {
                  onFocus?.(event);
                  if (!disabled && !readOnly) setOpen(true);
                }}
                onBlur={(event) => {
                  onBlur?.(event);
                  window.setTimeout(() => setOpen(false), 120);
                }}
                onChange={(event) => {
                  setSearch(event.currentTarget.value);
                  setOpen(true);
                }}
                onKeyDown={(event) => {
                  onKeyDown?.(event);
                  if (disabled || readOnly) return;
                  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                    event.preventDefault();
                    if (!open) setOpen(true);
                    moveActive(event.key === 'ArrowDown' ? 1 : -1);
                  } else if (event.key === 'Enter' && open) {
                    const activeItem = flat.find((e) => e.item.value === activeValue);
                    if (activeItem) {
                      event.preventDefault();
                      toggleItem(activeItem.item);
                    } else if (onCreate && search.trim()) {
                      const created = onCreate(search.trim());
                      if (created) {
                        createdRef.current.set(created.value, created);
                        if (maxValues === undefined || value.length < maxValues) commit([...value, created.value]);
                        setSearch('');
                      }
                    }
                  } else if (event.key === 'Backspace' && search === '' && value.length > 0) {
                    commit(value.slice(0, -1));
                  } else if (event.key === 'Escape') {
                    setOpen(false);
                  }
                }}
              />
              <div className='ml-auto flex items-center gap-1'>
                {loading && <Loader2 className='size-4 animate-spin text-muted-foreground' aria-hidden />}
                {showClear && (
                  <button
                    type='button'
                    aria-label='Clear all'
                    tabIndex={-1}
                    className='cursor-pointer rounded-sm text-muted-foreground hover:text-foreground'
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={(event) => {
                      event.stopPropagation();
                      commit([]);
                    }}
                  >
                    <X className='size-4' />
                  </button>
                )}
                {rightSection}
                <ChevronDown className={cn('size-4 shrink-0 text-muted-foreground transition-transform', open && 'rotate-180')} aria-hidden />
              </div>
            </div>
          </PopoverAnchor>
          <PopoverContent
            side={side}
            align={align}
            sideOffset={4}
            className='w-(--radix-popover-trigger-width) p-0'
            style={widthStyle}
            onOpenAutoFocus={(event) => event.preventDefault()}
            onCloseAutoFocus={(event) => event.preventDefault()}
          >
            <OptionsList
              groups={groups}
              activeValue={activeValue}
              checkedValues={new Set(value)}
              renderOption={renderOption}
              nothingFoundMessage={nothingFoundMessage}
              loading={loading}
              maxDropdownHeight={maxDropdownHeight}
              withCheckIcon={withCheckIcon}
              listRef={listRef}
              onHover={setActiveValue}
              onSelect={toggleItem}
            />
          </PopoverContent>
        </Popover>
      </InputWrapper>
    );
  },
);
