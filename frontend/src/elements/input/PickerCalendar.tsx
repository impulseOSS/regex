import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useMemo } from 'react';
import ActionIcon from '@/elements/buttons/ActionIcon.tsx';
import { cn } from '@/lib/utils.ts';

export function toYMD(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function parseYMD(value: string): Date {
  const [y, m, d] = value.split('-').map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}

export function normalizeDateValue(value: string | Date | null | undefined): string | null {
  if (value === null || value === undefined || value === '') return null;
  if (value instanceof Date) return isNaN(value.getTime()) ? null : toYMD(value);
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(value);
  return match ? match[1] : null;
}

export function addMonths(date: Date, amount: number): Date {
  return new Date(date.getFullYear(), date.getMonth() + amount, 1);
}

const WEEKDAYS = Array.from({ length: 7 }, (_, i) =>
  new Date(2024, 0, 7 + i).toLocaleDateString(undefined, { weekday: 'narrow' }),
);

const MONTHS = Array.from({ length: 12 }, (_, i) => new Date(2024, i, 1).toLocaleDateString(undefined, { month: 'long' }));

interface PickerCalendarProps {
  month: Date;
  onMonthChange: (month: Date) => void;
  selected: string | null;
  minDate?: string | null;
  maxDate?: string | null;
  onSelect: (value: string) => void;
}

export function PickerCalendar({ month, onMonthChange, selected, minDate, maxDate, onSelect }: PickerCalendarProps) {
  const cells = useMemo(() => {
    const first = new Date(month.getFullYear(), month.getMonth(), 1);
    const startOffset = first.getDay();
    const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    const result: Array<{ date: string; day: number } | null> = [];
    for (let i = 0; i < startOffset; i++) result.push(null);
    for (let day = 1; day <= daysInMonth; day++) {
      result.push({ date: toYMD(new Date(month.getFullYear(), month.getMonth(), day)), day });
    }
    return result;
  }, [month]);

  const monthLabel = `${MONTHS[month.getMonth()]} ${month.getFullYear()}`;

  return (
    <div className='w-70 p-2 select-none'>
      <div className='mb-1 flex items-center justify-between'>
        <ActionIcon variant='subtle' size='sm' onClick={() => onMonthChange(addMonths(month, -1))} aria-label='Previous month'>
          <ChevronLeft className='size-4' />
        </ActionIcon>
        <span className='text-sm font-medium'>{monthLabel}</span>
        <ActionIcon variant='subtle' size='sm' onClick={() => onMonthChange(addMonths(month, 1))} aria-label='Next month'>
          <ChevronRight className='size-4' />
        </ActionIcon>
      </div>
      <div className='grid grid-cols-7 gap-0.5 text-center'>
        {WEEKDAYS.map((day, index) => (
          <span key={index} className='py-1 text-xs font-medium text-muted-foreground'>
            {day}
          </span>
        ))}
        {cells.map((cell, index) =>
          cell === null ? (
            <span key={index} />
          ) : (
            <button
              key={index}
              type='button'
              disabled={(minDate !== null && minDate !== undefined && cell.date < minDate) || (maxDate !== null && maxDate !== undefined && cell.date > maxDate)}
              onClick={() => onSelect(cell.date)}
              className={cn(
                'flex aspect-square items-center justify-center rounded-md text-sm transition-colors',
                'hover:bg-accent hover:text-accent-foreground disabled:pointer-events-none disabled:opacity-35',
                selected === cell.date && 'bg-primary font-medium text-primary-foreground hover:bg-primary hover:text-primary-foreground',
                selected !== cell.date && cell.date === toYMD(new Date()) && 'ring-1 ring-primary/50',
              )}
            >
              {cell.day}
            </button>
          ),
        )}
      </div>
    </div>
  );
}
