/**
 * Apple Human Interface Guidelines design system for the panel.
 *
 * Tokens follow developer.apple.com/design/human-interface-guidelines:
 * - Color: Apple system colors (systemBlue, systemGreen, ...) with dedicated
 *   light and dark variants, plus iOS system background / label hierarchy.
 * - Typography: San Francisco font stack and the HIG text-style scale.
 * - Shape: continuous, generously rounded corners (capsule controls).
 * - Materials: translucent, blurred "glass" surfaces for chrome and overlays.
 * - Motion: brief, purposeful, spring-like easing.
 *
 * Global CSS counterparts (semantic variables, materials, focus rings, ...)
 * live in `src/app.css` under the `--apple-*` namespace.
 */
import {
  Accordion,
  ActionIcon,
  Alert,
  Anchor,
  Avatar,
  Badge,
  Button,
  Card,
  Checkbox,
  Code,
  Dialog,
  Drawer,
  HoverCard,
  Input,
  InputWrapper,
  Kbd,
  Menu,
  Modal,
  NavLink,
  Notification,
  Paper,
  Pagination,
  Popover,
  Progress,
  Radio,
  SegmentedControl,
  Slider,
  Switch,
  Table,
  Tabs,
  ThemeIcon,
  Title,
  Tooltip,
  type MantineColorsTuple,
  type MantineThemeOverride,
} from '@mantine/core';

/* ------------------------------------------------------------------ */
/* Color — Apple system colors (light 0-6, dark / increased contrast)  */
/* ------------------------------------------------------------------ */

const appleBlue: MantineColorsTuple = [
  '#e5f1ff',
  '#cce3ff',
  '#99c7ff',
  '#66abff',
  '#3390ff',
  '#0a84ff', // systemBlue (dark)
  '#007aff', // systemBlue (light) — primary
  '#0062cc',
  '#004a99',
  '#003166',
];

const appleGray: MantineColorsTuple = [
  '#f2f2f7', // systemGray6
  '#e5e5ea', // systemGray5
  '#d1d1d6', // systemGray4
  '#c7c7cc', // systemGray3
  '#aeaeb2', // systemGray2
  '#8e8e93', // systemGray
  '#787880',
  '#636366',
  '#48484a',
  '#3a3a3c',
];

/* Mantine `dark` palette re-mapped onto the iOS dark neutral hierarchy,
 * so every stock Mantine component lands on Apple dark surfaces. */
const appleDark: MantineColorsTuple = [
  '#ffffff', // label (dark)
  '#f2f2f7',
  '#e5e5ea',
  '#d1d1d6',
  '#aeaeb2',
  '#8e8e93', // secondary label
  '#636366',
  '#2a2a2d', // tertiary system background (dark)
  '#1f1f22', // secondary system background (dark)
  '#161618', // system background (dark) — deep neutral, macOS-style
];

const appleRed: MantineColorsTuple = [
  '#ffeceb',
  '#ffd4d1',
  '#ffada8',
  '#ff8680',
  '#ff5d55',
  '#ff453a', // systemRed (dark)
  '#ff3b30', // systemRed (light)
  '#d70015', // systemRed, increased contrast
  '#a80f0b',
  '#7a0a07',
];

const appleGreen: MantineColorsTuple = [
  '#e8f9ee',
  '#cff2db',
  '#9fe5b8',
  '#6fd894',
  '#4cd573',
  '#30d158', // systemGreen (dark)
  '#34c759', // systemGreen (light)
  '#248a3d', // systemGreen, increased contrast
  '#1d6e31',
  '#145124',
];

const appleYellow: MantineColorsTuple = [
  '#fffbe6',
  '#fff3c4',
  '#ffe78c',
  '#ffdb5c',
  '#ffd60a', // systemYellow (dark)
  '#ffcc00', // systemYellow (light)
  '#e6b800',
  '#b39200',
  '#806600',
  '#4d3d00',
];

const appleOrange: MantineColorsTuple = [
  '#fff3e4',
  '#ffe3c2',
  '#ffc98a',
  '#ffb05a',
  '#ff9f0a', // systemOrange (dark)
  '#ff9500', // systemOrange (light)
  '#f08c00',
  '#c86a00',
  '#9e5300',
  '#6e3b00',
];

