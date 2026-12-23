/**
 * Data model for the combobox-based inputs (Select / MultiSelect /
 * Autocomplete), mirroring the shape the codebase used with Mantine's
 * combobox: string items, {value,label} items, and {group, items} groups.
 */
import type { ReactNode } from 'react';

export interface ComboboxItem {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface ComboboxGroup {
  group: string;
  items: ComboboxItem[];
  disabled?: boolean;
}

export type ComboboxData = Array<string | ComboboxItem | ComboboxGroup>;

export interface OptionsFilterInput {
  options: ComboboxData;
  search: string;
  input?: string;
}

export type OptionsFilter = (input: OptionsFilterInput) => ComboboxData;

export interface ComboboxRenderOptionInput<T extends ComboboxItem = ComboboxItem> {
  option: T;
  checked: boolean;
  active: boolean;
  combobox: { click: () => void; close: () => void };
}

export type ComboboxRenderOption<T extends ComboboxItem = ComboboxItem> = (input: ComboboxRenderOptionInput<T>) => ReactNode;

export interface ParsedGroup {
  group?: string;
  items: ComboboxItem[];
}

export function parseComboboxData(data: ComboboxData | undefined | null): ParsedGroup[] {
  if (!data) return [];
  const groups: ParsedGroup[] = [];
  let currentLoose: ParsedGroup | undefined;

  const pushLoose = () => {
    if (currentLoose && currentLoose.items.length > 0) groups.push(currentLoose);
    currentLoose = undefined;
  };

  for (const entry of data) {
    if (typeof entry === 'string') {
      currentLoose ??= { items: [] };
      currentLoose.items.push({ value: entry, label: entry });
    } else if ('group' in entry) {
      pushLoose();
      groups.push({ group: entry.group, items: entry.items.map(normalizeItem) });
    } else {
      currentLoose ??= { items: [] };
      currentLoose.items.push(normalizeItem(entry));
    }
  }
  pushLoose();
  return groups;
}

function normalizeItem(item: ComboboxItem): ComboboxItem {
  return { value: String(item.value), label: typeof item.label === 'string' ? item.label : String(item.label ?? item.value), disabled: item.disabled };
}

export function isOptionsGroup(entry: string | ComboboxItem | ComboboxGroup): entry is ComboboxGroup {
  return typeof entry === 'object' && entry !== null && 'group' in entry;
}

export function getParsedComboboxData(data: ComboboxData | undefined | null): Array<ComboboxItem | ComboboxGroup> {
  if (!data) return [];
  const result: Array<ComboboxItem | ComboboxGroup> = [];
  for (const entry of data) {
    if (typeof entry === 'string') {
      result.push({ value: entry, label: entry });
    } else if (isOptionsGroup(entry)) {
      result.push({ group: entry.group, items: entry.items.map(normalizeItem) });
    } else {
      result.push(normalizeItem(entry));
    }
  }
  return result;
}

export function defaultOptionsFilter({ options, search }: OptionsFilterInput): ComboboxData {
  const query = search.trim().toLowerCase();
  if (!query) return options;
  const matches = (item: ComboboxItem) => item.label.toLowerCase().includes(query) || item.value.toLowerCase().includes(query);
  const result: ComboboxData = [];
  for (const entry of options) {
    if (typeof entry === 'string') {
      if (matches({ value: entry, label: entry })) result.push(entry);
    } else if (isOptionsGroup(entry)) {
      const items = entry.items.filter(matches);
      if (items.length > 0) result.push({ ...entry, items });
    } else if (matches(entry)) {
      result.push(entry);
    }
  }
  return result;
}

export interface ComboboxProps {
  width?: number | string;
  position?: string;
  offset?: number;
  withinPortal?: boolean;
  zIndex?: number;
  middlewares?: Record<string, unknown>;
  [key: string]: unknown;
}

export const NO_PORTAL: ComboboxProps = { withinPortal: false };
