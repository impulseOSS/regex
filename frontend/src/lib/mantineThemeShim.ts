/**
 * Mantine theme compatibility shim.
 *
 * Under the ReUI rebuild there is no MantineProvider; design tokens live in
 * `app.css`. Extensions (and theme variants) can still contribute
 * `initializeMantineTheme()` overrides / CSS variable resolvers through the
 * shared extension API — those contributions are inert data now, kept so the
 * public extension surface stays source-compatible.
 */
export interface MantineThemeOverride {
  [key: string]: unknown;
}

export type CSSVariablesResolver = (theme: MantineThemeOverride) => Record<string, Record<string, unknown>>;

/** No-op stand-in for Mantine's `createTheme`: returns the merged override object unchanged. */
export function createTheme(theme: MantineThemeOverride = {}): MantineThemeOverride {
  return theme;
}

/** Deep-merge two theme override objects (later wins), handling nested plain objects. */
export function mergeThemeOverrides(
  base: MantineThemeOverride,
  override?: MantineThemeOverride | null,
): MantineThemeOverride {
  if (!override) return base;
  const result: MantineThemeOverride = { ...base };
  for (const [key, value] of Object.entries(override)) {
    const existing = result[key];
    if (
      value !== null &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      existing !== null &&
      typeof existing === 'object' &&
      !Array.isArray(existing)
    ) {
      result[key] = mergeThemeOverrides(existing as MantineThemeOverride, value as MantineThemeOverride);
    } else {
      result[key] = value;
    }
  }
  return result;
}