const appleTeal: MantineColorsTuple = [
  '#e6f7fa',
  '#c5eef4',
  '#8fddea',
  '#5bcde0',
  '#40c8e0', // systemTeal (dark)
  '#30b0c7', // systemTeal (light)
  '#1f9bb0',
  '#17798a',
  '#105c69',
  '#0a3f47',
];

const appleCyan: MantineColorsTuple = [
  '#e4f8fb',
  '#c2eff6',
  '#8bdfee',
  '#56cfe6',
  '#64d2ff', // systemCyan (dark)
  '#32ade6', // systemCyan (light)
  '#1f97cd',
  '#1778a4',
  '#105a7b',
  '#0a3c52',
];

const applePurple: MantineColorsTuple = [
  '#f7ecfc',
  '#edd9f8',
  '#dbb3f1',
  '#c98cec',
  '#bf5af2', // systemPurple (dark)
  '#af52de', // systemPurple (light)
  '#9a3fcc',
  '#7d2fa8',
  '#5e2380',
  '#401857',
];

const appleIndigo: MantineColorsTuple = [
  '#eeeefb',
  '#dcdcf7',
  '#b9b9ef',
  '#9696e7',
  '#5e5ce6', // systemIndigo (dark)
  '#5856d6', // systemIndigo (light)
  '#4a48c4',
  '#3b39a0',
  '#2c2a7a',
  '#1d1c52',
];

const applePink: MantineColorsTuple = [
  '#ffebef',
  '#ffd1da',
  '#ffa3b4',
  '#ff7590',
  '#ff375f', // systemPink (dark)
  '#ff2d55', // systemPink (light)
  '#e62649',
  '#b81d3c',
  '#8c1530',
  '#600d21',
];

/* ------------------------------------------------------------------ */
/* Typography — San Francisco stack, HIG text-style scale              */
/* ------------------------------------------------------------------ */

export const APPLE_FONT_FAMILY =
  "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'SF Pro Display', 'SF Pro', 'Inter Variable', 'Segoe UI', system-ui, sans-serif";

export const APPLE_FONT_FAMILY_MONOSPACE =
  "'SF Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, 'Cascadia Mono', 'Consolas', monospace";

/* HIG: large titles tighten up, body text stays optically neutral. */
const headings: MantineThemeOverride['headings'] = {
  fontWeight: '600',
  sizes: {
    h1: { fontSize: '2rem', lineHeight: '1.15' }, // Large Title
    h2: { fontSize: '1.5625rem', lineHeight: '1.2' }, // Title 1
    h3: { fontSize: '1.3125rem', lineHeight: '1.25' }, // Title 2
    h4: { fontSize: '1.125rem', lineHeight: '1.3' }, // Title 3
    h5: { fontSize: '1rem', lineHeight: '1.35' }, // Headline
    h6: { fontSize: '0.875rem', lineHeight: '1.4' }, // Subheadline
  },
};

/* ------------------------------------------------------------------ */
/* Theme                                                               */
/* ------------------------------------------------------------------ */

