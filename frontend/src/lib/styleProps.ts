/**
 * Mapping from Mantine-style props (spacing scale names, named colors,
 * variants, radius/font-size scales) to plain CSS / Tailwind classes.
 * The `elements/**` wrappers keep accepting Mantine-shaped props so pages
 * do not change; they translate through these helpers onto ReUI/shadcn.
 */
import type { CSSProperties } from 'react';

export type MantineColor = string;
export type DefaultMantineColor = string;
export type MantineSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl' | (string & {});
export type MantineSpacingValue = 'xs' | 'sm' | 'md' | 'lg' | 'xl' | number | (string & {});
export type ResponsiveValue<T> = T | { base?: T; xs?: T; sm?: T; md?: T; lg?: T; xl?: T; [breakpoint: string]: T | undefined };
export type MantineSpacing = ResponsiveValue<MantineSpacingValue>;
export type ElementVariant = 'filled' | 'light' | 'outline' | 'subtle' | 'transparent' | 'default' | 'gradient' | 'white' | (string & {});

const spacingScale: Record<string, string> = {
  xs: '0.625rem',
  sm: '0.75rem',
  md: '1rem',
  lg: '1.25rem',
  xl: '1.5rem',
};

export function responsiveValue<T>(value: ResponsiveValue<T> | undefined | null): T | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'object') return value as T;
  const record = value as Record<string, unknown>;
  const picked = record.base ?? record.xs ?? record.sm ?? record.md ?? record.lg ?? record.xl;
  return picked as T | undefined;
}

export function spacingCss(value: MantineSpacing | undefined | null): string | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value === 'object') return spacingCss(responsiveValue(value));
  if (typeof value === 'number') return `${value}px`;
  return spacingScale[value] ?? value;
}

export interface SpacingProps {
  m?: MantineSpacing;
  mx?: MantineSpacing;
  my?: MantineSpacing;
  mt?: MantineSpacing;
  mr?: MantineSpacing;
  mb?: MantineSpacing;
  ml?: MantineSpacing;
  p?: MantineSpacing;
  px?: MantineSpacing;
  py?: MantineSpacing;
  pt?: MantineSpacing;
  pr?: MantineSpacing;
  pb?: MantineSpacing;
  pl?: MantineSpacing;
  gap?: MantineSpacing;
  rowGap?: MantineSpacing;
  columnGap?: MantineSpacing;
  h?: MantineSpacing;
  w?: MantineSpacing;
  miw?: MantineSpacing;
  maw?: MantineSpacing;
  mih?: MantineSpacing;
  mah?: MantineSpacing;
}

export function spacingStyle(props: SpacingProps): CSSProperties {
  const style: CSSProperties = {};
  const set = (key: keyof CSSProperties, value: string | undefined) => {
    if (value !== undefined) (style as Record<string, string>)[key] = value;
  };
  set('margin', spacingCss(props.m));
  set('marginInline', spacingCss(props.mx));
  set('marginBlock', spacingCss(props.my));
  set('marginTop', spacingCss(props.mt));
  set('marginRight', spacingCss(props.mr));
  set('marginBottom', spacingCss(props.mb));
  set('marginLeft', spacingCss(props.ml));
  set('padding', spacingCss(props.p));
  set('paddingInline', spacingCss(props.px));
  set('paddingBlock', spacingCss(props.py));
  set('paddingTop', spacingCss(props.pt));
  set('paddingRight', spacingCss(props.pr));
  set('paddingBottom', spacingCss(props.pb));
  set('paddingLeft', spacingCss(props.pl));
  set('height', props.h !== undefined ? spacingCss(props.h) : undefined);
  set('width', props.w !== undefined ? spacingCss(props.w) : undefined);
  set('minWidth', props.miw !== undefined ? spacingCss(props.miw) : undefined);
  set('maxWidth', props.maw !== undefined ? spacingCss(props.maw) : undefined);
  set('minHeight', props.mih !== undefined ? spacingCss(props.mih) : undefined);
  set('maxHeight', props.mah !== undefined ? spacingCss(props.mah) : undefined);
  set('gap', spacingCss(props.gap));
  set('rowGap', spacingCss(props.rowGap));
  set('columnGap', spacingCss(props.columnGap));
  return style;
}

/** Props that are consumed by spacingStyle and must not be spread onto DOM nodes. */
export const spacingPropNames = [
  'm', 'mx', 'my', 'mt', 'mr', 'mb', 'ml', 'p', 'px', 'py', 'pt', 'pr', 'pb', 'pl', 'gap', 'rowGap', 'columnGap',
] as const;

export function radiusCss(radius: string | number | undefined | null): string | undefined {
  if (radius === undefined || radius === null) return undefined;
  if (typeof radius === 'number') return `${radius}px`;
  const scale: Record<string, string> = {
    none: '0',
    xs: 'calc(var(--radius) - 4px)',
    sm: 'calc(var(--radius) - 2px)',
    md: 'var(--radius)',
    lg: 'calc(var(--radius) + 4px)',
    xl: 'calc(var(--radius) + 8px)',
  };
  return scale[radius] ?? radius;
}

