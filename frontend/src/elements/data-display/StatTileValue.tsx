const numberFormatter = new Intl.NumberFormat(undefined, { maximumFractionDigits: 20 });
import { ReactNode } from 'react';
import ScrollingText from '@/elements/ScrollingText.tsx';

export default function StatTileValue({ value, loading }: { value: ReactNode; loading?: boolean }) {
  if (loading) {
    return (
      <span className='inline-block w-[3.5em] animate-pulse rounded bg-muted' aria-busy='true'>
        <span aria-hidden='true'>0000</span>
      </span>
    );
  }

  return (
    <ScrollingText>
      {typeof value === 'number' ? numberFormatter.format(value) : value}
    </ScrollingText>
  );
}
