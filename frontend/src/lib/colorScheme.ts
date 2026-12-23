import { useCallback, useEffect, useState } from 'react';

export type ColorScheme = 'light' | 'dark' | 'auto';
export type ResolvedColorScheme = 'light' | 'dark';

const storageKey = 'mantine-color-scheme-value';

export function getStoredColorScheme(): ColorScheme {
  try {
    const value = localStorage.getItem(storageKey);
    if (value === 'light' || value === 'dark' || value === 'auto') return value;
  } catch {
    // storage unavailable
  }
  return 'dark';
}

function systemScheme(): ResolvedColorScheme {
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function resolveColorScheme(scheme: ColorScheme): ResolvedColorScheme {
  return scheme === 'auto' ? systemScheme() : scheme;
}

export function applyColorScheme(scheme: ColorScheme) {
  const resolved = resolveColorScheme(scheme);
  const root = document.documentElement;
  root.setAttribute('data-mantine-color-scheme', resolved);
  root.classList.toggle('dark', resolved === 'dark');
  root.style.colorScheme = resolved;
}

export function setColorScheme(scheme: ColorScheme) {
  try {
    localStorage.setItem(storageKey, scheme);
  } catch {
    // storage unavailable
  }
  applyColorScheme(scheme);
  // notify useColorScheme subscribers in this tab (storage events only fire cross-tab)
  window.dispatchEvent(new CustomEvent('color-scheme-change'));
}

export function useColorScheme() {
  const [colorScheme, setSchemeState] = useState<ColorScheme>(() => getStoredColorScheme());

  useEffect(() => {
    const sync = () => setSchemeState(getStoredColorScheme());
    window.addEventListener('color-scheme-change', sync);
    window.addEventListener('storage', sync);
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    media.addEventListener?.('change', sync);
    return () => {
      window.removeEventListener('color-scheme-change', sync);
      window.removeEventListener('storage', sync);
      media.removeEventListener?.('change', sync);
    };
  }, []);

  const setColorSchemeValue = useCallback((scheme: ColorScheme) => {
    setColorScheme(scheme);
  }, []);

  const toggleColorScheme = useCallback(() => {
    setColorScheme(getStoredColorScheme() === 'dark' ? 'light' : 'dark');
  }, []);

  return { colorScheme, setColorScheme: setColorSchemeValue, toggleColorScheme };
}

/** Mantine-compatible computed scheme hook: resolves 'auto' against the OS setting. */
export function useComputedColorScheme(
  defaultValue: ResolvedColorScheme = 'dark',
  options?: { getInitialValueInEffect?: boolean },
): ResolvedColorScheme {
  const [scheme, setScheme] = useState<ResolvedColorScheme>(() => {
    if (options?.getInitialValueInEffect === false) return defaultValue;
    const stored = document.documentElement.getAttribute('data-mantine-color-scheme');
    if (stored === 'light' || stored === 'dark') return stored;
    return resolveColorScheme(getStoredColorScheme());
  });

  useEffect(() => {
    const update = () => {
      const stored = getStoredColorScheme();
      setScheme(resolveColorScheme(stored));
    };
    update();

    const observer = new MutationObserver(update);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-mantine-color-scheme', 'class'] });
    window.addEventListener('color-scheme-change', update);
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    media.addEventListener?.('change', update);
    return () => {
      observer.disconnect();
      window.removeEventListener('color-scheme-change', update);
      media.removeEventListener?.('change', update);
    };
  }, []);

  return scheme;
}