export function fontSizeCss(size: MantineSpacingValue | ResponsiveValue<MantineSpacingValue> | undefined | null): string | undefined {
  if (size === undefined || size === null) return undefined;
  if (typeof size === 'object') return fontSizeCss(responsiveValue(size));
  if (typeof size === 'number') return `${size}px`;
  const scale: Record<string, string> = {
    xs: '0.75rem',
    sm: '0.875rem',
    md: '1rem',
    lg: '1.125rem',
    xl: '1.25rem',
  };
  return scale[size] ?? size;
}

interface ColorEntry {
  filled: string;
  light: string;
  outline: string;
  subtle: string;
  text: string;
  solid: string;
}

const palette: Record<string, ColorEntry> = {
  blue: { filled: 'bg-blue-600 text-white hover:bg-blue-600/90', light: 'bg-blue-600/10 text-blue-700 dark:text-blue-400', outline: 'border-blue-600/60 text-blue-700 dark:text-blue-400 hover:bg-blue-600/10', subtle: 'text-blue-700 dark:text-blue-400 hover:bg-blue-600/10', text: 'text-blue-700 dark:text-blue-400', solid: '#2563eb' },
  red: { filled: 'bg-red-600 text-white hover:bg-red-600/90', light: 'bg-red-600/10 text-red-700 dark:text-red-400', outline: 'border-red-600/60 text-red-700 dark:text-red-400 hover:bg-red-600/10', subtle: 'text-red-700 dark:text-red-400 hover:bg-red-600/10', text: 'text-red-700 dark:text-red-400', solid: '#dc2626' },
  pink: { filled: 'bg-pink-600 text-white hover:bg-pink-600/90', light: 'bg-pink-600/10 text-pink-700 dark:text-pink-400', outline: 'border-pink-600/60 text-pink-700 dark:text-pink-400 hover:bg-pink-600/10', subtle: 'text-pink-700 dark:text-pink-400 hover:bg-pink-600/10', text: 'text-pink-700 dark:text-pink-400', solid: '#db2777' },
  green: { filled: 'bg-green-600 text-white hover:bg-green-600/90', light: 'bg-green-600/10 text-green-700 dark:text-green-400', outline: 'border-green-600/60 text-green-700 dark:text-green-400 hover:bg-green-600/10', subtle: 'text-green-700 dark:text-green-400 hover:bg-green-600/10', text: 'text-green-700 dark:text-green-400', solid: '#16a34a' },
  lime: { filled: 'bg-lime-600 text-white hover:bg-lime-600/90', light: 'bg-lime-600/10 text-lime-700 dark:text-lime-400', outline: 'border-lime-600/60 text-lime-700 dark:text-lime-400 hover:bg-lime-600/10', subtle: 'text-lime-700 dark:text-lime-400 hover:bg-lime-600/10', text: 'text-lime-700 dark:text-lime-400', solid: '#65a30d' },
  teal: { filled: 'bg-teal-600 text-white hover:bg-teal-600/90', light: 'bg-teal-600/10 text-teal-700 dark:text-teal-400', outline: 'border-teal-600/60 text-teal-700 dark:text-teal-400 hover:bg-teal-600/10', subtle: 'text-teal-700 dark:text-teal-400 hover:bg-teal-600/10', text: 'text-teal-700 dark:text-teal-400', solid: '#0d9488' },
  cyan: { filled: 'bg-cyan-600 text-white hover:bg-cyan-600/90', light: 'bg-cyan-600/10 text-cyan-700 dark:text-cyan-400', outline: 'border-cyan-600/60 text-cyan-700 dark:text-cyan-400 hover:bg-cyan-600/10', subtle: 'text-cyan-700 dark:text-cyan-400 hover:bg-cyan-600/10', text: 'text-cyan-700 dark:text-cyan-400', solid: '#0891b2' },
  yellow: { filled: 'bg-yellow-500 text-black hover:bg-yellow-500/90', light: 'bg-yellow-500/10 text-yellow-700 dark:text-yellow-400', outline: 'border-yellow-500/60 text-yellow-700 dark:text-yellow-400 hover:bg-yellow-500/10', subtle: 'text-yellow-700 dark:text-yellow-400 hover:bg-yellow-500/10', text: 'text-yellow-700 dark:text-yellow-400', solid: '#eab308' },
  orange: { filled: 'bg-orange-600 text-white hover:bg-orange-600/90', light: 'bg-orange-600/10 text-orange-700 dark:text-orange-400', outline: 'border-orange-600/60 text-orange-700 dark:text-orange-400 hover:bg-orange-600/10', subtle: 'text-orange-700 dark:text-orange-400 hover:bg-orange-600/10', text: 'text-orange-700 dark:text-orange-400', solid: '#ea580c' },
  violet: { filled: 'bg-violet-600 text-white hover:bg-violet-600/90', light: 'bg-violet-600/10 text-violet-700 dark:text-violet-400', outline: 'border-violet-600/60 text-violet-700 dark:text-violet-400 hover:bg-violet-600/10', subtle: 'text-violet-700 dark:text-violet-400 hover:bg-violet-600/10', text: 'text-violet-700 dark:text-violet-400', solid: '#7c3aed' },
  grape: { filled: 'bg-fuchsia-600 text-white hover:bg-fuchsia-600/90', light: 'bg-fuchsia-600/10 text-fuchsia-700 dark:text-fuchsia-400', outline: 'border-fuchsia-600/60 text-fuchsia-700 dark:text-fuchsia-400 hover:bg-fuchsia-600/10', subtle: 'text-fuchsia-700 dark:text-fuchsia-400 hover:bg-fuchsia-600/10', text: 'text-fuchsia-700 dark:text-fuchsia-400', solid: '#c026d3' },
  indigo: { filled: 'bg-indigo-600 text-white hover:bg-indigo-600/90', light: 'bg-indigo-600/10 text-indigo-700 dark:text-indigo-400', outline: 'border-indigo-600/60 text-indigo-700 dark:text-indigo-400 hover:bg-indigo-600/10', subtle: 'text-indigo-700 dark:text-indigo-400 hover:bg-indigo-600/10', text: 'text-indigo-700 dark:text-indigo-400', solid: '#4f46e5' },
  gray: { filled: 'bg-zinc-600 text-white hover:bg-zinc-600/90', light: 'bg-zinc-600/10 text-zinc-700 dark:text-zinc-300', outline: 'border-zinc-500/60 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-600/10', subtle: 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-600/10', text: 'text-zinc-600 dark:text-zinc-400', solid: '#52525b' },
  dark: { filled: 'bg-zinc-900 text-white hover:bg-zinc-900/90 dark:bg-zinc-100 dark:text-zinc-900', light: 'bg-zinc-900/10 text-zinc-800 dark:text-zinc-200 dark:bg-white/10', outline: 'border-zinc-400/60 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-900/5 dark:hover:bg-white/10', subtle: 'text-zinc-800 dark:text-zinc-200 hover:bg-zinc-900/10 dark:hover:bg-white/10', text: 'text-zinc-800 dark:text-zinc-200', solid: '#18181b' },
};

const semantic: Record<string, ColorEntry> = {
  primary: { filled: '', light: '', outline: '', subtle: '', text: '', solid: '' },
  default: { filled: '', light: '', outline: '', subtle: '', text: '', solid: '' },
};

function entryFor(color: string | undefined | null): ColorEntry | undefined {
  if (!color) return undefined;
  if (color in palette) return palette[color];
  if (color in semantic) return undefined;
  return undefined;
}

/** Tailwind classes for a Mantine color+variant pair (for buttons/badges/anchors). */
export function colorVariantClasses(color: string | undefined | null, variant: string | undefined | null): string {
  const entry = entryFor(color);
  if (!entry) return '';
  switch (variant) {
    case 'light':
      return entry.light;
    case 'outline':
      return entry.outline;
    case 'subtle':
    case 'transparent':
      return entry.subtle;
    case 'gradient':
    case 'filled':
    case 'white':
      return variant === 'white' ? 'bg-white text-black hover:bg-white/90' : entry.filled;
    default:
      return entry.filled;
  }
}

/** Solid CSS color for a named Mantine color (charts, indicators). */
export function mantineColorCss(color: string | undefined | null, _dark = false): string {
  if (!color) return 'var(--primary)';
  const shadeMatch = /^([a-z]+)\.([0-9])$/.exec(color);
  if (shadeMatch) return `var(--mantine-color-${shadeMatch[1]}-${shadeMatch[2]})`;
  const entry = palette[color];
  if (entry) return entry.solid;
  if (color === 'primary') return 'var(--primary)';
  return color;
}

export function isHexColor(value: string): boolean {
  return /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(value) || value.startsWith('rgb') || value.startsWith('hsl') || value.startsWith('oklch');
}

/**
 * Text color class for Mantine `c` prop values ('dimmed', 'red', 'blue.7', hex...).
 */
export function textColorClass(c: string | number | undefined | null): string {
  if (!c) return '';
  if (typeof c === 'number') return '';
  if (c === 'dimmed') return 'text-muted-foreground';
  if (c === 'bright') return 'text-foreground';
  const base = c.split('.')[0];
  const entry = palette[base];
  if (entry) return entry.text;
  return '';
}

export function fontWeightCss(fw: string | number | undefined | null): string | number | undefined {
  if (fw === undefined || fw === null) return undefined;
  const scale: Record<string, number> = { thin: 100, extralight: 200, light: 300, normal: 400, medium: 500, semibold: 600, bold: 700, extrabold: 800, black: 900 };
  if (typeof fw === 'string' && fw in scale) return scale[fw];
  return fw;
}

/** Stand-in for Mantine's `getThemeColor(color, theme)` — the theme argument is ignored under ReUI tokens. */
export function getThemeColor(color: string | undefined | null, _theme?: unknown): string {
  void _theme;
  return mantineColorCss(color);
}

/** Stand-in for Mantine's `useMantineTheme()` hook. Returns an inert object; callers only pass it to `getThemeColor`. */
export function useMantineTheme(): Record<string, never> {
  return {};
}
