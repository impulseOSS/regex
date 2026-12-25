import { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import classNames from 'classnames';
import { ReactNode } from 'react';
import Card from '@/elements/data-display/Card.tsx';
import Icon from '@/elements/data-display/Icon.tsx';

export interface AccountCardProps {
  requireTwoFactorActivation?: boolean;
}

export const ACCOUNT_CARD_ORDER = {
  password: 10,
  email: 20,
  twoFactor: 30,
  passwordLogin: 40,
  account: 50,
  preferences: 55,
  avatar: 60,
  deleteAccount: 70,
} as const;

const orderClassNames: Record<(typeof ACCOUNT_CARD_ORDER)[keyof typeof ACCOUNT_CARD_ORDER], string> = {
  10: 'order-10',
  20: 'order-20',
  30: 'order-30',
  40: 'order-40',
  50: 'order-50',
  55: 'order-55',
  60: 'order-60',
  70: 'order-70',
};

interface AccountCardComponentProps {
  title: string;
  icon: IconDefinition;
  order: (typeof ACCOUNT_CARD_ORDER)[keyof typeof ACCOUNT_CARD_ORDER];
  blocked?: boolean;
  className?: string;
  children: ReactNode;
}

export default function AccountCard({ title, icon, order, blocked, className, children }: AccountCardComponentProps) {
  /* iOS Settings pattern: a small-caps group label sits above an inset
   * rounded group. No boxed title bar — the label is the header. */
  return (
    <section
      className={classNames(
        'flex flex-col gap-2 min-w-0',
        orderClassNames[order],
        className,
        blocked && 'blur-xs pointer-events-none select-none',
      )}
    >
      <h2 className='apple-section-label flex items-center gap-2 px-4 select-none'>
        <Icon icon={icon} className='text-[0.75rem]' />
        {title}
      </h2>
      <Card radius='xl' p='lg' className='h-full apple-group apple-settings'>
        {children}
      </Card>
    </section>
  );
}
