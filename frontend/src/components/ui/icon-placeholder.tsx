import * as React from 'react';
import * as LucideIcons from 'lucide-react';

/**
 * Minimal stand-in for ReUI's cross-library IconPlaceholder, pinned to the
 * Lucide library: vendored ReUI components pass multi-library icon names
 * (lucide/tabler/hugeicons/phosphor/remixicon); we render the `lucide` one.
 */
export interface IconPlaceholderProps extends Omit<React.ComponentProps<'svg'>, 'ref'> {
  lucide?: string;
  tabler?: string;
  hugeicons?: string;
  phosphor?: string;
  remixicon?: string;
}

export function IconPlaceholder({ lucide, tabler: _tabler, hugeicons: _hugeicons, phosphor: _phosphor, remixicon: _remixicon, ...props }: IconPlaceholderProps) {
  void _tabler; void _hugeicons; void _phosphor; void _remixicon;
  const Icon = (lucide ? (LucideIcons as unknown as Record<string, React.ComponentType<React.ComponentProps<'svg'>>>)[lucide] : undefined) ?? LucideIcons.Square;
  return <Icon {...props} />;
}