export const appleTheme: MantineThemeOverride = {
  focusRing: 'auto',
  cursorType: 'pointer',
  respectReducedMotion: true,

  white: '#ffffff',
  black: '#000000',

  colors: {
    blue: appleBlue,
    gray: appleGray,
    dark: appleDark,
    red: appleRed,
    green: appleGreen,
    yellow: appleYellow,
    orange: appleOrange,
    teal: appleTeal,
    cyan: appleCyan,
    grape: applePurple,
    violet: applePurple,
    indigo: appleIndigo,
    pink: applePink,
    lime: appleGreen,
  },

  primaryColor: 'blue',
  primaryShade: { light: 6, dark: 5 },

  fontFamily: APPLE_FONT_FAMILY,
  fontFamilyMonospace: APPLE_FONT_FAMILY_MONOSPACE,
  fontSmoothing: true,
  fontSizes: {
    xs: '0.75rem', // Caption 1
    sm: '0.8125rem', // Footnote
    md: '0.875rem', // Body (web density)
    lg: '1rem', // Callout
    xl: '1.125rem', // Title 3
  },
  lineHeights: {
    xs: '1.35',
    sm: '1.4',
    md: '1.5',
    lg: '1.5',
    xl: '1.4',
  },
  headings,

  /* Continuous corners — generously rounded, capsule controls. */
  defaultRadius: 'md',
  radius: {
    xs: '0.375rem',
    sm: '0.5rem',
    md: '0.75rem',
    lg: '1rem',
    xl: '1.25rem',
  },

  /* Soft, diffuse, layered elevation (HIG: depth through shadow + material). */
  shadows: {
    xs: '0 1px 2px rgba(0, 0, 0, 0.05)',
    sm: '0 1px 3px rgba(0, 0, 0, 0.07), 0 1px 2px rgba(0, 0, 0, 0.04)',
    md: '0 4px 14px rgba(0, 0, 0, 0.08), 0 1px 4px rgba(0, 0, 0, 0.04)',
    lg: '0 12px 32px rgba(0, 0, 0, 0.12), 0 2px 8px rgba(0, 0, 0, 0.05)',
    xl: '0 24px 64px rgba(0, 0, 0, 0.16), 0 4px 16px rgba(0, 0, 0, 0.07)',
  },

  other: {
    apple: {
      ease: 'cubic-bezier(0.25, 0.1, 0.25, 1)',
      easeSpring: 'cubic-bezier(0.32, 0.72, 0, 1)',
      duration: 200,
    },
  },

  components: {
    /* Capsule push buttons (HIG: buttons) with a restrained press response.
     * Filled = tinted prominent action, light = tinted, default/gray = the
     * quiet gray "secondary" button familiar from iOS. */
    Button: Button.extend({
      defaultProps: { radius: 'xl' },
      styles: (_theme, props) => ({
        root: {
          fontWeight: 590,
          letterSpacing: '0.004em',
          border: 'none',
          transition:
            'background-color 160ms var(--apple-ease), box-shadow 160ms var(--apple-ease), transform 120ms var(--apple-ease), opacity 160ms var(--apple-ease)',
          ...(props.variant === 'default'
            ? {
                backgroundColor: 'var(--apple-fill-secondary)',
                color: 'var(--mantine-color-text)',
              }
            : {}),
          ...(props.variant === 'filled'
            ? {
                boxShadow: 'inset 0 0.5px 0 rgba(255, 255, 255, 0.18), 0 1px 2px rgba(0, 0, 0, 0.1)',
              }
            : {}),
        },
      }),
    }),

    ActionIcon: ActionIcon.extend({
      defaultProps: { radius: 'xl' },
      styles: {
        root: {
          transition:
            'background-color 160ms var(--apple-ease), color 160ms var(--apple-ease), transform 120ms var(--apple-ease)',
        },
      },
    }),

    /* iOS-style filled fields: quiet fill, no hard border, glowing focus ring. */
    Input: Input.extend({
      styles: {
        input: {
          fontWeight: 400,
          transition:
            'background-color 160ms var(--apple-ease), border-color 160ms var(--apple-ease), box-shadow 160ms var(--apple-ease)',
        },
      },
    }),

    InputWrapper: InputWrapper.extend({
      styles: (theme, props) => ({
        label: {
          fontWeight: 590,
          fontSize: 'var(--mantine-font-size-sm)',
          marginBottom: '0.375rem',
        },
        description: {
          fontSize: 'var(--mantine-font-size-xs)',
          color: 'var(--apple-text-secondary)',
        },
        error: {
          fontSize: 'var(--mantine-font-size-xs)',
        },
        ...(props.description && props.description === props.error ? { description: { display: 'none' } } : {}),
      }),
    }),

    Paper: Paper.extend({
      defaultProps: { radius: 'lg' },
    }),

    Card: Card.extend({
      defaultProps: { radius: 'lg' },
    }),

    /* Sheets: big continuous corners, dimmed + blurred backdrop. */
    Modal: Modal.extend({
      defaultProps: {
        radius: 'xl',
        shadow: 'xl',
        overlayProps: { backgroundOpacity: 0.4, blur: 8 },
        transitionProps: { transition: 'pop', duration: 220 },
      },
      styles: {
        title: { fontWeight: 700, letterSpacing: '-0.01em' },
      },
    }),

    Dialog: Dialog.extend({
      defaultProps: {
        radius: 'xl',
        shadow: 'xl',
      },
    }),

    Drawer: Drawer.extend({
      defaultProps: {
        overlayProps: { backgroundOpacity: 0.4, blur: 8 },
        transitionProps: { duration: 260 },
      },
      styles: {
        title: { fontWeight: 700, letterSpacing: '-0.01em' },
      },
    }),

    /* Menus: frosted material, compact rounded rows. */
    Menu: Menu.extend({
      defaultProps: {
        radius: 'lg',
        shadow: 'lg',
        transitionProps: { transition: 'pop-top-left', duration: 140 },
      },
      styles: {
        dropdown: {
          backdropFilter: 'blur(28px) saturate(180%)',
          WebkitBackdropFilter: 'blur(28px) saturate(180%)',
          backgroundColor: 'var(--apple-material-menu)',
          border: '0.5px solid var(--apple-hairline)',
          padding: '0.3125rem',
        },
        item: {
          borderRadius: '0.5rem',
          fontWeight: 400,
          padding: '0.4375rem 0.625rem',
          transition: 'background-color 120ms var(--apple-ease)',
        },
        label: {
          fontSize: 'var(--mantine-font-size-xs)',
          fontWeight: 590,
          color: 'var(--apple-text-secondary)',
        },
        divider: { borderColor: 'var(--apple-separator)', margin: '0.25rem 0.5rem' },
      },
    }),

    Popover: Popover.extend({
      defaultProps: {
        radius: 'lg',
        shadow: 'lg',
        transitionProps: { transition: 'pop', duration: 160 },
      },
      styles: {
        dropdown: {
          backdropFilter: 'blur(28px) saturate(180%)',
          WebkitBackdropFilter: 'blur(28px) saturate(180%)',
          backgroundColor: 'var(--apple-material-menu)',
          border: '0.5px solid var(--apple-hairline)',
        },
      },
    }),

    HoverCard: HoverCard.extend({
      defaultProps: { radius: 'lg', shadow: 'lg' },
      styles: {
        dropdown: {
          backdropFilter: 'blur(28px) saturate(180%)',
          WebkitBackdropFilter: 'blur(28px) saturate(180%)',
          backgroundColor: 'var(--apple-material-menu)',
          border: '0.5px solid var(--apple-hairline)',
        },
      },
    }),

    /* Tooltips: small, dark, frosted pill — same in both appearances. */
    Tooltip: Tooltip.extend({
      styles: {
        tooltip: {
          backgroundColor: 'rgba(28, 28, 30, 0.94)',
          backdropFilter: 'blur(20px) saturate(180%)',
          WebkitBackdropFilter: 'blur(20px) saturate(180%)',
          color: '#ffffff',
          borderRadius: '0.5rem',
          fontSize: '0.75rem',
          fontWeight: 400,
          padding: '0.25rem 0.625rem',
          boxShadow: '0 4px 16px rgba(0, 0, 0, 0.18)',
          '--code-bg': 'color-mix(in srgb, currentColor 15%, transparent)',
        },
      },
    }),

    /* Badges: tinted capsules, sentence case (HIG: badges). */
    Badge: Badge.extend({
      defaultProps: { radius: 'xl', variant: 'light' },
      styles: {
        root: {
          fontWeight: 590,
          textTransform: 'none',
          letterSpacing: '0.01em',
        },
      },
    }),

    /* iOS switches: systemGreen when on. */
    Switch: Switch.extend({
      defaultProps: { color: 'green' },
      styles: {
        track: { transition: 'background-color 200ms var(--apple-ease)' },
        thumb: { transition: 'transform 200ms var(--apple-ease-spring)' },
        label: { fontWeight: 400 },
      },
    }),

    Checkbox: Checkbox.extend({
      styles: {
        input: {
          borderRadius: '0.3125rem',
          borderColor: 'var(--apple-text-tertiary)',
          backgroundColor: 'transparent',
          transition:
            'background-color 140ms var(--apple-ease), border-color 140ms var(--apple-ease), box-shadow 140ms var(--apple-ease)',
        },
        icon: { color: '#ffffff' },
      },
    }),

    Radio: Radio.extend({}),

    /* iOS segmented control: quiet track, floating elevated thumb. */
    SegmentedControl: SegmentedControl.extend({
      defaultProps: { radius: 'xl' },
      styles: {
        root: {
          backgroundColor: 'var(--apple-fill)',
          padding: '0.125rem',
          gap: '0.125rem',
        },
        indicator: {
          backgroundColor: 'var(--apple-segmented-thumb)',
          boxShadow: '0 1px 4px rgba(0, 0, 0, 0.12), 0 0 0 0.5px var(--apple-hairline)',
          borderRadius: 'calc(var(--segmented-control-radius) - 0.125rem)',
        },
        label: {
          fontWeight: 500,
          transition: 'color 160ms var(--apple-ease)',
        },
      },
    }),

    Tabs: Tabs.extend({
      styles: {
        tab: {
          fontWeight: 500,
          transition:
            'background-color 160ms var(--apple-ease), color 160ms var(--apple-ease), border-color 160ms var(--apple-ease)',
        },
      },
    }),

    /* Inset grouped tables: hairline separators, quiet header, tinted hover. */
    Table: Table.extend({
      styles: {
        table: { borderColor: 'var(--apple-separator)' },
        th: {
          fontWeight: 590,
          fontSize: 'var(--mantine-font-size-xs)',
          color: 'var(--apple-text-secondary)',
          borderColor: 'var(--apple-separator)',
        },
        td: { borderColor: 'var(--apple-separator)' },
      },
    }),

    NavLink: NavLink.extend({
      styles: {
        root: {
          borderRadius: '0.625rem',
          fontWeight: 500,
          transition: 'background-color 140ms var(--apple-ease)',
        },
      },
    }),

    Pagination: Pagination.extend({
      defaultProps: { radius: 'xl', size: 'sm' },
    }),

    Notification: Notification.extend({
      defaultProps: { radius: 'lg' },
      styles: {
        root: {
          backdropFilter: 'blur(28px) saturate(180%)',
          WebkitBackdropFilter: 'blur(28px) saturate(180%)',
          backgroundColor: 'var(--apple-material-menu)',
          border: '0.5px solid var(--apple-hairline)',
          boxShadow: 'var(--mantine-shadow-lg)',
        },
        title: { fontWeight: 590 },
        description: { color: 'var(--mantine-color-text)' },
      },
    }),

    Alert: Alert.extend({
      defaultProps: { radius: 'lg' },
      styles: {
        title: { fontWeight: 590 },
      },
    }),

    Progress: Progress.extend({
      defaultProps: { radius: 'xl' },
    }),

    Slider: Slider.extend({
      defaultProps: { radius: 'xl' },
    }),

    Avatar: Avatar.extend({
      defaultProps: { color: 'blue' },
    }),

    ThemeIcon: ThemeIcon.extend({
      defaultProps: { radius: 'lg' },
    }),

    Kbd: Kbd.extend({
      styles: {
        root: {
          fontFamily: APPLE_FONT_FAMILY,
          fontWeight: 500,
          borderRadius: '0.375rem',
          border: '0.5px solid var(--apple-hairline)',
          borderBottomWidth: '1.5px',
        },
      },
    }),

    Code: Code.extend({
      styles: {
        root: { fontFamily: APPLE_FONT_FAMILY_MONOSPACE, borderRadius: '0.375rem' },
      },
    }),

    Anchor: Anchor.extend({
      defaultProps: { underline: 'hover' },
    }),

    Title: Title.extend({
      styles: (_theme, props) => ({
        root: {
          letterSpacing: (props.order ?? 1) <= 2 ? '-0.022em' : '-0.014em',
          fontWeight: (props.order ?? 1) <= 2 ? 700 : 600,
        },
      }),
    }),

    Accordion: Accordion.extend({
      styles: {
        control: { fontWeight: 590 },
      },
    }),
  },
};

