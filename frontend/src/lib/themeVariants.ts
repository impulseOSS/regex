import type { HookableComponentBase } from 'shared';
import { faAppleWhole, faCircleHalfStroke, type IconDefinition } from '@fortawesome/free-solid-svg-icons';
import { type CSSVariablesResolver, type MantineThemeOverride } from '@mantine/core';
import type { IconLike } from '@/elements/data-display/Icon.tsx';
import type { LazyString } from '@/lib/lazy.ts';
import { addIconReplacement } from '@/lib/iconReplacements.ts';
import { getTranslations } from '@/providers/TranslationProvider.tsx';

export type ThemeScheme = 'light' | 'dark';

export type ThemeVariantStylesheet = () => Promise<{ default: string }>;

export class ThemeVariantScope {
  private disposers: (() => void)[] = [];

  public addPropsInterceptor<P>(component: HookableComponentBase<P>, interceptor: (props: P) => P): this {
    this.disposers.push(component.addPropsInterceptor(interceptor));
    return this;
  }

  public addRenderInterceptor<P>(
    component: HookableComponentBase<P>,
    interceptor: (element: React.ReactElement<P>, props: P) => React.ReactElement<P>,
  ): this {
    this.disposers.push(component.addRenderInterceptor(interceptor));
    return this;
  }

  public replaceBaseComponent<P>(component: HookableComponentBase<P>, replacement: React.ComponentType<P>): this {
    this.disposers.push(component.replaceBaseComponent(replacement));
    return this;
  }

  public replaceIcon(original: IconDefinition, replacement: IconLike): this {
    this.disposers.push(addIconReplacement(original, replacement));
    return this;
  }

  public onExit(cleanup: () => void): this {
    this.disposers.push(cleanup);
    return this;
  }

  public dispose() {
    for (const dispose of this.disposers.splice(0).reverse()) {
      try {
        dispose();
      } catch (err) {
        console.error('Error while exiting theme variant', err);
      }
    }
  }
}

export interface ThemeVariantDefinition {
  id: string;
  label: LazyString;
  icon?: IconLike;
  schemes: ThemeScheme[];
  /** id of the `ThemeVariantCategory` this variant is listed under */
  category?: string;
  mantineTheme?: MantineThemeOverride;
  cssVariablesResolver?: CSSVariablesResolver;
  /**
   * CSS that only applies while the variant is active, e.g. `() => import('./styles/xp.css?inline')`. Variants sharing
   * a loader function share the parsed sheet.
   * @since 1.3.0
   */
  stylesheets?: ThemeVariantStylesheet[];
  enter?: (scope: ThemeVariantScope) => void;
}

export interface ThemeVariantCategory {
  id: string;
  label: LazyString;
  icon?: IconLike;
  /** id of the parent category */
  category?: string;
}

export const DEFAULT_THEME_VARIANT = 'apple';

/* Graphite — the neutral accent option, mirroring the macOS accent color setting. */
const graphiteStylesheet = `
:root[data-mantine-color-scheme='light'] {
  --apple-accent: #6e6e73;
  --apple-accent-soft: rgba(110, 110, 115, 0.14);
  --apple-accent-soft-hover: rgba(110, 110, 115, 0.22);
  --apple-accent-text: #4a4a4f;
  --apple-focus-ring: rgba(110, 110, 115, 0.45);
}
:root[data-mantine-color-scheme='dark'] {
  --apple-accent: #98989d;
  --apple-accent-soft: rgba(152, 152, 157, 0.2);
  --apple-accent-soft-hover: rgba(152, 152, 157, 0.28);
  --apple-accent-text: #d1d1d6;
  --apple-focus-ring: rgba(152, 152, 157, 0.55);
}
`;

const BUILTIN_THEME_VARIANTS: ThemeVariantDefinition[] = [
  {
    id: DEFAULT_THEME_VARIANT,
    label: () => getTranslations().t('elements.sidebar.button.themeApple', {}),
    icon: faAppleWhole,
    schemes: ['light', 'dark'],
  },
  {
    id: 'graphite',
    label: () => getTranslations().t('elements.sidebar.button.themeGraphite', {}),
    icon: faCircleHalfStroke,
    schemes: ['light', 'dark'],
    mantineTheme: { primaryColor: 'gray', primaryShade: { light: 7, dark: 5 } },
    stylesheets: [() => Promise.resolve({ default: graphiteStylesheet })],
  },
];

export function getThemeVariants(): ThemeVariantDefinition[] {
  const registry = window.extensionContext.extensionRegistry.themes;
  if (registry.variantsDisabled) {
    return [{ ...BUILTIN_THEME_VARIANTS[0], schemes: registry.allowedSchemes }];
  }

  const variants = new Map(BUILTIN_THEME_VARIANTS.map((variant) => [variant.id, variant]));

  for (const variant of registry.variants) {
    if (variant.schemes.length > 0) {
      variants.set(variant.id, variant);
    }
  }

  return [...variants.values()];
}

export function getThemeVariantCategories(): ThemeVariantCategory[] {
  const categories = window.extensionContext.extensionRegistry.themes.categories;

  return Object.values(categories).map((category) => {
    const seen = new Set([category.id]);
    let parent = category.category;

    while (parent && categories[parent]) {
      if (seen.has(parent)) {
        if (parent !== category.id) return category;

        console.warn('Theme variant category cycle, listing at the top level:', category.id);
        return { ...category, category: undefined };
      }

      seen.add(parent);
      parent = categories[parent].category;
    }

    return category;
  });
}

export function getThemeVariant(id: string): ThemeVariantDefinition | undefined {
  return getThemeVariants().find((variant) => variant.id === id);
}

const loadedStylesheets = new Map<ThemeVariantStylesheet, Promise<CSSStyleSheet>>();

export function loadThemeVariantStylesheets(variant: ThemeVariantDefinition | undefined): Promise<CSSStyleSheet[]> {
  return Promise.all(
    (variant?.stylesheets ?? []).map((loader) => {
      let sheet = loadedStylesheets.get(loader);

      if (!sheet) {
        sheet = loader().then(({ default: css }) => {
          const stylesheet = new CSSStyleSheet();
          stylesheet.replaceSync(css);
          return stylesheet;
        });
        sheet.catch(() => loadedStylesheets.delete(loader));
        loadedStylesheets.set(loader, sheet);
      }

      return sheet;
    }),
  );
}

export function getForcedColorScheme(): ThemeScheme | undefined {
  const { allowedSchemes } = window.extensionContext.extensionRegistry.themes;

  return allowedSchemes.length === 1 ? allowedSchemes[0] : undefined;
}

export function combineCssVariablesResolvers(
  resolvers: (CSSVariablesResolver | null | undefined)[],
): CSSVariablesResolver | undefined {
  const active = resolvers.filter((resolver): resolver is CSSVariablesResolver => Boolean(resolver));
  if (active.length <= 1) return active[0];

  return (theme) => {
    const combined = { variables: {}, light: {}, dark: {} };

    for (const resolver of active) {
      const result = resolver(theme);
      Object.assign(combined.variables, result.variables);
      Object.assign(combined.light, result.light);
      Object.assign(combined.dark, result.dark);
    }

    return combined;
  };
}
