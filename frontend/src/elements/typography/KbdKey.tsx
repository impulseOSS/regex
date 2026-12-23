import classNames from 'classnames';
import { makeComponentHookable } from 'shared';
import Icon, { type IconLike } from '@/elements/data-display/Icon.tsx';

interface KbdKeyProps {
  children: React.ReactNode;
  className?: string;
  icon?: IconLike;
}

function KbdKey({ children, className, icon }: KbdKeyProps) {
  return (
    <div
      className={classNames(
        'inline-flex h-8 w-11 items-center justify-center rounded-md border border-border bg-linear-to-b from-accent to-secondary font-sans text-xs font-semibold tracking-[0.02em] text-foreground uppercase shadow-[0_2px_0_var(--border),inset_0_1px_0_rgba(255,255,255,0.05)]',
        className,
      )}
    >
      {icon ? <Icon icon={icon} size='sm' /> : children}
    </div>
  );
}

export default makeComponentHookable(KbdKey);
