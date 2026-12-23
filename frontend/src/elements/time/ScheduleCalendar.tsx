import { ChevronLeft, ChevronRight, List } from 'lucide-react';
import { ReactNode, useMemo } from 'react';
import { cn } from '@/lib/utils.ts';
import { mantineColorCss } from '@/lib/styleProps.ts';

export type ScheduleCalendarView = 'day' | 'week' | 'month' | 'agenda';

export interface ScheduleCalendarEvent<P = unknown> {
  id: string;
  title: string;
  start: Date;
  end: Date;
  color?: string;
  payload: P;
}

export interface ScheduleCalendarProps<P = unknown> {
  date: Date;
  onDateChange: (date: Date) => void;
  view: ScheduleCalendarView;
  onViewChange: (view: ScheduleCalendarView) => void;
  views?: ScheduleCalendarView[];
  events: ScheduleCalendarEvent<P>[];
  onEventClick?: (event: ScheduleCalendarEvent<P>) => void;
  withAgenda?: boolean;
  isPreviousDisabled?: boolean;
  monthYearStartYear?: number;
  language?: string;
  eventLabel?: (event: ScheduleCalendarEvent<P>) => string;
  renderEventBody?: (event: ScheduleCalendarEvent<P>) => ReactNode;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_PX = 48;

function startOfDay(date: Date): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

function addDays(date: Date, days: number): Date {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

function startOfWeek(date: Date): Date {
  const d = startOfDay(date);
  const diff = (d.getDay() - 1 + 7) % 7;
  d.setDate(d.getDate() - diff);
  return d;
}

function sameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function shiftDate(date: Date, view: ScheduleCalendarView, direction: 1 | -1): Date {
  if (view === 'day') return addDays(date, direction);
  if (view === 'month') {
    const d = new Date(date);
    d.setMonth(d.getMonth() + direction);
    return d;
  }
  return addDays(date, direction * 7);
}

interface PositionedEvent<P> {
  event: ScheduleCalendarEvent<P>;
  top: number;
  height: number;
  leftPct: number;
  widthPct: number;
}

/** Position events within a single day column, splitting horizontally where events overlap. */
function positionDayEvents<P>(events: ScheduleCalendarEvent<P>[], day: Date): PositionedEvent<P>[] {
  const dayStart = startOfDay(day).getTime();
  const dayEvents = events
    .filter((event) => event.start.getTime() < dayStart + DAY_MS && event.end.getTime() > dayStart)
    .sort((a, b) => a.start.getTime() - b.start.getTime());

  const positioned: PositionedEvent<P>[] = [];
  let cluster: ScheduleCalendarEvent<P>[] = [];
  let clusterEnd = -Infinity;

  const flush = () => {
    if (cluster.length === 0) return;
    // Greedy lane assignment within the overlapping cluster.
    const lanes: ScheduleCalendarEvent<P>[][] = [];
    for (const event of cluster) {
      let placed = false;
      for (const lane of lanes) {
        const last = lane[lane.length - 1];
        if (last && last.end.getTime() <= event.start.getTime()) {
          lane.push(event);
          placed = true;
          break;
        }
      }
      if (!placed) lanes.push([event]);
    }
    const laneCount = lanes.length;
    lanes.forEach((lane, laneIndex) => {
      for (const event of lane) {
        const start = Math.max(event.start.getTime(), dayStart);
        const end = Math.min(event.end.getTime(), dayStart + DAY_MS);
        positioned.push({
          event,
          top: ((start - dayStart) / DAY_MS) * 100,
          height: Math.max(((end - start) / DAY_MS) * 100, 3),
          leftPct: (laneIndex / laneCount) * 100,
          widthPct: 100 / laneCount,
        });
      }
    });
    cluster = [];
    clusterEnd = -Infinity;
  };

  for (const event of dayEvents) {
    if (cluster.length > 0 && event.start.getTime() >= clusterEnd) flush();
    cluster.push(event);
    clusterEnd = Math.max(clusterEnd, event.end.getTime());
  }
  flush();

  return positioned;
}

export default function ScheduleCalendar<P = unknown>({
  date,
  onDateChange,
  view,
  onViewChange,
  views = ['day', 'week', 'month'],
  events,
  onEventClick,
  withAgenda = false,
  isPreviousDisabled = false,
  monthYearStartYear,
  language,
  eventLabel,
  renderEventBody,
}: ScheduleCalendarProps<P>) {
  const locale = useMemo(() => {
    if (!language) return undefined;
    try {
      return new Intl.DateTimeFormat(language).resolvedOptions().locale;
    } catch {
      return undefined;
    }
  }, [language]);

  const fmt = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale, options);

  const weekStart = startOfWeek(date);
  const weekDays = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)), [weekStart.getTime()]); // eslint-disable-line react-hooks/exhaustive-deps

  const sortedEvents = useMemo(() => [...events].sort((a, b) => a.start.getTime() - b.start.getTime()), [events]);

  const rangeLabel = useMemo(() => {
    if (view === 'day') return fmt({ weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }).format(date);
    if (view === 'month') return fmt({ month: 'long', year: 'numeric' }).format(date);
    const end = addDays(weekStart, 6);
    return `${fmt({ month: 'short', day: 'numeric' }).format(weekStart)} – ${fmt({ month: 'short', day: 'numeric', year: 'numeric' }).format(end)}`;
  }, [view, date, weekStart, locale]); // eslint-disable-line react-hooks/exhaustive-deps

  const goToDay = (day: Date) => {
    onDateChange(day);
    onViewChange('day');
  };

  const iconButtonClass =
    'inline-flex size-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:pointer-events-none disabled:opacity-40 [&_svg]:size-4';

  const selectClass = 'h-8 rounded-md border border-input bg-transparent px-1.5 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]';

  const eventStyle = (event: ScheduleCalendarEvent<P>): React.CSSProperties => {
    const css = mantineColorCss(event.color);
    return {
      backgroundColor: `color-mix(in srgb, ${css} 22%, transparent)`,
      color: css,
      borderColor: `color-mix(in srgb, ${css} 45%, transparent)`,
    };
  };

  const eventInner = (event: ScheduleCalendarEvent<P>) =>
    renderEventBody ? renderEventBody(event) : event.title;

  const hourLineStyle: React.CSSProperties = {
    backgroundImage: 'linear-gradient(to bottom, var(--border) 1px, transparent 1px)',
    backgroundSize: `100% ${HOUR_PX}px`,
  };

  const renderTimeGrid = (days: Date[]) => (
    <div className='max-h-[55vh] overflow-y-auto'>
      <div className='flex'>
        <div className='w-12 shrink-0' aria-hidden />
        {days.map((day) => (
          <div key={day.toISOString()} className='min-w-0 flex-1 border-l border-border px-1 pt-1 text-center'>
            <div className='text-xs text-muted-foreground'>{fmt({ weekday: 'short' }).format(day)}</div>
            <div
              className={cn(
                'mx-auto mt-0.5 flex size-6 items-center justify-center rounded-full text-sm font-medium',
                sameDay(day, new Date()) && 'bg-primary text-primary-foreground',
              )}
            >
              {day.getDate()}
            </div>
          </div>
        ))}
      </div>
      <div className='flex'>
        <div className='relative w-12 shrink-0' style={{ height: HOUR_PX * 24 }} aria-hidden>
          {Array.from({ length: 24 }, (_, hour) => (
            <div key={hour} className='absolute right-2 -translate-y-1/2 text-[10px] text-muted-foreground' style={{ top: hour * HOUR_PX }}>
              {hour > 0 && fmt({ hour: 'numeric' }).format(new Date(2000, 0, 1, hour))}
            </div>
          ))}
        </div>
        {days.map((day) => (
          <div key={day.toISOString()} className='relative min-w-0 flex-1 border-l border-border' style={{ height: HOUR_PX * 24, ...hourLineStyle }}>
            {positionDayEvents(events, day).map(({ event, top, height, leftPct, widthPct }) => (
              <button
                key={event.id}
                type='button'
                title={eventLabel?.(event) ?? event.title}
                onClick={() => onEventClick?.(event)}
                className='absolute overflow-hidden rounded border px-1 py-0.5 text-left text-[11px] leading-tight font-medium'
                style={{ ...eventStyle(event), top: `${top}%`, height: `${height}%`, minHeight: 20, left: `calc(${leftPct}% + 2px)`, width: `calc(${widthPct}% - 4px)` }}
              >
                {eventInner(event)}
              </button>
            ))}
          </div>
        ))}
      </div>
    </div>
  );

  const renderMonth = () => {
    const monthStart = new Date(date.getFullYear(), date.getMonth(), 1);
    const gridStart = startOfWeek(monthStart);
    const monthEnd = new Date(date.getFullYear(), date.getMonth() + 1, 0);
    const gridEnd = addDays(monthStart, 0);
    gridEnd.setDate(monthEnd.getDate() + ((7 - ((monthEnd.getDay() - 1 + 7) % 7) - 1) % 7));
    const days: Date[] = [];
    for (let cursor = new Date(gridStart); cursor.getTime() <= gridEnd.getTime(); cursor = addDays(cursor, 1)) {
      days.push(new Date(cursor));
    }

    const startYear = monthYearStartYear ?? new Date().getFullYear();
    const years = Array.from({ length: 11 }, (_, i) => startYear + i);
    const months = Array.from({ length: 12 }, (_, i) => i);

    return (
      <div>
        <div className='mb-2 flex items-center justify-end gap-2'>
          <select
            aria-label='Month'
            className={selectClass}
            value={date.getMonth()}
            onChange={(e) => {
              const next = new Date(date);
              next.setMonth(Number(e.currentTarget.value));
              onDateChange(next);
            }}
          >
            {months.map((month) => (
              <option key={month} value={month}>
                {fmt({ month: 'long' }).format(new Date(2000, month, 1))}
              </option>
            ))}
          </select>
          <select
            aria-label='Year'
            className={selectClass}
            value={date.getFullYear()}
            onChange={(e) => {
              const next = new Date(date);
              next.setFullYear(Number(e.currentTarget.value));
              onDateChange(next);
            }}
          >
            {years.map((year) => (
              <option key={year} value={year}>
                {year}
              </option>
            ))}
          </select>
        </div>

        <div className='grid grid-cols-7 text-center text-xs text-muted-foreground'>
          {Array.from({ length: 7 }, (_, i) => addDays(gridStart, i)).map((day) => (
            <div key={day.toISOString()} className='pb-1'>
              {fmt({ weekday: 'short' }).format(day)}
            </div>
          ))}
        </div>

        <div className='grid grid-cols-7 gap-px overflow-hidden rounded-md border border-border bg-border'>
          {days.map((day) => {
            const inMonth = day.getMonth() === date.getMonth();
            const dayEvents = sortedEvents.filter((event) => sameDay(event.start, day));
            return (
              <div key={day.toISOString()} className={cn('flex min-h-24 flex-col gap-1 bg-card p-1', !inMonth && 'bg-muted/40 text-muted-foreground')}>
                <button
                  type='button'
                  onClick={() => goToDay(day)}
                  className={cn(
                    'flex size-6 items-center justify-center self-start rounded-full text-xs font-medium hover:bg-accent',
                    sameDay(day, new Date()) && 'bg-primary text-primary-foreground hover:bg-primary/90',
                  )}
                >
                  {day.getDate()}
                </button>
                {dayEvents.slice(0, 3).map((event) => (
                  <button
                    key={event.id}
                    type='button'
                    title={eventLabel?.(event) ?? event.title}
                    onClick={() => onEventClick?.(event)}
                    className='truncate rounded border px-1 py-px text-left text-[11px] leading-4 font-medium'
                    style={eventStyle(event)}
                  >
                    {eventInner(event)}
                  </button>
                ))}
                {dayEvents.length > 3 && (
                  <button type='button' onClick={() => goToDay(day)} className='text-left text-[11px] text-muted-foreground hover:text-foreground'>
                    +{dayEvents.length - 3} more
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const renderAgenda = () => {
    if (sortedEvents.length === 0) {
      return <div className='py-8 text-center text-sm text-muted-foreground'>No events</div>;
    }

    const groups = new Map<string, { day: Date; events: ScheduleCalendarEvent<P>[] }>();
    for (const event of sortedEvents) {
      const key = startOfDay(event.start).toISOString();
      const group = groups.get(key) ?? { day: startOfDay(event.start), events: [] };
      group.events.push(event);
      groups.set(key, group);
    }

    return (
      <div className='max-h-[55vh] overflow-y-auto pr-1'>
        {[...groups.values()].map(({ day, events: dayEvents }) => (
          <div key={day.toISOString()} className='mb-3'>
            <div className='mb-1 text-sm font-medium'>{fmt({ weekday: 'long', month: 'long', day: 'numeric' }).format(day)}</div>
            <div className='flex flex-col divide-y divide-border rounded-md border border-border'>
              {dayEvents.map((event) => (
                <button
                  key={event.id}
                  type='button'
                  title={eventLabel?.(event) ?? event.title}
                  onClick={() => onEventClick?.(event)}
                  className='flex items-center gap-3 px-3 py-2 text-left hover:bg-accent/60'
                >
                  <span className='size-2.5 shrink-0 rounded-full' style={{ backgroundColor: mantineColorCss(event.color) }} aria-hidden />
                  <span className='min-w-0 flex-1'>
                    <span className='block truncate text-sm font-medium'>{eventInner(event)}</span>
                    <span className='block text-xs text-muted-foreground'>
                      {fmt({ hour: 'numeric', minute: '2-digit' }).format(event.start)} – {fmt({ hour: 'numeric', minute: '2-digit' }).format(event.end)}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    );
  };

  return (
    <div>
      <div className='mb-3 flex flex-wrap items-center gap-2'>
        <div className='flex items-center gap-1'>
          <button type='button' aria-label='Previous' className={iconButtonClass} disabled={isPreviousDisabled} onClick={() => onDateChange(shiftDate(date, view, -1))}>
            <ChevronLeft aria-hidden />
          </button>
          <button type='button' aria-label='Next' className={iconButtonClass} onClick={() => onDateChange(shiftDate(date, view, 1))}>
            <ChevronRight aria-hidden />
          </button>
        </div>
        <div className='text-sm font-medium'>{rangeLabel}</div>
        <div className='ml-auto flex items-center gap-2'>
          {withAgenda && (
            <button
              type='button'
              aria-label='Agenda'
              aria-pressed={view === 'agenda'}
              className={cn(iconButtonClass, view === 'agenda' && 'bg-accent text-foreground')}
              onClick={() => onViewChange(view === 'agenda' ? 'week' : 'agenda')}
            >
              <List aria-hidden />
            </button>
          )}
          <select aria-label='View' className={selectClass} value={view === 'agenda' ? 'week' : view} onChange={(e) => onViewChange(e.currentTarget.value as ScheduleCalendarView)}>
            {views.includes('day') && <option value='day'>Day</option>}
            {views.includes('week') && <option value='week'>Week</option>}
            {views.includes('month') && <option value='month'>Month</option>}
          </select>
        </div>
      </div>

      {view === 'day' && renderTimeGrid([startOfDay(date)])}
      {view === 'week' && renderTimeGrid(weekDays)}
      {view === 'month' && renderMonth()}
      {view === 'agenda' && renderAgenda()}
    </div>
  );
}
