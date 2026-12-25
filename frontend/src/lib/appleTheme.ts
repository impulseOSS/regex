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
  '#2c2c2e', // tertiary system background (dark)
  '#1c1c1e', // secondary system background (dark)
  '#000000', // system background (dark)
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
  "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'SF Pro Display', 'SF Pro', 'Helvetica Neue', 'Segoe UI', system-ui, sans-serif";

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
          '&:active:not(:disabled):not([data-loading])': { transform: 'scale(0.965)' },
          ...(props.variant === 'default'
            ? {
                backgroundColor: 'var(--apple-fill-secondary)',
                color: 'var(--mantine-color-text)',
                '&:hover:not(:disabled)': { backgroundColor: 'var(--apple-fill-hover)' },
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
          '&:active:not(:disabled)': { transform: 'scale(0.9)' },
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
      defaultProps: { radius: 'sm' },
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