/* ------------------------------------------------------------------ */
/* Semantic variable resolver                                         */
/* ------------------------------------------------------------------ */

/* Mantine injects its own semantic variables at runtime, after any
 * static stylesheet, with the same selectors — so overrides must go
 * through a CSSVariablesResolver to reliably win. Every value points
 * at an --apple-* token defined in app.css. */
export const appleCssVariablesResolver = (): {
  variables: Record<string, string>;
  light: Record<string, string>;
  dark: Record<string, string>;
} => ({
  variables: {
    '--mantine-focus-ring': 'var(--apple-focus-ring)',
  },
  light: {
    '--mantine-color-body': 'var(--apple-bg)',
    '--mantine-color-text': 'var(--apple-text)',
    '--mantine-color-dimmed': 'var(--apple-text-secondary)',
    '--mantine-color-bright': '#000000',
    '--mantine-color-placeholder': 'var(--apple-text-tertiary)',
    '--mantine-color-anchor': 'var(--apple-accent-text)',
    '--mantine-color-error': '#d70015',
    '--mantine-color-default': 'var(--apple-bg-elevated)',
    '--mantine-color-default-hover': 'var(--apple-fill)',
    '--mantine-color-default-color': 'var(--apple-text)',
    '--mantine-color-default-border': 'var(--apple-hairline)',
    '--mantine-color-disabled': 'var(--apple-fill)',
    '--mantine-color-disabled-color': 'var(--apple-text-tertiary)',
    '--mantine-color-disabled-border': 'transparent',
    '--mantine-primary-color-filled': 'var(--apple-accent)',
    '--mantine-primary-color-filled-hover': 'color-mix(in srgb, var(--apple-accent) 88%, #000000)',
    '--mantine-primary-color-light': 'var(--apple-accent-soft)',
    '--mantine-primary-color-light-hover': 'var(--apple-accent-soft-hover)',
    '--mantine-primary-color-light-color': 'var(--apple-accent-text)',
    '--mantine-primary-color-contrast': '#ffffff',
    '--mantine-color-blue-light': 'var(--apple-accent-soft)',
    '--mantine-color-blue-light-hover': 'var(--apple-accent-soft-hover)',
    '--mantine-color-blue-light-color': 'var(--apple-accent-text)',
    '--mantine-color-blue-outline': 'var(--apple-accent-text)',
    '--mantine-color-blue-outline-hover': 'var(--apple-accent-soft)',
    '--mantine-color-blue-text': 'var(--apple-accent-text)',
    '--mantine-color-red-light': 'rgba(255, 59, 48, 0.12)',
    '--mantine-color-red-light-hover': 'rgba(255, 59, 48, 0.18)',
    '--mantine-color-red-light-color': '#d70015',
    '--mantine-color-red-text': '#d70015',
    '--mantine-color-green-light': 'rgba(52, 199, 89, 0.14)',
    '--mantine-color-green-light-hover': 'rgba(52, 199, 89, 0.2)',
    '--mantine-color-green-light-color': '#248a3d',
    '--mantine-color-green-text': '#248a3d',
    '--mantine-color-yellow-light': 'rgba(255, 204, 0, 0.16)',
    '--mantine-color-yellow-light-hover': 'rgba(255, 204, 0, 0.24)',
    '--mantine-color-yellow-light-color': '#b39200',
    '--mantine-color-yellow-text': '#b39200',
    '--mantine-color-orange-light': 'rgba(255, 149, 0, 0.14)',
    '--mantine-color-orange-light-hover': 'rgba(255, 149, 0, 0.2)',
    '--mantine-color-orange-light-color': '#c86a00',
    '--mantine-color-orange-text': '#c86a00',
    '--mantine-color-gray-light': 'var(--apple-fill)',
    '--mantine-color-gray-light-hover': 'var(--apple-fill-secondary)',
    '--mantine-color-gray-light-color': 'var(--apple-text)',
    '--mantine-color-gray-text': 'var(--apple-text-secondary)',
    '--chart-grid-color': 'rgba(60, 60, 67, 0.12)',
    '--chart-tick-color': 'rgba(60, 60, 67, 0.6)',
    '--chart-series-1': '#007aff',
    '--chart-series-2': '#ff9500',
    '--chart-series-3': '#af52de',
    '--chart-series-4': '#34c759',
  },
  dark: {
    '--mantine-color-body': 'var(--apple-bg)',
    '--mantine-color-text': 'var(--apple-text)',
    '--mantine-color-dimmed': 'var(--apple-text-secondary)',
    '--mantine-color-bright': '#ffffff',
    '--mantine-color-placeholder': 'var(--apple-text-tertiary)',
    '--mantine-color-anchor': 'var(--apple-accent-text)',
    '--mantine-color-error': '#ff453a',
    '--mantine-color-default': 'var(--apple-bg-elevated)',
    '--mantine-color-default-hover': 'var(--apple-fill)',
    '--mantine-color-default-color': 'var(--apple-text)',
    '--mantine-color-default-border': 'var(--apple-hairline)',
    '--mantine-color-disabled': 'var(--apple-fill)',
    '--mantine-color-disabled-color': 'var(--apple-text-tertiary)',
    '--mantine-color-disabled-border': 'transparent',
    '--mantine-primary-color-filled': 'var(--apple-accent)',
    '--mantine-primary-color-filled-hover': 'color-mix(in srgb, var(--apple-accent) 86%, #ffffff)',
    '--mantine-primary-color-light': 'var(--apple-accent-soft)',
    '--mantine-primary-color-light-hover': 'var(--apple-accent-soft-hover)',
    '--mantine-primary-color-light-color': 'var(--apple-accent-text)',
    '--mantine-primary-color-contrast': '#ffffff',
    '--mantine-color-blue-light': 'var(--apple-accent-soft)',
    '--mantine-color-blue-light-hover': 'var(--apple-accent-soft-hover)',
    '--mantine-color-blue-light-color': 'var(--apple-accent-text)',
    '--mantine-color-blue-outline': 'var(--apple-accent-text)',
    '--mantine-color-blue-outline-hover': 'var(--apple-accent-soft)',
    '--mantine-color-blue-text': 'var(--apple-accent-text)',
    '--mantine-color-red-filled': '#ff453a',
    '--mantine-color-red-filled-hover': '#ff6961',
    '--mantine-color-red-light': 'rgba(255, 69, 58, 0.18)',
    '--mantine-color-red-light-hover': 'rgba(255, 69, 58, 0.26)',
    '--mantine-color-red-light-color': '#ff6961',
    '--mantine-color-red-outline': '#ff453a',
    '--mantine-color-red-text': '#ff6961',
    '--mantine-color-green-filled': '#30d158',
    '--mantine-color-green-filled-hover': '#4cd573',
    '--mantine-color-green-light': 'rgba(48, 209, 88, 0.18)',
    '--mantine-color-green-light-hover': 'rgba(48, 209, 88, 0.26)',
    '--mantine-color-green-light-color': '#4cd573',
    '--mantine-color-green-outline': '#30d158',
    '--mantine-color-green-text': '#4cd573',
    '--mantine-color-yellow-filled': '#ffd60a',
    '--mantine-color-yellow-filled-hover': '#ffdf3d',
    '--mantine-color-yellow-light': 'rgba(255, 214, 10, 0.16)',
    '--mantine-color-yellow-light-hover': 'rgba(255, 214, 10, 0.24)',
    '--mantine-color-yellow-light-color': '#ffd60a',
    '--mantine-color-yellow-outline': '#ffd60a',
    '--mantine-color-yellow-text': '#ffd60a',
    '--mantine-color-orange-filled': '#ff9f0a',
    '--mantine-color-orange-filled-hover': '#ffb340',
    '--mantine-color-orange-light': 'rgba(255, 159, 10, 0.18)',
    '--mantine-color-orange-light-hover': 'rgba(255, 159, 10, 0.26)',
    '--mantine-color-orange-light-color': '#ffb340',
    '--mantine-color-orange-outline': '#ff9f0a',
    '--mantine-color-orange-text': '#ffb340',
    '--mantine-color-teal-filled': '#40c8e0',
    '--mantine-color-teal-filled-hover': '#6bd4e8',
    '--mantine-color-teal-light': 'rgba(64, 200, 224, 0.18)',
    '--mantine-color-teal-light-hover': 'rgba(64, 200, 224, 0.26)',
    '--mantine-color-teal-light-color': '#6bd4e8',
    '--mantine-color-teal-outline': '#40c8e0',
    '--mantine-color-teal-text': '#6bd4e8',
    '--mantine-color-cyan-filled': '#64d2ff',
    '--mantine-color-cyan-filled-hover': '#8bdfff',
    '--mantine-color-cyan-light': 'rgba(100, 210, 255, 0.18)',
    '--mantine-color-cyan-light-hover': 'rgba(100, 210, 255, 0.26)',
    '--mantine-color-cyan-light-color': '#8bdfff',
    '--mantine-color-cyan-outline': '#64d2ff',
    '--mantine-color-cyan-text': '#8bdfff',
    '--mantine-color-violet-filled': '#bf5af2',
    '--mantine-color-violet-filled-hover': '#cf7ff5',
    '--mantine-color-violet-light': 'rgba(191, 90, 242, 0.18)',
    '--mantine-color-violet-light-hover': 'rgba(191, 90, 242, 0.26)',
    '--mantine-color-violet-light-color': '#cf7ff5',
    '--mantine-color-violet-outline': '#bf5af2',
    '--mantine-color-violet-text': '#cf7ff5',
    '--mantine-color-grape-filled': '#bf5af2',
    '--mantine-color-grape-filled-hover': '#cf7ff5',
    '--mantine-color-grape-light': 'rgba(191, 90, 242, 0.18)',
    '--mantine-color-grape-light-hover': 'rgba(191, 90, 242, 0.26)',
    '--mantine-color-grape-light-color': '#cf7ff5',
    '--mantine-color-grape-outline': '#bf5af2',
    '--mantine-color-grape-text': '#cf7ff5',
    '--mantine-color-pink-filled': '#ff375f',
    '--mantine-color-pink-filled-hover': '#ff5c7c',
    '--mantine-color-pink-light': 'rgba(255, 55, 95, 0.18)',
    '--mantine-color-pink-light-hover': 'rgba(255, 55, 95, 0.26)',
    '--mantine-color-pink-light-color': '#ff5c7c',
    '--mantine-color-pink-outline': '#ff375f',
    '--mantine-color-pink-text': '#ff5c7c',
    '--mantine-color-indigo-filled': '#5e5ce6',
    '--mantine-color-indigo-filled-hover': '#7b79eb',
    '--mantine-color-indigo-light': 'rgba(94, 92, 230, 0.18)',
    '--mantine-color-indigo-light-hover': 'rgba(94, 92, 230, 0.26)',
    '--mantine-color-indigo-light-color': '#7b79eb',
    '--mantine-color-indigo-outline': '#5e5ce6',
    '--mantine-color-indigo-text': '#7b79eb',
    '--mantine-color-gray-filled': '#8e8e93',
    '--mantine-color-gray-filled-hover': '#aeaeb2',
    '--mantine-color-gray-light': 'var(--apple-fill)',
    '--mantine-color-gray-light-hover': 'var(--apple-fill-secondary)',
    '--mantine-color-gray-light-color': 'var(--apple-text)',
    '--mantine-color-gray-outline': '#8e8e93',
    '--mantine-color-gray-text': 'var(--apple-text-secondary)',
    '--mantine-color-dark-filled': 'var(--apple-fill-secondary)',
    '--mantine-color-dark-filled-hover': 'var(--apple-fill-hover)',
    '--mantine-color-dark-light': 'var(--apple-fill)',
    '--mantine-color-dark-light-hover': 'var(--apple-fill-secondary)',
    '--mantine-color-dark-light-color': 'var(--apple-text)',
    '--mantine-color-dark-outline': '#636366',
    '--mantine-color-dark-text': 'var(--apple-text-secondary)',
    '--chart-grid-color': 'rgba(235, 235, 245, 0.1)',
    '--chart-tick-color': 'rgba(235, 235, 245, 0.6)',
    '--chart-series-1': '#0a84ff',
    '--chart-series-2': '#ff9f0a',
    '--chart-series-3': '#bf5af2',
    '--chart-series-4': '#30d158',
  },
});
